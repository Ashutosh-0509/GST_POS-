// Task 6 — Offline-First Sync Engine (BUILD_SPEC Section 4.4)
// UUIDv7 generator, Hybrid Logical Clock (HLC), change_log outbox, per-branch scope, idempotent batches.

import crypto from 'crypto';

/**
 * Generate a time-ordered UUIDv7 string (RFC 9562).
 */
export function uuidv7(nowMs = Date.now()) {
  const bytes = crypto.randomBytes(16);
  const ms = BigInt(nowMs);
  bytes[0] = Number((ms >> 40n) & 0xffn);
  bytes[1] = Number((ms >> 32n) & 0xffn);
  bytes[2] = Number((ms >> 24n) & 0xffn);
  bytes[3] = Number((ms >> 16n) & 0xffn);
  bytes[4] = Number((ms >> 8n) & 0xffn);
  bytes[5] = Number(ms & 0xffn);
  bytes[6] = (bytes[6] & 0x0f) | 0x70; // version 7
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 10
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function makeHlc(physicalMs = Date.now(), logical = 0, nodeId = 'local') {
  return `${String(physicalMs).padStart(13, '0')}-${String(logical).padStart(4, '0')}-${String(nodeId).slice(0, 8)}`;
}

export function enqueueChange(db, { tableName, rowId, op, payload, deviceId, branchId = '', hlc }) {
  const id = uuidv7();
  const stamp = hlc || makeHlc(Date.now(), 0, deviceId || 'local');
  db.prepare(`
    INSERT INTO change_log (id, table_name, row_id, op, payload, hlc, device_id, branch_id, synced_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)
  `).run(id, tableName, rowId, op, JSON.stringify(payload || {}), stamp, deviceId || 'local', branchId || '');
  return id;
}

export function getPendingChanges(db, limit = 500) {
  return db.prepare('SELECT * FROM change_log WHERE synced_at IS NULL ORDER BY seq ASC LIMIT ?').all(limit);
}

/**
 * Scope filter per BUILD_SPEC 4.4:
 * - owner / admin / ca: all branches
 * - manager / cashier: own branch transactions + all master data
 */
export function isVisibleToBranchScope(changeRow, { role = 'cashier', branchId = '' } = {}) {
  if (role === 'owner' || role === 'admin' || role === 'ca' || !branchId || branchId === 'all') return true;
  const masterTables = new Set(['products', 'clients', 'branches', 'staff', 'gift-cards', 'templates']);
  if (masterTables.has(changeRow.table_name)) return true;
  return !changeRow.branch_id || changeRow.branch_id === branchId;
}

/**
 * Idempotent batch push processor: tracks processed batch idempotency keys in sync_state.
 */
export function applySyncBatch(db, { batchId, deviceId, changes = [] }) {
  if (!batchId) throw new Error('batchId is required');
  const seenKey = `batch_seen:${batchId}`;
  const existing = db.prepare('SELECT value FROM sync_state WHERE key = ?').get(seenKey);
  if (existing) {
    return { duplicate: true, applied: 0, batchId };
  }

  let applied = 0;
  const tx = db.transaction(() => {
    const now = new Date().toISOString();
    for (const c of changes) {
      if (!c || !c.table_name || !c.row_id) continue;
      const payload = typeof c.payload === 'string' ? c.payload : JSON.stringify(c.payload || {});
      if (c.op === 'delete') {
        db.prepare('UPDATE records SET deleted_at = ?, updated_at = ? WHERE collection = ? AND id = ?')
          .run(now, now, c.table_name, c.row_id);
      } else {
        db.prepare(`
          INSERT INTO records (collection, id, branch_id, hlc, deleted_at, payload, created_at, updated_at)
          VALUES (?, ?, ?, ?, NULL, ?, ?, ?)
          ON CONFLICT(collection, id) DO UPDATE SET
            hlc = CASE WHEN excluded.hlc >= records.hlc THEN excluded.hlc ELSE records.hlc END,
            payload = CASE WHEN excluded.hlc >= records.hlc THEN excluded.payload ELSE records.payload END,
            deleted_at = NULL,
            updated_at = excluded.updated_at
        `).run(c.table_name, c.row_id, c.branch_id || '', c.hlc || '', payload, now, now);
      }
      applied += 1;
    }
    db.prepare('INSERT OR REPLACE INTO sync_state (key, value) VALUES (?, ?)').run(seenKey, JSON.stringify({ deviceId, at: now, applied }));
  });
  tx();
  return { duplicate: false, applied, batchId };
}

export function markChangesSynced(db, ids = []) {
  if (!ids.length) return 0;
  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    const stmt = db.prepare('UPDATE change_log SET synced_at = ? WHERE id = ?');
    for (const id of ids) stmt.run(now, id);
  });
  tx();
  return ids.length;
}
