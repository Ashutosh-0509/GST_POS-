// Section 4 — Inventory Extensions: Categories/Subcategories (Alt+M),
// Stock Level Enquiry (Alt+S), and Size x Colour Variant Matrix (IN-02, IN-03, IN-05)

export function extractCategories(products = [], customCategories = []) {
  const map = new Map();
  const add = (cat, sub) => {
    const c = String(cat || '').trim();
    if (!c) return;
    if (!map.has(c)) map.set(c, new Set());
    const s = String(sub || '').trim();
    if (s) map.get(c).add(s);
  };
  for (const p of products) add(p?.category, p?.subcategory);
  for (const c of customCategories) {
    if (typeof c === 'string') add(c, '');
    else if (c && typeof c === 'object') add(c.name, ...(Array.isArray(c.subcategories) ? c.subcategories : [c.subcategory]));
  }
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([name, subs]) => ({ name, subcategories: [...subs].sort() }));
}

export function buildVariantMatrix(baseCode, sizes = [], colours = [], defaultRate = 0, defaultMrp = 0) {
  const cleanCode = String(baseCode || 'ITEM').trim().toUpperCase().replace(/\s+/g, '-');
  const sList = sizes.map(s => String(s || '').trim()).filter(Boolean);
  const cList = colours.map(c => String(c || '').trim()).filter(Boolean);
  const rows = [];
  const effSizes = sList.length ? sList : [''];
  const effColours = cList.length ? cList : [''];
  for (const size of effSizes) {
    for (const colour of effColours) {
      if (!size && !colour) continue;
      const parts = [cleanCode, size, colour].filter(Boolean).map(x => x.toUpperCase().replace(/\s+/g, ''));
      rows.push({
        size,
        colour,
        sku: parts.join('-'),
        barcode: parts.join(''),
        rate: Number(defaultRate) || 0,
        mrp: Number(defaultMrp) || 0,
        stock: 0,
      });
    }
  }
  return rows;
}

export function filterStockEnquiry(products = [], query = '') {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return products;
  const tokens = q.split(/\s+/).filter(Boolean);
  return products.filter((p) => {
    const hay = [
      p.name,
      p.code,
      p.sku,
      p.barcode,
      p.hsn,
      p.category,
      p.subcategory,
      p.brand,
    ].map(v => String(v || '').toLowerCase()).join(' ');
    return tokens.every(t => hay.includes(t));
  });
}
