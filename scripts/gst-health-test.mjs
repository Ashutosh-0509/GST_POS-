import assert from 'node:assert/strict';
import { runGstHealthCheck, computeCmp08Summary } from '../src/utils/gstHealthCheck.js';

const issues = runGstHealthCheck([
  { invoiceType: 'tax-invoice', details: { invoiceNumber: 'INV-1', invoiceDate: '2026-11-10' }, client: { gstin: 'BADGSTIN' }, items: [{ name: 'Jeans', gstRate: 5, hsn: '' }] },
  { invoiceType: 'tax-invoice', details: { invoiceNumber: 'INV-1', invoiceDate: '2026-11-11' }, client: { gstin: '27ABCDE1234F1Z5' }, items: [{ name: 'Shirt', gstRate: 5, hsn: '6205' }] },
  { invoiceType: 'tax-invoice', details: { invoiceNumber: 'INV-2', invoiceDate: '2026-11-12' }, client: { gstin: '29ABCDE1234F1Z5' }, items: [{ name: 'Shirt', gstRate: 5, hsn: '6205' }], totals: { cgst: 25, igst: 0 } },
], { gstin: '27AAAAA0000A1Z5' });

assert.ok(issues.some(i => i.code === 'duplicate-number'));
assert.ok(issues.some(i => i.code === 'invalid-gstin'));
assert.ok(issues.some(i => i.code === 'missing-hsn'));
assert.ok(issues.some(i => i.code === 'pos-mismatch'));

const cmp = computeCmp08Summary([
  { invoiceType: 'bill-of-supply', details: { invoiceDate: '2026-11-10' }, totals: { grandTotal: 100000 } },
  { invoiceType: 'quotation', details: { invoiceDate: '2026-11-10' }, totals: { grandTotal: 50000 } },
], 1);
assert.equal(cmp.billCount, 1);
assert.equal(cmp.turnover, 100000);
assert.equal(cmp.totalTax, 1000);
assert.equal(cmp.cgst, 500);
assert.equal(cmp.sgst, 500);

console.log('gst-health-test: PASS');
