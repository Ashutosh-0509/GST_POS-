import { useState } from 'react';
import { Lock, ShieldCheck, KeyRound } from 'lucide-react';
import { setupOwnerPin, recoverOwnerPin, verifyStaffPin, setStaffToken, setActiveStaff } from '../store';
import { toast } from './Toast';

/**
 * Full-screen blocking authentication gate:
 * - First-run (no staff): forces Owner PIN setup + one-time recovery code.
 * - Existing staff: forces PIN login on every app launch & after 5-min idle lock.
 */
export default function AuthGateScreen({ needsOwnerSetup, businessName = '', onUnlocked }) {
  const [ownerName, setOwnerName] = useState('Owner');
  const [ownerPin, setOwnerPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pendingUnlock, setPendingUnlock] = useState(null); // { staff, token, recoveryCode }
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showRecover, setShowRecover] = useState(false);
  const [recCode, setRecCode] = useState('');
  const [recNewPin, setRecNewPin] = useState('');

  const handleSetupOwner = async (e) => {
    e.preventDefault();
    setError('');
    if (!/^\d{4,8}$/.test(ownerPin.trim())) {
      setError('Owner PIN must be 4 to 8 digits.');
      return;
    }
    if (ownerPin.trim() !== confirmPin.trim()) {
      setError('PINs do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await setupOwnerPin(ownerName.trim() || 'Owner', ownerPin.trim());
      setStaffToken(res.token);
      setActiveStaff(res.staff);
      if (res.recoveryCode) {
        setPendingUnlock({ staff: res.staff, token: res.token, recoveryCode: res.recoveryCode });
      } else {
        onUnlocked(res.staff, res.token);
      }
    } catch (err) {
      setError(err.message || 'Could not set Owner PIN');
    } finally {
      setBusy(false);
    }
  };

  const handlePinUnlock = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await verifyStaffPin(pin.trim());
      setStaffToken(res.token);
      setActiveStaff(res.staff);
      setPin('');
      onUnlocked(res.staff, res.token);
    } catch (err) {
      setError(err.message || 'Invalid PIN');
    } finally {
      setBusy(false);
    }
  };

  const handleRecover = async (e) => {
    e.preventDefault();
    setError('');
    if (!/^\d{4,8}$/.test(recNewPin.trim())) {
      setError('New Owner PIN must be 4 to 8 digits.');
      return;
    }
    setBusy(true);
    try {
      const res = await recoverOwnerPin(recCode.trim(), recNewPin.trim());
      setStaffToken(res.token);
      setActiveStaff(res.staff);
      toast('Owner PIN reset successfully', 'success');
      if (res.nextRecoveryCode) {
        setPendingUnlock({ staff: res.staff, token: res.token, recoveryCode: res.nextRecoveryCode });
      } else {
        onUnlocked(res.staff, res.token);
      }
    } catch (err) {
      setError(err.message || 'Invalid recovery code');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-testid="auth-gate-screen"
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem',
        background: 'var(--bg-primary)',
      }}
    >
      <div className="glass-panel" style={{ width: '100%', maxWidth: '420px', padding: '1.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.5rem' }}>
          <div style={{
            width: 38, height: 38, borderRadius: 10,
            background: 'var(--primary)', color: '#fff',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            {needsOwnerSetup ? <ShieldCheck size={20} /> : <Lock size={20} />}
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>JS Billbook</h2>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              {businessName || (needsOwnerSetup ? 'Owner Security Setup' : 'Locked — Enter PIN')}
            </div>
          </div>
        </div>

        {error && (
          <div className="notice notice-danger" role="alert" style={{ marginBottom: '0.85rem', fontSize: '0.82rem' }}>
            {error}
          </div>
        )}

        {pendingUnlock ? (
          <div>
            <div className="notice notice-warn" style={{ marginBottom: '1rem' }}>
              <div>
                <strong>Save Your One-Time Recovery Code</strong>
                <p style={{ margin: '0.35rem 0', fontSize: '0.8rem' }}>
                  This code is shown once. Keep it safe to recover your Owner PIN if forgotten.
                </p>
                <div
                  data-testid="owner-recovery-code"
                  style={{
                    fontFamily: 'monospace', fontSize: '1rem', fontWeight: 700,
                    padding: '0.5rem', borderRadius: 6, background: 'var(--bg-secondary)',
                    marginTop: '0.4rem', userSelect: 'all',
                  }}
                >
                  {pendingUnlock.recoveryCode}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary" onClick={() => window.print()}>Print</button>
              <button
                type="button"
                className="btn btn-primary"
                data-testid="recovery-saved-continue"
                onClick={() => onUnlocked(pendingUnlock.staff, pendingUnlock.token)}
              >
                I Saved It — Continue
              </button>
            </div>
          </div>
        ) : needsOwnerSetup ? (
          <form onSubmit={handleSetupOwner} style={{ display: 'grid', gap: '0.75rem', marginTop: '0.75rem' }}>
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              Set an Owner PIN to protect your company books and approvals.
            </p>
            <div className="form-group">
              <label className="form-label">Owner Name</label>
              <input type="text" className="form-input" value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)} required />
            </div>
            <div className="form-group">
              <label className="form-label">Owner PIN (4–8 digits) *</label>
              <input type="password" inputMode="numeric" className="form-input"
                data-testid="setup-owner-pin"
                value={ownerPin} onChange={(e) => setOwnerPin(e.target.value)}
                placeholder="Enter 4-8 digit PIN" autoFocus required />
            </div>
            <div className="form-group">
              <label className="form-label">Confirm Owner PIN *</label>
              <input type="password" inputMode="numeric" className="form-input"
                data-testid="setup-owner-pin-confirm"
                value={confirmPin} onChange={(e) => setConfirmPin(e.target.value)}
                placeholder="Re-enter PIN" required />
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy} data-testid="setup-owner-submit">
              {busy ? 'Setting up…' : 'Set Owner PIN & Continue'}
            </button>
          </form>
        ) : showRecover ? (
          <form onSubmit={handleRecover} style={{ display: 'grid', gap: '0.75rem', marginTop: '0.75rem' }}>
            <div className="form-group">
              <label className="form-label">Recovery Code</label>
              <input type="text" className="form-input" value={recCode}
                onChange={(e) => setRecCode(e.target.value)}
                placeholder="REC-XXXX-XXXX-XXXX-XXXX" autoFocus required />
            </div>
            <div className="form-group">
              <label className="form-label">New Owner PIN (4–8 digits)</label>
              <input type="password" inputMode="numeric" className="form-input" value={recNewPin}
                onChange={(e) => setRecNewPin(e.target.value)} placeholder="New PIN" required />
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'space-between' }}>
              <button type="button" className="btn btn-secondary" onClick={() => { setShowRecover(false); setError(''); }}>
                Back to PIN
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                <KeyRound size={15} /> Reset Owner PIN
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handlePinUnlock} style={{ display: 'grid', gap: '0.75rem', marginTop: '0.75rem' }}>
            <div className="form-group">
              <label className="form-label">Enter Staff / Owner PIN</label>
              <input type="password" inputMode="numeric" className="form-input"
                data-testid="lock-pin-input"
                value={pin} onChange={(e) => setPin(e.target.value)}
                placeholder="4-8 digit PIN" autoFocus required />
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy} data-testid="lock-pin-submit">
              {busy ? 'Verifying…' : 'Unlock JS Billbook'}
            </button>
            <button type="button" className="btn-link" style={{ fontSize: '0.78rem', justifySelf: 'start' }}
              onClick={() => { setShowRecover(true); setError(''); }}>
              Forgot Owner PIN? Use Recovery Code
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
