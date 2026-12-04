import { useState, useEffect } from 'react';
import { X, ArrowLeftRight, CheckCircle, XCircle, PackageCheck, Users, KeyRound, Plus } from 'lucide-react';
import {
  getBranches, getStockTransfers, saveStockTransfer, getAllProducts,
  getStaffList, getStaffStatus, setupOwnerPin, recoverOwnerPin, verifyStaffPin, saveStaffMember, setActiveStaff, setStaffToken,
} from '../store';
import { validateStockTransfer, transitionTransfer, getBranchStockMap } from '../utils/branches';
import { STAFF_ROLES, validateStaffMember, canApproveTransfer } from '../utils/staffAuth';
import { toast } from './Toast';

export function BranchTransferModal({ activeStaff, onClose }) {
  const [branches, setBranches] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [products, setProducts] = useState([]);
  const [fromBranchId, setFromBranchId] = useState('br_1');
  const [toBranchId, setToBranchId] = useState('br_2');
  const [itemName, setItemName] = useState('');
  const [qty, setQty] = useState('1');
  const [approvalPin, setApprovalPin] = useState('');
  const [staffList, setStaffList] = useState([]);

  const load = async () => {
    const [b, t, p, s] = await Promise.all([
      getBranches().catch(() => []),
      getStockTransfers().catch(() => []),
      getAllProducts().catch(() => []),
      getStaffList().catch(() => []),
    ]);
    setBranches(b || []);
    setTransfers(t || []);
    setProducts(p || []);
    setStaffList(s || []);
  };

  useEffect(() => { load(); }, []);

  const branchName = (id) => branches.find(b => b.id === id)?.name || id;

  const handleRequest = async (e) => {
    e.preventDefault();
    const prod = products.find(p => String(p.name || '').toLowerCase() === itemName.trim().toLowerCase());
    const payload = {
      fromBranchId,
      toBranchId,
      requestedBy: activeStaff?.name || 'Staff',
      items: [{ productId: prod?.id || '', name: itemName.trim(), qty: Number(qty) || 0 }],
    };
    const problem = validateStockTransfer(payload);
    if (problem) { toast(problem, 'error'); return; }
    await saveStockTransfer(payload);
    toast('Stock transfer requested (awaiting Owner/Manager approval)', 'success');
    setItemName('');
    setQty('1');
    await load();
  };

  const handleTransition = async (tr, nextStatus) => {
    let approver = activeStaff;
    let overrideHeader = {};
    if ((nextStatus === 'approved' || nextStatus === 'rejected') && !canApproveTransfer(approver)) {
      try {
        const res = await verifyStaffPin(approvalPin);
        if (!canApproveTransfer(res.staff)) {
          toast('Only Owner or Branch Manager PIN can approve/reject transfers', 'error');
          return;
        }
        approver = res.staff;
        overrideHeader = { overridePin: approvalPin };
      } catch {
        toast('Enter a valid Owner or Branch Manager PIN above to approve/reject transfers', 'error');
        return;
      }
    }
    try {
      const updated = { ...transitionTransfer(tr, nextStatus, approver?.name || 'Owner'), ...overrideHeader };
      await saveStockTransfer(updated);
      toast(`Transfer marked ${nextStatus}`, 'success');
      setApprovalPin('');
      await load();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" style={{ maxWidth: '780px' }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
          <h3 className="section-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <ArrowLeftRight size={18} /> Branch Stock Transfers (Approval Required)
          </h3>
          <button type="button" className="icon-btn" onClick={onClose} title="Close"><X size={18} /></button>
        </div>

        <form onSubmit={handleRequest} className="surface-card" style={{ padding: '0.75rem', marginBottom: '0.85rem', display: 'grid', gridTemplateColumns: '1fr 1fr 1.2fr 80px auto', gap: '0.5rem', alignItems: 'end' }}>
          <label className="form-group" style={{ margin: 0 }}>
            <span className="form-label">From Branch</span>
            <select className="input" value={fromBranchId} onChange={e => setFromBranchId(e.target.value)}>
              {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
          <label className="form-group" style={{ margin: 0 }}>
            <span className="form-label">To Branch</span>
            <select className="input" value={toBranchId} onChange={e => setToBranchId(e.target.value)}>
              {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
          <label className="form-group" style={{ margin: 0 }}>
            <span className="form-label">Item</span>
            <input list="tr-item-list" className="input" placeholder="Product name" value={itemName} onChange={e => setItemName(e.target.value)} required />
            <datalist id="tr-item-list">
              {products.map(p => <option key={p.id || p.name} value={p.name} />)}
            </datalist>
          </label>
          <label className="form-group" style={{ margin: 0 }}>
            <span className="form-label">Qty</span>
            <input type="number" min="1" step="1" className="input" value={qty} onChange={e => setQty(e.target.value)} required />
          </label>
          <button type="submit" className="btn btn-primary btn-sm"><Plus size={14} /> Request</button>
        </form>

        {!canApproveTransfer(activeStaff) && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem', fontSize: '0.82rem' }}>
            <KeyRound size={15} />
            <span>Manager/Owner Approval PIN (required to approve):</span>
            <input type="password" className="input" style={{ width: 130, padding: '0.25rem 0.5rem' }} placeholder="4-8 digit PIN"
              value={approvalPin} onChange={e => setApprovalPin(e.target.value)} />
          </div>
        )}

        <div style={{ maxHeight: '280px', overflowY: 'auto', marginBottom: '0.85rem' }}>
          <table className="data-table">
            <thead>
              <tr><th>Route</th><th>Items</th><th>Status</th><th className="text-right">Actions</th></tr>
            </thead>
            <tbody>
              {transfers.length === 0 ? (
                <tr><td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No stock transfers yet.</td></tr>
              ) : transfers.map(tr => (
                <tr key={tr.id}>
                  <td><strong>{branchName(tr.fromBranchId)}</strong> → <strong>{branchName(tr.toBranchId)}</strong></td>
                  <td>{(tr.items || []).map(i => `${i.name} × ${i.qty}`).join(', ')}</td>
                  <td><span style={{ textTransform: 'capitalize', fontWeight: 600 }}>{tr.status}</span></td>
                  <td className="text-right" style={{ display: 'flex', gap: '0.3rem', justifyContent: 'flex-end' }}>
                    {tr.status === 'requested' && (
                      <>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => handleTransition(tr, 'approved')}><CheckCircle size={13} /> Approve</button>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleTransition(tr, 'rejected')}><XCircle size={13} /> Reject</button>
                      </>
                    )}
                    {tr.status === 'approved' && (
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => handleTransition(tr, 'received')}><PackageCheck size={13} /> Mark Received</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <details>
          <summary style={{ cursor: 'pointer', fontSize: '0.82rem', fontWeight: 600 }}>Consolidated Stock Across All {branches.length} Branches</summary>
          <div style={{ maxHeight: '200px', overflowY: 'auto', marginTop: '0.5rem' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Item</th>
                  {branches.map(b => <th key={b.id} className="text-right">{b.code}</th>)}
                </tr>
              </thead>
              <tbody>
                {products.slice(0, 50).map(p => {
                  const m = getBranchStockMap(p, branches, transfers);
                  return (
                    <tr key={p.id || p.name}>
                      <td>{p.name}</td>
                      {branches.map(b => <td key={b.id} className="text-right">{m[b.id] ?? 0}</td>)}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
      </div>
    </div>
  );
}

export function CashierSwitchModal({ activeStaff, onSwitch, onClose }) {
  const [staffList, setStaffList] = useState([]);
  const [needsOwnerSetup, setNeedsOwnerSetup] = useState(false);
  const [ownerName, setOwnerName] = useState('Owner');
  const [ownerPin, setOwnerPin] = useState('');
  const [shownRecoveryCode, setShownRecoveryCode] = useState('');
  const [showRecoverForm, setShowRecoverForm] = useState(false);
  const [recCode, setRecCode] = useState('');
  const [recNewPin, setRecNewPin] = useState('');
  const [pin, setPin] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState('cashier');
  const [newPin, setNewPin] = useState('');
  const [prefix, setPrefix] = useState('');

  const load = async () => {
    const [st, s] = await Promise.all([getStaffStatus().catch(() => ({ needsOwnerSetup: false })), getStaffList().catch(() => [])]);
    setNeedsOwnerSetup(!!st?.needsOwnerSetup);
    setStaffList(s || []);
  };
  useEffect(() => { load(); }, []);

  const handleSetupOwner = async (e) => {
    e.preventDefault();
    try {
      const res = await setupOwnerPin(ownerName.trim() || 'Owner', ownerPin.trim());
      setStaffToken(res.token);
      setActiveStaff(res.staff);
      onSwitch(res.staff);
      if (res.recoveryCode) setShownRecoveryCode(res.recoveryCode);
      toast('Owner PIN configured! Save your one-time recovery code.', 'success');
      setOwnerPin('');
      await load();
    } catch (err) {
      toast(err.message || 'Could not set Owner PIN', 'error');
    }
  };

  const handleRecoverOwner = async (e) => {
    e.preventDefault();
    try {
      const res = await recoverOwnerPin(recCode, recNewPin);
      setStaffToken(res.token);
      setActiveStaff(res.staff);
      onSwitch(res.staff);
      setShowRecoverForm(false);
      setRecCode('');
      setRecNewPin('');
      if (res.nextRecoveryCode) setShownRecoveryCode(res.nextRecoveryCode);
      toast('Owner PIN reset! Save your new one-time recovery code.', 'success');
    } catch (err) {
      toast(err.message || 'Invalid recovery code', 'error');
    }
  };

  const handlePinLogin = async (e) => {
    e.preventDefault();
    try {
      const res = await verifyStaffPin(pin);
      setStaffToken(res.token);
      setActiveStaff(res.staff);
      onSwitch(res.staff);
      toast(`Switched to ${res.staff.name} (${res.staff.role})`, 'success');
      onClose();
    } catch {
      toast('Invalid staff PIN', 'error');
    }
  };

  const handleAddStaff = async (e) => {
    e.preventDefault();
    const payload = { name: name.trim(), role, pin: newPin.trim(), seriesPrefix: prefix.trim().toUpperCase() };
    const problem = validateStaffMember(payload);
    if (problem) { toast(problem, 'error'); return; }
    await saveStaffMember(payload);
    toast(`Added ${payload.name}`, 'success');
    setName(''); setNewPin(''); setPrefix(''); setShowAdd(false);
    await load();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" style={{ maxWidth: '460px' }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
          <h3 className="section-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Users size={18} /> Switch Cashier / Staff (Shared PC)
          </h3>
          <button type="button" className="icon-btn" onClick={onClose} title="Close"><X size={18} /></button>
        </div>

        <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 0 }}>
          Current user: <strong>{activeStaff?.name || 'Owner'}</strong> ({activeStaff?.role || 'owner'})
        </p>

        {shownRecoveryCode && (
          <div className="notice notice-warn" style={{ marginBottom: '0.85rem' }}>
            <div>
              <strong>Save Your One-Time Owner Recovery Code (shown once):</strong>
              <div style={{ fontSize: '1.1rem', fontFamily: 'monospace', fontWeight: 700, margin: '0.35rem 0' }}>{shownRecoveryCode}</div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>Print</button>{' '}
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setShownRecoveryCode('')}>I Saved It</button>
            </div>
          </div>
        )}

        {needsOwnerSetup ? (
          <form onSubmit={handleSetupOwner} className="surface-card" style={{ padding: '0.75rem', marginBottom: '0.85rem', display: 'grid', gap: '0.5rem' }}>
            <strong style={{ fontSize: '0.85rem' }}>First-Run Security: Set Owner PIN</strong>
            <input type="text" className="input" placeholder="Owner Name" value={ownerName} onChange={e => setOwnerName(e.target.value)} required />
            <input type="password" className="input" placeholder="Choose 4-8 digit Owner PIN" value={ownerPin} onChange={e => setOwnerPin(e.target.value)} autoFocus required />
            <button type="submit" className="btn btn-primary btn-sm">Set Owner PIN</button>
          </form>
        ) : (
          <div style={{ marginBottom: '0.85rem' }}>
            <form onSubmit={handlePinLogin} style={{ display: 'flex', gap: '0.5rem' }}>
              <input type="password" className="input" placeholder="Enter 4-8 digit staff PIN" value={pin} onChange={e => setPin(e.target.value)} autoFocus required />
              <button type="submit" className="btn btn-primary btn-sm">Switch</button>
            </form>
            <button type="button" className="btn-link" style={{ fontSize: '0.75rem', marginTop: '0.35rem' }} onClick={() => setShowRecoverForm(v => !v)}>
              {showRecoverForm ? 'Hide recovery' : 'Forgot Owner PIN? Use Recovery Code'}
            </button>
            {showRecoverForm && (
              <form onSubmit={handleRecoverOwner} className="surface-card" style={{ padding: '0.6rem', marginTop: '0.45rem', display: 'grid', gap: '0.4rem' }}>
                <input type="text" className="input" placeholder="Recovery Code (REC-XXXX-XXXX)" value={recCode} onChange={e => setRecCode(e.target.value)} required />
                <input type="password" className="input" placeholder="New 4-8 digit Owner PIN" value={recNewPin} onChange={e => setRecNewPin(e.target.value)} required />
                <button type="submit" className="btn btn-primary btn-sm">Reset Owner PIN</button>
              </form>
            )}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
          <strong style={{ fontSize: '0.82rem' }}>Staff Accounts ({staffList.length})</strong>
          <button type="button" className="btn-link" style={{ fontSize: '0.78rem' }} onClick={() => setShowAdd(v => !v)}>
            {showAdd ? 'Cancel' : '+ Add Cashier / Manager'}
          </button>
        </div>

        {showAdd && (
          <form onSubmit={handleAddStaff} className="surface-card" style={{ padding: '0.65rem', marginBottom: '0.65rem', display: 'grid', gap: '0.45rem' }}>
            <input type="text" className="input" placeholder="Name (e.g. Kiran)" value={name} onChange={e => setName(e.target.value)} required />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.4rem' }}>
              <select className="input" value={role} onChange={e => setRole(e.target.value)}>
                {STAFF_ROLES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
              <input type="text" className="input" placeholder="Prefix (KIRAN)" value={prefix} onChange={e => setPrefix(e.target.value)} />
              <input type="password" className="input" placeholder="PIN (4-8 digits)" value={newPin} onChange={e => setNewPin(e.target.value)} required />
            </div>
            <button type="submit" className="btn btn-primary btn-sm">Save Staff</button>
          </form>
        )}

        <div style={{ maxHeight: '160px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: '6px' }}>
          <table className="data-table">
            <thead><tr><th>Name</th><th>Role</th><th>Series Prefix</th></tr></thead>
            <tbody>
              {staffList.map(s => (
                <tr key={s.id}><td><strong>{s.name}</strong></td><td>{s.role}</td><td>{s.seriesPrefix || '—'}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
