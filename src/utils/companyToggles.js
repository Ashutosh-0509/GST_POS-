// F2 Company Feature Toggles: controls which optional fields appear on Item Master, Vouchers & Reports.
export function visibleItemFields(profile = {}) {
  const t = profile?.toggles || profile || {};
  return {
    warehouse: !!t.warehouseEnabled,
    secondaryUnit: t.secondaryUnitEnabled !== undefined ? !!t.secondaryUnitEnabled : true,
    batchExpiry: !!t.batchExpiryEnabled,
    serialNumber: !!t.serialNumberEnabled,
  };
}
