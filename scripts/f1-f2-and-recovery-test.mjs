// Automated verification for:
// 1. RESET-PIN disabled + One-time Owner Recovery Code
// 2. DPAPI recovery key export (Owner-only) + restore books.db on a second profile/PC + Verify Books
// 3. Daily local SQLite backup & restore
// 4. F1 Sample Company (20 items, 30 bills, reset) & F2 Create Company default ledgers + zero Trial Balance
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

function startInstance(homeDir, ksDir, port) {
  fs.mkdirSync(path.join(homeDir, 'data'), { recursive: true });
  fs.writeFileSync(path.join(homeDir, 'data', 'port.txt'), String(port), 'utf8');
  return spawn(process.execPath, ['server.js'], {
    cwd: path.resolve('.'),
    env: { ...process.env, FGSB_HOME: homeDir, FGSB_KEYSTORE_DIR: ksDir },
    stdio: 'pipe',
  });
}

async function waitUp(base, retries = 40) {
  for (let i = 0; i < retries; i += 1) {
    try {
      const r = await fetch(`${base}/api/staff/status`);
      if (r.ok) return;
    } catch { /* wait */ }
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error(`Server at ${base} failed to start`);
}

async function api(base, p, opts = {}) {
  const res = await fetch(`${base}${p}`, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

const home1 = fs.mkdtempSync(path.join(os.tmpdir(), 'fgsb-r1-'));
const ks1 = fs.mkdtempSync(path.join(os.tmpdir(), 'fgsb-ks1-'));
const home2 = fs.mkdtempSync(path.join(os.tmpdir(), 'fgsb-r2-'));
const ks2 = fs.mkdtempSync(path.join(os.tmpdir(), 'fgsb-ks2-'));
const port1 = 47550 + Math.floor(Math.random() * 20);
const port2 = port1 + 25;
const base1 = `http://127.0.0.1:${port1}`;
const base2 = `http://127.0.0.1:${port2}`;

const proc1 = startInstance(home1, ks1, port1);
let proc2 = null;

try {
  await waitUp(base1);

  // 1. Setup Owner -> get one-time recoveryCode; verify RESET-PIN is disabled
  const setup = await api(base1, '/api/staff/setup-owner', { method: 'POST', body: JSON.stringify({ name: 'Owner', pin: '4321' }) });
  assert.equal(setup.status, 200);
  assert.ok(setup.body.recoveryCode?.startsWith('REC-'));
  let ownerTok = setup.body.token;

  fs.writeFileSync(path.join(home1, 'RESET-PIN'), '');
  const openReset = await api(base1, '/api/control-panel/open-reset-folder', { method: 'POST' });
  assert.equal(openReset.status, 410);
  const lockCheck = await api(base1, '/api/staff/status');
  assert.equal(lockCheck.body.needsOwnerSetup, false);

  // Recover Owner PIN with one-time recovery code
  const rec = await api(base1, '/api/staff/recover-owner', {
    method: 'POST',
    body: JSON.stringify({ recoveryCode: setup.body.recoveryCode, newPin: '5678' }),
  });
  assert.equal(rec.status, 200);
  assert.ok(rec.body.nextRecoveryCode && rec.body.nextRecoveryCode !== setup.body.recoveryCode);
  ownerTok = rec.body.token;

  // Cashier cannot export recovery key
  await api(base1, '/api/staff', {
    method: 'POST',
    headers: { Authorization: `Bearer ${ownerTok}` },
    body: JSON.stringify({ name: 'Cashier1', role: 'cashier', pin: '1122' }),
  });
  const cashLogin = await api(base1, '/api/staff/verify-pin', { method: 'POST', body: JSON.stringify({ pin: '1122' }) });
  const cashExport = await api(base1, '/api/books/recovery-key', { headers: { Authorization: `Bearer ${cashLogin.body.token}` } });
  assert.equal(cashExport.status, 403);

  // 2. F2 Create Company default ledgers -> Trial Balance = 0
  const initCo = await api(base1, '/api/companies/init-defaults', { method: 'POST', body: JSON.stringify({}) });
  assert.equal(initCo.status, 200);
  assert.equal(initCo.body.trialBalance.isBalanced, true);
  assert.equal(initCo.body.trialBalance.totalDebit, 0);

  // Post a ₹1,000 sale
  const bill = {
    id: 'bill_backup_test',
    invoiceType: 'bill-of-supply',
    details: { invoiceNumber: 'BOS-1', invoiceDate: '2026-12-04' },
    client: { name: 'Ram' },
    items: [{ productId: 'p1', name: 'Jeans', qty: 2, rate: 500, total: 1000 }],
    totals: { subtotal: 1000, taxTotal: 0, grandTotal: 1000 },
    paymentSplits: [{ mode: 'cash', amount: 1000 }],
  };
  await api(base1, '/api/bills', { method: 'POST', headers: { Authorization: `Bearer ${ownerTok}` }, body: JSON.stringify(bill) });

  // 3. Daily local SQLite backup & restore
  const bkpNow = await api(base1, '/api/backups/now', { method: 'POST', body: JSON.stringify({}) });
  assert.equal(bkpNow.status, 200);
  const bkpList = await api(base1, '/api/backups');
  assert.ok(bkpList.body.length >= 1);
  const bkpDate = bkpList.body[0].date;

  await api(base1, '/api/bills/bill_backup_test', { method: 'DELETE', headers: { Authorization: `Bearer ${ownerTok}` } });
  const tbAfterDel = await api(base1, '/api/books/trial-balance');
  assert.equal(tbAfterDel.body.totalDebit, 0);

  const restoredBkp = await api(base1, `/api/backups/${bkpDate}/restore`, { method: 'POST', body: JSON.stringify({}) });
  assert.equal(restoredBkp.status, 200);
  const tbRestored = await api(base1, '/api/books/trial-balance');
  assert.equal(tbRestored.body.totalDebit, 1000);
  const verifyAfterBkp = await api(base1, '/api/books/verify');
  assert.equal(verifyAfterBkp.body.ok, true);

  // 4. DPAPI Key Recovery on a second machine/profile (home2 + ks2)
  const expKey = await api(base1, '/api/books/recovery-key', { headers: { Authorization: `Bearer ${ownerTok}` } });
  assert.equal(expKey.status, 200);
  const dbBase64 = fs.readFileSync(path.join(home1, 'data', 'books.db')).toString('base64');

  proc2 = startInstance(home2, ks2, port2);
  await waitUp(base2);
  const restorePc2 = await api(base2, '/api/books/restore-with-key', {
    method: 'POST',
    body: JSON.stringify({ dbKey: expKey.body.dbKey, dbBase64 }),
  });
  assert.equal(restorePc2.status, 200);
  assert.equal(restorePc2.body.invariants.ok, true);
  const verifyPc2 = await api(base2, '/api/books/verify');
  assert.equal(verifyPc2.body.ok, true);
  assert.equal(verifyPc2.body.totalDebit, 1000);

  // 5. F1 Sample Company load & reset
  const samp = await api(base2, '/api/companies/load-sample?reset=1', { method: 'POST' });
  assert.equal(samp.status, 200);
  assert.equal(samp.body.itemCount, 20);
  assert.equal(samp.body.billCount, 30);

  console.log('f1-f2-and-recovery-test: PASS');
} finally {
  proc1.kill();
  proc2?.kill();
  setTimeout(() => {
    for (const d of [home1, ks1, home2, ks2]) {
      try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* ignore */ }
    }
  }, 400);
}
