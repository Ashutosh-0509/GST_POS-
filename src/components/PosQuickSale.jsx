import { useState, useEffect, useMemo, useRef } from 'react';
import { ShoppingCart, PauseCircle, PlayCircle, Trash2, CheckCircle2, Banknote, Search, Plus } from 'lucide-react';
import {
  getAllProducts, getAllClients, getAllBills, getProfile, getNextInvoiceNumber, saveBill,
  getCashSessions, saveCashSession, getHeldBills, saveHeldBills,
} from '../store';
import { formatCurrency, localToday, businessKeyOf, belongsToProfile } from '../utils';
import {
  DENOMINATIONS, PAYMENT_MODES, parseScanInput, computePosCart,
  computeSplitPayment, computeDenominationsTotal, buildCashSessionSummary,
} from '../utils/posEngine';
import PageHeader from './PageHeader';
import { toast } from './Toast';

export default function PosQuickSale({ onOpenInvoice }) {
  const [products, setProducts] = useState([]);
  const [clients, setClients] = useState([]);
  const [bills, setBills] = useState([]);
  const [profile, setProfile] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [heldBills, setHeldBills] = useState(() => getHeldBills());

  const [scanText, setScanText] = useState('');
  const [cart, setCart] = useState([]);
  const [billDiscountPct, setBillDiscountPct] = useState(0);
  const [taxInclusive, setTaxInclusive] = useState(true);
  const [customerName, setCustomerName] = useState('Cash Sale');
  const [customerPhone, setCustomerPhone] = useState('');
  const [splits, setSplits] = useState([{ mode: 'cash', amount: '' }]);
  const [saving, setSaving] = useState(false);

  // Modals
  const [showHeldModal, setShowHeldModal] = useState(false);
  const [showSessionModal, setShowSessionModal] = useState(false);
  const [openingFloat, setOpeningFloat] = useState('1000');
  const [denomCounts, setDenomCounts] = useState({});

  const scanRef = useRef(null);

  const loadAll = async () => {
    const [p, c, b, prof, cs] = await Promise.all([
      getAllProducts().catch(() => []),
      getAllClients().catch(() => []),
      getAllBills().catch(() => []),
      getProfile().catch(() => null),
      getCashSessions().catch(() => []),
    ]);
    setProducts(p || []);
    setClients(c || []);
    setBills(b || []);
    setProfile(prof);
    setSessions(cs || []);
  };

  useEffect(() => {
    loadAll();
    scanRef.current?.focus();
  }, []);

  const bKey = profile ? businessKeyOf(profile) : '';
  const activeProducts = useMemo(
    () => (profile ? products.filter(p => belongsToProfile(p, profile)) : products),
    [products, profile],
  );
  const activeSession = useMemo(
    () => sessions.find(s => s.status === 'open' && (!bKey || !s.businessKey || s.businessKey === bKey)) || null,
    [sessions, bKey],
  );

  const cartSummary = useMemo(
    () => computePosCart(cart, billDiscountPct, taxInclusive),
    [cart, billDiscountPct, taxInclusive],
  );
  const splitSummary = useMemo(
    () => computeSplitPayment(cartSummary.grandTotalPaise, splits),
    [cartSummary.grandTotalPaise, splits],
  );

  const addProductToCart = (prod, qty = 1) => {
    if (!prod) return;
    setCart((prev) => {
      const idx = prev.findIndex(r => r.productId === prod.id);
      if (idx >= 0) {
        return prev.map((r, i) => i === idx ? { ...r, qty: r.qty + qty } : r);
      }
      return [
        ...prev,
        {
          productId: prod.id,
          name: prod.name,
          hsn: prod.hsn || '',
          unit: prod.unit || 'Pcs',
          qty,
          rate: Number(prod.rate ?? prod.price ?? 0),
          discountPct: Number(prod.defaultDiscountPct || 0),
          gstRate: Number(prod.gstRate ?? 0),
        },
      ];
    });
  };

  const handleScanSubmit = (e) => {
    e.preventDefault();
    const { qty, query } = parseScanInput(scanText);
    if (!query) return;
    const q = query.toLowerCase();
    const exact = activeProducts.find(
      p => String(p.barcode || '').toLowerCase() === q
        || String(p.sku || '').toLowerCase() === q
        || String(p.name || '').toLowerCase() === q,
    );
    const fuzzy = exact || activeProducts.find(
      p => String(p.name || '').toLowerCase().includes(q)
        || String(p.barcode || '').toLowerCase().includes(q),
    );
    if (!fuzzy) {
      toast(`No item found matching "${query}"`, 'warn');
      return;
    }
    addProductToCart(fuzzy, qty);
    setScanText('');
    scanRef.current?.focus();
  };

  const handlePhoneLookup = (phone) => {
    setCustomerPhone(phone);
    const clean = phone.replace(/\D/g, '');
    if (clean.length >= 6) {
      const match = clients.find(c => String(c.phone || '').replace(/\D/g, '').endsWith(clean));
      if (match) setCustomerName(match.name);
    }
  };

  const handleHoldBill = () => {
    if (cart.length === 0) return;
    const next = [
      { id: `hold_${Date.now()}`, at: new Date().toISOString(), customerName, customerPhone, cart, billDiscountPct },
      ...heldBills,
    ];
    saveHeldBills(next);
    setHeldBills(next);
    setCart([]);
    setCustomerName('Cash Sale');
    setCustomerPhone('');
    setBillDiscountPct(0);
    setSplits([{ mode: 'cash', amount: '' }]);
    toast('Bill parked in Held Bills', 'info');
  };

  const handleResumeBill = (held) => {
    setCart(held.cart || []);
    setCustomerName(held.customerName || 'Cash Sale');
    setCustomerPhone(held.customerPhone || '');
    setBillDiscountPct(held.billDiscountPct || 0);
    const remaining = heldBills.filter(h => h.id !== held.id);
    saveHeldBills(remaining);
    setHeldBills(remaining);
    setShowHeldModal(false);
    scanRef.current?.focus();
  };

  const handlePayAndSave = async () => {
    if (cart.length === 0) { toast('Add at least one item to bill', 'warn'); return; }
    setSaving(true);
    try {
      const today = localToday();
      const invType = profile?.compositionScheme ? 'bill-of-supply' : 'tax-invoice';
      const { number: invoiceNumber } = await getNextInvoiceNumber(
        profile?.compositionScheme ? 'BOS' : 'INV',
        { invoiceType: invType, businessKey: bKey, invoiceDate: today },
      );

      // Default split to full amount if user left it blank for fast 1-key checkout
      const effectiveSplits = splits.some(s => Number(s.amount) > 0)
        ? splits.filter(s => Number(s.amount) > 0).map(s => ({ mode: s.mode, amount: Number(s.amount) }))
        : [{ mode: 'cash', amount: cartSummary.grandTotal }];
      const primaryMode = effectiveSplits[0]?.mode || 'cash';
      const paidAmount = effectiveSplits.reduce((s, sp) => s + (sp.mode === 'credit' ? 0 : sp.amount), 0);

      const bill = {
        id: `bill_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        source: 'pos',
        cashSessionId: activeSession?.id || '',
        invoiceType: invType,
        businessKey: bKey,
        client: { name: customerName.trim() || 'Cash Sale', phone: customerPhone.trim() },
        details: { invoiceNumber, invoiceDate: today, dueDate: today },
        items: cartSummary.lines.map(l => ({
          productId: l.productId,
          name: l.name,
          hsn: l.hsn,
          unit: l.unit,
          qty: l.qty,
          rate: l.rate,
          discountPct: l.discountPct,
          gstRate: l.gstRate,
          taxableValue: l.taxable,
          total: l.total,
        })),
        totals: {
          subtotal: cartSummary.subtotal,
          taxTotal: cartSummary.taxTotal,
          roundOff: cartSummary.roundOff,
          grandTotal: cartSummary.grandTotal,
        },
        paymentSplits: effectiveSplits,
        paymentMode: primaryMode.toUpperCase(),
        amountPaid: Math.min(cartSummary.grandTotal, paidAmount),
        paymentStatus: paidAmount >= cartSummary.grandTotal ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid',
        createdAt: new Date().toISOString(),
      };

      await saveBill(bill);
      toast(`Saved POS Bill ${invoiceNumber} (${formatCurrency(cartSummary.grandTotal)})`, 'success');
      setCart([]);
      setCustomerName('Cash Sale');
      setCustomerPhone('');
      setBillDiscountPct(0);
      setSplits([{ mode: 'cash', amount: '' }]);
      await loadAll();
      scanRef.current?.focus();
    } catch (err) {
      toast(err.message || 'Could not save POS bill', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenSession = async (e) => {
    e.preventDefault();
    const s = {
      id: `cs_${Date.now().toString(36)}`,
      businessKey: bKey,
      status: 'open',
      openingFloat: Number(openingFloat) || 0,
      openedAt: new Date().toISOString(),
    };
    await saveCashSession(s);
    toast('Cash session opened', 'success');
    await loadAll();
  };

  const handleCloseSession = async () => {
    if (!activeSession) return;
    const counted = computeDenominationsTotal(denomCounts);
    const closed = {
      ...activeSession,
      status: 'closed',
      closingCounted: counted.total,
      denominations: denomCounts,
      closedAt: new Date().toISOString(),
    };
    await saveCashSession(closed);
    toast(`Cash session closed (Counted: ${formatCurrency(counted.total)})`, 'success');
    setDenomCounts({});
    await loadAll();
  };

  const sessionSummary = useMemo(
    () => (activeSession ? buildCashSessionSummary(activeSession, bills) : null),
    [activeSession, bills],
  );

  const searchMatches = useMemo(() => {
    const { query } = parseScanInput(scanText);
    if (!query) return activeProducts.slice(0, 8);
    const q = query.toLowerCase();
    return activeProducts.filter(
      p => String(p.name || '').toLowerCase().includes(q)
        || String(p.barcode || '').toLowerCase().includes(q)
        || String(p.sku || '').toLowerCase().includes(q),
    ).slice(0, 8);
  }, [scanText, activeProducts]);

  return (
    <div className="page-container">
      <PageHeader
        title="POS Quick Sale (Shift+F8)"
        subtitle={activeSession ? `Register Open · Float ${formatCurrency(activeSession.openingFloat)}` : 'Register not opened'}
        actions={
          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowSessionModal(true)}>
              <Banknote size={15} /> {activeSession ? 'Cash Session / Z-Report' : 'Open Register'}
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowHeldModal(true)}>
              <PlayCircle size={15} /> Held ({heldBills.length})
            </button>
            {onOpenInvoice && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenInvoice}>
                Full Invoice Form (F8)
              </button>
            )}
          </div>
        }
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 320px', gap: '1rem', alignItems: 'start' }}>
        {/* Left: Scanner + Cart */}
        <div style={{ display: 'grid', gap: '0.75rem' }}>
          <form onSubmit={handleScanSubmit} className="card" style={{ padding: '0.75rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <Search size={18} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
            <input
              ref={scanRef}
              type="text"
              className="input"
              style={{ flex: 1 }}
              placeholder="Scan barcode or type item name (use 3*ITEM for qty) and press Enter…"
              value={scanText}
              onChange={(e) => setScanText(e.target.value)}
            />
            <button type="submit" className="btn btn-primary btn-sm"><Plus size={15} /> Add</button>
          </form>

          {searchMatches.length > 0 && (
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
              {searchMatches.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => { addProductToCart(p, parseScanInput(scanText).qty); setScanText(''); scanRef.current?.focus(); }}
                >
                  {p.name} · {formatCurrency(p.rate ?? p.price ?? 0)}
                </button>
              ))}
            </div>
          )}

          <div className="card" style={{ padding: '0.75rem' }}>
            {cartSummary.lines.length === 0 ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                <ShoppingCart size={32} style={{ opacity: 0.4, marginBottom: '0.4rem' }} />
                <div>Scan a barcode or pick an item above to start billing.</div>
              </div>
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th style={{ width: 85 }}>Qty</th>
                      <th style={{ width: 95 }}>Rate</th>
                      <th style={{ width: 75 }}>Disc %</th>
                      <th className="text-right" style={{ width: 100 }}>Total</th>
                      <th style={{ width: 36 }} />
                    </tr>
                  </thead>
                  <tbody>
                    {cartSummary.lines.map((line, idx) => (
                      <tr key={line.productId || idx}>
                        <td>
                          <strong>{line.name}</strong>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>GST {line.gstRate}%</div>
                        </td>
                        <td>
                          <input type="number" min="0.01" step="1" className="input" style={{ padding: '0.25rem 0.4rem' }}
                            value={line.qty}
                            onChange={(e) => setCart(prev => prev.map((r, i) => i === idx ? { ...r, qty: Number(e.target.value) || 0 } : r))} />
                        </td>
                        <td>
                          <input type="number" min="0" step="0.01" className="input" style={{ padding: '0.25rem 0.4rem' }}
                            value={line.rate}
                            onChange={(e) => setCart(prev => prev.map((r, i) => i === idx ? { ...r, rate: Number(e.target.value) || 0 } : r))} />
                        </td>
                        <td>
                          <input type="number" min="0" max="100" step="0.5" className="input" style={{ padding: '0.25rem 0.4rem' }}
                            value={line.discountPct}
                            onChange={(e) => setCart(prev => prev.map((r, i) => i === idx ? { ...r, discountPct: Number(e.target.value) || 0 } : r))} />
                        </td>
                        <td className="text-right"><strong>{formatCurrency(line.total)}</strong></td>
                        <td>
                          <button type="button" className="icon-btn" onClick={() => setCart(prev => prev.filter((_, i) => i !== idx))} title="Remove">
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right: Customer + Totals + Split Payment */}
        <div className="card" style={{ display: 'grid', gap: '0.75rem', padding: '0.85rem' }}>
          <div style={{ display: 'grid', gap: '0.45rem' }}>
            <label className="form-group" style={{ margin: 0 }}>
              <span className="form-label">Customer Phone (optional)</span>
              <input type="tel" className="input" placeholder="Walk-in / phone lookup" value={customerPhone} onChange={(e) => handlePhoneLookup(e.target.value)} />
            </label>
            <label className="form-group" style={{ margin: 0 }}>
              <span className="form-label">Customer Name</span>
              <input type="text" className="input" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
            </label>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.8rem' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={taxInclusive} onChange={(e) => setTaxInclusive(e.target.checked)} />
                Rates include GST
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                Bill Disc %
                <input type="number" min="0" max="100" className="input" style={{ width: 64, padding: '0.2rem 0.35rem' }}
                  value={billDiscountPct} onChange={(e) => setBillDiscountPct(Number(e.target.value) || 0)} />
              </label>
            </div>
          </div>

          <div className="surface-card" style={{ padding: '0.65rem', fontSize: '0.85rem', display: 'grid', gap: '0.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Subtotal</span><span>{formatCurrency(cartSummary.subtotal)}</span></div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Tax</span><span>{formatCurrency(cartSummary.taxTotal)}</span></div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Round Off</span><span>{formatCurrency(cartSummary.roundOff)}</span></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.15rem', fontWeight: 700, borderTop: '1px solid var(--border-color)', paddingTop: '0.35rem', marginTop: '0.15rem' }}>
              <span>Payable</span><span>{formatCurrency(cartSummary.grandTotal)}</span>
            </div>
          </div>

          <div style={{ display: 'grid', gap: '0.4rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>Split Payment</span>
              <button type="button" className="btn-link" style={{ fontSize: '0.75rem' }}
                onClick={() => setSplits(prev => [...prev, { mode: 'upi', amount: '' }])}>+ Add mode</button>
            </div>
            {splits.map((sp, idx) => (
              <div key={idx} style={{ display: 'flex', gap: '0.35rem' }}>
                <select className="input" style={{ width: 110, padding: '0.3rem' }} value={sp.mode}
                  onChange={(e) => setSplits(prev => prev.map((r, i) => i === idx ? { ...r, mode: e.target.value } : r))}>
                  {PAYMENT_MODES.map(m => <option key={m} value={m}>{m.toUpperCase()}</option>)}
                </select>
                <input type="number" min="0" step="0.01" className="input" placeholder={String(cartSummary.grandTotal || '0')}
                  value={sp.amount}
                  onChange={(e) => setSplits(prev => prev.map((r, i) => i === idx ? { ...r, amount: e.target.value } : r))} />
              </div>
            ))}
            {splitSummary.changeDue > 0 && (
              <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--success)' }}>
                Change Due: {formatCurrency(splitSummary.changeDue)}
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
            <button type="button" className="btn btn-secondary" onClick={handleHoldBill} disabled={cart.length === 0}>
              <PauseCircle size={16} /> Hold
            </button>
            <button type="button" className="btn btn-primary" onClick={handlePayAndSave} disabled={saving || cart.length === 0}>
              <CheckCircle2 size={16} /> {saving ? 'Saving…' : 'Pay & Save'}
            </button>
          </div>
        </div>
      </div>

      {showHeldModal && (
        <div className="modal-overlay" onClick={() => setShowHeldModal(false)}>
          <div className="modal-content" style={{ maxWidth: '460px' }} onClick={e => e.stopPropagation()}>
            <h3 className="section-title" style={{ marginTop: 0 }}>Held Bills ({heldBills.length})</h3>
            {heldBills.length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>No held bills.</p>
            ) : (
              <div style={{ display: 'grid', gap: '0.5rem' }}>
                {heldBills.map(h => (
                  <div key={h.id} className="surface-card" style={{ padding: '0.6rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <strong>{h.customerName}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{(h.cart || []).length} items · {new Date(h.at).toLocaleTimeString()}</div>
                    </div>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => handleResumeBill(h)}>Resume</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {showSessionModal && (
        <div className="modal-overlay" onClick={() => setShowSessionModal(false)}>
          <div className="modal-content" style={{ maxWidth: '520px' }} onClick={e => e.stopPropagation()}>
            <h3 className="section-title" style={{ marginTop: 0 }}>Cash Session &amp; X/Z Report</h3>
            {!activeSession ? (
              <form onSubmit={handleOpenSession} style={{ display: 'grid', gap: '0.75rem' }}>
                <label className="form-group">
                  <span className="form-label">Opening Cash Float (₹)</span>
                  <input type="number" min="0" step="1" className="input" value={openingFloat} onChange={(e) => setOpeningFloat(e.target.value)} />
                </label>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setShowSessionModal(false)}>Cancel</button>
                  <button type="submit" className="btn btn-primary">Open Register</button>
                </div>
              </form>
            ) : (
              <div style={{ display: 'grid', gap: '0.75rem' }}>
                <div className="surface-card" style={{ padding: '0.65rem', fontSize: '0.84rem', display: 'grid', gap: '0.2rem' }}>
                  <div>Bills: <strong>{sessionSummary?.billCount || 0}</strong></div>
                  <div>Opening Float: <strong>{formatCurrency(sessionSummary?.openingFloat || 0)}</strong></div>
                  <div>Cash Sales: <strong>{formatCurrency(sessionSummary?.cashSales || 0)}</strong> | UPI: <strong>{formatCurrency(sessionSummary?.upiSales || 0)}</strong> | Card: <strong>{formatCurrency(sessionSummary?.cardSales || 0)}</strong></div>
                  <div>Expected Cash in Drawer: <strong>{formatCurrency(sessionSummary?.expectedCash || 0)}</strong></div>
                </div>
                <div>
                  <div style={{ fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}>Closing Denomination Count</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '0.35rem' }}>
                    {DENOMINATIONS.map(d => (
                      <label key={d} style={{ fontSize: '0.75rem' }}>
                        ₹{d}
                        <input type="number" min="0" className="input" style={{ padding: '0.2rem 0.35rem' }}
                          value={denomCounts[d] || ''}
                          onChange={(e) => setDenomCounts(prev => ({ ...prev, [d]: e.target.value }))} />
                      </label>
                    ))}
                  </div>
                  <div style={{ marginTop: '0.4rem', fontSize: '0.85rem', fontWeight: 600 }}>
                    Counted Total: {formatCurrency(computeDenominationsTotal(denomCounts).total)}
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setShowSessionModal(false)}>Keep Open</button>
                  <button type="button" className="btn btn-primary" onClick={handleCloseSession}>Close Register (Z-Report)</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
