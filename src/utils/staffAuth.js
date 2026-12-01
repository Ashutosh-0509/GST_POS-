// Staff & Shared-PC Quick Cashier Switching + Manager Approval PIN
// (Client Q: 2-3 billers per branch, 1 shared PC per branch)

export const STAFF_ROLES = [
  { id: 'owner', label: 'Owner', canApproveTransfer: true, maxDiscountPct: 100 },
  { id: 'manager', label: 'Branch Manager', canApproveTransfer: true, maxDiscountPct: 50 },
  { id: 'cashier', label: 'Cashier', canApproveTransfer: false, maxDiscountPct: 15 },
  { id: 'ca', label: 'Accountant / CA', canApproveTransfer: false, maxDiscountPct: 0 },
];

export const DEFAULT_STAFF = [
  { id: 'st_owner', name: 'Owner', role: 'owner', branchId: '', seriesPrefix: 'OWN', pin: '0000' },
];

export function canApproveTransfer(staff) {
  if (!staff) return false;
  return staff.role === 'owner' || staff.role === 'manager';
}

export function maxDiscountForStaff(staff) {
  const r = STAFF_ROLES.find(x => x.id === staff?.role);
  return r ? r.maxDiscountPct : 15;
}

export function validateStaffMember(s) {
  if (!s || typeof s !== 'object') return 'Invalid staff record';
  if (!String(s.name || '').trim()) return 'Staff name is required';
  if (!STAFF_ROLES.some(r => r.id === s.role)) return 'Select a valid role';
  const pin = String(s.pin || '').trim();
  if (!/^\d{4,8}$/.test(pin)) return 'PIN must be 4 to 8 digits';
  return '';
}

export function findStaffByPin(staffList = [], pin = '') {
  const clean = String(pin || '').trim();
  if (!clean) return null;
  return staffList.find(s => String(s.pin || '').trim() === clean) || null;
}
