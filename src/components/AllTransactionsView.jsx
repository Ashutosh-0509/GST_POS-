import { useState, useEffect, useMemo } from 'react';
import { Search, Download, ListFilter } from 'lucide-react';
import {
  getAllBills, getAllPurchases, getAllReceipts, getAllExpenses, getAllVouchers,
  getAllPurchaseOrders, getAllDebitNotes, getProfile,
  getReportingPeriod, REPORTING_PERIOD_CHANGED_EVENT,
} from '../store';
import { formatCurrency, businessKeyOf, belongsToProfile } from '../utils';
import { inReportingPeriod } from '../utils/reportingPeriod';
import PageHeader from './PageHeader';

const TYPES = [
  { id: 'all', label: 'All Types' },
  { id: 'sale', label: 'Sales / Invoice' },
  { id: 'estimate', label: 'Estimate / Quotation' },
  { id: 'credit-note', label: 'Credit Note / Sales Return' },
  { id: 'purchase', label: 'Purchase' },
  { id: 'purchase-order', label: 'Purchase Order' },
  { id: 'debit-note', label: 'Debit Note / Purchase Return' },
  { id: 'receipt', label: 'Receipt' },
  { id: 'payment', label: 'Payment' },
  { id: 'contra', label: 'Contra' },
  { id: 'journal', label: 'Journal' },
  { id: 'expense', label: 'Expense' },
  { id: 'income', label: 'Income' },
];

export default function AllTransactionsView({ onEditInvoice, onOpenView }) {
  const [rows, setRows] = useState([]);
  const [period, setPeriod] = useState(() => getReportingPeriod());
  const [typeFilter, setTypeFilter] = useState('all');
  const [partyQuery, setPartyQuery] = useState('');
  const [userQuery, setUserQuery] = useState('');
  const [minAmt, setMinAmt] = useState('');
  const [maxAmt, setMaxAmt] = useState('');

  useEffect(() => {
    const onP = (e) => setPeriod(e.detail || getReportingPeriod());
    window.addEventListener(REPORTING_PERIOD_CHANGED_EVENT, onP);
    return () => window.removeEventListener(REPORTING_PERIOD_CHANGED_EVENT, onP);
  }, []);

  useEffect(() => {
    Promise.all([
      getAllBills().catch(() => []),
      getAllPurchases().catch(() => []),
      getAllReceipts().catch(() => []),
      getAllExpenses().catch(() => []),
      getAllVouchers().catch(() => []),
      getAllPurchaseOrders().catch(() => []),
      getAllDebitNotes().catch(() => []),
      getProfile().catch(() => null),
    ]).then(([bills, purchases, receipts, expenses, vouchers, pos, dns, prof]) => {
      const bKey = prof ? businessKeyOf(prof) : '';
      const out = [];

      for (const b of bills || []) {
        if (prof && !belongsToProfile(b, prof)) continue;
        const t = b.invoiceType === 'quotation' ? 'estimate'
          : b.invoiceType === 'credit-note' ? 'credit-note'
          : 'sale';
        out.push({
          id: b.id,
          type: t,
          typeLabel: b.invoiceType || 'tax-invoice',
          date: b.details?.invoiceDate || b.date || '',
          number: b.details?.invoiceNumber || b.invoiceNumber || '—',
          party: b.client?.name || 'Cash Sale',
          amount: Number(b.totals?.grandTotal ?? b.total ?? 0),
          user: b.cashierName || 'Owner',
          raw: b,
          kind: 'bill',
        });
      }

      for (const p of purchases || []) {
        if (prof && !belongsToProfile(p, prof)) continue;
        out.push({
          id: p.id,
          type: 'purchase',
          typeLabel: 'Purchase',
          date: p.date || p.billDate || '',
          number: p.billNumber || p.invoiceNumber || '—',
          party: p.supplierName || p.vendorName || 'Supplier',
          amount: Number(p.totals?.grandTotal ?? p.total ?? p.amount ?? 0),
          user: p.createdBy || 'Owner',
          raw: p,
          kind: 'purchase',
        });
      }

      for (const po of pos || []) {
        if (prof && !belongsToProfile(po, prof)) continue;
        out.push({
          id: po.id,
          type: 'purchase-order',
          typeLabel: 'Purchase Order',
          date: po.date || '',
          number: po.poNumber || '—',
          party: po.supplierName || 'Supplier',
          amount: Number(po.total ?? 0),
          user: 'Owner',
          raw: po,
          kind: 'purchase-order',
        });
      }

      for (const dn of dns || []) {
        if (prof && !belongsToProfile(dn, prof)) continue;
        out.push({
          id: dn.id,
          type: 'debit-note',
          typeLabel: 'Debit Note',
          date: dn.date || '',
          number: dn.dnNumber || '—',
          party: dn.supplierName || 'Supplier',
          amount: Number(dn.total ?? 0),
          user: 'Owner',
          raw: dn,
          kind: 'debit-note',
        });
      }

      for (const r of receipts || []) {
        if (prof && !belongsToProfile(r, prof)) continue;
        out.push({
          id: r.id,
          type: 'receipt',
          typeLabel: 'Receipt',
          date: r.date || '',
          number: r.receiptNumber || '—',
          party: r.clientName || 'Customer',
          amount: Number(r.amount ?? 0),
          user: 'Owner',
          raw: r,
          kind: 'receipt',
        });
      }

      for (const ex of expenses || []) {
        if (prof && !belongsToProfile(ex, prof)) continue;
        out.push({
          id: ex.id,
          type: 'expense',
          typeLabel: 'Expense',
          date: ex.date || '',
          number: ex.refNo || '—',
          party: ex.vendor || ex.category || 'Expense',
          amount: Number(ex.amount ?? 0),
          user: 'Owner',
          raw: ex,
          kind: 'expense',
        });
      }

      for (const v of vouchers || []) {
        if (bKey && v.businessKey && v.businessKey !== bKey) continue;
        out.push({
          id: v.id,
          type: v.type,
          typeLabel: String(v.type || '').toUpperCase(),
          date: v.date || '',
          number: v.refNo || v.number || '—',
          party: v.partyName || v.accountName || `${v.fromAccount || ''} → ${v.toAccount || ''}`.trim() || '—',
          amount: Number(v.amount ?? 0),
          user: v.cashierName || 'Owner',
          raw: v,
          kind: 'voucher',
        });
      }

      out.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      setRows(out);
    });
  }, []);

  const filtered = useMemo(() => {
    const pq = partyQuery.trim().toLowerCase();
    const uq = userQuery.trim().toLowerCase();
    const min = minAmt !== '' ? Number(minAmt) : null;
    const max = maxAmt !== '' ? Number(maxAmt) : null;
    return rows.filter((r) => {
      if (!inReportingPeriod(r.date, period)) return false;
      if (typeFilter !== 'all' && r.type !== typeFilter) return false;
      if (pq && !`${r.party} ${r.number}`.toLowerCase().includes(pq)) return false;
      if (uq && !String(r.user || '').toLowerCase().includes(uq)) return false;
      if (min !== null && r.amount < min) return false;
      if (max !== null && r.amount > max) return false;
      return true;
    });
  }, [rows, period, typeFilter, partyQuery, userQuery, minAmt, maxAmt]);

  const handleRowOpen = (r) => {
    if (r.kind === 'bill' && onEditInvoice) onEditInvoice(r.raw);
    else if (r.kind === 'purchase' || r.kind === 'purchase-order' || r.kind === 'debit-note') onOpenView?.('purchases');
    else if (r.kind === 'receipt') onOpenView?.('receipts');
    else if (r.kind === 'expense') onOpenView?.('expenses');
    else if (r.kind === 'voucher') onOpenView?.('vouchers');
  };

  const exportCsv = () => {
    const header = ['Date', 'Type', 'Number', 'Party / Details', 'User', 'Amount'];
    const lines = [header.join(',')];
    for (const r of filtered) {
      lines.push([r.date, r.typeLabel, `"${String(r.number).replace(/"/g, '""')}"`, `"${String(r.party).replace(/"/g, '""')}"`, r.user, r.amount].join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `All-Transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalAmount = filtered.reduce((s, r) => s + r.amount, 0);

  return (
    <div className="page-container">
      <PageHeader
        title="All Transactions (Alt+T)"
        subtitle={`${filtered.length} transaction${filtered.length !== 1 ? 's' : ''} · Double-click any row to open`}
        actions={
          <button type="button" className="btn btn-secondary btn-sm" onClick={exportCsv}>
            <Download size={15} /> Export CSV
          </button>
        }
      />

      <div className="card" style={{ marginBottom: '0.85rem', padding: '0.75rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.5rem' }}>
        <label className="form-group" style={{ margin: 0 }}>
          <span className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}><ListFilter size={13} /> Type</span>
          <select className="input" value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
            {TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </label>
        <label className="form-group" style={{ margin: 0 }}>
          <span className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}><Search size={13} /> Party / Number</span>
          <input type="text" className="input" placeholder="Search party or no." value={partyQuery} onChange={e => setPartyQuery(e.target.value)} />
        </label>
        <label className="form-group" style={{ margin: 0 }}>
          <span className="form-label">User / Cashier</span>
          <input type="text" className="input" placeholder="e.g. Owner, Kiran" value={userQuery} onChange={e => setUserQuery(e.target.value)} />
        </label>
        <label className="form-group" style={{ margin: 0 }}>
          <span className="form-label">Min Amount</span>
          <input type="number" className="input" placeholder="0" value={minAmt} onChange={e => setMinAmt(e.target.value)} />
        </label>
        <label className="form-group" style={{ margin: 0 }}>
          <span className="form-label">Max Amount</span>
          <input type="number" className="input" placeholder="Any" value={maxAmt} onChange={e => setMaxAmt(e.target.value)} />
        </label>
      </div>

      <div className="card">
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr><th>Date</th><th>Type</th><th>Number</th><th>Party / Details</th><th>User</th><th className="text-right">Amount</th></tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '1.25rem' }}>No transactions match the selected filters.</td></tr>
              ) : filtered.map((r) => (
                <tr key={`${r.kind}_${r.id}`} onDoubleClick={() => handleRowOpen(r)} style={{ cursor: 'pointer' }} title="Double-click to open">
                  <td>{r.date || '—'}</td>
                  <td><span style={{ textTransform: 'capitalize' }}>{r.typeLabel}</span></td>
                  <td>{r.number}</td>
                  <td><strong>{r.party}</strong></td>
                  <td>{r.user}</td>
                  <td className="text-right"><strong>{formatCurrency(r.amount)}</strong></td>
                </tr>
              ))}
              {filtered.length > 0 && (
                <tr style={{ fontWeight: 700, borderTop: '2px solid var(--border-color)' }}>
                  <td colSpan={5}>Total ({filtered.length} rows)</td>
                  <td className="text-right">{formatCurrency(totalAmount)}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
