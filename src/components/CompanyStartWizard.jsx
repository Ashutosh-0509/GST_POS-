import { useState } from 'react';
import { Building2, FolderOpen, FlaskConical, Plus, ArrowLeft, RotateCcw } from 'lucide-react';
import { saveProfile, saveBusinessProfile, getAllProfilesWithHidden, setBusinessType as saveSelectedBusinessType, getEnabledModules, setEnabledModules } from '../store';
import { validateTaxId, getStatesForCountry, decodeGstin } from '../utils';
import { BUSINESS_TYPES, applyBusinessType } from '../utils/businessTypes';
import { toast } from './Toast';

const GST_SCHEMES = ['Regular', 'Composition', 'Unregistered'];

export default function CompanyStartWizard({ profiles = [], onComplete, onClose }) {
  const [mode, setMode] = useState('start'); // 'start' | 'create' | 'open'
  const [list, setList] = useState(profiles);
  const [busy, setBusy] = useState(false);

  // F2 Create Company fields
  const [businessName, setBusinessName] = useState('');
  const [country, setCountry] = useState('India');
  const [businessType, setBusinessType] = useState(BUSINESS_TYPES[0]?.id || 'retail_shop');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [state, setState] = useState('Maharashtra');
  const [gstScheme, setGstScheme] = useState('Composition');
  const [gstin, setGstin] = useState('');
  const [compositionRate, setCompositionRate] = useState('1');
  const [finYearStart, setFinYearStart] = useState('04-01');
  const [toggles, setToggles] = useState({
    warehouseEnabled: false,
    secondaryUnitEnabled: true,
    batchExpiryEnabled: false,
    serialNumberEnabled: false,
  });

  const handleGstinChange = (val) => {
    const clean = val.toUpperCase().trim();
    setGstin(clean);
    if (clean.length >= 2 && country === 'India') {
      const decoded = decodeGstin?.(clean);
      if (decoded?.state) setState(decoded.state);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!businessName.trim()) { toast('Business name is required', 'error'); return; }
    if (gstScheme !== 'Unregistered' && gstin.trim()) {
      const err = validateTaxId(gstin.trim(), country);
      if (err) { toast(err, 'error'); return; }
    }
    setBusy(true);
    try {
      const profile = {
        businessName: businessName.trim(),
        country,
        businessType,
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        state,
        gstScheme,
        compositionScheme: gstScheme === 'Composition',
        compositionRate: gstScheme === 'Composition' ? Number(compositionRate) || 1 : 0,
        gstin: gstScheme === 'Unregistered' ? '' : gstin.trim(),
        finYearStart,
        toggles,
      };
      await saveProfile(profile);
      await saveBusinessProfile(profile).catch(() => {});
      saveSelectedBusinessType(businessType);
      setEnabledModules(applyBusinessType(businessType, getEnabledModules()));
      await fetch('/api/companies/init-defaults', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile }),
      }).catch(() => {});
      localStorage.setItem('freegstbill_onboarded', '1');
      toast(`Created company "${profile.businessName}"`, 'success');
      onComplete(profile);
    } catch (err) {
      toast(err.message || 'Failed to create company', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenExisting = async (bp) => {
    setBusy(true);
    try {
      const loaded = { ...bp };
      delete loaded.id; delete loaded.hidden; delete loaded.isActive;
      await saveProfile(loaded);
      localStorage.setItem('freegstbill_onboarded', '1');
      onComplete(loaded);
    } finally {
      setBusy(false);
    }
  };

  const handleOpenSample = async (reset = false) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/companies/load-sample${reset ? '?reset=1' : ''}`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load sample company');
      localStorage.setItem('freegstbill_onboarded', '1');
      toast(reset ? 'Sample company reset' : 'Opened Sample Company (read-only demo)', 'info');
      onComplete(data.profile);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const refreshProfiles = async () => {
    const all = await getAllProfilesWithHidden().catch(() => []);
    setList(all || []);
    setMode('open');
  };

  const states = getStatesForCountry ? getStatesForCountry(country) : ['Maharashtra', 'Gujarat', 'Karnataka', 'Delhi'];

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)', padding: '1.5rem' }}>
      <div className="card" style={{ width: '100%', maxWidth: mode === 'create' ? '680px' : '540px', padding: '1.75rem' }}>
        {mode === 'start' && (
          <div style={{ display: 'grid', gap: '1rem' }}>
            <div style={{ textAlign: 'center' }}>
              <h2 style={{ margin: '0 0 0.35rem' }}>Billbook Pro — Get Started</h2>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                Choose how you want to open your books:
              </p>
            </div>
            <button type="button" className="btn btn-primary" style={{ justifyContent: 'flex-start', padding: '0.9rem 1rem', fontSize: '0.95rem' }} onClick={() => setMode('create')}>
              <Plus size={20} /> <span><strong>Create Company</strong> — Set up a new business profile</span>
            </button>
            <button type="button" className="btn btn-secondary" style={{ justifyContent: 'flex-start', padding: '0.9rem 1rem', fontSize: '0.95rem' }} onClick={refreshProfiles}>
              <FolderOpen size={20} /> <span><strong>Open Existing Company</strong> — Select from saved companies ({list.length})</span>
            </button>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" className="btn btn-secondary" style={{ flex: 1, justifyContent: 'flex-start', padding: '0.9rem 1rem', fontSize: '0.95rem' }} disabled={busy} onClick={() => handleOpenSample(false)}>
                <FlaskConical size={20} /> <span><strong>Open Sample Company</strong> — Read-only demo (20 items, 30 bills)</span>
              </button>
              <button type="button" className="btn btn-secondary" title="Reset Sample Company data" disabled={busy} onClick={() => handleOpenSample(true)}>
                <RotateCcw size={18} />
              </button>
            </div>
            {onClose && (
              <button type="button" className="btn-link" style={{ justifySelf: 'center', fontSize: '0.85rem' }} onClick={onClose}>
                Cancel
              </button>
            )}
          </div>
        )}

        {mode === 'open' && (
          <div style={{ display: 'grid', gap: '0.85rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <button type="button" className="icon-btn" onClick={() => setMode('start')}><ArrowLeft size={18} /></button>
              <h3 style={{ margin: 0 }}>Open Existing Company</h3>
            </div>
            {list.length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>No saved companies found yet. Create a new company first.</p>
            ) : (
              <div style={{ display: 'grid', gap: '0.5rem', maxHeight: '320px', overflowY: 'auto' }}>
                {list.map((bp, i) => (
                  <button key={bp.id || i} type="button" className="surface-card"
                    style={{ padding: '0.75rem', textAlign: 'left', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid var(--border-color)' }}
                    onClick={() => handleOpenExisting(bp)}>
                    <div>
                      <strong>{bp.businessName}</strong>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        {bp.state || 'India'} · {bp.gstScheme || (bp.compositionScheme ? 'Composition' : 'Regular')} {bp.gstin ? `· ${bp.gstin}` : ''}
                      </div>
                    </div>
                    <Building2 size={18} />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {mode === 'create' && (
          <form onSubmit={handleCreate} style={{ display: 'grid', gap: '0.85rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <button type="button" className="icon-btn" onClick={() => setMode('start')}><ArrowLeft size={18} /></button>
              <h3 style={{ margin: 0 }}>Create Company</h3>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
              <label className="form-group">
                <span className="form-label">Business Name *</span>
                <input type="text" className="input" value={businessName} onChange={e => setBusinessName(e.target.value)} required />
              </label>
              <label className="form-group">
                <span className="form-label">Business Type</span>
                <select className="input" value={businessType} onChange={e => setBusinessType(e.target.value)}>
                  {BUSINESS_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
                </select>
              </label>
              <label className="form-group">
                <span className="form-label">Country</span>
                <input type="text" className="input" value={country} onChange={e => setCountry(e.target.value)} />
              </label>
              <label className="form-group">
                <span className="form-label">State</span>
                <select className="input" value={state} onChange={e => setState(e.target.value)}>
                  {states.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
              <label className="form-group">
                <span className="form-label">Phone</span>
                <input type="tel" className="input" value={phone} onChange={e => setPhone(e.target.value)} />
              </label>
              <label className="form-group">
                <span className="form-label">Email</span>
                <input type="email" className="input" value={email} onChange={e => setEmail(e.target.value)} />
              </label>
            </div>
            <label className="form-group">
              <span className="form-label">Address</span>
              <input type="text" className="input" value={address} onChange={e => setAddress(e.target.value)} />
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 110px 120px', gap: '0.6rem' }}>
              <label className="form-group">
                <span className="form-label">GST Scheme</span>
                <select className="input" value={gstScheme} onChange={e => setGstScheme(e.target.value)}>
                  {GST_SCHEMES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
              <label className="form-group">
                <span className="form-label">GSTIN</span>
                <input type="text" className="input" disabled={gstScheme === 'Unregistered'} placeholder="27AAAAA0000A1Z5" value={gstin} onChange={e => handleGstinChange(e.target.value)} />
              </label>
              <label className="form-group">
                <span className="form-label">Comp. %</span>
                <input type="number" step="0.5" min="0" className="input" disabled={gstScheme !== 'Composition'} value={compositionRate} onChange={e => setCompositionRate(e.target.value)} />
              </label>
              <label className="form-group">
                <span className="form-label">FY Start</span>
                <input type="text" className="input" value={finYearStart} onChange={e => setFinYearStart(e.target.value)} />
              </label>
            </div>
            <div className="surface-card" style={{ padding: '0.65rem', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem', fontSize: '0.84rem' }}>
              <label style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                <input type="checkbox" checked={toggles.warehouseEnabled} onChange={e => setToggles(p => ({ ...p, warehouseEnabled: e.target.checked }))} />
                Warehouse management
              </label>
              <label style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                <input type="checkbox" checked={toggles.secondaryUnitEnabled} onChange={e => setToggles(p => ({ ...p, secondaryUnitEnabled: e.target.checked }))} />
                Secondary unit (Box = 12 Pcs)
              </label>
              <label style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                <input type="checkbox" checked={toggles.batchExpiryEnabled} onChange={e => setToggles(p => ({ ...p, batchExpiryEnabled: e.target.checked }))} />
                Batch / Expiry
              </label>
              <label style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                <input type="checkbox" checked={toggles.serialNumberEnabled} onChange={e => setToggles(p => ({ ...p, serialNumberEnabled: e.target.checked }))} />
                Serial number
              </label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setMode('start')}>Back</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Creating…' : 'Create Company'}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
