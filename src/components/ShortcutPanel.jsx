import { SHORTCUT_PANEL_ITEMS } from '../utils/shortcuts';
import { presetReportingPeriod, formatDisplayDate } from '../utils/reportingPeriod';

// Right-hand desktop shortcut panel + Reporting Period widget (Spec Section 6.1)
export default function ShortcutPanel({ period, onChangePeriod, onAction, onOpenPeriodModal }) {
  const fromVal = period?.from || '';
  const toVal = period?.to || '';

  return (
    <aside className="shortcut-panel" aria-label="Quick Shortcuts">
      <button
        type="button"
        className="shortcut-panel-top-btn"
        onClick={() => onAction('switch-company')}
        title="Switch or manage company (Alt+F1)"
      >
        <span className="shortcut-key">Alt+F1</span>
        <span>Switch Company</span>
      </button>

      <div className="shortcut-period-box">
        <button
          type="button"
          className="shortcut-period-head"
          onClick={onOpenPeriodModal}
          title="Change reporting period (Alt+F2)"
        >
          <span>Alt+F2: Reporting Period</span>
        </button>
        <div className="shortcut-period-dates">
          <label className="shortcut-period-row">
            <span>From</span>
            <input
              type="date"
              value={fromVal}
              aria-label="Reporting period from"
              onChange={(e) => onChangePeriod(presetReportingPeriod('custom', new Date(), { from: e.target.value, to: toVal }))}
            />
          </label>
          <label className="shortcut-period-row">
            <span>To</span>
            <input
              type="date"
              value={toVal}
              aria-label="Reporting period to"
              onChange={(e) => onChangePeriod(presetReportingPeriod('custom', new Date(), { from: fromVal, to: e.target.value }))}
            />
          </label>
        </div>
        <div className="shortcut-period-badge" title="Active reporting period">
          {period?.label || `${formatDisplayDate(fromVal)} – ${formatDisplayDate(toVal)}`}
        </div>
      </div>

      <div className="shortcut-list">
        {SHORTCUT_PANEL_ITEMS.filter(i => i.section !== 'top').map((item) => (
          <button
            key={item.id}
            type="button"
            className={`shortcut-item${item.primary ? ' shortcut-item-primary' : ''}`}
            onClick={() => onAction(item.id)}
            title={`${item.label} (${item.keys})`}
          >
            <span className="shortcut-key">{item.keys}</span>
            <span className="shortcut-label">{item.label}</span>
          </button>
        ))}
      </div>
    </aside>
  );
}
