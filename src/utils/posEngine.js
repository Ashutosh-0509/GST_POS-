// Section 3 — POS Quick-Sale Engine, Split Payments, Hold/Resume & Cash Sessions
// (Spec Sections 6.3, 8.3: SL-02, SL-03, SL-11, SL-12)
// Pure module: integer paise math.

import { toPaise, fromPaise } from './accountingVouchers.js';

export const DENOMINATIONS = [2000, 500, 200, 100, 50, 20, 10, 5, 2, 1];
export const PAYMENT_MODES = ['cash', 'upi', 'card', 'credit', 'gift-card'];

/**
 * Parse scanner/search input with optional qty multiplier: e.g. "3*JNS710" -> { qty: 3, query: "JNS710" }
 */
export function parseScanInput(raw) {
  const s = String(raw || '').trim();
  const m = /^(\d+(?:\.\d+)?)\s*\*\s*(.+)$/.exec(s);
  if (m) {
    const qty = Number(m[1]);
    if (Number.isFinite(qty) && qty > 0) return { qty, query: m[2].trim() };
  }
  return { qty: 1, query: s };
}

/**
 * Compute POS cart totals in paise and rupees.
 */
export function computePosCart(lines = [], billDiscountPct = 0, taxInclusive = true) {
  let subtotalPaise = 0;
  let taxPaise = 0;
  const computedLines = lines.map((line) => {
    const qty = Math.max(0, Number(line.qty) || 0);
    const ratePaise = toPaise(line.rate);
    const discPct = Math.min(100, Math.max(0, Number(line.discountPct) || 0));
    const gstRate = Math.max(0, Number(line.gstRate) || 0);

    const grossPaise = Math.round(qty * ratePaise);
    const lineDiscPaise = Math.round((grossPaise * discPct) / 100);
    const afterDiscPaise = grossPaise - lineDiscPaise;

    let taxablePaise;
    let lineTaxPaise;
    let lineTotalPaise;
    if (taxInclusive && gstRate > 0) {
      taxablePaise = Math.round((afterDiscPaise * 100) / (100 + gstRate));
      lineTaxPaise = afterDiscPaise - taxablePaise;
      lineTotalPaise = afterDiscPaise;
    } else {
      taxablePaise = afterDiscPaise;
      lineTaxPaise = Math.round((taxablePaise * gstRate) / 100);
      lineTotalPaise = taxablePaise + lineTaxPaise;
    }
    subtotalPaise += taxablePaise;
    taxPaise += lineTaxPaise;
    return {
      ...line,
      taxable: fromPaise(taxablePaise),
      taxAmount: fromPaise(lineTaxPaise),
      total: fromPaise(lineTotalPaise),
      totalPaise: lineTotalPaise,
    };
  });

  const preBillDiscPaise = subtotalPaise + taxPaise;
  const bDiscPct = Math.min(100, Math.max(0, Number(billDiscountPct) || 0));
  const billDiscPaise = Math.round((preBillDiscPaise * bDiscPct) / 100);
  const netPaise = preBillDiscPaise - billDiscPaise;
  const roundedPaise = Math.round(netPaise / 100) * 100;
  const roundOffPaise = roundedPaise - netPaise;

  return {
    lines: computedLines,
    subtotal: fromPaise(subtotalPaise),
    taxTotal: fromPaise(taxPaise),
    billDiscount: fromPaise(billDiscPaise),
    roundOff: fromPaise(roundOffPaise),
    grandTotal: fromPaise(roundedPaise),
    grandTotalPaise: roundedPaise,
  };
}

/**
 * Compute split payment totals and change due.
 */
export function computeSplitPayment(totalPaise, splits = []) {
  const paidPaise = splits.reduce((s, sp) => s + Math.max(0, toPaise(sp.amount)), 0);
  const diff = paidPaise - totalPaise;
  return {
    paid: fromPaise(paidPaise),
    paidPaise,
    balanceDue: fromPaise(diff < 0 ? -diff : 0),
    changeDue: fromPaise(diff > 0 ? diff : 0),
    isSettled: paidPaise >= totalPaise && totalPaise > 0,
  };
}

export function computeDenominationsTotal(counts = {}) {
  let paise = 0;
  for (const d of DENOMINATIONS) {
    const c = Math.max(0, Math.floor(Number(counts[d]) || 0));
    paise += d * 100 * c;
  }
  return { totalPaise: paise, total: fromPaise(paise) };
}

export function buildCashSessionSummary(session, posBills = []) {
  const openingPaise = toPaise(session?.openingFloat);
  const sessionId = session?.id;
  let cashSalesPaise = 0;
  let upiSalesPaise = 0;
  let cardSalesPaise = 0;
  let billCount = 0;

  for (const b of posBills) {
    if (sessionId && b.cashSessionId && b.cashSessionId !== sessionId) continue;
    if (!b.cashSessionId && session?.openedAt && b.createdAt && b.createdAt < session.openedAt) continue;
    billCount += 1;
    const splits = Array.isArray(b.paymentSplits) && b.paymentSplits.length
      ? b.paymentSplits
      : [{ mode: (b.paymentMode || 'cash').toLowerCase(), amount: b.totals?.grandTotal || 0 }];
    for (const sp of splits) {
      const amt = toPaise(sp.amount);
      if (sp.mode === 'cash') cashSalesPaise += amt;
      else if (sp.mode === 'upi') upiSalesPaise += amt;
      else if (sp.mode === 'card') cardSalesPaise += amt;
    }
  }

  const expectedCashPaise = openingPaise + cashSalesPaise;
  const countedPaise = toPaise(session?.closingCounted);
  const variancePaise = session?.status === 'closed' ? countedPaise - expectedCashPaise : 0;

  return {
    billCount,
    openingFloat: fromPaise(openingPaise),
    cashSales: fromPaise(cashSalesPaise),
    upiSales: fromPaise(upiSalesPaise),
    cardSales: fromPaise(cardSalesPaise),
    expectedCash: fromPaise(expectedCashPaise),
    closingCounted: fromPaise(countedPaise),
    variance: fromPaise(variancePaise),
  };
}
