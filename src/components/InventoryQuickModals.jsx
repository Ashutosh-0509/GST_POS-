import { useState, useEffect, useMemo, useRef } from 'react';
import { X, Search, FolderTree, Package } from 'lucide-react';
import { getAllProducts, getProfile, getBranches, getStockTransfers } from '../store';
import { formatCurrency, belongsToProfile, trackedStock } from '../utils';
import { extractCategories, filterStockEnquiry } from '../utils/inventoryExtensions';
import { getBranchStockMap } from '../utils/branches';

const CUSTOM_CATS_KEY = 'gst_customCategories';

export function CategoryManagerModal({ onClose, onOpenInventory }) {
  const [products, setProducts] = useState([]);
  const [customCats, setCustomCats] = useState(() => {
    try { return JSON.parse(localStorage.getItem(CUSTOM_CATS_KEY) || '[]'); } catch { return []; }
  });
  const [newCat, setNewCat] = useState('');
  const [newSub, setNewSub] = useState('');

  useEffect(() => {
    getAllProducts().then(p => setProducts(p || [])).catch(() => {});
  }, []);

  const categories = useMemo(() => extractCategories(products, customCats), [products, customCats]);

  const handleAdd = (e) => {
    e.preventDefault();
    const cat = newCat.trim();
    if (!cat) return;
    const sub = newSub.trim();
    const next = [...customCats, { name: cat, subcategory: sub }];
    setCustomCats(next);
    try { localStorage.setItem(CUSTOM_CATS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    setNewCat('');
    setNewSub('');
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" style={{ maxWidth: '540px' }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
          <h3 className="section-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <FolderTree size={18} /> Manage Categories &amp; Subcategories <kbd style={{ fontSize: '0.72rem' }}>Alt+M</kbd>
          </h3>
          <button type="button" className="icon-btn" onClick={onClose} title="Close"><X size={18} /></button>
        </div>

        <form onSubmit={handleAdd} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '0.5rem', marginBottom: '0.85rem' }}>
          <input type="text" className="input" placeholder="Category (e.g. Jeans)" value={newCat} onChange={e => setNewCat(e.target.value)} required />
          <input type="text" className="input" placeholder="Subcategory (optional)" value={newSub} onChange={e => setNewSub(e.target.value)} />
          <button type="submit" className="btn btn-primary btn-sm">Add</button>
        </form>

        <div style={{ maxHeight: '320px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: '6px' }}>
          {categories.length === 0 ? (
            <p style={{ padding: '1rem', color: 'var(--text-muted)', margin: 0, fontSize: '0.85rem' }}>No categories yet.</p>
          ) : (
            <table className="data-table">
              <thead><tr><th>Category</th><th>Subcategories</th></tr></thead>
              <tbody>
                {categories.map(c => (
                  <tr key={c.name}>
                    <td><strong>{c.name}</strong></td>
                    <td>{c.subcategories.length ? c.subcategories.join(', ') : <span style={{ color: 'var(--text-muted)' }}>—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.75rem' }}>
          {onOpenInventory && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => { onClose(); onOpenInventory(); }}>
              Open Products Screen
            </button>
          )}
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}

export function StockEnquiryModal({ onClose }) {
  const [products, setProducts] = useState([]);
  const [profile, setProfile] = useState(null);
  const [branches, setBranches] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    Promise.all([
      getAllProducts().catch(() => []),
      getProfile().catch(() => null),
      getBranches().catch(() => []),
      getStockTransfers().catch(() => []),
    ]).then(([p, prof, b, t]) => {
      setProducts(p || []);
      setProfile(prof);
      setBranches(b || []);
      setTransfers(t || []);
    });
    inputRef.current?.focus();
  }, []);

  const ownProducts = useMemo(
    () => (profile ? products.filter(p => belongsToProfile(p, profile)) : products),
    [products, profile],
  );
  const matches = useMemo(() => filterStockEnquiry(ownProducts, query), [ownProducts, query]);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" style={{ maxWidth: '720px' }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
          <h3 className="section-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Package size={18} /> Item Stock Level Enquiry <kbd style={{ fontSize: '0.72rem' }}>Alt+S</kbd>
          </h3>
          <button type="button" className="icon-btn" onClick={onClose} title="Close"><X size={18} /></button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
          <Search size={16} style={{ color: 'var(--text-muted)' }} />
          <input ref={inputRef} type="text" className="input" placeholder="Search by item name, code, barcode, HSN or category (e.g. jns 710)…"
            value={query} onChange={e => setQuery(e.target.value)} />
        </div>

        <div style={{ maxHeight: '380px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: '6px' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Category</th>
                {branches.map(b => <th key={b.id} className="text-right">{b.code}</th>)}
                <th className="text-right">Total Stock</th>
                <th className="text-right">Sale Rate</th>
                <th className="text-right">MRP</th>
              </tr>
            </thead>
            <tbody>
              {matches.length === 0 ? (
                <tr><td colSpan={5 + branches.length} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '1rem' }}>No matching items</td></tr>
              ) : matches.slice(0, 100).map((p) => {
                const qty = trackedStock(p);
                const low = p.reorderQty && qty <= Number(p.reorderQty);
                const bMap = getBranchStockMap(p, branches, transfers);
                return (
                  <tr key={p.id || p.name}>
                    <td>
                      <strong>{p.name}</strong>
                      {(p.barcode || p.sku) && <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{p.sku || p.barcode}</div>}
                    </td>
                    <td>{p.category || '—'}</td>
                    {branches.map(b => <td key={b.id} className="text-right">{bMap[b.id] ?? 0}</td>)}
                    <td className="text-right" style={{ color: qty <= 0 || low ? 'var(--danger)' : undefined, fontWeight: 600 }}>
                      {qty} {p.unit || ''}
                    </td>
                    <td className="text-right">{formatCurrency(p.rate ?? p.price ?? 0)}</td>
                    <td className="text-right">{p.mrp ? formatCurrency(p.mrp) : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
