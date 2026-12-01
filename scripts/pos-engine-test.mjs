import assert from 'node:assert/strict';
import {
  parseScanInput,
  computePosCart,
  computeSplitPayment,
  computeDenominationsTotal,
  buildCashSessionSummary,
} from '../src/utils/posEngine.js';

assert.deepEqual(parseScanInput('3*JNS710'), { qty: 3, query: 'JNS710' });
assert.deepEqual(parseScanInput('100234'), { qty: 1, query: '100234' });

// Tax-inclusive cart math (e.g. MRP 660 with 5% GST)
const cart = computePosCart([{ name: 'Jeans', qty: 2, rate: 500, discountPct: 10, gstRate: 5 }], 0, true);
assert.equal(cart.grandTotal, 900);
assert.equal(cart.grandTotalPaise, 90000);
assert.ok(cart.taxTotal > 0);
assert.equal(Math.round((cart.subtotal + cart.taxTotal) * 100), 90000);

// Split payment
const pay = computeSplitPayment(90000, [{ mode: 'cash', amount: 500 }, { mode: 'upi', amount: 500 }]);
assert.equal(pay.paid, 1000);
assert.equal(pay.changeDue, 100);
assert.equal(pay.balanceDue, 0);
assert.equal(pay.isSettled, true);

// Denominations & Z-report
const denom = computeDenominationsTotal({ 500: 2, 100: 3, 50: 1 });
assert.equal(denom.total, 1350);

const summary = buildCashSessionSummary(
  { id: 'cs_1', openingFloat: 1000, status: 'closed', closingCounted: 2450 },
  [
    { cashSessionId: 'cs_1', paymentSplits: [{ mode: 'cash', amount: 1500 }, { mode: 'upi', amount: 500 }] },
  ],
);
assert.equal(summary.billCount, 1);
assert.equal(summary.expectedCash, 2500);
assert.equal(summary.variance, -50);

console.log('pos-engine-test: PASS');
