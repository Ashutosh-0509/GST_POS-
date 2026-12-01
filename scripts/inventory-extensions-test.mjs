import assert from 'node:assert/strict';
import { extractCategories, buildVariantMatrix, filterStockEnquiry } from '../src/utils/inventoryExtensions.js';

const cats = extractCategories([
  { category: 'Jeans', subcategory: 'Slim Fit' },
  { category: 'Jeans', subcategory: 'Regular' },
  { category: 'Shirts', subcategory: 'Casual' },
], [{ name: 'T-Shirts', subcategories: ['Polo'] }]);
assert.equal(cats.length, 3);
assert.deepEqual(cats.find(c => c.name === 'Jeans').subcategories, ['Regular', 'Slim Fit']);

const variants = buildVariantMatrix('JNS_710', ['30', '32'], ['Blue', 'Black'], 650, 799);
assert.equal(variants.length, 4);
assert.equal(variants[0].sku, 'JNS_710-30-BLUE');
assert.equal(variants[0].rate, 650);

const found = filterStockEnquiry([
  { name: 'JEA_JNS_710_SAM BL', category: 'Jeans', barcode: '890123' },
  { name: 'SHIRT_COTTON_WHT', category: 'Shirts', barcode: '890456' },
], 'jns 710');
assert.equal(found.length, 1);
assert.equal(found[0].barcode, '890123');

console.log('inventory-extensions-test: PASS');
