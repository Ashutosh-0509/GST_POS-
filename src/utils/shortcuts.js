// Keyboard Shortcut Registry (Spec Section 6.1, Book Keeper-compatible muscle memory)
// Pure module: no DOM/React imports so it can be unit-tested in Node.

export const SHORTCUT_PANEL_ITEMS = [
  { id: 'switch-company', keys: 'Alt+F1', label: 'Switch Company', section: 'top' },
  { id: 'reporting-period', keys: 'Alt+F2', label: 'Reporting Period', section: 'top' },
  { id: 'expense', keys: 'Alt+E', label: 'Expense', section: 'voucher' },
  { id: 'income', keys: 'Alt+I', label: 'Income', section: 'voucher' },
  { id: 'contra', keys: 'F4', label: 'Contra', section: 'voucher' },
  { id: 'payment', keys: 'F5', label: 'Payment To Supplier', section: 'voucher' },
  { id: 'receipt', keys: 'F6', label: 'Receipt From Customer', section: 'voucher' },
  { id: 'journal', keys: 'F7', label: 'Journal', section: 'voucher' },
  { id: 'sale', keys: 'F8', label: 'Sale / Invoice / Bill', section: 'voucher', primary: true },
  { id: 'pos', keys: 'Shift+F8', label: 'POS Quick Sale', section: 'voucher' },
  { id: 'purchase', keys: 'F9', label: 'Purchase', section: 'voucher' },
  { id: 'purchase-order', keys: 'Alt+F4', label: 'Purchase Order', section: 'order' },
  { id: 'estimate', keys: 'Alt+F5', label: 'Estimate / Quotation', section: 'order' },
  { id: 'credit-note', keys: 'Alt+F8', label: 'Credit Note / Sales Return', section: 'order' },
  { id: 'debit-note', keys: 'Alt+F9', label: 'Debit Note / Purchase Return', section: 'order' },
  { id: 'all-transactions', keys: 'Alt+T', label: 'View All Transactions', section: 'utility' },
  { id: 'categories', keys: 'Alt+M', label: 'Manage Category / Subcategory', section: 'utility' },
  { id: 'stock-enquiry', keys: 'Alt+S', label: 'Item Stock Level Enquiry', section: 'utility' },
];

export function isEditableTarget(target) {
  if (!target || typeof target !== 'object') return false;
  const tag = String(target.tagName || '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!target.isContentEditable;
}

/**
 * Match a KeyboardEvent-like object to a shortcut action ID.
 * Returns null if no registered shortcut matches.
 *
 * Bare function keys (F4..F9) and Alt+ combinations are allowed even when
 * focus is inside an input/select, matching desktop accounting behavior,
 * except when `ctrlKey`/`metaKey` is also held.
 */
export function matchShortcut(e) {
  if (!e || !e.key) return null;
  const key = String(e.key);
  const upper = key.toUpperCase();
  const ctrl = !!(e.ctrlKey || e.metaKey);
  const alt = !!e.altKey;
  const shift = !!e.shiftKey;

  if (ctrl && !alt) {
    if (upper === 'K') return 'command-palette';
    if (key === '/') return 'shortcuts-help';
    if (upper === 'N' && !isEditableTarget(e.target)) return 'sale';
    if (upper === 'L' && shift) return 'lock-app';
    return null;
  }

  if (alt && !ctrl && !shift) {
    if (upper === 'F1') return 'switch-company';
    if (upper === 'F2') return 'reporting-period';
    if (upper === 'E') return 'expense';
    if (upper === 'I') return 'income';
    if (upper === 'F4') return 'purchase-order';
    if (upper === 'F5') return 'estimate';
    if (upper === 'F8') return 'credit-note';
    if (upper === 'F9') return 'debit-note';
    if (upper === 'T') return 'all-transactions';
    if (upper === 'M') return 'categories';
    if (upper === 'S') return 'stock-enquiry';
    return null;
  }

  if (!ctrl && !alt) {
    if (shift && upper === 'F8') return 'pos';
    if (!shift) {
      if (upper === 'F4') return 'contra';
      if (upper === 'F5') return 'payment';
      if (upper === 'F6') return 'receipt';
      if (upper === 'F7') return 'journal';
      if (upper === 'F8') return 'sale';
      if (upper === 'F9') return 'purchase';
    }
  }

  return null;
}
