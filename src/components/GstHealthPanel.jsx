import { useMemo, useState } from 'react';
import { ShieldCheck, AlertTriangle, ChevronDown, ChevronRight, Download } from 'lucide-react';
import { formatCurrency } from '../utils';
import { runGstHealthCheck, computeCmp08Summary } from '../utils/gstHealthCheck';

export default function GstHealthPanel({ bills = [], profile = {} }) {
  const [open, setOpen] = useState(false);
  const issues = useMemo(() => runGstHealthCheck(bills, profile), [bills, profile]);
  const cmp08 = useMemo(
    () => (profile?.compositionScheme ? computeCmp08Summary(bills, profile?.compositionRate || 1) : null),
    [bills, profile],
  );

  const exportForCa = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      business: profile?.businessName || '',
      gstin: profile?.gstin || '',
      scheme: profile?.compositionScheme ? `Composition (${profile?.compositionRate || 1}%)` : 'Regular',
      cmp08: computeCmp08Summary(bills, profile?.compositionRate || 1),
      healthCheckIssues: issues,
      billCount: bills.length,
      bills,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CA-Export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="card" style={{ marginBottom: '1rem', padding: '0.75rem 1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        <button type="button" onClick={() => setOpen(o => !o)}
          style={{ background: 'none', border: 0, padding: 0, display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer', color: 'var(--text)', fontWeight: 600, fontSize: '0.9rem' }}>
          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          {issues.length === 0 ? <ShieldCheck size={17} style={{ color: 'var(--success)' }} /> : <AlertTriangle size={17} style={{ color: 'var(--danger)' }} />}
          <span>GST Health Check ({issues.length === 0 ? 'All Clear' : `${issues.length} issue${issues.length !== 1 ? 's' : ''} found`})</span>
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          {cmp08 && (
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              CMP-08 ({cmp08.ratePct}%): Turnover <strong>{formatCurrency(cmp08.turnover)}</strong> · Tax <strong>{formatCurrency(cmp08.totalTax)}</strong> (CGST {formatCurrency(cmp08.cgst)} + SGST {formatCurrency(cmp08.sgst)})
            </div>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={exportForCa} title="Download JSON pack for Chartered Accountant">
            <Download size={14} /> Export for CA
          </button>
        </div>
      </div>
      {open && (
        <div style={{ marginTop: '0.65rem' }}>
          {issues.length === 0 ? (
            <div style={{ fontSize: '0.82rem', color: 'var(--success)' }}>No duplicate invoice numbers, invalid GSTINs, missing HSNs, or place-of-supply mismatches detected.</div>
          ) : (
            <ul style={{ margin: 0, paddingLeft: '1.2rem', fontSize: '0.82rem', display: 'grid', gap: '0.25rem' }}>
              {issues.slice(0, 50).map((iss, i) => (
                <li key={i} style={{ color: iss.severity === 'error' ? 'var(--danger)' : 'var(--warn-text)' }}>
                  {iss.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
