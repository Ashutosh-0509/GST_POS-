// F1: Sample Company Generator (~20 items, ~30 vouchers, read-only-by-default demo)

export const SAMPLE_PROFILE = {
  id: 'sample_demo_co',
  businessName: 'Sample Apparel Store (Demo)',
  country: 'India',
  businessType: 'Retailer',
  state: 'Maharashtra',
  gstScheme: 'Composition',
  compositionScheme: true,
  compositionRate: 1,
  gstin: '27AAAAA0000A1Z5',
  address: 'Main Market Road, Akole, Maharashtra 422601',
  phone: '9800000000',
  email: 'demo@billbookpro.local',
  finYearStart: '04-01',
  isSampleCompany: true,
  readOnly: true,
  toggles: {
    warehouseEnabled: false,
    secondaryUnitEnabled: true,
    batchExpiryEnabled: false,
    serialNumberEnabled: false,
  },
};

export function buildSampleItems() {
  const names = [
    'JEA_JNS_710_SAM BL', 'JEA_JNS_712_BLK', 'JEA_JNS_715_IND', 'JEA_JNS_720_GRY',
    'SHT_FRM_450_WHT', 'SHT_FRM_455_SKY', 'SHT_CAS_520_CHK', 'SHT_CAS_540_OLV',
    'TSH_PLO_350_NVY', 'TSH_PLO_350_RED', 'TSH_RNK_299_BLK', 'TSH_RNK_299_WHT',
    'KRT_ETH_890_CRM', 'KRT_ETH_950_MRN', 'TRS_FRM_799_BLK', 'TRS_FRM_799_KHK',
    'ACC_BLT_250_BRN', 'ACC_SCK_099_BLK', 'JKT_DNM_1499_BLU', 'HDY_WNT_999_CHR',
  ];
  return names.map((name, idx) => ({
    id: `sample_item_${idx + 1}`,
    name,
    code: name,
    hsn: idx < 16 ? '6203' : '6217',
    unit: 'Pcs',
    rate: 300 + (idx % 6) * 150,
    purchaseRate: 200 + (idx % 6) * 100,
    mrp: 350 + (idx % 6) * 150,
    gstRate: 0,
    stock: 25 + (idx % 15),
    reorderQty: 10,
    category: name.split('_')[0],
    businessKey: 'sample_demo_co',
  }));
}

export function buildSampleBills() {
  const bills = [];
  for (let i = 1; i <= 30; i += 1) {
    const day = String(((i - 1) % 28) + 1).padStart(2, '0');
    const qty = (i % 3) + 1;
    const rate = 450 + (i % 4) * 150;
    const total = qty * rate;
    bills.push({
      id: `sample_bill_${i}`,
      source: 'pos',
      invoiceType: 'bill-of-supply',
      businessKey: 'sample_demo_co',
      client: { name: i % 4 === 0 ? 'Ram Private Limited' : 'Cash Sale' },
      details: { invoiceNumber: `DEMO-${String(i).padStart(3, '0')}`, invoiceDate: `2026-11-${day}`, dueDate: `2026-11-${day}` },
      items: [{ productId: `sample_item_${((i - 1) % 20) + 1}`, name: 'JEA_JNS_710_SAM BL', qty, rate, gstRate: 0, total }],
      totals: { subtotal: total, taxTotal: 0, roundOff: 0, grandTotal: total },
      paymentSplits: [{ mode: i % 3 === 0 ? 'upi' : 'cash', amount: total }],
      paymentStatus: 'paid',
      amountPaid: total,
      createdAt: `2026-11-${day}T10:00:00.000Z`,
    });
  }
  return bills;
}
