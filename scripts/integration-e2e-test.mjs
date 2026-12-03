// End-to-End Integration Test & Demo Script (Tasks 1-6 + Session Token RBAC)
// Boots the real Express + encrypted SQLite backend on an isolated temp FGSB_HOME.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { issueSessionToken, verifySessionToken, setSessionSecret } from '../src/db/pinCrypto.js';

const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'fgsb-e2e-'));
const tmpKeystore = fs.mkdtempSync(path.join(os.tmpdir(), 'fgsb-ks-'));
const port = 47490 + Math.floor(Math.random() * 40);
fs.mkdirSync(path.join(tmpHome, 'data'), { recursive: true });
fs.writeFileSync(path.join(tmpHome, 'data', 'port.txt'), String(port), 'utf8');
const base = `http://127.0.0.1:${port}`;

const proc = spawn(process.execPath, ['server.js'], {
  cwd: path.resolve('.'),
  env: { ...process.env, FGSB_HOME: tmpHome, FGSB_KEYSTORE_DIR: tmpKeystore },
  stdio: 'pipe',
});

async function waitUp(retries = 40) {
  for (let i = 0; i < retries; i += 1) {
    try {
      const r = await fetch(`${base}/api/staff/status`);
      if (r.ok) return;
    } catch { /* wait */ }
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('Server failed to start');
}

async function api(p, opts = {}) {
  const res = await fetch(`${base}${p}`, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

try {
  await waitUp();

  // 1. First-run Owner PIN setup (no default 0000) + signed session token
  const st0 = await api('/api/staff/status');
  assert.equal(st0.body.needsOwnerSetup, true);
  const badDefault = await api('/api/staff/verify-pin', { method: 'POST', body: JSON.stringify({ pin: '0000' }) });
  assert.equal(badDefault.status, 401);

  const ownerRes = await api('/api/staff/setup-owner', { method: 'POST', body: JSON.stringify({ name: 'Owner', pin: '4321' }) });
  assert.equal(ownerRes.status, 200);
  const ownerId = ownerRes.body.staff.id;
  const ownerToken = ownerRes.body.token;
  assert.ok(ownerToken && ownerToken.includes('.'));

  // Create Cashier (PIN 1122) as Owner using Bearer token
  const cashierRes = await api('/api/staff', {
    method: 'POST',
    headers: { Authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ name: 'Kiran', role: 'cashier', pin: '1122', seriesPrefix: 'KIRAN' }),
  });
  assert.equal(cashierRes.status, 200);
  assert.equal(cashierRes.body.staff.pin, undefined);
  assert.equal(cashierRes.body.staff.pinHash, undefined);

  const cashierLogin = await api('/api/staff/verify-pin', { method: 'POST', body: JSON.stringify({ pin: '1122' }) });
  assert.equal(cashierLogin.status, 200);
  const cashierToken = cashierLogin.body.token;

  // Forged x-staff-id without Bearer token must be rejected (403)
  const forged = await api('/api/staff', {
    method: 'POST',
    headers: { 'x-staff-id': ownerId },
    body: JSON.stringify({ name: 'Hacker', role: 'owner', pin: '9999' }),
  });
  assert.equal(forged.status, 403);

  // 2. Backend RBAC: Cashier blocked from high discount, transfer approval, and bill deletion
  const highDisc = await api('/api/bills', {
    method: 'POST',
    headers: { Authorization: `Bearer ${cashierToken}` },
    body: JSON.stringify({ id: 'bill_forbidden', billDiscountPct: 30, items: [{ name: 'Jeans', qty: 1, rate: 1000, discountPct: 30 }], totals: { grandTotal: 700 } }),
  });
  assert.equal(highDisc.status, 403);

  const approveForbidden = await api('/api/stock-transfers', {
    method: 'POST',
    headers: { Authorization: `Bearer ${cashierToken}` },
    body: JSON.stringify({ fromBranchId: 'br_1', toBranchId: 'br_2', status: 'approved', items: [{ name: 'Jeans', qty: 1 }] }),
  });
  assert.equal(approveForbidden.status, 403);

  // 3. POS ₹1,000 sale as Cashier -> posts balanced ledger + daybook + trial balance + Verify Books
  const posBill = {
    id: 'bill_pos_1000',
    source: 'pos',
    branchId: 'br_1',
    invoiceType: 'bill-of-supply',
    client: { name: 'Cash Sale' },
    details: { invoiceNumber: 'KIRAN-001', invoiceDate: '2026-12-01' },
    items: [{ productId: 'prod_jeans', name: 'Jeans 710', qty: 2, rate: 500, discountPct: 0, gstRate: 0, total: 1000 }],
    totals: { subtotal: 1000, taxTotal: 0, grandTotal: 1000 },
    paymentSplits: [{ mode: 'cash', amount: 1000 }],
  };
  const saveSale = await api('/api/bills', { method: 'POST', headers: { Authorization: `Bearer ${cashierToken}` }, body: JSON.stringify(posBill) });
  assert.equal(saveSale.status, 200);

  const tb1 = await api('/api/books/trial-balance');
  assert.equal(tb1.body.isBalanced, true);
  assert.equal(tb1.body.totalDebit, 1000);
  assert.equal(tb1.body.totalCredit, 1000);

  const verify1 = await api('/api/books/verify');
  assert.equal(verify1.body.ok, true);

  const daybook = await api('/api/books/daybook');
  assert.ok(daybook.body.some(r => r.voucher_id === 'bill_pos_1000'));

  // 4. Cashier cannot delete bill -> 403; Owner deletes -> 200 & reverses ledger
  const delCashier = await api('/api/bills/bill_pos_1000', { method: 'DELETE', headers: { Authorization: `Bearer ${cashierToken}` } });
  assert.equal(delCashier.status, 403);

  const delOwner = await api('/api/bills/bill_pos_1000', { method: 'DELETE', headers: { Authorization: `Bearer ${ownerToken}` } });
  assert.equal(delOwner.status, 200);

  const tbAfterDel = await api('/api/books/trial-balance');
  assert.equal(tbAfterDel.body.isBalanced, true);
  assert.equal(tbAfterDel.body.totalDebit, 0);

  const auditRes = await api('/api/books/audit-log');
  assert.ok(auditRes.body.some(a => a.entity_id === 'bill_pos_1000' && a.action === 'delete'));

  // 4b. Verify secrets are NOT inside data/
  assert.equal(fs.existsSync(path.join(tmpHome, 'data', '.dbkey')), false);

  // 4c. Token expiry (12h TTL)
  setSessionSecret('unit-expiry-secret');
  const expiredTok = issueSessionToken({ id: 'st_1', role: 'owner', name: 'Owner' }, -1000);
  assert.equal(verifySessionToken(expiredTok), null);

  // 4d. PIN lockout: 5 wrong tries -> 429 locked for 5 minutes, audited
  for (let i = 0; i < 4; i += 1) {
    const bad = await api('/api/staff/verify-pin', {
      method: 'POST',
      headers: { 'x-device-id': 'test-dev-lock' },
      body: JSON.stringify({ pin: '9999' }),
    });
    assert.equal(bad.status, 401);
  }
  const locked = await api('/api/staff/verify-pin', {
    method: 'POST',
    headers: { 'x-device-id': 'test-dev-lock' },
    body: JSON.stringify({ pin: '9999' }),
  });
  assert.equal(locked.status, 429);
  assert.equal(locked.body.code, 'pin-locked');
  const auditLock = await api('/api/books/audit-log');
  assert.ok(auditLock.body.some(a => a.action === 'pin-locked' && a.entity_id === 'test-dev-lock'));

  // 5. Sync engine: change_log outbox + idempotent push
  const pending = await api('/api/sync/pending');
  assert.ok(pending.body.pendingCount >= 2);
  const push1 = await api('/api/sync/push', {
    method: 'POST',
    body: JSON.stringify({ batchId: 'batch_demo_1', deviceId: 'dev_1', changes: pending.body.changes }),
  });
  assert.equal(push1.body.duplicate, false);
  const push2 = await api('/api/sync/push', {
    method: 'POST',
    body: JSON.stringify({ batchId: 'batch_demo_1', deviceId: 'dev_1', changes: pending.body.changes }),
  });
  assert.equal(push2.body.duplicate, true);
  assert.equal(push2.body.applied, 0);

  console.log('integration-e2e-test: PASS');
} finally {
  proc.kill();
  setTimeout(() => {
    try { fs.rmSync(tmpHome, { recursive: true, force: true }); } catch { /* ignore */ }
    try { fs.rmSync(tmpKeystore, { recursive: true, force: true }); } catch { /* ignore */ }
  }, 300);
}
