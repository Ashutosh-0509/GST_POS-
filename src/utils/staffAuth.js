// Staff & Shared-PC Quick Cashier Switching + Role-Based Access Control
// (No default 0000 PIN: Owner must set PIN on first run; PINs are scrypt-hashed on server)

export const STAFF_ROLES = [
  { id: 'owner', label: 'Owner', canApproveTransfer: true, canCancelBill: true, maxDiscountPct: 100 },
  { id: 'manager', label: 'Branch Manager', canApproveTransfer: true, canCancelBill: true, maxDiscountPct: 50 },
  { id: 'cashier', label: 'Cashier', canApproveTransfer: false, canCancelBill: false, maxDiscountPct: 15 },
  { id: 'ca', label: 'Accountant / CA', canApproveTransfer: false, canCancelBill: false, maxDiscountPct: 0 },
];

export const DEFAULT_STAFF = [];

export function canApproveTransfer(staff) {
  if (!staff) return false;
  return staff.role === 'owner' || staff.role === 'manager';
}

export function canCancelOrDeleteBill(staff) {
  if (!staff) return false;
  return staff.role === 'owner' || staff.role === 'manager';
}

export function maxDiscountForStaff(staff) {
  const r = STAFF_ROLES.find(x => x.id === staff?.role);
  return r ? r.maxDiscountPct : 15;
}

export function checkDiscountAllowed(staff, discountPct = 0) {
  const max = maxDiscountForStaff(staff);
  return (Number(discountPct) || 0) <= max;
}

export function sanitizeStaff(s) {
  if (!s) return null;
  const { pin: _pin, pinHash: _hash, ...safe } = s;
  return safe;
}

export function validateStaffMember(s, { requirePin = true } = {}) {
  if (!s || typeof s !== 'object') return 'Invalid staff record';
  if (!String(s.name || '').trim()) return 'Staff name is required';
  if (!STAFF_ROLES.some(r => r.id === s.role)) return 'Select a valid role';
  if (requirePin || s.pin) {
    const pin = String(s.pin || '').trim();
    if (!/^\d{4,8}$/.test(pin)) return 'PIN must be 4 to 8 digits';
  }
  return '';
}
