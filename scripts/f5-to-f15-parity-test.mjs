// Automated Book Keeper Demo Parity Test: F5–F12 + F15 E2E replay (Ram, Sohan, Maggi)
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

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'fgsb-f515-'));
const ks = fs.mkdtempSync(path.join(os.tmpdir(), 'fgsb-f515-ks-'));
const port = 47700 + Math.floor(Math.random() * 50);
const base = `http://127.0.0.1:${port}`;
const proc = startInstance(home, ks, port);
proc.stderr.on('data', (d) => process.stderr.write(d));

try {
  await waitUp(base);
  const setup = await api(base, '/api/staff/setup-owner', { method: 'POST', body: JSON.stringify({ name: 'Owner', pin: '4321' }) });
  assert.equal(setup.status, 200);
  const tok = setup.body.token;
  const auth = { Authorization: `Bearer ${tok}` };

  await api(base, '/api/companies/init-defaults', { method: 'POST', body: JSON.stringify({}) });

  // F3: Ram (Customer) & Sohan (Supplier)
  await api(base, '/api/clients', {
    method: 'POST',
    body: JSON.stringify({
      id: 'cli_ram', accountType: 'customer', name: 'Ram',
      openingBalance: 2500, openingBalanceDate: '2026-04-01', openingBalanceType: 'receivable',
    }),
  });
  await api(base, '/api/clients', {
    method: 'POST',
    body: JSON.stringify({
      id: 'cli_sohan', accountType: 'supplier', name: 'Sohan',
      openingBalance: 1500, openingBalanceDate: '2026-04-01', openingDrCr: 'Cr',
    }),
  });

  // F4: Maggi 70g (openingStock 12, minOrderQty 10)
  await api(base, '/api/products', {
    method: 'POST',
    body: JSON.stringify({
      id: 'prod_maggi', kind: 'goods', name: 'Maggi 70g', hsn: '1902', unit: 'Pcs',
      purchaseRate: 11, salesRate: 14, mrp: 15, taxPercent: 18,
      minOrderQty: 10, openingStock: 12,
    }),
  });

  // F5: Purchase Voucher from Sohan (10 qty @ ₹11 = ₹110, total ₹129.80 -> stock becomes 22)
  const pur = await api(base, '/api/purchases', {
    method: 'POST',
    body: JSON.stringify({
      id: 'pur_sohan_1',
      supplierName: 'Sohan',
      date: '2026-12-04',
      totalAmount: 129.80,
      taxAmount: 19.80,
      items: [{ productId: 'prod_maggi', name: 'Maggi 70g', qty: 10, rate: 11 }],
    }),
  });
  assert.equal(pur.status, 200);

  // F6: Sales Voucher to Ram (15 qty -> stock becomes 22 - 15 = 7 <= minOrderQty 10 => lowStockAlerts!)
  const sale = await api(base, '/api/bills', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({
      id: 'bill_ram_1',
      invoiceType: 'tax-invoice',
      details: { invoiceNumber: 'INV-1', invoiceDate: '2026-12-04' },
      clientId: 'cli_ram',
      client: { name: 'Ram' },
      items: [{ productId: 'prod_maggi', name: 'Maggi 70g', qty: 15, rate: 14, total: 210 }],
      totals: { subtotal: 210, taxTotal: 37.80, grandTotal: 247.80 },
      paymentSplits: [],
    }),
  });
  assert.equal(sale.status, 200);
  assert.equal(sale.body.lowStockAlerts.length, 1);
  assert.equal(sale.body.lowStockAlerts[0].productId, 'prod_maggi');
  assert.equal(sale.body.lowStockAlerts[0].stock, 7);

  // F7: Payment against Sohan's purchase bill
  const pay = await api(base, '/api/receipts', {
    method: 'POST',
    body: JSON.stringify({
      id: 'pay_sohan_1',
      type: 'payment',
      partyName: 'Sohan',
      date: '2026-12-04',
      mode: 'Bank Transfer',
      amount: 129.80,
      allocations: [{ billId: 'pur_sohan_1', amount: 129.80 }],
    }),
  });
  assert.equal(pay.status, 200);
  const purList = await api(base, '/api/purchases');
  assert.equal(purList.body.find((p) => p.id === 'pur_sohan_1')?.payments?.[0]?.amount, 129.80);

  // F8: Custom expense account + Expense voucher
  const acct = await api(base, '/api/books/accounts', {
    method: 'POST',
    body: JSON.stringify({ name: 'Shop Chai & Snacks', group: 'Indirect Expenses' }),
  });
  assert.equal(acct.status, 200);
  const exp = await api(base, '/api/expenses', {
    method: 'POST',
    body: JSON.stringify({
      id: 'exp_chai_1',
      accountName: 'Shop Chai & Snacks',
      paymentMode: 'cash',
      date: '2026-12-04',
      amount: 250,
    }),
  });
  assert.equal(exp.status, 200);

  // F9: Receipt against Ram's sales bill
  const rcp = await api(base, '/api/receipts', {
    method: 'POST',
    body: JSON.stringify({
      id: 'rcp_ram_1',
      type: 'receipt',
      partyName: 'Ram',
      date: '2026-12-04',
      mode: 'cash',
      amount: 200,
      allocations: [{ billId: 'bill_ram_1', amount: 200 }],
    }),
  });
  assert.equal(rcp.status, 200);
  const billList = await api(base, '/api/bills');
  assert.equal(billList.body.find((b) => b.id === 'bill_ram_1')?.payments?.[0]?.amount, 200);

  // F10: Journal voucher (unbalanced rejected 400, balanced accepted 200)
  const badJ = await api(base, '/api/vouchers', {
    method: 'POST',
    body: JSON.stringify({
      id: 'jrn_bad', type: 'journal', date: '2026-12-04',
      lines: [{ accountName: 'Cash', debit: 100, credit: 0 }, { accountName: 'Sales A/C', debit: 0, credit: 50 }],
    }),
  });
  assert.equal(badJ.status, 400);
  const goodJ = await api(base, '/api/vouchers', {
    method: 'POST',
    body: JSON.stringify({
      id: 'jrn_1', type: 'journal', date: '2026-12-04',
      lines: [{ accountName: 'Office Supplies', debit: 500, credit: 0 }, { accountName: 'Cash', debit: 0, credit: 500 }],
    }),
  });
  assert.equal(goodJ.status, 200, JSON.stringify(goodJ.body));

  // F11: Estimate (Quotation) non-posting + double-convert lock
  const tbBeforeEst = await api(base, '/api/books/trial-balance');
  const est = await api(base, '/api/bills', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({
      id: 'est_1',
      invoiceType: 'quotation',
      details: { invoiceNumber: 'QT-1', invoiceDate: '2026-12-04' },
      client: { name: 'Ram' },
      items: [{ productId: 'prod_maggi', name: 'Maggi 70g', qty: 5, rate: 14, total: 70 }],
      totals: { subtotal: 70, taxTotal: 0, grandTotal: 70 },
    }),
  });
  assert.equal(est.status, 200);
  const tbAfterEst = await api(base, '/api/books/trial-balance');
  assert.equal(tbAfterEst.body.totalDebit, tbBeforeEst.body.totalDebit);

  const conv1 = await api(base, '/api/bills', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({
      id: 'bill_from_est_1',
      convertedFromEstimateId: 'est_1',
      invoiceType: 'bill-of-supply',
      details: { invoiceNumber: 'BOS-2', invoiceDate: '2026-12-04' },
      client: { name: 'Ram' },
      items: [{ productId: 'prod_maggi', name: 'Maggi 70g', qty: 1, rate: 14, total: 14 }],
      totals: { subtotal: 14, taxTotal: 0, grandTotal: 14 },
    }),
  });
  assert.equal(conv1.status, 200);
  const conv2 = await api(base, '/api/bills', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({
      id: 'bill_from_est_2',
      convertedFromEstimateId: 'est_1',
      invoiceType: 'bill-of-supply',
      details: { invoiceNumber: 'BOS-3', invoiceDate: '2026-12-04' },
      client: { name: 'Ram' },
      items: [{ productId: 'prod_maggi', name: 'Maggi 70g', qty: 1, rate: 14, total: 14 }],
      totals: { subtotal: 14, taxTotal: 0, grandTotal: 14 },
    }),
  });
  assert.equal(conv2.status, 409);
  assert.equal(conv2.body.code, 'already-converted');

  // F12, F13, F15: Final Trial Balance + Verify Books
  const tbFinal = await api(base, '/api/books/trial-balance');
  assert.equal(tbFinal.body.isBalanced, true);
  const verify = await api(base, '/api/books/verify');
  assert.equal(verify.body.ok, true);

  console.log('f5-to-f15-parity-test: PASS');
} finally {
  proc.kill();
  setTimeout(() => {
    try { fs.rmSync(home, { recursive: true, force: true }); } catch { /* ignore */ }
    try { fs.rmSync(ks, { recursive: true, force: true }); } catch { /* ignore */ }
  }, 400);
}
