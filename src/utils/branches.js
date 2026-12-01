// Multi-Branch, Consolidated Stock & Approval-Gated Stock Transfers
// (Client Q2, Q3, Q4-Stock: 3 branches, same GSTIN, consolidated stock view, owner/manager approval)

export const DEFAULT_BRANCHES = [
  { id: 'br_1', code: 'BR1', name: 'Main Branch (Akole)', seriesPrefix: 'BR1', isHeadOffice: true },
  { id: 'br_2', code: 'BR2', name: 'Branch 2 (Sangamner)', seriesPrefix: 'BR2', isHeadOffice: false },
  { id: 'br_3', code: 'BR3', name: 'Branch 3', seriesPrefix: 'BR3', isHeadOffice: false },
];

export const TRANSFER_STATUSES = ['requested', 'approved', 'received', 'rejected'];

export function validateBranch(b) {
  if (!b || typeof b !== 'object') return 'Invalid branch';
  if (!String(b.name || '').trim()) return 'Branch name is required';
  if (!String(b.code || '').trim()) return 'Branch code is required';
  return '';
}

export function validateStockTransfer(t) {
  if (!t || typeof t !== 'object') return 'Invalid transfer';
  if (!String(t.fromBranchId || '').trim() || !String(t.toBranchId || '').trim()) {
    return 'Select both source and destination branches';
  }
  if (t.fromBranchId === t.toBranchId) {
    return 'Source and destination branches must be different';
  }
  if (!Array.isArray(t.items) || t.items.length === 0) {
    return 'Add at least one item to transfer';
  }
  for (const it of t.items) {
    if (!String(it.name || '').trim()) return 'Every transfer line needs an item name';
    if (!(Number(it.qty) > 0)) return 'Transfer quantity must be greater than 0';
  }
  return '';
}

export function transitionTransfer(transfer, nextStatus, actorName = '', reason = '') {
  if (!TRANSFER_STATUSES.includes(nextStatus)) {
    throw new Error(`Invalid status: ${nextStatus}`);
  }
  const cur = transfer?.status || 'requested';
  if (cur === 'received' || cur === 'rejected') {
    throw new Error(`Cannot change transfer already in "${cur}" state`);
  }
  if (nextStatus === 'received' && cur !== 'approved') {
    throw new Error('Transfer must be approved by owner/manager before receiving');
  }
  return {
    ...transfer,
    status: nextStatus,
    ...(nextStatus === 'approved' ? { approvedBy: actorName, approvedAt: new Date().toISOString() } : {}),
    ...(nextStatus === 'rejected' ? { rejectedBy: actorName, rejectedReason: reason, rejectedAt: new Date().toISOString() } : {}),
    ...(nextStatus === 'received' ? { receivedBy: actorName, receivedAt: new Date().toISOString() } : {}),
  };
}

/**
 * Compute per-branch stock for a product using product.branchStock (or default br_1)
 * plus completed ('received') stock transfers.
 */
export function getBranchStockMap(product, branches = DEFAULT_BRANCHES, transfers = []) {
  const map = {};
  for (const br of branches) map[br.id] = 0;

  if (product?.branchStock && typeof product.branchStock === 'object') {
    for (const [brId, qty] of Object.entries(product.branchStock)) {
      map[brId] = (map[brId] || 0) + (Number(qty) || 0);
    }
  } else {
    const firstId = branches[0]?.id || 'br_1';
    map[firstId] = Number(product?.stock ?? product?.openingStock ?? 0) || 0;
  }

  for (const tr of transfers) {
    if (tr?.status !== 'received') continue;
    for (const line of tr.items || []) {
      const matches = (line.productId && product?.id && line.productId === product.id)
        || (String(line.name || '').toLowerCase() === String(product?.name || '').toLowerCase());
      if (!matches) continue;
      const q = Number(line.qty) || 0;
      if (tr.fromBranchId in map) map[tr.fromBranchId] -= q;
      if (tr.toBranchId in map) map[tr.toBranchId] += q;
    }
  }
  return map;
}
