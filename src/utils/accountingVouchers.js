// Section 2 — Double-entry Accounting Vouchers, 26 Standard Groups & Party Duplicate Finder
// (Spec Sections 4.5, 5.2, 8.2: AC-01, AC-06, AC-07, AC-08, AC-09, AC-13)
// Pure module: integer paise math (Spec Section 0 rule #6).

export const STANDARD_ACCOUNT_GROUPS = [
  { id: 'cash-in-hand', name: 'Cash-in-hand', nature: 'asset', reportPosition: 'bs_a' },
  { id: 'bank-acs', name: 'Bank A/Cs', nature: 'asset', reportPosition: 'bs_a' },
  { id: 'sundry-debtors', name: 'Sundry Debtors', nature: 'asset', reportPosition: 'bs_a' },
  { id: 'sundry-creditors', name: 'Sundry Creditors', nature: 'liability', reportPosition: 'bs_l' },
  { id: 'purchases', name: 'Purchases A/C', nature: 'expense', reportPosition: 't_d' },
  { id: 'purchases-return', name: 'Purchases Return', nature: 'income', reportPosition: 't_c' },
  { id: 'sales', name: 'Sales A/C', nature: 'income', reportPosition: 't_c' },
  { id: 'sales-return', name: 'Sales Return', nature: 'expense', reportPosition: 't_d' },
  { id: 'capital', name: 'Capital A/C', nature: 'liability', reportPosition: 'bs_l' },
  { id: 'direct-expenses', name: 'Direct Expenses', nature: 'expense', reportPosition: 't_d' },
  { id: 'indirect-expenses', name: 'Indirect Expenses', nature: 'expense', reportPosition: 'pl_d' },
  { id: 'direct-income', name: 'Direct Income', nature: 'income', reportPosition: 't_c' },
  { id: 'indirect-income', name: 'Indirect Income', nature: 'income', reportPosition: 'pl_c' },
  { id: 'current-assets', name: 'Current Assets', nature: 'asset', reportPosition: 'bs_a' },
  { id: 'current-liabilities', name: 'Current Liabilities', nature: 'liability', reportPosition: 'bs_l' },
  { id: 'misc-expenses', name: 'Misc. Expenses', nature: 'expense', reportPosition: 'pl_d' },
  { id: 'misc-income', name: 'Misc. Income', nature: 'income', reportPosition: 'pl_c' },
  { id: 'loans-liability', name: 'Loans (Liability)', nature: 'liability', reportPosition: 'bs_l' },
  { id: 'loans-advances', name: 'Loans & Advances', nature: 'asset', reportPosition: 'bs_a' },
  { id: 'fixed-assets', name: 'Fixed Assets', nature: 'asset', reportPosition: 'bs_a' },
  { id: 'investments', name: 'Investments', nature: 'asset', reportPosition: 'bs_a' },
  { id: 'bank-od', name: 'Bank OD A/C', nature: 'liability', reportPosition: 'bs_l' },
  { id: 'deposits-assets', name: 'Deposits (Assets)', nature: 'asset', reportPosition: 'bs_a' },
  { id: 'provisions', name: 'Provisions', nature: 'liability', reportPosition: 'bs_l' },
  { id: 'reserves-surplus', name: 'Reserves & Surplus', nature: 'liability', reportPosition: 'bs_l' },
  { id: 'duties-taxes', name: 'Duties & Taxes', nature: 'liability', reportPosition: 'bs_l' },
];

export const VOUCHER_TYPES = ['contra', 'journal', 'income', 'payment'];

export const toPaise = (n) => Math.round((Number(n) || 0) * 100);
export const fromPaise = (p) => Math.round(Number(p) || 0) / 100;

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const isIsoDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));

export function buildLedgerEntries(v) {
  if (!v || typeof v !== 'object') return [];
  if (v.type === 'contra') {
    const amt = toPaise(v.amount);
    return [
      { accountName: str(v.toAccount), debitPaise: amt, creditPaise: 0 },
      { accountName: str(v.fromAccount), debitPaise: 0, creditPaise: amt },
    ];
  }
  if (v.type === 'income') {
    const amt = toPaise(v.amount);
    return [
      { accountName: str(v.depositTo) || 'Cash', debitPaise: amt, creditPaise: 0 },
      { accountName: str(v.accountName), debitPaise: 0, creditPaise: amt },
    ];
  }
  if (v.type === 'payment') {
    const amt = toPaise(v.amount);
    return [
      { accountName: str(v.partyName), debitPaise: amt, creditPaise: 0 },
      { accountName: str(v.paidFrom) || 'Cash', debitPaise: 0, creditPaise: amt },
    ];
  }
  if (v.type === 'journal' && Array.isArray(v.lines)) {
    return v.lines.map((l) => ({
      accountName: str(l.accountName),
      debitPaise: toPaise(l.debit),
      creditPaise: toPaise(l.credit),
    }));
  }
  return [];
}

export function isBalancedEntries(entries) {
  if (!Array.isArray(entries) || entries.length < 2) return false;
  let dr = 0;
  let cr = 0;
  for (const e of entries) {
    dr += Math.round(Number(e.debitPaise) || 0);
    cr += Math.round(Number(e.creditPaise) || 0);
  }
  return dr > 0 && dr === cr;
}

export function validateVoucher(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return 'Invalid voucher';
  if (!VOUCHER_TYPES.includes(v.type)) return 'Unsupported voucher type';
  if (!isIsoDate(v.date)) return 'Enter a valid date';

  if (v.type === 'contra') {
    if (!str(v.fromAccount) || !str(v.toAccount)) return 'Select both From and To accounts';
    if (str(v.fromAccount).toLowerCase() === str(v.toAccount).toLowerCase()) return 'From and To accounts must be different';
    if (toPaise(v.amount) <= 0) return 'Enter an amount greater than 0';
    return '';
  }

  if (v.type === 'income') {
    if (!str(v.accountName)) return 'Enter an income category or account';
    if (toPaise(v.amount) <= 0) return 'Enter an amount greater than 0';
    return '';
  }

  if (v.type === 'payment') {
    if (!str(v.partyName)) return 'Select or enter a supplier / party name';
    if (toPaise(v.amount) <= 0) return 'Enter an amount greater than 0';
    return '';
  }

  if (v.type === 'journal') {
    if (!Array.isArray(v.lines) || v.lines.length < 2) return 'Journal requires at least 2 lines';
    for (const l of v.lines) {
      if (!str(l.accountName)) return 'Every journal line needs an account';
      const dr = toPaise(l.debit);
      const cr = toPaise(l.credit);
      if (dr < 0 || cr < 0) return 'Amounts cannot be negative';
      if (dr > 0 && cr > 0) return 'A line cannot have both Debit and Credit';
      if (dr === 0 && cr === 0) return 'Every journal line needs a Debit or Credit amount';
    }
    const entries = buildLedgerEntries(v);
    if (!isBalancedEntries(entries)) return 'Total Debit must equal Total Credit';
    return '';
  }

  return 'Invalid voucher';
}

export function cleanVoucher(v) {
  const entries = buildLedgerEntries(v);
  const totalPaise = entries.reduce((s, e) => s + e.debitPaise, 0);
  return {
    id: str(v.id) || `vch_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    type: v.type,
    number: str(v.number),
    date: str(v.date),
    fromAccount: str(v.fromAccount),
    toAccount: str(v.toAccount),
    accountName: str(v.accountName),
    depositTo: str(v.depositTo),
    partyName: str(v.partyName),
    paidFrom: str(v.paidFrom),
    mode: str(v.mode) || 'Cash',
    refNo: str(v.refNo),
    narration: str(v.narration).slice(0, 500),
    lines: Array.isArray(v.lines) ? v.lines.map(l => ({
      accountName: str(l.accountName),
      debit: fromPaise(toPaise(l.debit)),
      credit: fromPaise(toPaise(l.credit)),
    })) : undefined,
    ledgerEntries: entries,
    totalPaise,
    amount: fromPaise(totalPaise),
    businessKey: str(v.businessKey),
    createdAt: v.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

// AC-13: Party Merge & Duplicate Finder (e.g. "Food and Snacks" vs "FOOD & SNAKS")
function phoneticKey(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]/g, '')
    .replace(/ck/g, 'k')
    .replace(/(.)\1+/g, '$1')
    .replace(/[aeiou]/g, '');
}

export function findDuplicateParties(parties = []) {
  const groups = new Map();
  for (const p of parties) {
    if (!p || !p.name) continue;
    const key = phoneticKey(p.name);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  return [...groups.values()].filter(g => g.length > 1);
}
