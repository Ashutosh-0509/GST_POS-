import { useState } from 'react';
import { X, Calendar } from 'lucide-react';
import { presetReportingPeriod, formatDisplayDate } from '../utils/reportingPeriod';

const PRESETS = [
  { id: 'this-fy', label: 'Current Financial Year' },
  { id: 'last-fy', label: 'Previous Financial Year' },
  { id: 'this-month', label: 'This Month' },
  { id: 'last-month', label: 'Last Month' },
  { id: 'today', label: 'Today' },
  { id: 'all-time', label: 'All Time' },
];

export default function ReportingPeriodModal({ period, onApply, onClose }) {
  const [from, setFrom] = useState(period?.from || '');
  const [to, setTo] = useState(period?.to || '');

  const applyPreset = (id) => {
    const next = presetReportingPeriod(id);
    onApply(next);
    onClose();
  };

  const applyCustom = (e) => {
    e.preventDefault();
    onApply(presetReportingPeriod('custom', new Date(), { from, to }));
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" style={{ maxWidth: '440px' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
          <h3 className="section-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Calendar size={18} /> Reporting Period <kbd style={{ fontSize: '0.72rem' }}>Alt+F2</kbd>
          </h3>
          <button type="button" className="icon-btn" onClick={onClose} title="Close"><X size={18} /></button>
        </div>

        <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 0 }}>
          Active: <strong>{period?.label || `${formatDisplayDate(period?.from)} – ${formatDisplayDate(period?.to)}`}</strong>
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem', marginBottom: '1rem' }}>
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`btn ${period?.preset === p.id ? 'btn-primary' : 'btn-secondary'}`}
              style={{ justifyContent: 'flex-start', fontSize: '0.8rem', padding: '0.45rem 0.65rem' }}
              onClick={() => applyPreset(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <form onSubmit={applyCustom} className="surface-card" style={{ padding: '0.75rem' }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.5rem' }}>Custom Date Range</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '0.65rem' }}>
            <label style={{ fontSize: '0.78rem' }}>
              From
              <input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label style={{ fontSize: '0.78rem' }}>
              To
              <input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} />
            </label>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary">Apply Range</button>
          </div>
        </form>
      </div>
    </div>
  );
}
