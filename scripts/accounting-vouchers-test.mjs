import assert from 'node:assert/strict';
import {
  STANDARD_ACCOUNT_GROUPS,
  toPaise,
  fromPaise,
  validateVoucher,
  cleanVoucher,
  findDuplicateParties,
} from '../src/utils/accountingVouchers.js';

assert.equal(STANDARD_ACCOUNT_GROUPS.length, 26);

// Integer paise precision (no float drift: 0.1 + 0.2 === 0.3)
assert.equal(toPaise(0.1) + toPaise(0.2), 30);
assert.equal(fromPaise(30), 0.3);

// Contra validation
assert.equal(validateVoucher({ type: 'contra', date: '2026-11-24', fromAccount: 'Cash', toAccount: 'Cash', amount: 500 }), 'From and To accounts must be different');
assert.equal(validateVoucher({ type: 'contra', date: '2026-11-24', fromAccount: 'Cash', toAccount: 'HDFC Bank', amount: 5000 }), '');

const cleanedContra = cleanVoucher({ type: 'contra', date: '2026-11-24', fromAccount: 'Cash', toAccount: 'HDFC Bank', amount: 5000 });
assert.equal(cleanedContra.totalPaise, 500000);
assert.equal(cleanedContra.ledgerEntries.length, 2);
assert.equal(cleanedContra.ledgerEntries[0].debitPaise, 500000);
assert.equal(cleanedContra.ledgerEntries[1].creditPaise, 500000);

// Journal validation
assert.equal(validateVoucher({
  type: 'journal',
  date: '2026-11-24',
  lines: [
    { accountName: 'Rent A/C', debit: 1000, credit: 0 },
    { accountName: 'Cash', debit: 0, credit: 900 },
  ],
}), 'Total Debit must equal Total Credit');

assert.equal(validateVoucher({
  type: 'journal',
  date: '2026-11-24',
  lines: [
    { accountName: 'Rent A/C', debit: 1000.1, credit: 0 },
    { accountName: 'Electricity', debit: 500.2, credit: 0 },
    { accountName: 'HDFC Bank', debit: 0, credit: 1500.3 },
  ],
}), '');

// Income & Payment validation
assert.equal(validateVoucher({ type: 'income', date: '2026-11-24', accountName: 'Commission Received', depositTo: 'HDFC Bank', amount: 2500 }), '');
assert.equal(validateVoucher({ type: 'payment', date: '2026-11-24', partyName: 'JE Sangamner', paidFrom: 'Cash', amount: 15000 }), '');

// Duplicate party finder (AC-13)
const dupes = findDuplicateParties([
  { id: '1', name: 'Food and Snacks' },
  { id: '2', name: 'FOOD & SNAKS' },
  { id: '3', name: 'Reliance Retail' },
]);
assert.equal(dupes.length, 1);
assert.equal(dupes[0].length, 2);

console.log('accounting-vouchers-test: PASS');
