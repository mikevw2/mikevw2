import { test } from 'node:test';
import assert from 'node:assert/strict';
import { robustMedian, estimateProfit, conservativeResale, judgeDeal, bankroll } from '../src/profit.js';

const fees = { marketplaceFeePct: 13.6, perOrderFee: 0.4, defaultShippingOut: 12, compHaircutPct: 15 };
const config = { profitRules: { minProfit: 25, minMarginPct: 30, maxShareOfCashPerItem: 0.15, maxOpenItems: 15 } };

test('median ignores outliers and junk', () => {
  assert.equal(robustMedian([100, 102, 98, 101, 99, 900]), 100);
  assert.equal(robustMedian([0, NaN, 50]), 50);
  assert.equal(robustMedian([]), null);
});

test('profit includes fees, shipping both ways', () => {
  const e = estimateProfit({ buyPrice: 100, buyShipping: 10, resalePrice: 200, shippingOut: 15, fees });
  // 200 - (27.20 + 0.40) - 15 - 110 = 47.40
  assert.equal(e.profit, 47.4);
  assert.equal(e.marketplaceFees, 27.6);
  assert.equal(e.marginPct, 43.09);
});

test('default shipping used when none given', () => {
  assert.equal(estimateProfit({ buyPrice: 10, resalePrice: 10, fees }).shippingOut, 12);
});

test('haircut lowers resale estimate', () => {
  assert.equal(conservativeResale(200, fees), 170);
});

test('judge rejects thin deals and over-budget buys', () => {
  const thin = estimateProfit({ buyPrice: 100, resalePrice: 150, shippingOut: 10, fees });
  assert.equal(judgeDeal(thin, config, { cash: 1000, openItems: 0 }).good, false);
  const fat = estimateProfit({ buyPrice: 200, resalePrice: 450, shippingOut: 10, fees });
  const v = judgeDeal(fat, config, { cash: 1000, openItems: 0 });
  assert.equal(v.good, true);
  assert.equal(v.affordable, false); // 200 > 15% of 1000
  assert.equal(judgeDeal(fat, config, { cash: 2000, openItems: 15 }).affordable, false);
});

test('bankroll tracks cash, stock and realized profit', () => {
  const inv = [
    { buyPrice: 100, buyShipping: 0, status: 'sold', soldPrice: 200, saleFees: 27.6, saleShipping: 12 },
    { buyPrice: 50, status: 'holding' },
    { buyPrice: 30, status: 'written_off' },
  ];
  const b = bankroll(1000, inv);
  assert.equal(b.cash, 980.4);           // 1000 - 100 - 50 - 30 + 160.40
  assert.equal(b.investedInStock, 50);
  assert.equal(b.realizedProfit, 30.4);  // +60.40 - 30
  assert.equal(b.total, 1030.4);
  assert.equal(b.returnPct, 3.04);
});
