// All money math lives here so it can be tested in one place.

const round2 = (n) => Math.round(n * 100) / 100;

/** Median of a list of numbers after dropping outliers (outside 1.5x IQR). */
export function robustMedian(values) {
  const v = values.filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  if (v.length === 0) return null;
  const q = (p) => {
    const i = (v.length - 1) * p;
    const lo = Math.floor(i), hi = Math.ceil(i);
    return v[lo] + (v[hi] - v[lo]) * (i - lo);
  };
  const q1 = q(0.25), q3 = q(0.75), iqr = q3 - q1;
  const kept = v.filter((x) => x >= q1 - 1.5 * iqr && x <= q3 + 1.5 * iqr);
  const k = kept.length ? kept : v;
  const mid = Math.floor(k.length / 2);
  return k.length % 2 ? k[mid] : (k[mid - 1] + k[mid]) / 2;
}

/**
 * Estimate what you actually pocket if you buy at `buyPrice` and resell at `resalePrice`.
 * fees: { marketplaceFeePct, perOrderFee, defaultShippingOut }
 */
export function estimateProfit({ buyPrice, buyShipping = 0, resalePrice, shippingOut, fees }) {
  const ship = shippingOut ?? fees.defaultShippingOut;
  // Marketplace fees are charged on the sale price (buyer usually pays shipping on top,
  // but we assume free shipping to stay conservative, so you pay `ship`).
  const marketplaceFees = resalePrice * (fees.marketplaceFeePct / 100) + fees.perOrderFee;
  const cost = buyPrice + buyShipping;
  const net = resalePrice - marketplaceFees - ship;
  const profit = net - cost;
  return {
    resalePrice: round2(resalePrice),
    cost: round2(cost),
    marketplaceFees: round2(marketplaceFees),
    shippingOut: round2(ship),
    profit: round2(profit),
    marginPct: cost > 0 ? round2((profit / cost) * 100) : 0,
  };
}

/** Apply the conservative haircut: active listing prices run higher than real sold prices. */
export function conservativeResale(compMedian, fees) {
  return compMedian * (1 - (fees.compHaircutPct ?? 0) / 100);
}

/** Decide whether a deal passes the rules and whether the bankroll can afford it. */
export function judgeDeal(estimate, { profitRules }, { cash, openItems }) {
  const reasons = [];
  if (estimate.profit < profitRules.minProfit) reasons.push(`profit under $${profitRules.minProfit}`);
  if (estimate.marginPct < profitRules.minMarginPct) reasons.push(`margin under ${profitRules.minMarginPct}%`);
  const good = reasons.length === 0;

  const maxSpend = cash * profitRules.maxShareOfCashPerItem;
  const affordReasons = [];
  if (estimate.cost > maxSpend) affordReasons.push(`costs more than ${Math.round(profitRules.maxShareOfCashPerItem * 100)}% of cash ($${round2(maxSpend)})`);
  if (openItems >= profitRules.maxOpenItems) affordReasons.push(`already holding ${openItems} unsold items`);

  return { good, reasons, affordable: affordReasons.length === 0, affordReasons, maxSpend: round2(maxSpend) };
}

/** Bankroll from the ledger. */
export function bankroll(startingBankroll, inventory) {
  let cash = startingBankroll, invested = 0, realized = 0, open = 0, sold = 0;
  for (const it of inventory) {
    const cost = it.buyPrice + (it.buyShipping || 0);
    cash -= cost;
    if (it.status === 'sold') {
      const net = it.soldPrice - (it.saleFees || 0) - (it.saleShipping || 0);
      cash += net;
      realized += net - cost;
      sold++;
    } else if (it.status === 'written_off') {
      realized -= cost;
    } else {
      invested += cost;
      open++;
    }
  }
  return {
    cash: round2(cash), investedInStock: round2(invested), realizedProfit: round2(realized),
    total: round2(cash + invested), openItems: open, soldItems: sold,
    returnPct: round2(((cash + invested - startingBankroll) / startingBankroll) * 100),
  };
}
