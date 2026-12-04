// Automated verification for F3 (Party Master) and F4 (Item Master)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { creditLimitCheck } from '../src/utils/clientLedger.js';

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
    await new Promise((r) => setTimeout(r, 200));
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

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'fgsb-f34-'));
const ks = fs.mkdtempSync(path.join(os.tmpdir(), 'fgsb-f34-ks-'));
const port = 47600 + Math.floor(Math.random() * 50);
const base = `http://127.0.0.1:${port}`;
const proc = startInstance(home, ks, port);
proc.stderr.on('data', (d) => process.stderr.write(d));

try {
  await waitUp(base);
  const setup = await api(base, '/api/staff/setup-owner', { method: 'POST', body: JSON.stringify({ name: 'Owner', pin: '4321' }) });
  assert.equal(setup.status, 200);
  const tok = setup.body.token;

  // F3: Customer with opening balance (Dr), shipping addresses, credit period & limit
  const cust = await api(base, '/api/clients', {
    method: 'POST',
    body: JSON.stringify({
      accountType: 'customer',
      name: 'Ram Enterprises',
      displayName: 'Ram Stores',
      address: '12 MG Road',
      shippingAddresses: ['Shop 1, Main Market', 'Godown 2'],
      creditPeriodDays: 30,
      creditLimit: 5000,
      creditLimitAction: 'warn',
      openingBalance: 2500,
      openingBalanceDate: '2026-04-01',
      openingBalanceType: 'receivable',
      remarks: 'VIP',
    }),
  });
  assert.equal(cust.status, 200, JSON.stringify(cust.body));

  // F3: Supplier with opening balance (Cr)
  const supp = await api(base, '/api/clients', {
    method: 'POST',
    body: JSON.stringify({
      accountType: 'supplier',
      name: 'Sohan Distributors',
      openingBalance: 1500,
      openingBalanceDate: '2026-04-01',
      openingDrCr: 'Cr',
    }),
  });
  assert.equal(supp.status, 200);

  // Trial Balance must balance with Sundry Debtors (2500 Dr) & Sundry Creditors (1500 Cr)
  const tb1 = await api(base, '/api/books/trial-balance');
  assert.equal(tb1.body.isBalanced, true);
  assert.equal(tb1.body.totalDebit, 4000);
  assert.equal(tb1.body.totalCredit, 4000);

  // F3: Duplicate check & Merge
  const dupCheck = await api(base, '/api/clients/check-duplicate?name=ram%20enterprises');
  assert.equal(dupCheck.status, 200);
  assert.equal(dupCheck.body.duplicate?.id, cust.body.id);

  const dupCust = await api(base, '/api/clients', {
    method: 'POST',
    body: JSON.stringify({ accountType: 'customer', name: 'Ram Enterprises', address: 'Branch 2' }),
  });
  await api(base, '/api/bills', {
    method: 'POST',
    headers: { Authorization: `Bearer ${tok}` },
    body: JSON.stringify({
      id: 'bill_merge_1',
      invoiceType: 'bill-of-supply',
      details: { invoiceNumber: 'BOS-1', invoiceDate: '2026-12-04' },
      clientId: dupCust.body.id,
      client: { name: 'Ram Enterprises' },
      items: [{ productId: 'p1', name: 'Item', qty: 1, rate: 100, total: 100 }],
      totals: { subtotal: 100, taxTotal: 0, grandTotal: 100 },
      paymentSplits: [{ mode: 'cash', amount: 100 }],
    }),
  });

  const merged = await api(base, '/api/clients/merge', {
    method: 'POST',
    body: JSON.stringify({ keepId: cust.body.id, mergeId: dupCust.body.id }),
  });
  assert.equal(merged.status, 200);
  const clientsAfter = await api(base, '/api/clients');
  assert.equal(clientsAfter.body.some((c) => c.id === dupCust.body.id), false);
  const billsAfter = await api(base, '/api/bills');
  assert.equal(billsAfter.body.find((b) => b.id === 'bill_merge_1')?.clientId, cust.body.id);

  // F3: Credit limit check helper
  const cl = creditLimitCheck(5000, 4000, 1500);
  assert.deepEqual(cl, { over: true, limit: 5000, after: 5500, by: 500 });

  // F4: Item Master with openingStock + minOrderQty + rates
  const prod = await api(base, '/api/products', {
    method: 'POST',
    body: JSON.stringify({
      kind: 'goods',
      name: 'Maggi 70g',
      hsn: '1902',
      unit: 'Pcs',
      purchaseRate: 11,
      salesRate: 14,
      mrp: 15,
      taxPercent: 18,
      minOrderQty: 10,
      openingStock: 50,
    }),
  });
  assert.equal(prod.status, 200);
  const prods = await api(base, '/api/products');
  const savedProd = prods.body.find((p) => p.id === prod.body.id);
  assert.equal(savedProd.minOrderQty, 10);
  assert.equal(savedProd.purchasePrice, 11);
  assert.equal(savedProd.sellingPrice, 14);
  assert.equal(savedProd.mrp, 15);
  assert.equal(savedProd.stock, 50);

  const verify = await api(base, '/api/books/verify');
  assert.equal(verify.body.ok, true);

  // Delete product reverses opening stock cleanly
  const delProd = await api(base, `/api/products/${prod.body.id}`, { method: 'DELETE' });
  assert.equal(delProd.status, 200);
  const verify2 = await api(base, '/api/books/verify');
  assert.equal(verify2.body.ok, true);

  console.log('f3-f4-test: PASS');
} finally {
  proc.kill();
  setTimeout(() => {
    try { fs.rmSync(home, { recursive: true, force: true }); } catch { /* ignore */ }
    try { fs.rmSync(ks, { recursive: true, force: true }); } catch { /* ignore */ }
  }, 400);
}
