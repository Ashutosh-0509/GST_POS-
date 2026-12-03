import { useState } from 'react';
import { Save, Plus, Trash2 } from 'lucide-react';
import {
  getCustomerGroups, saveCustomerGroups,
  getLoyaltyRules, saveLoyaltyRules,
  getGiftCardRules, saveGiftCardRules,
} from '../store';
import { DEFAULT_CUSTOMER_GROUPS } from '../utils/loyaltyAndOffers';
import { toast } from './Toast';

export default function OfferRulesSettings() {
  const [groups, setGroups] = useState(() => getCustomerGroups() || DEFAULT_CUSTOMER_GROUPS);
  const [loyalty, setLoyalty] = useState(() => getLoyaltyRules());
  const [giftRules, setGiftRules] = useState(() => getGiftCardRules());

  const handleSave = (e) => {
    e.preventDefault();
    saveCustomerGroups(groups);
    saveLoyaltyRules({
      rupeesPerPoint: Math.max(1, Number(loyalty.rupeesPerPoint) || 100),
      rupeePerPoint: Math.max(0.1, Number(loyalty.rupeePerPoint) || 1),
      expiryDays: Math.max(0, Number(loyalty.expiryDays) || 0),
    });
    saveGiftCardRules({
      validityDays: Math.max(0, Number(giftRules.validityDays) || 365),
      minAmount: Math.max(1, Number(giftRules.minAmount) || 100),
      maxAmount: Math.max(1, Number(giftRules.maxAmount) || 25000),
    });
    toast('Saved customer groups, loyalty & gift card rules', 'success');
  };

  return (
    <form onSubmit={handleSave} className="card" id="section-offers" style={{ display: 'grid', gap: '1rem' }}>
      <h3 className="section-title" style={{ margin: 0 }}>Customer Groups, Loyalty &amp; Gift Card Rules</h3>

      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
          <strong style={{ fontSize: '0.85rem' }}>Customer Groups &amp; Default Discounts</strong>
          <button type="button" className="btn btn-secondary btn-sm"
            onClick={() => setGroups(prev => [...prev, { id: `grp_${Date.now()}`, name: 'New Group', discountPct: 5 }])}>
            <Plus size={14} /> Add Group
          </button>
        </div>
        <table className="data-table">
          <thead><tr><th>Group Name</th><th style={{ width: 130 }}>Discount %</th><th style={{ width: 44 }} /></tr></thead>
          <tbody>
            {groups.map((g, idx) => (
              <tr key={g.id || idx}>
                <td>
                  <input type="text" className="input" value={g.name}
                    onChange={e => setGroups(prev => prev.map((r, i) => i === idx ? { ...r, name: e.target.value } : r))} />
                </td>
                <td>
                  <input type="number" min="0" max="100" step="0.5" className="input" value={g.discountPct}
                    onChange={e => setGroups(prev => prev.map((r, i) => i === idx ? { ...r, discountPct: Number(e.target.value) || 0 } : r))} />
                </td>
                <td>
                  <button type="button" className="icon-btn" onClick={() => setGroups(prev => prev.filter((_, i) => i !== idx))} title="Remove">
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
        <label className="form-group">
          <span className="form-label">Earn 1 Point Per (₹)</span>
          <input type="number" min="1" className="input" value={loyalty.rupeesPerPoint}
            onChange={e => setLoyalty(prev => ({ ...prev, rupeesPerPoint: e.target.value }))} />
        </label>
        <label className="form-group">
          <span className="form-label">Redeem Value (₹ / Point)</span>
          <input type="number" min="0.1" step="0.1" className="input" value={loyalty.rupeePerPoint}
            onChange={e => setLoyalty(prev => ({ ...prev, rupeePerPoint: e.target.value }))} />
        </label>
        <label className="form-group">
          <span className="form-label">Points Expiry (Days, 0 = Never)</span>
          <input type="number" min="0" className="input" value={loyalty.expiryDays}
            onChange={e => setLoyalty(prev => ({ ...prev, expiryDays: e.target.value }))} />
        </label>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
        <label className="form-group">
          <span className="form-label">Gift Card Validity (Days)</span>
          <input type="number" min="0" className="input" value={giftRules.validityDays}
            onChange={e => setGiftRules(prev => ({ ...prev, validityDays: e.target.value }))} />
        </label>
        <label className="form-group">
          <span className="form-label">Min Gift Card Amount (₹)</span>
          <input type="number" min="1" className="input" value={giftRules.minAmount}
            onChange={e => setGiftRules(prev => ({ ...prev, minAmount: e.target.value }))} />
        </label>
        <label className="form-group">
          <span className="form-label">Max Gift Card Amount (₹)</span>
          <input type="number" min="1" className="input" value={giftRules.maxAmount}
            onChange={e => setGiftRules(prev => ({ ...prev, maxAmount: e.target.value }))} />
        </label>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="submit" className="btn btn-primary btn-sm"><Save size={15} /> Save Offer Rules</button>
      </div>
    </form>
  );
}
