import { useState } from 'react';
import { X, Save } from 'lucide-react';
import { saveProduct } from '../store';
import { getAllUnits } from '../utils';
import { toast } from './Toast';

/**
 * F4: Compact F2-shortcut modal to inline-create an item inside a voucher
 * and return with the newly created item selected.
 */
export default function QuickItemModal({ show, initialName = '', onClose, onCreated }) {
  const units = getAllUnits();
  const [form, setForm] = useState({
    name: initialName,
    hsn: '',
    unit: 'Pcs',
    purchasePrice: '',
    sellingPrice: '',
    mrp: '',
    taxPercent: '18',
    openingStock: '',
    minOrderQty: '',
  });
  const [saving, setSaving] = useState(false);

  if (!show) return null;

  const set = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

  const handleSave = async (e) => {
    e?.preventDefault();
    const name = form.name.trim();
    if (!name) { toast('Item name is required', 'warning'); return; }
    setSaving(true);
    try {
      const sellingPrice = Number(form.sellingPrice) || 0;
      const purchasePrice = Number(form.purchasePrice) || 0;
      const openingStock = form.openingStock !== '' ? Number(form.openingStock) : undefined;
      const minOrderQty = form.minOrderQty !== '' ? Number(form.minOrderQty) : undefined;
      const payload = {
        kind: 'goods',
        name,
        hsn: form.hsn.trim(),
        unit: form.unit || 'Pcs',
        purchasePrice,
        sellingPrice,
        rate: sellingPrice,
        mrp: form.mrp !== '' ? Number(form.mrp) : undefined,
        taxPercent: Number(form.taxPercent) || 0,
        openingStock,
        stock: openingStock,
        minOrderQty,
        reorderQty: minOrderQty,
      };
      const res = await saveProduct(payload);
      const created = { ...payload, id: res?.id || payload.id };
      toast(`Item "${name}" created`, 'success');
      onCreated?.(created);
      onClose?.();
    } catch {
      toast('Failed to create item', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-center mb-3">
          <h3 className="section-title" style={{ margin: 0 }}>Quick Create Item (F2)</h3>
          <button type="button" className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>
        <form onSubmit={handleSave} className="grid grid-cols-2 gap-3">
          <div className="form-group" style={{ gridColumn: 'span 2' }}>
            <label className="form-label">Item Name *</label>
            <input autoFocus type="text" className="form-input" value={form.name}
              onChange={(e) => set('name', e.target.value)} placeholder="e.g. Maggi 70g" />
          </div>
          <div className="form-group">
            <label className="form-label">HSN Code</label>
            <input type="text" className="form-input" value={form.hsn}
              onChange={(e) => set('hsn', e.target.value)} placeholder="e.g. 1902" />
          </div>
          <div className="form-group">
            <label className="form-label">Unit</label>
            <select className="form-input" value={form.unit} onChange={(e) => set('unit', e.target.value)}>
              {units.map((u) => <option key={u.label} value={u.label}>{u.label}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Purchase Rate</label>
            <input type="number" step="any" min="0" className="form-input" value={form.purchasePrice}
              onChange={(e) => set('purchasePrice', e.target.value)} placeholder="0.00" />
          </div>
          <div className="form-group">
            <label className="form-label">Sales Rate *</label>
            <input type="number" step="any" min="0" className="form-input" value={form.sellingPrice}
              onChange={(e) => set('sellingPrice', e.target.value)} placeholder="0.00" />
          </div>
          <div className="form-group">
            <label className="form-label">MRP</label>
            <input type="number" step="any" min="0" className="form-input" value={form.mrp}
              onChange={(e) => set('mrp', e.target.value)} placeholder="0.00" />
          </div>
          <div className="form-group">
            <label className="form-label">GST %</label>
            <input type="number" step="any" min="0" max="100" className="form-input" value={form.taxPercent}
              onChange={(e) => set('taxPercent', e.target.value)} placeholder="18" />
          </div>
          <div className="form-group">
            <label className="form-label">Opening Stock</label>
            <input type="number" step="any" min="0" className="form-input" value={form.openingStock}
              onChange={(e) => set('openingStock', e.target.value)} placeholder="0" />
          </div>
          <div className="form-group">
            <label className="form-label">Min Order Qty</label>
            <input type="number" step="any" min="0" className="form-input" value={form.minOrderQty}
              onChange={(e) => set('minOrderQty', e.target.value)} placeholder="0" />
          </div>
          <div className="flex gap-2 justify-end mt-2" style={{ gridColumn: 'span 2' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={15} /> {saving ? 'Saving…' : 'Create & Select'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
