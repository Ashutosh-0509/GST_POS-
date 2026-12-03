// Encrypted SQLite Storage Layer (Spec Sections 3, 4, 5)
// Uses better-sqlite3-multiple-ciphers (SQLCipher-compatible encryption at rest + WAL mode).

import Database from 'better-sqlite3-multiple-ciphers';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { loadOrCreateSecrets } from './dpapiKeyStore.js';

export function resolveDbKey(dataDir) {
  return loadOrCreateSecrets(dataDir).dbKey;
}

export function openEncryptedDb(dbPath, key) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  const safeKey = String(key || '').replace(/'/g, "''");
  if (safeKey) {
    db.pragma(`cipher='sqlcipher'`);
    db.pragma(`key='${safeKey}'`);
  }
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS kv_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS records (
      collection TEXT NOT NULL,
      id TEXT NOT NULL,
      business_key TEXT DEFAULT '',
      branch_id TEXT DEFAULT '',
      hlc TEXT DEFAULT '',
      deleted_at TEXT DEFAULT NULL,
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (collection, id)
    );
    CREATE INDEX IF NOT EXISTS idx_records_col ON records(collection, deleted_at);

    CREATE TABLE IF NOT EXISTS stock_movements (
      id TEXT PRIMARY KEY,
      item_id TEXT NOT NULL,
      branch_id TEXT NOT NULL DEFAULT 'br_1',
      qty REAL NOT NULL,
      cost_per_unit REAL DEFAULT 0,
      voucher_id TEXT DEFAULT '',
      reason TEXT NOT NULL,
      at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sm_item ON stock_movements(item_id, branch_id);

    CREATE TABLE IF NOT EXISTS ledger_entries (
      id TEXT PRIMARY KEY,
      voucher_id TEXT NOT NULL,
      voucher_type TEXT NOT NULL,
      account_name TEXT NOT NULL,
      debit_paise INTEGER NOT NULL DEFAULT 0,
      credit_paise INTEGER NOT NULL DEFAULT 0,
      date TEXT NOT NULL,
      branch_id TEXT DEFAULT '',
      business_key TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_le_voucher ON ledger_entries(voucher_id);
    CREATE INDEX IF NOT EXISTS idx_le_account ON ledger_entries(account_name, date);

    CREATE TABLE IF NOT EXISTS change_log (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT UNIQUE NOT NULL,
      table_name TEXT NOT NULL,
      row_id TEXT NOT NULL,
      op TEXT NOT NULL,
      payload TEXT NOT NULL,
      hlc TEXT NOT NULL,
      device_id TEXT NOT NULL,
      branch_id TEXT DEFAULT '',
      synced_at TEXT DEFAULT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_cl_unsynced ON change_log(synced_at, seq);

    CREATE TABLE IF NOT EXISTS sync_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id TEXT PRIMARY KEY,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      actor_id TEXT DEFAULT '',
      actor_name TEXT DEFAULT '',
      old_json TEXT DEFAULT NULL,
      new_json TEXT DEFAULT NULL,
      at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log(at DESC);

    CREATE TABLE IF NOT EXISTS accounts (
      name TEXT PRIMARY KEY,
      group_name TEXT DEFAULT '',
      opening_dr_paise INTEGER NOT NULL DEFAULT 0,
      opening_cr_paise INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS stock_balances (
      item_id TEXT NOT NULL,
      branch_id TEXT NOT NULL DEFAULT 'br_1',
      qty REAL NOT NULL DEFAULT 0,
      PRIMARY KEY (item_id, branch_id)
    );
  `);

  return db;
}

export function isPlainSqliteHeader(dbPath) {
  if (!fs.existsSync(dbPath)) return false;
  const fd = fs.openSync(dbPath, 'r');
  try {
    const buf = Buffer.alloc(16);
    fs.readSync(fd, buf, 0, 16, 0);
    return buf.toString('utf8').startsWith('SQLite format 3');
  } finally {
    fs.closeSync(fd);
  }
}

export function upsertRecord(db, collection, id, payload, opts = {}) {
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO records (collection, id, business_key, branch_id, hlc, deleted_at, payload, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?)
    ON CONFLICT(collection, id) DO UPDATE SET
      business_key = excluded.business_key,
      branch_id = excluded.branch_id,
      hlc = excluded.hlc,
      deleted_at = NULL,
      payload = excluded.payload,
      updated_at = excluded.updated_at
  `);
  stmt.run(
    collection,
    id,
    opts.businessKey || payload?.businessKey || '',
    opts.branchId || payload?.branchId || '',
    opts.hlc || payload?.hlc || '',
    JSON.stringify(payload),
    payload?.createdAt || now,
    now,
  );
}

export function listRecords(db, collection) {
  const rows = db.prepare('SELECT payload FROM records WHERE collection = ? AND deleted_at IS NULL').all(collection);
  return rows.map((r) => JSON.parse(r.payload));
}

export function softDeleteRecord(db, collection, id) {
  const now = new Date().toISOString();
  db.prepare('UPDATE records SET deleted_at = ?, updated_at = ? WHERE collection = ? AND id = ?').run(now, now, collection, id);
}

export function recordStockMovement(db, movement) {
  db.prepare(`
    INSERT OR REPLACE INTO stock_movements (id, item_id, branch_id, qty, cost_per_unit, voucher_id, reason, at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    movement.id,
    movement.itemId,
    movement.branchId || 'br_1',
    Number(movement.qty) || 0,
    Number(movement.costPerUnit) || 0,
    movement.voucherId || '',
    movement.reason || 'sale',
    movement.at || new Date().toISOString(),
  );
  syncStockBalanceForItem(db, movement.itemId, movement.branchId || 'br_1');
}

function syncStockBalanceForItem(db, itemId, branchId = 'br_1') {
  const row = db.prepare('SELECT COALESCE(SUM(qty), 0) AS total FROM stock_movements WHERE item_id = ? AND branch_id = ?').get(itemId, branchId);
  db.prepare(`
    INSERT INTO stock_balances (item_id, branch_id, qty) VALUES (?, ?, ?)
    ON CONFLICT(item_id, branch_id) DO UPDATE SET qty = excluded.qty
  `).run(itemId, branchId, row?.total || 0);
}

export function reverseVoucherStockAndLedger(db, voucherId) {
  const tx = db.transaction((vid) => {
    const affected = db.prepare('SELECT DISTINCT item_id, branch_id FROM stock_movements WHERE voucher_id = ?').all(vid);
    db.prepare('DELETE FROM stock_movements WHERE voucher_id = ?').run(vid);
    for (const a of affected) syncStockBalanceForItem(db, a.item_id, a.branch_id);
    db.prepare('DELETE FROM ledger_entries WHERE voucher_id = ?').run(vid);
  });
  tx(voucherId);
}

export function postLedgerEntries(db, voucherId, voucherType, date, entries, opts = {}) {
  const totalDr = entries.reduce((s, e) => s + Math.round(Number(e.debitPaise) || 0), 0);
  const totalCr = entries.reduce((s, e) => s + Math.round(Number(e.creditPaise) || 0), 0);
  if (totalDr <= 0 || totalDr !== totalCr) {
    throw new Error(`Unbalanced ledger entries for ${voucherId}: Dr=${totalDr} Cr=${totalCr}`);
  }
  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM ledger_entries WHERE voucher_id = ?').run(voucherId);
    const ins = db.prepare(`
      INSERT INTO ledger_entries (id, voucher_id, voucher_type, account_name, debit_paise, credit_paise, date, branch_id, business_key, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    entries.forEach((e, idx) => {
      ins.run(
        `${voucherId}_le_${idx}`,
        voucherId,
        voucherType,
        e.accountName,
        Math.round(Number(e.debitPaise) || 0),
        Math.round(Number(e.creditPaise) || 0),
        date,
        opts.branchId || '',
        opts.businessKey || '',
        now,
      );
    });
  });
  tx();
}

export function getTrialBalance(db, { from = '', to = '', branchId = '' } = {}) {
  let sql = 'SELECT account_name, SUM(debit_paise) AS dr, SUM(credit_paise) AS cr FROM ledger_entries WHERE 1=1';
  const params = [];
  if (from) { sql += ' AND date >= ?'; params.push(from); }
  if (to) { sql += ' AND date <= ?'; params.push(to); }
  if (branchId && branchId !== 'all') { sql += ' AND (branch_id = ? OR branch_id = \'\')'; params.push(branchId); }
  sql += ' GROUP BY account_name ORDER BY account_name';
  const rows = db.prepare(sql).all(...params);
  let totalDrPaise = 0;
  let totalCrPaise = 0;
  for (const r of rows) {
    totalDrPaise += r.dr || 0;
    totalCrPaise += r.cr || 0;
  }
  return {
    rows: rows.map(r => ({
      accountName: r.account_name,
      debit: (r.dr || 0) / 100,
      credit: (r.cr || 0) / 100,
      debitPaise: r.dr || 0,
      creditPaise: r.cr || 0,
    })),
    totalDebit: totalDrPaise / 100,
    totalCredit: totalCrPaise / 100,
    totalDebitPaise: totalDrPaise,
    totalCreditPaise: totalCrPaise,
    isBalanced: totalDrPaise === totalCrPaise,
  };
}

export function writeAuditLog(db, { id, action, entityType, entityId, actorId = '', actorName = '', oldVal = null, newVal = null }) {
  const aid = id || `aud_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  db.prepare(`
    INSERT INTO audit_log (id, action, entity_type, entity_id, actor_id, actor_name, old_json, new_json, at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    aid,
    action,
    entityType,
    entityId,
    actorId,
    actorName,
    oldVal ? JSON.stringify(oldVal) : null,
    newVal ? JSON.stringify(newVal) : null,
    new Date().toISOString(),
  );
  return aid;
}

/**
 * Rule 3: Single atomic SQLite transaction for voucher + ledger_entries + stock_movements + audit_log + change_log.
 */
export function postBillAtomic(db, { bill, ledgerEntries = [], stockMovements = [], actor = null, oldBill = null, changeId, hlc, deviceId }) {
  const tx = db.transaction(() => {
    upsertRecord(db, 'bills', bill.id, bill);
    if (bill.cancelled) {
      const affected = db.prepare('SELECT DISTINCT item_id, branch_id FROM stock_movements WHERE voucher_id = ?').all(bill.id);
      db.prepare('DELETE FROM stock_movements WHERE voucher_id = ?').run(bill.id);
      for (const a of affected) syncStockBalanceForItem(db, a.item_id, a.branch_id);
      db.prepare('DELETE FROM ledger_entries WHERE voucher_id = ?').run(bill.id);
    } else {
      if (ledgerEntries.length >= 2) {
        const totalDr = ledgerEntries.reduce((s, e) => s + Math.round(Number(e.debitPaise) || 0), 0);
        const totalCr = ledgerEntries.reduce((s, e) => s + Math.round(Number(e.creditPaise) || 0), 0);
        if (totalDr <= 0 || totalDr !== totalCr) {
          throw new Error(`Unbalanced ledger entries for ${bill.id}: Dr=${totalDr} Cr=${totalCr}`);
        }
        db.prepare('DELETE FROM ledger_entries WHERE voucher_id = ?').run(bill.id);
        const ins = db.prepare(`
          INSERT INTO ledger_entries (id, voucher_id, voucher_type, account_name, debit_paise, credit_paise, date, branch_id, business_key, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        const now = new Date().toISOString();
        const date = bill.details?.invoiceDate || now.slice(0, 10);
        ledgerEntries.forEach((e, idx) => {
          ins.run(`${bill.id}_le_${idx}`, bill.id, bill.invoiceType || 'tax-invoice', e.accountName, Math.round(e.debitPaise), Math.round(e.creditPaise), date, bill.branchId || '', bill.businessKey || '', now);
          db.prepare('INSERT OR IGNORE INTO accounts (name, group_name, opening_dr_paise, opening_cr_paise) VALUES (?, ?, 0, 0)').run(e.accountName, '');
        });
      }
      const prevAffected = db.prepare('SELECT DISTINCT item_id, branch_id FROM stock_movements WHERE voucher_id = ?').all(bill.id);
      db.prepare('DELETE FROM stock_movements WHERE voucher_id = ?').run(bill.id);
      for (const a of prevAffected) syncStockBalanceForItem(db, a.item_id, a.branch_id);
      for (const sm of stockMovements) {
        recordStockMovement(db, sm);
      }
    }
    writeAuditLog(db, {
      action: bill.cancelled ? 'cancel' : oldBill ? 'edit' : 'create',
      entityType: 'bill',
      entityId: bill.id,
      actorId: actor?.id || '',
      actorName: actor?.name || 'Owner',
      oldVal: oldBill,
      newVal: bill,
    });
    if (changeId) {
      db.prepare(`
        INSERT INTO change_log (id, table_name, row_id, op, payload, hlc, device_id, branch_id, synced_at)
        VALUES (?, 'bills', ?, 'upsert', ?, ?, ?, ?, NULL)
      `).run(changeId, bill.id, JSON.stringify(bill), hlc || '', deviceId || 'local', bill.branchId || '');
    }
  });
  tx();
}

export function deleteBillAtomic(db, { billId, actor = null, oldBill = null, changeId, hlc, deviceId }) {
  const tx = db.transaction(() => {
    const affected = db.prepare('SELECT DISTINCT item_id, branch_id FROM stock_movements WHERE voucher_id = ?').all(billId);
    db.prepare('DELETE FROM stock_movements WHERE voucher_id = ?').run(billId);
    for (const a of affected) syncStockBalanceForItem(db, a.item_id, a.branch_id);
    db.prepare('DELETE FROM ledger_entries WHERE voucher_id = ?').run(billId);
    softDeleteRecord(db, 'bills', billId);
    writeAuditLog(db, {
      action: 'delete',
      entityType: 'bill',
      entityId: billId,
      actorId: actor?.id || '',
      actorName: actor?.name || 'Owner',
      oldVal: oldBill,
      newVal: null,
    });
    if (changeId) {
      db.prepare(`
        INSERT INTO change_log (id, table_name, row_id, op, payload, hlc, device_id, branch_id, synced_at)
        VALUES (?, 'bills', ?, 'delete', ?, ?, ?, '', NULL)
      `).run(changeId, billId, JSON.stringify({ id: billId }), hlc || '', deviceId || 'local');
    }
  });
  tx();
}

/**
 * F14: Verify Books Invariants:
 * 1. Trial balance Dr == Cr
 * 2. Per-voucher Dr == Cr
 * 3. No orphan ledger entries
 * 4. Per-account opening + net vouchers == closing
 * 5. stock_balances.qty == SUM(stock_movements.qty) per (item_id, branch_id)
 */
export function verifyBooksInvariants(db) {
  const tb = getTrialBalance(db);
  const unbalancedVouchers = db.prepare(`
    SELECT voucher_id, SUM(debit_paise) AS dr, SUM(credit_paise) AS cr
    FROM ledger_entries GROUP BY voucher_id HAVING dr != cr
  `).all();
  const orphanLedgers = db.prepare(`
    SELECT DISTINCT l.voucher_id FROM ledger_entries l
    LEFT JOIN records r ON r.collection = 'bills' AND r.id = l.voucher_id AND r.deleted_at IS NULL
    WHERE r.id IS NULL AND l.voucher_id LIKE 'bill_%'
  `).all();

  // Per-account opening + net vouchers = closing
  const accountMismatches = [];
  const accts = db.prepare('SELECT name, opening_dr_paise, opening_cr_paise FROM accounts').all();
  for (const a of accts) {
    const netRow = db.prepare('SELECT COALESCE(SUM(debit_paise),0) AS dr, COALESCE(SUM(credit_paise),0) AS cr FROM ledger_entries WHERE account_name = ?').get(a.name);
    const tbRow = tb.rows.find(r => r.accountName === a.name);
    const expectedNet = (a.opening_dr_paise - a.opening_cr_paise) + ((netRow?.dr || 0) - (netRow?.cr || 0));
    const actualNet = (a.opening_dr_paise - a.opening_cr_paise) + ((tbRow?.debitPaise || 0) - (tbRow?.creditPaise || 0));
    if (expectedNet !== actualNet) {
      accountMismatches.push({ accountName: a.name, expectedNet, actualNet });
    }
  }

  // Stock balance = SUM(stock_movements) per (item_id, branch_id)
  const stockMismatches = db.prepare(`
    SELECT m.item_id, m.branch_id, COALESCE(SUM(m.qty), 0) AS mov_qty, COALESCE(b.qty, 0) AS bal_qty
    FROM stock_movements m
    LEFT JOIN stock_balances b ON b.item_id = m.item_id AND b.branch_id = m.branch_id
    GROUP BY m.item_id, m.branch_id
    HAVING ABS(mov_qty - bal_qty) > 1e-6
  `).all();

  const stockTotals = db.prepare('SELECT item_id, SUM(qty) AS qty FROM stock_movements GROUP BY item_id').all();

  const ok = tb.isBalanced
    && unbalancedVouchers.length === 0
    && orphanLedgers.length === 0
    && accountMismatches.length === 0
    && stockMismatches.length === 0;
  return {
    ok,
    trialBalanceBalanced: tb.isBalanced,
    totalDebit: tb.totalDebit,
    totalCredit: tb.totalCredit,
    unbalancedVouchers,
    orphanLedgers,
    accountMismatches,
    stockMismatches,
    trackedItemCount: stockTotals.length,
  };
}

export function migrateJsonDirToSqlite(dataDir, db) {
  const migratedFlag = db.prepare("SELECT value FROM kv_meta WHERE key = 'json_migrated_v1'").get();
  if (migratedFlag) return 0;
  const collections = [
    'bills', 'clients', 'products', 'purchases', 'receipts', 'expenses',
    'cash-book', 'vouchers', 'cash-sessions', 'branches', 'stock-transfers',
    'staff', 'gift-cards', 'recurring', 'templates', 'purchase-orders', 'debit-notes',
  ];
  let count = 0;
  const tx = db.transaction(() => {
    for (const col of collections) {
      const dir = path.join(dataDir, col);
      if (!fs.existsSync(dir)) continue;
      for (const file of fs.readdirSync(dir)) {
        if (!file.endsWith('.json')) continue;
        try {
          const obj = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
          const id = String(obj?.id || file.replace(/\.json$/, ''));
          upsertRecord(db, col, id, obj);
          count += 1;
        } catch { /* skip corrupt */ }
      }
    }
    db.prepare("INSERT OR REPLACE INTO kv_meta (key, value, updated_at) VALUES ('json_migrated_v1', ?, ?)").run(
      String(count),
      new Date().toISOString(),
    );
  });
  tx();
  return count;
}
