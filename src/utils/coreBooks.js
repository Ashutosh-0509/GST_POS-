// Task 5 — Core Books Accounting Engine (Balanced Ledger Posting, Trial Balance, P&L, Balance Sheet, Day Book, Exchange)
// Integer paise math throughout.

import { toPaise, fromPaise } from './accountingVouchers.js';

/**
 * Half-up rounding in paise (Spec F14).
 */
export function roundHalfUpPaise(val) {
  const n = Number(val) || 0;
  return n >= 0 ? Math.floor(n + 0.5) : -Math.floor(Math.abs(n) + 0.5);
}

/**
 * Build balanced double-entry ledger lines for a sale/POS/credit-note/purchase/receipt/payment.
 * Includes auto round-off to 'Round Off' ledger when bill.totals.roundOff is non-zero.
 */
export function buildBillLedgerEntries(bill) {
  if (!bill || bill.cancelled) return [];
  const type = bill.invoiceType || 'tax-invoice';
  if (type === 'quotation' || type === 'proforma' || type === 'sales-order' || type === 'delivery-challan') {
    return []; // Non-posting documents
  }

  const grandPaise = toPaise(bill.totals?.grandTotal ?? bill.total ?? 0);
  if (grandPaise <= 0) return [];
  const taxPaise = toPaise(bill.totals?.taxTotal ?? ((Number(bill.totals?.cgst || 0) + Number(bill.totals?.sgst || 0) + Number(bill.totals?.igst || 0))));
  const roundOffPaise = toPaise(bill.totals?.roundOff ?? 0);
  const salesPaise = grandPaise - taxPaise - roundOffPaise;
  const party = String(bill.client?.name || 'Cash Sale').trim() || 'Cash Sale';

  if (type === 'credit-note') {
    const entries = [
      { accountName: 'Sales Return', debitPaise: salesPaise, creditPaise: 0 },
      ...(taxPaise > 0 ? [{ accountName: 'Duties & Taxes', debitPaise: taxPaise, creditPaise: 0 }] : []),
      { accountName: party === 'Cash Sale' ? 'Cash' : party, debitPaise: 0, creditPaise: grandPaise },
    ];
    if (roundOffPaise > 0) entries.push({ accountName: 'Round Off', debitPaise: roundOffPaise, creditPaise: 0 });
    else if (roundOffPaise < 0) entries.push({ accountName: 'Round Off', debitPaise: 0, creditPaise: -roundOffPaise });
    return entries;
  }

  // Tax invoice / Bill of supply / Composition bill
  const entries = [];
  const splits = Array.isArray(bill.paymentSplits) && bill.paymentSplits.length
    ? bill.paymentSplits
    : null;

  if (splits) {
    let settledPaise = 0;
    for (const sp of splits) {
      const amt = Math.min(grandPaise - settledPaise, Math.max(0, toPaise(sp.amount)));
      if (amt <= 0) continue;
      settledPaise += amt;
      const acct = sp.mode === 'cash' ? 'Cash'
        : sp.mode === 'upi' || sp.mode === 'card' ? 'Bank A/Cs'
        : sp.mode === 'gift-card' ? 'Gift Card Liability'
        : party;
      entries.push({ accountName: acct, debitPaise: amt, creditPaise: 0 });
    }
    if (settledPaise < grandPaise) {
      entries.push({ accountName: party === 'Cash Sale' ? 'Cash' : party, debitPaise: grandPaise - settledPaise, creditPaise: 0 });
    }
  } else {
    const paidPaise = Math.min(grandPaise, toPaise(bill.amountPaid));
    const unpaidPaise = grandPaise - paidPaise;
    if (paidPaise > 0) {
      const modeAcct = String(bill.paymentMode || '').toLowerCase() === 'cash' || party === 'Cash Sale' ? 'Cash' : 'Bank A/Cs';
      entries.push({ accountName: modeAcct, debitPaise: paidPaise, creditPaise: 0 });
    }
    if (unpaidPaise > 0) {
      entries.push({ accountName: party, debitPaise: unpaidPaise, creditPaise: 0 });
    }
  }

  entries.push({ accountName: 'Sales A/C', debitPaise: 0, creditPaise: salesPaise });
  if (taxPaise > 0) {
    entries.push({ accountName: 'Duties & Taxes', debitPaise: 0, creditPaise: taxPaise });
  }
  if (roundOffPaise > 0) {
    entries.push({ accountName: 'Round Off', debitPaise: 0, creditPaise: roundOffPaise });
  } else if (roundOffPaise < 0) {
    entries.push({ accountName: 'Round Off', debitPaise: -roundOffPaise, creditPaise: 0 });
  }
  return entries;
}

export function buildPurchaseLedgerEntries(purchase) {
  if (!purchase || purchase.cancelled) return [];
  const grandPaise = toPaise(purchase.totals?.grandTotal ?? purchase.total ?? 0);
  if (grandPaise <= 0) return [];
  const taxPaise = toPaise(purchase.totals?.taxTotal ?? 0);
  const netPurchasePaise = grandPaise - taxPaise;
  const supplier = String(purchase.supplierName || purchase.vendorName || 'Sundry Creditors').trim();

  return [
    { accountName: 'Purchases A/C', debitPaise: netPurchasePaise, creditPaise: 0 },
    ...(taxPaise > 0 ? [{ accountName: 'Duties & Taxes', debitPaise: taxPaise, creditPaise: 0 }] : []),
    { accountName: supplier, debitPaise: 0, creditPaise: grandPaise },
  ];
}

/**
 * Compute Exchange (Return + New Sale) net payable in integer paise.
 */
export function computeExchangeTotals(returnItems = [], newItems = []) {
  const returnPaise = returnItems.reduce((s, it) => s + toPaise(it.total ?? (Number(it.qty || 0) * Number(it.rate || 0))), 0);
  const newPaise = newItems.reduce((s, it) => s + toPaise(it.total ?? (Number(it.qty || 0) * Number(it.rate || 0))), 0);
  const netPaise = newPaise - returnPaise;
  return {
    returnTotal: fromPaise(returnPaise),
    newTotal: fromPaise(newPaise),
    netPayable: fromPaise(netPaise),
    direction: netPaise >= 0 ? 'collect' : 'refund',
  };
}

/**
 * Compute Trial Balance, P&L, Balance Sheet from ledger rows.
 */
export function computeFinancialStatements(trialRows = []) {
  const CREDIT_INCOME = new Set(['Sales A/C', 'Direct Income', 'Indirect Income', 'Misc. Income', 'Purchases Return']);
  const DEBIT_EXPENSE = new Set(['Purchases A/C', 'Sales Return', 'Direct Expenses', 'Indirect Expenses', 'Misc. Expenses']);
  const LIABILITIES = new Set(['Sundry Creditors', 'Capital A/C', 'Duties & Taxes', 'Gift Card Liability', 'Loans (Liability)', 'Current Liabilities']);

  let incomePaise = 0;
  let expensePaise = 0;
  let assetPaise = 0;
  let liabilityPaise = 0;
  const pnlLines = [];
  const bsLines = [];

  for (const r of trialRows) {
    const netDr = (r.debitPaise || 0) - (r.creditPaise || 0); // positive = debit balance
    const acct = r.accountName;
    if (CREDIT_INCOME.has(acct)) {
      const val = -netDr;
      incomePaise += val;
      pnlLines.push({ accountName: acct, side: 'income', amount: fromPaise(val) });
    } else if (DEBIT_EXPENSE.has(acct)) {
      expensePaise += netDr;
      pnlLines.push({ accountName: acct, side: 'expense', amount: fromPaise(netDr) });
    } else if (LIABILITIES.has(acct) || netDr < 0) {
      const val = -netDr;
      liabilityPaise += val;
      bsLines.push({ accountName: acct, side: 'liability', amount: fromPaise(val) });
    } else {
      assetPaise += netDr;
      bsLines.push({ accountName: acct, side: 'asset', amount: fromPaise(netDr) });
    }
  }

  const netProfitPaise = incomePaise - expensePaise;
  return {
    pnl: {
      income: fromPaise(incomePaise),
      expenses: fromPaise(expensePaise),
      netProfit: fromPaise(netProfitPaise),
      lines: pnlLines,
    },
    balanceSheet: {
      assets: fromPaise(assetPaise),
      liabilitiesAndEquity: fromPaise(liabilityPaise + netProfitPaise),
      netProfit: fromPaise(netProfitPaise),
      isBalanced: assetPaise === (liabilityPaise + netProfitPaise),
      lines: bsLines,
    },
  };
}
