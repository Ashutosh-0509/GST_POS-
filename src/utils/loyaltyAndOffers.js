// Customer Groups, Regular Discounts, Loyalty Points, Gift Cards & Purchase History
// (Client Q: regular customer discounts, special group discounts, loyalty points, gift cards, purchase history)

import { toPaise, fromPaise } from './accountingVouchers.js';

export const DEFAULT_CUSTOMER_GROUPS = [
  { id: 'walkin', name: 'Walk-in', discountPct: 0 },
  { id: 'regular', name: 'Regular Customer', discountPct: 5 },
  { id: 'vip', name: 'VIP / Wholesale', discountPct: 10 },
];

export function groupDiscountForClient(client, groups = DEFAULT_CUSTOMER_GROUPS) {
  if (!client) return 0;
  if (Number(client.customDiscountPct) > 0) return Number(client.customDiscountPct);
  const g = groups.find(x => x.id === client.customerGroupId || x.name === client.customerGroup);
  return g ? Number(g.discountPct) || 0 : 0;
}

/**
 * Default: 1 loyalty point earned per ₹100 spent.
 */
export function computeEarnedPoints(grandTotal, rupeesPerPoint = 100) {
  const amt = Math.max(0, Number(grandTotal) || 0);
  const step = Math.max(1, Number(rupeesPerPoint) || 100);
  return Math.floor(amt / step);
}

/**
 * Default: 1 point = ₹1 discount.
 */
export function computeRedeemValue(points, availablePoints, maxAmount) {
  const req = Math.max(0, Math.floor(Number(points) || 0));
  const avail = Math.max(0, Math.floor(Number(availablePoints) || 0));
  const usable = Math.min(req, avail, Math.floor(Math.max(0, Number(maxAmount) || 0)));
  return { pointsUsed: usable, discountAmount: usable };
}

export function validateGiftCard(card) {
  if (!card || typeof card !== 'object') return 'Invalid gift card';
  if (!String(card.code || '').trim()) return 'Gift card code is required';
  if (toPaise(card.balance) <= 0) return 'Gift card balance must be greater than 0';
  return '';
}

export function redeemGiftCardBalance(card, requestedAmount) {
  const balPaise = toPaise(card?.balance);
  const reqPaise = Math.max(0, toPaise(requestedAmount));
  const usedPaise = Math.min(balPaise, reqPaise);
  const remainingPaise = balPaise - usedPaise;
  return {
    usedAmount: fromPaise(usedPaise),
    remainingBalance: fromPaise(remainingPaise),
    updatedCard: {
      ...card,
      balance: fromPaise(remainingPaise),
      status: remainingPaise === 0 ? 'redeemed' : 'active',
      lastUsedAt: new Date().toISOString(),
    },
  };
}

export function getCustomerPurchaseHistory(client, bills = []) {
  const name = String(client?.name || '').trim().toLowerCase();
  const phone = String(client?.phone || '').replace(/\D/g, '');
  if (!name && !phone) return { bills: [], totalSpent: 0, itemCounts: [] };

  const matched = bills.filter((b) => {
    if (!b || b.cancelled) return false;
    const bName = String(b.client?.name || '').trim().toLowerCase();
    const bPhone = String(b.client?.phone || '').replace(/\D/g, '');
    if (phone && bPhone && bPhone === phone) return true;
    return !!(name && bName && bName === name);
  }).sort((a, b) => String(b.details?.invoiceDate || b.createdAt || '').localeCompare(String(a.details?.invoiceDate || a.createdAt || '')));

  let totalPaise = 0;
  const itemMap = new Map();
  for (const b of matched) {
    totalPaise += toPaise(b.totals?.grandTotal ?? b.total ?? 0);
    for (const it of b.items || []) {
      const k = String(it.name || '').trim();
      if (!k) continue;
      const cur = itemMap.get(k) || { name: k, qty: 0, spentPaise: 0 };
      cur.qty += Number(it.qty) || 0;
      cur.spentPaise += toPaise(it.total ?? (Number(it.qty || 0) * Number(it.rate || 0)));
      itemMap.set(k, cur);
    }
  }

  return {
    bills: matched,
    totalSpent: fromPaise(totalPaise),
    itemCounts: [...itemMap.values()]
      .sort((a, b) => b.qty - a.qty)
      .map(x => ({ name: x.name, qty: x.qty, spent: fromPaise(x.spentPaise) })),
  };
}
