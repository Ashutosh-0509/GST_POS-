import assert from 'node:assert/strict';
import { DEFAULT_BRANCHES, validateStockTransfer, transitionTransfer, getBranchStockMap } from '../src/utils/branches.js';
import { canApproveTransfer, canCancelOrDeleteBill, checkDiscountAllowed, validateStaffMember } from '../src/utils/staffAuth.js';
import {
  DEFAULT_CUSTOMER_GROUPS, groupDiscountForClient, computeEarnedPoints,
  computeRedeemValue, redeemGiftCardBalance, getCustomerPurchaseHistory,
} from '../src/utils/loyaltyAndOffers.js';

// 1. Branches & approval-gated stock transfer
assert.equal(DEFAULT_BRANCHES.length, 3);
assert.equal(validateStockTransfer({ fromBranchId: 'br_1', toBranchId: 'br_1', items: [{ name: 'Jeans', qty: 2 }] }), 'Source and destination branches must be different');
const tr = { id: 'tr_1', fromBranchId: 'br_1', toBranchId: 'br_2', status: 'requested', items: [{ productId: 'p1', name: 'Jeans', qty: 5 }] };
assert.throws(() => transitionTransfer(tr, 'received', 'Cashier'), /approved/);
const approved = transitionTransfer(tr, 'approved', 'Owner');
const received = transitionTransfer(approved, 'received', 'Manager');
const stockMap = getBranchStockMap({ id: 'p1', name: 'Jeans', stock: 20 }, DEFAULT_BRANCHES, [received]);
assert.equal(stockMap.br_1, 15);
assert.equal(stockMap.br_2, 5);

// 2. Staff & PINs
assert.equal(validateStaffMember({ name: 'Kiran', role: 'cashier', pin: '1234' }), '');
assert.equal(canApproveTransfer({ role: 'owner' }), true);
assert.equal(canApproveTransfer({ role: 'cashier' }), false);
assert.equal(canCancelOrDeleteBill({ role: 'cashier' }), false);
assert.equal(checkDiscountAllowed({ role: 'cashier' }, 30), false);
assert.equal(checkDiscountAllowed({ role: 'cashier' }, 10), true);

// 3. Loyalty, Gift Cards, Groups & Purchase History
assert.equal(groupDiscountForClient({ customerGroupId: 'vip' }, DEFAULT_CUSTOMER_GROUPS), 10);
assert.equal(computeEarnedPoints(1580), 15);
assert.deepEqual(computeRedeemValue(50, 30, 500), { pointsUsed: 30, discountAmount: 30 });
const gc = redeemGiftCardBalance({ code: 'GC-100', balance: 500 }, 350);
assert.equal(gc.usedAmount, 350);
assert.equal(gc.remainingBalance, 150);
const hist = getCustomerPurchaseHistory(
  { name: 'Rohan', phone: '9876543210' },
  [{ details: { invoiceNumber: 'INV-1', invoiceDate: '2026-11-20' }, client: { name: 'Rohan', phone: '9876543210' }, items: [{ name: 'Jeans', qty: 2, total: 1400 }], totals: { grandTotal: 1400 } }],
);
assert.equal(hist.bills.length, 1);
assert.equal(hist.totalSpent, 1400);

console.log('branches-staff-loyalty-test: PASS');
