import assert from 'node:assert/strict';
import {
  defaultReportingPeriod,
  presetReportingPeriod,
  normalizeReportingPeriod,
  inReportingPeriod,
  formatDisplayDate,
} from '../src/utils/reportingPeriod.js';
import { matchShortcut, SHORTCUT_PANEL_ITEMS } from '../src/utils/shortcuts.js';

// 1. Reporting period tests
const refDate = new Date(2026, 10, 24); // 2026-11-24 (FY 2026-27)
const def = defaultReportingPeriod(refDate);
assert.equal(def.preset, 'this-fy');
assert.equal(def.from, '2026-04-01');
assert.equal(def.to, '2027-03-31');

const lastFy = presetReportingPeriod('last-fy', refDate);
assert.equal(lastFy.from, '2025-04-01');
assert.equal(lastFy.to, '2026-03-31');

const thisMonth = presetReportingPeriod('this-month', refDate);
assert.equal(thisMonth.from, '2026-11-01');
assert.equal(thisMonth.to, '2026-11-30');

const customSwapped = normalizeReportingPeriod({ preset: 'custom', from: '2026-11-20', to: '2026-11-10' }, refDate);
assert.equal(customSwapped.from, '2026-11-20');
assert.equal(customSwapped.to, '2026-11-20');

assert.equal(inReportingPeriod('2026-04-01', def), true);
assert.equal(inReportingPeriod('2026-03-31', def), false);
assert.equal(inReportingPeriod('2026-11-24T15:30:00Z', def), true);
assert.equal(inReportingPeriod('2020-01-01', presetReportingPeriod('all-time', refDate)), true);
assert.equal(formatDisplayDate('2026-04-01'), '01 Apr 2026');

// 2. Shortcut matcher tests
assert.equal(matchShortcut({ key: 'F1', altKey: true }), 'switch-company');
assert.equal(matchShortcut({ key: 'F2', altKey: true }), 'reporting-period');
assert.equal(matchShortcut({ key: 'e', altKey: true }), 'expense');
assert.equal(matchShortcut({ key: 'i', altKey: true }), 'income');
assert.equal(matchShortcut({ key: 'F4' }), 'contra');
assert.equal(matchShortcut({ key: 'F5' }), 'payment');
assert.equal(matchShortcut({ key: 'F6' }), 'receipt');
assert.equal(matchShortcut({ key: 'F7' }), 'journal');
assert.equal(matchShortcut({ key: 'F8' }), 'sale');
assert.equal(matchShortcut({ key: 'F8', shiftKey: true }), 'pos');
assert.equal(matchShortcut({ key: 'F9' }), 'purchase');
assert.equal(matchShortcut({ key: 'F4', altKey: true }), 'purchase-order');
assert.equal(matchShortcut({ key: 'F5', altKey: true }), 'estimate');
assert.equal(matchShortcut({ key: 'F8', altKey: true }), 'credit-note');
assert.equal(matchShortcut({ key: 'F9', altKey: true }), 'debit-note');
assert.equal(matchShortcut({ key: 't', altKey: true }), 'all-transactions');
assert.equal(matchShortcut({ key: 'm', altKey: true }), 'categories');
assert.equal(matchShortcut({ key: 's', altKey: true }), 'stock-enquiry');
assert.equal(matchShortcut({ key: 'k', ctrlKey: true }), 'command-palette');
assert.equal(matchShortcut({ key: 'n', ctrlKey: true, target: { tagName: 'INPUT' } }), null);
assert.ok(SHORTCUT_PANEL_ITEMS.length >= 16);

console.log('shortcuts-period-test: PASS');
