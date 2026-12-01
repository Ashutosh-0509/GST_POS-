// Section 5 — GST Health Check (GS-09) & Composition CMP-08 Helper (GS-02)
// Pure module: integer paise math.

import { toPaise, fromPaise } from './accountingVouchers.js';
import { inReportingPeriod } from './reportingPeriod.js';

const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/i;

export function runGstHealthCheck(bills = [], profile = {}, period = null) {
  const issues = [];
  const seenNumbers = new Map();
  const sellerStateCode = String(profile?.gstin || '').slice(0, 2);

  for (const b of bills) {
    if (!b || b.cancelled) continue;
    const date = b.details?.invoiceDate || b.date || '';
    if (period && !inReportingPeriod(date, period)) continue;
    const invNo = String(b.details?.invoiceNumber || b.invoiceNumber || '').trim();
    const type = b.invoiceType || 'tax-invoice';

    if (invNo) {
      const key = `${type}::${invNo}`;
      if (seenNumbers.has(key)) {
        issues.push({
          severity: 'error',
          code: 'duplicate-number',
          invoiceNumber: invNo,
          message: `Duplicate invoice number ${invNo} (${type})`,
        });
      }
      seenNumbers.set(key, true);
    }

    const clientGstin = String(b.client?.gstin || '').trim();
    if (clientGstin && !GSTIN_RE.test(clientGstin)) {
      issues.push({
        severity: 'error',
        code: 'invalid-gstin',
        invoiceNumber: invNo,
        message: `Invalid buyer GSTIN "${clientGstin}" on ${invNo || 'draft'}`,
      });
    }

    const items = Array.isArray(b.items) ? b.items : [];
    const missingHsn = items.some(it => !String(it.hsn || it.sac || '').trim() && Number(it.gstRate || 0) > 0);
    if (missingHsn && type === 'tax-invoice') {
      issues.push({
        severity: 'warn',
        code: 'missing-hsn',
        invoiceNumber: invNo,
        message: `Missing HSN/SAC on taxable item(s) in ${invNo || 'invoice'}`,
      });
    }

    const buyerStateCode = clientGstin ? clientGstin.slice(0, 2) : '';
    if (sellerStateCode && buyerStateCode && b.totals) {
      const inter = sellerStateCode !== buyerStateCode;
      const igst = Number(b.totals.igst || 0);
      const cgst = Number(b.totals.cgst || 0);
      if (inter && cgst > 0 && igst === 0) {
        issues.push({
          severity: 'error',
          code: 'pos-mismatch',
          invoiceNumber: invNo,
          message: `Inter-state buyer (${buyerStateCode} ≠ ${sellerStateCode}) charged CGST/SGST instead of IGST on ${invNo}`,
        });
      }
    }
  }

  return issues;
}

export function computeCmp08Summary(bills = [], ratePct = 1, period = null) {
  let turnoverPaise = 0;
  let billCount = 0;
  for (const b of bills) {
    if (!b || b.cancelled) continue;
    const type = b.invoiceType || 'tax-invoice';
    if (type !== 'tax-invoice' && type !== 'bill-of-supply' && type !== 'composition') continue;
    const date = b.details?.invoiceDate || b.date || '';
    if (period && !inReportingPeriod(date, period)) continue;
    turnoverPaise += toPaise(b.totals?.grandTotal ?? b.total ?? 0);
    billCount += 1;
  }
  const rate = Math.max(0, Number(ratePct) || 1);
  const taxPaise = Math.round((turnoverPaise * rate) / 100);
  const halfPaise = Math.round(taxPaise / 2);
  return {
    billCount,
    turnover: fromPaise(turnoverPaise),
    ratePct: rate,
    totalTax: fromPaise(taxPaise),
    cgst: fromPaise(halfPaise),
    sgst: fromPaise(taxPaise - halfPaise),
  };
}
