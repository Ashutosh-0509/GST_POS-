import { useState, useEffect, useMemo } from 'react';
import { Plus, Trash2, ArrowLeftRight, BookOpen, TrendingUp, CreditCard, Layers } from 'lucide-react';
import { getAllVouchers, saveVoucher, deleteVoucher, getAllClients, getProfile, getReportingPeriod, REPORTING_PERIOD_CHANGED_EVENT } from '../store';
import { localToday, formatCurrency, businessKeyOf, belongsToProfile } from '../utils';
import {
  STANDARD_ACCOUNT_GROUPS,
  validateVoucher,
  findDuplicateParties,
  toPaise,
  fromPaise,
} from '../utils/accountingVouchers';
import { inReportingPeriod } from '../utils/reportingPeriod';
import PageHeader from './PageHeader';
import { toast } from './Toast';
import { confirmAction } from './ConfirmModal';

const TABS = [
  { id: 'contra', label: 'Contra (F4)', icon: ArrowLeftRight },
  { id: 'journal', label: 'Journal (F7)', icon: BookOpen },
  { id: 'income', label: 'Income (Alt+I)', icon: TrendingUp },
  { id: 'payment', label: 'Payment (F5)', icon: CreditCard },
  { id: 'accounts', label: 'Chart of Accounts', icon: Layers },
];

export default function AccountingVouchers({ initialTab = 'contra' }) {
  const [tab, setTab] = useState(initialTab);
  const [vouchers, setVouchers] = useState([]);
  const [clients, setClients] = useState([]);
  const [profile, setProfile] = useState(null);
  const [period, setPeriod] = useState(() => getReportingPeriod());

  // Form states
  const [date, setDate] = useState(() => localToday());
  const [narration, setNarration] = useState('');
  const [refNo, setRefNo] = useState('');
  const [amount, setAmount] = useState('');
  const [fromAccount, setFromAccount] = useState('Cash');
  const [toAccount, setToAccount] = useState('Bank');
  const [accountName, setAccountName] = useState('');
  const [depositTo, setDepositTo] = useState('Cash');
  const [partyName, setPartyName] = useState('');
  const [paidFrom, setPaidFrom] = useState('Cash');
  const [lines, setLines] = useState([
    { accountName: '', debit: '', credit: '' },
    { accountName: '', debit: '', credit: '' },
  ]);

  useEffect(() => { setTab(initialTab); }, [initialTab]);

  useEffect(() => {
    const onPeriod = (e) => setPeriod(e.detail || getReportingPeriod());
    window.addEventListener(REPORTING_PERIOD_CHANGED_EVENT, onPeriod);
    return () => window.removeEventListener(REPORTING_PERIOD_CHANGED_EVENT, onPeriod);
  }, []);

  const load = async () => {
    const [v, c, p] = await Promise.all([
      getAllVouchers().catch(() => []),
      getAllClients().catch(() => []),
      getProfile().catch(() => null),
    ]);
    setVouchers(v || []);
    setClients(c || []);
    setProfile(p);
  };

  useEffect(() => { load(); }, []);

  const bankAccounts = useMemo(() => {
    const banks = ['Cash', 'Bank'];
    if (profile?.bankName) banks.push(profile.bankName);
    if (Array.isArray(profile?.bankAccounts)) {
      for (const b of profile.bankAccounts) {
        if (b?.bankName && !banks.includes(b.bankName)) banks.push(b.bankName);
      }
    }
    return banks;
  }, [profile]);

  const bKey = profile ? businessKeyOf(profile) : '';

  const visibleVouchers = useMemo(() => (
    vouchers
      .filter((v) => !bKey || !v.businessKey || v.businessKey === bKey)
      .filter((v) => inReportingPeriod(v.date, period))
      .filter((v) => (tab === 'accounts' ? true : v.type === tab))
  ), [vouchers, bKey, period, tab]);

  const duplicateParties = useMemo(() => {
    const ownClients = profile ? clients.filter(c => belongsToProfile(c, profile)) : clients;
    return findDuplicateParties(ownClients);
  }, [clients, profile]);

  const journalTotals = useMemo(() => {
    const dr = lines.reduce((s, l) => s + toPaise(l.debit), 0);
    const cr = lines.reduce((s, l) => s + toPaise(l.credit), 0);
    return { dr: fromPaise(dr), cr: fromPaise(cr), balanced: dr > 0 && dr === cr };
  }, [lines]);

  const handleSave = async (e) => {
    e.preventDefault();
    const payload = {
      type: tab,
      date,
      refNo,
      narration,
      businessKey: bKey,
      ...(tab === 'contra' ? { fromAccount, toAccount, amount: Number(amount) } : {}),
      ...(tab === 'income' ? { accountName, depositTo, amount: Number(amount) } : {}),
      ...(tab === 'payment' ? { partyName, paidFrom, amount: Number(amount) } : {}),
      ...(tab === 'journal' ? { lines: lines.map(l => ({ accountName: l.accountName, debit: Number(l.debit) || 0, credit: Number(l.credit) || 0 })) } : {}),
    };
    const problem = validateVoucher(payload);
    if (problem) {
      toast(problem, 'error');
      return;
    }
    try {
      await saveVoucher(payload);
      toast(`${tab.charAt(0).toUpperCase() + tab.slice(1)} voucher saved.`, 'success');
      setAmount('');
      setNarration('');
      setRefNo('');
      setAccountName('');
      setPartyName('');
      setLines([{ accountName: '', debit: '', credit: '' }, { accountName: '', debit: '', credit: '' }]);
      await load();
    } catch (err) {
      toast(err.message || 'Could not save voucher', 'error');
    }
  };

  const handleDelete = async (v) => {
    const ok = await confirmAction({ title: 'Delete voucher', message: `Delete ${v.type.toUpperCase()} voucher dated ${v.date} for ${formatCurrency(v.amount)}?`, confirmLabel: 'Delete', danger: true });
    if (!ok) return;
    await deleteVoucher(v.id);
    toast('Voucher deleted', 'success');
    await load();
  };

  return (
    <div className="page-container">
      <PageHeader title="Accounting Vouchers & Accounts" subtitle="Contra (F4), Journal (F7), Income (Alt+I), Payment (F5) & 26 Standard Groups" />

      <div className="tabs-bar" style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.id} type="button" className={`btn ${tab === t.id ? 'btn-primary' : 'btn-secondary'}`}
              style={{ fontSize: '0.82rem', padding: '0.42rem 0.75rem' }} onClick={() => setTab(t.id)}>
              <Icon size={15} /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'accounts' ? (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {duplicateParties.length > 0 && (
            <div className="notice notice-warn">
              <div>
                <strong>Possible Duplicate Parties Detected ({duplicateParties.length} group{duplicateParties.length !== 1 ? 's' : ''})</strong>
                <ul style={{ margin: '0.35rem 0 0', paddingLeft: '1.2rem', fontSize: '0.82rem' }}>
                  {duplicateParties.map((grp, i) => (
                    <li key={i}>{grp.map(p => p.name).join('  ↔  ')}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          <div className="card">
            <h3 className="section-title" style={{ marginTop: 0 }}>Standard Chart of Accounts (26 Groups)</h3>
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr><th>Group Name</th><th>Nature</th><th>Report Placement</th></tr>
                </thead>
                <tbody>
                  {STANDARD_ACCOUNT_GROUPS.map((g) => (
                    <tr key={g.id}>
                      <td><strong>{g.name}</strong></td>
                      <td style={{ textTransform: 'capitalize' }}>{g.nature}</td>
                      <td><code>{g.reportPosition}</code></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '1rem' }}>
          <form onSubmit={handleSave} className="card">
            <h3 className="section-title" style={{ marginTop: 0 }}>New {TABS.find(t => t.id === tab)?.label}</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
              <label className="form-group">
                <span className="form-label">Date</span>
                <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} required />
              </label>

              {tab === 'contra' && (
                <>
                  <label className="form-group">
                    <span className="form-label">From Account (Credit)</span>
                    <input list="bk-bank-list" className="input" value={fromAccount} onChange={(e) => setFromAccount(e.target.value)} required />
                  </label>
                  <label className="form-group">
                    <span className="form-label">To Account (Debit)</span>
                    <input list="bk-bank-list" className="input" value={toAccount} onChange={(e) => setToAccount(e.target.value)} required />
                  </label>
                  <label className="form-group">
                    <span className="form-label">Amount (₹)</span>
                    <input type="number" step="0.01" min="0.01" className="input" value={amount} onChange={(e) => setAmount(e.target.value)} required />
                  </label>
                </>
              )}

              {tab === 'income' && (
                <>
                  <label className="form-group">
                    <span className="form-label">Income Account / Category</span>
                    <input type="text" className="input" placeholder="e.g. Commission, Interest, Scrap Sale" value={accountName} onChange={(e) => setAccountName(e.target.value)} required />
                  </label>
                  <label className="form-group">
                    <span className="form-label">Deposit To</span>
                    <input list="bk-bank-list" className="input" value={depositTo} onChange={(e) => setDepositTo(e.target.value)} required />
                  </label>
                  <label className="form-group">
                    <span className="form-label">Amount (₹)</span>
                    <input type="number" step="0.01" min="0.01" className="input" value={amount} onChange={(e) => setAmount(e.target.value)} required />
                  </label>
                </>
              )}

              {tab === 'payment' && (
                <>
                  <label className="form-group">
                    <span className="form-label">Supplier / Party Name</span>
                    <input list="bk-party-list" className="input" placeholder="Party or Sister Branch" value={partyName} onChange={(e) => setPartyName(e.target.value)} required />
                  </label>
                  <label className="form-group">
                    <span className="form-label">Paid From</span>
                    <input list="bk-bank-list" className="input" value={paidFrom} onChange={(e) => setPaidFrom(e.target.value)} required />
                  </label>
                  <label className="form-group">
                    <span className="form-label">Amount (₹)</span>
                    <input type="number" step="0.01" min="0.01" className="input" value={amount} onChange={(e) => setAmount(e.target.value)} required />
                  </label>
                </>
              )}

              <label className="form-group">
                <span className="form-label">Reference No.</span>
                <input type="text" className="input" placeholder="Optional" value={refNo} onChange={(e) => setRefNo(e.target.value)} />
              </label>
            </div>

            <datalist id="bk-bank-list">
              {bankAccounts.map((b) => <option key={b} value={b} />)}
            </datalist>
            <datalist id="bk-party-list">
              {clients.map((c) => <option key={c.id || c.name} value={c.name} />)}
            </datalist>

            {tab === 'journal' && (
              <div style={{ marginTop: '0.75rem' }}>
                <table className="data-table">
                  <thead>
                    <tr><th>Account</th><th style={{ width: 140 }}>Debit (₹)</th><th style={{ width: 140 }}>Credit (₹)</th><th style={{ width: 48 }} /></tr>
                  </thead>
                  <tbody>
                    {lines.map((line, idx) => (
                      <tr key={idx}>
                        <td>
                          <input type="text" className="input" placeholder="Account / Ledger name" value={line.accountName}
                            onChange={(e) => setLines(prev => prev.map((r, i) => i === idx ? { ...r, accountName: e.target.value } : r))} />
                        </td>
                        <td>
                          <input type="number" step="0.01" min="0" className="input" value={line.debit}
                            onChange={(e) => setLines(prev => prev.map((r, i) => i === idx ? { ...r, debit: e.target.value, credit: e.target.value ? '' : r.credit } : r))} />
                        </td>
                        <td>
                          <input type="number" step="0.01" min="0" className="input" value={line.credit}
                            onChange={(e) => setLines(prev => prev.map((r, i) => i === idx ? { ...r, credit: e.target.value, debit: e.target.value ? '' : r.debit } : r))} />
                        </td>
                        <td>
                          {lines.length > 2 && (
                            <button type="button" className="icon-btn" onClick={() => setLines(prev => prev.filter((_, i) => i !== idx))} title="Remove line">
                              <Trash2 size={15} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setLines(prev => [...prev, { accountName: '', debit: '', credit: '' }])}>
                    <Plus size={14} /> Add Line
                  </button>
                  <div style={{ fontSize: '0.85rem', fontWeight: 600, color: journalTotals.balanced ? 'var(--success)' : 'var(--danger)' }}>
                    Total Dr: {formatCurrency(journalTotals.dr)} | Total Cr: {formatCurrency(journalTotals.cr)} {journalTotals.balanced ? '✓ Balanced' : '— Must match'}
                  </div>
                </div>
              </div>
            )}

            <label className="form-group" style={{ marginTop: '0.75rem' }}>
              <span className="form-label">Narration / Notes</span>
              <input type="text" className="input" placeholder="Optional narration" value={narration} onChange={(e) => setNarration(e.target.value)} />
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.75rem' }}>
              <button type="submit" className="btn btn-primary"><Plus size={16} /> Save Voucher</button>
            </div>
          </form>

          <div className="card">
            <h3 className="section-title" style={{ marginTop: 0 }}>Saved {tab.toUpperCase()} Vouchers ({visibleVouchers.length})</h3>
            {visibleVouchers.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No {tab} vouchers in the selected reporting period.</p>
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr><th>Date</th><th>Details</th><th>Ref</th><th className="text-right">Amount</th><th /></tr>
                  </thead>
                  <tbody>
                    {visibleVouchers.map((v) => (
                      <tr key={v.id}>
                        <td>{v.date}</td>
                        <td>
                          {v.type === 'contra' && `${v.fromAccount} → ${v.toAccount}`}
                          {v.type === 'income' && `${v.accountName} (→ ${v.depositTo || 'Cash'})`}
                          {v.type === 'payment' && `${v.partyName} (from ${v.paidFrom || 'Cash'})`}
                          {v.type === 'journal' && (v.lines || []).map(l => `${l.accountName} ${l.debit ? `Dr ${l.debit}` : `Cr ${l.credit}`}`).join(' · ')}
                          {v.narration && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{v.narration}</div>}
                        </td>
                        <td>{v.refNo || '—'}</td>
                        <td className="text-right"><strong>{formatCurrency(v.amount)}</strong></td>
                        <td className="text-right">
                          <button type="button" className="icon-btn" onClick={() => handleDelete(v)} title="Delete voucher"><Trash2 size={15} /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
