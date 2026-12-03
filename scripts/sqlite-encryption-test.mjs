import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  openEncryptedDb,
  isPlainSqliteHeader,
  upsertRecord,
  listRecords,
  postLedgerEntries,
  getTrialBalance,
} from '../src/db/sqliteStore.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fgsb-sqlite-test-'));
const dbPath = path.join(tmpDir, 'books.db');
const key = 'test-strong-encryption-key-2026';

const db = openEncryptedDb(dbPath, key);
upsertRecord(db, 'bills', 'b1', { id: 'b1', total: 1000 });
assert.equal(listRecords(db, 'bills').length, 1);

postLedgerEntries(db, 'b1', 'sale', '2026-12-01', [
  { accountName: 'Cash', debitPaise: 100000, creditPaise: 0 },
  { accountName: 'Sales A/C', debitPaise: 0, creditPaise: 100000 },
]);
const tb = getTrialBalance(db);
assert.equal(tb.isBalanced, true);
assert.equal(tb.totalDebit, 1000);
assert.equal(tb.totalCredit, 1000);
db.close();

// Verify raw file on disk is encrypted (NOT plain SQLite header)
assert.equal(isPlainSqliteHeader(dbPath), false);

// Verify opening with wrong key fails
let bad = null;
assert.throws(() => {
  bad = openEncryptedDb(dbPath, 'wrong-key');
  bad.prepare('SELECT count(*) FROM records').get();
});
try { bad?.close(); } catch { /* ignore */ }

try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
console.log('sqlite-encryption-test: PASS');
