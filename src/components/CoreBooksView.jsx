import { useState, useEffect } from 'react';
import { BookOpen, Scale, TrendingUp, Calendar, FileText, ShieldCheck, History, KeyRound } from 'lucide-react';
import {
  getFinancialStatementsData, getDayBookData, getAccountLedgerData, verifyBooksData, getAuditLogData,
  exportRecoveryKey, restoreBooksWithKey,
  getReportingPeriod, REPORTING_PERIOD_CHANGED_EVENT, getActiveBranchId, BRANCH_CHANGED_EVENT,
} from '../store';
import { formatCurrency } from '../utils';
import PageHeader from './PageHeader';
import { toast } from './Toast';

const TABS = [
  { id: 'trial', label: 'Trial Balance', icon: Scale },
  { id: 'pnl', label: 'Profit & Loss', icon: TrendingUp },
  { id: 'bs', label: 'Balance Sheet', icon: BookOpen },
  { id: 'daybook', label: 'Day Book', icon: Calendar },
  { id: 'ledger', label: 'Ledger Statement', icon: FileText },
  { id: 'audit', label: 'Audit Log', icon: History },
];

export default function CoreBooksView() {
  const [tab, setTab] = useState('trial');
  const [period, setPeriod] = useState(() => getReportingPeriod());
  const [branchId, setBranchId] = useState(() => getActiveBranchId());
  const [statements, setStatements] = useState(null);
  const [daybook, setDaybook] = useState([]);
  const [accountName, setAccountName] = useState('Cash');
  const [ledgerRows, setLedgerRows] = useState([]);
  const [auditRows, setAuditRows] = useState([]);
  const [verifyResult, setVerifyResult] = useState(null);
  const [recoveryKeyShown, setRecoveryKeyShown] = useState('');
  const [showRestoreBox, setShowRestoreBox] = useState(false);
  const [restoreKeyInput, setRestoreKeyInput] = useState('');
  const [restoreFileB64, setRestoreFileB64] = useState('');

  useEffect(() => {
    const onP = (e) => setPeriod(e.detail || getReportingPeriod());
    const onB = (e) => setBranchId(e.detail || getActiveBranchId());
    window.addEventListener(REPORTING_PERIOD_CHANGED_EVENT, onP);
    window.addEventListener(BRANCH_CHANGED_EVENT, onB);
    return () => {
      window.removeEventListener(REPORTING_PERIOD_CHANGED_EVENT, onP);
      window.removeEventListener(BRANCH_CHANGED_EVENT, onB);
    };
  }, []);

  useEffect(() => {
    const qs = `?from=${encodeURIComponent(period?.from || '')}&to=${encodeURIComponent(period?.to || '')}&branchId=${encodeURIComponent(branchId || '')}`;
    getFinancialStatementsData(qs).then(setStatements).catch(() => {});
    getDayBookData(qs).then(setDaybook).catch(() => {});
  }, [period, branchId]);

  useEffect(() => {
    if (tab === 'ledger' && accountName) {
      getAccountLedgerData(accountName).then(setLedgerRows).catch(() => {});
    }
    if (tab === 'audit') {
      getAuditLogData().then(setAuditRows).catch(() => {});
    }
  }, [tab, accountName]);

  const handleVerifyBooks = async () => {
    try {
      const res = await verifyBooksData();
      setVerifyResult(res);
      toast(res.ok ? 'Books verified: all invariants pass!' : 'Book verification found issues!', res.ok ? 'success' : 'error');
    } catch (err) {
      toast(err.message || 'Verification failed', 'error');
    }
  };

  const handleExportRecoveryKey = async () => {
    const ownerPin = window.prompt('Re-enter Owner PIN to export recovery key:');
    if (!ownerPin) return;
    try {
      const res = await exportRecoveryKey(ownerPin);
      setRecoveryKeyShown(res.dbKey || '');
      toast('Recovery key loaded (Owner-only). Print or store offline safely.', 'info');
    } catch (err) {
      toast(err.message || 'Only Owner can export recovery key', 'error');
    }
  };

  const handleRestoreFilePick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const b64 = String(reader.result || '').split(',')[1] || '';
      setRestoreFileB64(b64);
    };
    reader.readAsDataURL(file);
  };

  const handleRestoreWithKey = async (e) => {
    e.preventDefault();
    const ownerPin = window.prompt('Re-enter Owner PIN (if configured) to restore books:') || '';
    try {
      const res = await restoreBooksWithKey(restoreKeyInput, restoreFileB64, ownerPin);
      setVerifyResult(res.invariants);
      setShowRestoreBox(false);
      toast('Encrypted books restored and verified!', 'success');
    } catch (err) {
      toast(err.message || 'Restore failed', 'error');
    }
  };

  const tb = statements?.trialBalance;
  const pnl = statements?.pnl;
  const bs = statements?.balanceSheet;

  return (
    <div className="page-container">
      <PageHeader
        title="Core Books & Financial Statements"
        subtitle="SQLite Double-Entry Ledger · Trial Balance, P&L, Balance Sheet, Day Book & Account Ledger"
        actions={
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleVerifyBooks}>
              <ShieldCheck size={15} /> Verify Books
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportRecoveryKey}>
              <KeyRound size={15} /> Export Recovery Key
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowRestoreBox(v => !v)}>
              Restore on New PC
            </button>
          </div>
        }
      />

      {recoveryKeyShown && (
        <div className="notice notice-warn" style={{ marginBottom: '0.85rem' }}>
          <div>
            <strong>Database Recovery Key (Owner-only — keep offline):</strong>
            <div style={{ fontFamily: 'monospace', wordBreak: 'break-all', margin: '0.35rem 0', fontSize: '0.85rem' }}>{recoveryKeyShown}</div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>Print Key</button>{' '}
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setRecoveryKeyShown('')}>Hide</button>
          </div>
        </div>
      )}

      {showRestoreBox && (
        <form onSubmit={handleRestoreWithKey} className="card" style={{ marginBottom: '0.85rem', display: 'grid', gap: '0.5rem' }}>
          <strong>Restore Encrypted Books (`books.db`) on a New PC</strong>
          <input type="text" className="input" placeholder="Paste Database Recovery Key" value={restoreKeyInput} onChange={e => setRestoreKeyInput(e.target.value)} required />
          <input type="file" accept=".db" onChange={handleRestoreFilePick} required />
          <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowRestoreBox(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm">Restore &amp; Verify</button>
          </div>
        </form>
      )}

      {verifyResult && (
        <div className={`notice ${verifyResult.ok ? 'notice-info' : 'notice-danger'}`} style={{ marginBottom: '0.85rem' }}>
          <div>
            <strong>{verifyResult.ok ? 'Books Integrity: PASS' : 'Books Integrity: ISSUES FOUND'}</strong>
            {' · '}Trial Balance: Dr {formatCurrency(verifyResult.totalDebit)} / Cr {formatCurrency(verifyResult.totalCredit)}
            {' · '}Unbalanced Vouchers: {verifyResult.unbalancedVouchers?.length || 0}
            {' · '}Orphan Ledgers: {verifyResult.orphanLedgers?.length || 0}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        {TABS.map(t => {
          const Icon = t.icon;
          return (
            <button key={t.id} type="button" className={`btn ${tab === t.id ? 'btn-primary' : 'btn-secondary'} btn-sm`} onClick={() => setTab(t.id)}>
              <Icon size={15} /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'trial' && tb && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <h3 className="section-title" style={{ margin: 0 }}>Trial Balance</h3>
            <span style={{ fontWeight: 700, color: tb.isBalanced ? 'var(--success)' : 'var(--danger)' }}>
              {tb.isBalanced ? '✓ Balanced' : '✕ Unbalanced'}
            </span>
          </div>
          <table className="data-table">
            <thead><tr><th>Account</th><th className="text-right">Debit</th><th className="text-right">Credit</th></tr></thead>
            <tbody>
              {tb.rows.map(r => (
                <tr key={r.accountName}>
                  <td><strong>{r.accountName}</strong></td>
                  <td className="text-right">{r.debit ? formatCurrency(r.debit) : '—'}</td>
                  <td className="text-right">{r.credit ? formatCurrency(r.credit) : '—'}</td>
                </tr>
              ))}
              <tr style={{ fontWeight: 700, borderTop: '2px solid var(--border-color)' }}>
                <td>Total</td>
                <td className="text-right">{formatCurrency(tb.totalDebit)}</td>
                <td className="text-right">{formatCurrency(tb.totalCredit)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {tab === 'pnl' && pnl && (
        <div className="card">
          <h3 className="section-title" style={{ marginTop: 0 }}>Profit &amp; Loss</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem', marginBottom: '0.85rem' }}>
            <div className="surface-card" style={{ padding: '0.65rem' }}><div>Income</div><strong>{formatCurrency(pnl.income)}</strong></div>
            <div className="surface-card" style={{ padding: '0.65rem' }}><div>Expenses</div><strong>{formatCurrency(pnl.expenses)}</strong></div>
            <div className="surface-card" style={{ padding: '0.65rem' }}><div>Net Profit</div><strong style={{ color: pnl.netProfit >= 0 ? 'var(--success)' : 'var(--danger)' }}>{formatCurrency(pnl.netProfit)}</strong></div>
          </div>
          <table className="data-table">
            <thead><tr><th>Account</th><th>Type</th><th className="text-right">Amount</th></tr></thead>
            <tbody>
              {pnl.lines.map(l => (
                <tr key={l.accountName}><td>{l.accountName}</td><td style={{ textTransform: 'capitalize' }}>{l.side}</td><td className="text-right">{formatCurrency(l.amount)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'bs' && bs && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <h3 className="section-title" style={{ margin: 0 }}>Balance Sheet</h3>
            <span style={{ fontWeight: 700, color: bs.isBalanced ? 'var(--success)' : 'var(--danger)' }}>
              {bs.isBalanced ? '✓ Assets = Liabilities + Equity' : '✕ Out of Balance'}
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.85rem' }}>
            <div className="surface-card" style={{ padding: '0.65rem' }}><div>Total Assets</div><strong>{formatCurrency(bs.assets)}</strong></div>
            <div className="surface-card" style={{ padding: '0.65rem' }}><div>Liabilities &amp; Equity</div><strong>{formatCurrency(bs.liabilitiesAndEquity)}</strong></div>
          </div>
          <table className="data-table">
            <thead><tr><th>Account</th><th>Side</th><th className="text-right">Balance</th></tr></thead>
            <tbody>
              {bs.lines.map(l => (
                <tr key={l.accountName}><td>{l.accountName}</td><td style={{ textTransform: 'capitalize' }}>{l.side}</td><td className="text-right">{formatCurrency(l.amount)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'daybook' && (
        <div className="card">
          <h3 className="section-title" style={{ marginTop: 0 }}>Day Book ({daybook.length} ledger postings)</h3>
          <table className="data-table">
            <thead><tr><th>Date</th><th>Voucher</th><th>Account</th><th className="text-right">Debit</th><th className="text-right">Credit</th></tr></thead>
            <tbody>
              {daybook.map(r => (
                <tr key={r.id}>
                  <td>{r.date}</td>
                  <td>{r.voucher_type} ({r.voucher_id})</td>
                  <td>{r.account_name}</td>
                  <td className="text-right">{r.debit_paise ? formatCurrency(r.debit_paise / 100) : '—'}</td>
                  <td className="text-right">{r.credit_paise ? formatCurrency(r.credit_paise / 100) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'ledger' && (
        <div className="card">
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.75rem' }}>
            <strong style={{ fontSize: '0.85rem' }}>Account:</strong>
            <input type="text" className="input" style={{ maxWidth: 260 }} value={accountName} onChange={e => setAccountName(e.target.value)} list="cb-accts" />
            <datalist id="cb-accts">
              {(tb?.rows || []).map(r => <option key={r.accountName} value={r.accountName} />)}
            </datalist>
          </div>
          <table className="data-table">
            <thead><tr><th>Date</th><th>Voucher</th><th className="text-right">Debit</th><th className="text-right">Credit</th></tr></thead>
            <tbody>
              {ledgerRows.map(r => (
                <tr key={r.id}>
                  <td>{r.date}</td>
                  <td>{r.voucher_type} ({r.voucher_id})</td>
                  <td className="text-right">{r.debit_paise ? formatCurrency(r.debit_paise / 100) : '—'}</td>
                  <td className="text-right">{r.credit_paise ? formatCurrency(r.credit_paise / 100) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'audit' && (
        <div className="card">
          <h3 className="section-title" style={{ marginTop: 0 }}>Audit Log ({auditRows.length} entries)</h3>
          <table className="data-table">
            <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th></tr></thead>
            <tbody>
              {auditRows.map(a => (
                <tr key={a.id}>
                  <td>{new Date(a.at).toLocaleString()}</td>
                  <td>{a.actor_name || 'Owner'}</td>
                  <td style={{ textTransform: 'capitalize' }}><strong>{a.action}</strong></td>
                  <td>{a.entity_type} ({a.entity_id})</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
