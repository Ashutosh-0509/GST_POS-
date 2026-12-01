// Global Reporting Period (Spec Section 6.1, Alt+F2)
// Pure helpers for financial-year / preset / custom From..To date ranges.
// Dates are 'YYYY-MM-DD' strings so lexical comparison is exact.

import { getFinancialYearLabel } from '../utils.js';

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function currentFyBounds(today = new Date()) {
  const fy = getFinancialYearLabel(today); // e.g. '2026-27'
  const startYear = Number(fy.slice(0, 4));
  return {
    fy,
    from: `${startYear}-04-01`,
    to: `${startYear + 1}-03-31`,
  };
}

export function defaultReportingPeriod(today = new Date()) {
  const { fy, from, to } = currentFyBounds(today);
  return {
    preset: 'this-fy',
    from,
    to,
    label: `FY ${fy}`,
  };
}

export function presetReportingPeriod(preset, today = new Date(), custom = {}) {
  const y = today.getFullYear();
  const m = today.getMonth() + 1;
  if (preset === 'this-fy') return defaultReportingPeriod(today);
  if (preset === 'last-fy') {
    const { from } = currentFyBounds(today);
    const startYear = Number(from.slice(0, 4)) - 1;
    return {
      preset: 'last-fy',
      from: `${startYear}-04-01`,
      to: `${startYear + 1}-03-31`,
      label: `FY ${startYear}-${String(startYear + 1).slice(-2)}`,
    };
  }
  if (preset === 'this-month') {
    const lastDay = new Date(y, m, 0).getDate();
    return {
      preset: 'this-month',
      from: `${y}-${pad(m)}-01`,
      to: `${y}-${pad(m)}-${pad(lastDay)}`,
      label: 'This Month',
    };
  }
  if (preset === 'last-month') {
    const ly = m === 1 ? y - 1 : y;
    const lm = m === 1 ? 12 : m - 1;
    const lastDay = new Date(ly, lm, 0).getDate();
    return {
      preset: 'last-month',
      from: `${ly}-${pad(lm)}-01`,
      to: `${ly}-${pad(lm)}-${pad(lastDay)}`,
      label: 'Last Month',
    };
  }
  if (preset === 'today') {
    const d = ymd(today);
    return { preset: 'today', from: d, to: d, label: 'Today' };
  }
  if (preset === 'all-time') {
    return { preset: 'all-time', from: '', to: '', label: 'All Time' };
  }
  const from = String(custom.from || '').slice(0, 10);
  const to = String(custom.to || '').slice(0, 10);
  return {
    preset: 'custom',
    from,
    to: to && from && to < from ? from : to,
    label: from && to ? `${from} to ${to}` : 'Custom',
  };
}

export function normalizeReportingPeriod(raw, today = new Date()) {
  if (!raw || typeof raw !== 'object') return defaultReportingPeriod(today);
  if (raw.preset && raw.preset !== 'custom') {
    return presetReportingPeriod(raw.preset, today);
  }
  return presetReportingPeriod('custom', today, raw);
}

export function inReportingPeriod(date, period) {
  if (!period || (!period.from && !period.to)) return true;
  const day = String(date || '').slice(0, 10);
  if (!day) return false;
  if (period.from && day < period.from) return false;
  if (period.to && day > period.to) return false;
  return true;
}

export function formatDisplayDate(ymdStr) {
  if (!ymdStr || !/^\d{4}-\d{2}-\d{2}$/.test(ymdStr)) return '—';
  const [y, m, d] = ymdStr.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${String(d).padStart(2, '0')} ${months[m - 1]} ${y}`;
}
