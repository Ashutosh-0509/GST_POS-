// F14 Property-Based Integrity Test:
// - 1,000 random ops across 5 different seeds (5,000 total ops)
// - Half-up rounding in paise & Round Off ledger posting
// - Edits log both old_json and new_json in audit_log
// - Extended verifyBooksInvariants(db): Trial balance, per-voucher balance, no orphans,
//   per-account opening+net=closing, stock_balances == SUM(stock_movements)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  openEncryptedDb,
  postBillAtomic,
  deleteBillAtomic,
  verifyBooksInvariants,
} from '../src/db/sqliteStore.js';
import { roundHalfUpPaise, buildBillLedgerEntries } from '../src/utils/coreBooks.js';

// 1. Half-up rounding checks
assert.equal(roundHalfUpPaise(100.5), 101);
assert.equal(roundHalfUpPaise(100.49), 100);
assert.equal(roundHalfUpPaise(-100.5), -101);

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEEDS = [101, 202, 303, 404, 505];
const ITEMS = ['p_maggi', 'p_atta', 'p_jeans'];
const BRANCHES = ['br_1', 'br_2', 'br_3'];

for (const seed of SEEDS) {
  const rng = mulberry32(seed);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `fgsb-f14-${seed}-`));
  const db = openEncryptedDb(path.join(tmpDir, 'books.db'), `key-${seed}`);
  const liveBills = new Map();
  let editChecked = false;

  for (let i = 0; i < 1000; i += 1) {
    const roll = rng();
    const item = ITEMS[Math.floor(rng() * ITEMS.length)];
    const branchId = BRANCHES[Math.floor(rng() * BRANCHES.length)];
    const qty = 1 + Math.floor(rng() * 5);
    const rate = 100 + Math.floor(rng() * 400);
    const grand = qty * rate;
    const roundOff = ((i % 3) - 1) * 0.25;

    if (roll < 0.20 && liveBills.size > 0) {
      // Edit an existing active bill and verify old_json + new_json are audited
      const keys = [...liveBills.values()].filter(b => !b.cancelled).map(b => b.id);
      if (keys.length === 0) continue;
      const id = keys[Math.floor(rng() * keys.length)];
      const oldBill = liveBills.get(id);
      const nextBill = {
        ...oldBill,
        branchId,
        items: [{ productId: item, name: item, qty, rate }],
        totals: { subtotal: grand - 20, taxTotal: 20 - roundOff, roundOff, grandTotal: grand },
        paymentSplits: [{ mode: 'cash', amount: grand }],
      };
      postBillAtomic(db, {
        bill: nextBill,
        ledgerEntries: buildBillLedgerEntries(nextBill),
        stockMovements: [{ id: `${id}_sm_${item}`, itemId: item, branchId, qty: -qty, voucherId: id, reason: 'sale', at: '2026-12-01' }],
        actor: { id: 'st_1', name: 'Owner' },
        oldBill,
      });
      liveBills.set(id, nextBill);
      if (!editChecked) {
        const row = db.prepare("SELECT old_json, new_json FROM audit_log WHERE entity_id = ? AND action = 'edit' ORDER BY at DESC LIMIT 1").get(id);
        assert.ok(row?.old_json && row?.new_json, 'Edit audit entry must store old_json and new_json');
        editChecked = true;
      }
    } else if (roll < 0.35 && liveBills.size > 0) {
      // Delete an existing bill
      const keys = [...liveBills.keys()];
      const id = keys[Math.floor(rng() * keys.length)];
      const oldBill = liveBills.get(id);
      deleteBillAtomic(db, { billId: id, actor: { id: 'st_1', name: 'Owner' }, oldBill });
      liveBills.delete(id);
    } else if (roll < 0.42 && liveBills.size > 0) {
      // Cancel an existing bill
      const keys = [...liveBills.keys()];
      const id = keys[Math.floor(rng() * keys.length)];
      const oldBill = liveBills.get(id);
      const cancelledBill = { ...oldBill, cancelled: true };
      postBillAtomic(db, { bill: cancelledBill, ledgerEntries: [], stockMovements: [], actor: { id: 'st_1', name: 'Owner' }, oldBill });
      liveBills.set(id, cancelledBill);
    } else {
      // Create new sale or credit-note
      const id = `bill_${seed}_${i}`;
      const isCn = rng() < 0.15;
      const bill = {
        id,
        branchId,
        invoiceType: isCn ? 'credit-note' : 'tax-invoice',
        details: { invoiceNumber: `DOC-${seed}-${i}`, invoiceDate: '2026-12-01' },
        client: { name: rng() < 0.5 ? 'Ram' : 'Cash Sale' },
        items: [{ productId: item, name: item, qty, rate }],
        totals: { subtotal: grand - 20, taxTotal: 20 - roundOff, roundOff, grandTotal: grand },
        paymentSplits: [{ mode: rng() < 0.5 ? 'cash' : 'upi', amount: grand }],
      };
      postBillAtomic(db, {
        bill,
        ledgerEntries: buildBillLedgerEntries(bill),
        stockMovements: [{ id: `${id}_sm_${item}`, itemId: item, branchId, qty: isCn ? qty : -qty, voucherId: id, reason: isCn ? 'sales-return' : 'sale', at: '2026-12-01' }],
        actor: { id: 'st_1', name: 'Owner' },
      });
      liveBills.set(id, bill);
    }

    if (i % 100 === 99) {
      const inv = verifyBooksInvariants(db);
      assert.equal(inv.ok, true, `Seed ${seed} step ${i} invariant failed: ${JSON.stringify(inv)}`);
    }
  }

  const finalInv = verifyBooksInvariants(db);
  assert.equal(finalInv.ok, true, `Seed ${seed} final invariant failed: ${JSON.stringify(finalInv)}`);
  db.close();
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
}

console.log('f14-integrity-test (1000 ops x 5 seeds = 5000 ops): PASS');
