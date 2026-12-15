import { robustMedian, estimateProfit, conservativeResale, judgeDeal, bankroll } from './profit.js';
import { sendAlert } from './alerts.js';

const excluded = (title, words = []) => {
  const t = title.toLowerCase();
  return words.some((w) => t.includes(w.toLowerCase()));
};

/** Estimate resale value for a watchlist entry from comparable listings. */
export async function valueOf(source, entry) {
  const comps = (await source.comps(entry)).filter((c) => !excluded(c.title, entry.exclude));
  const prices = comps.map((c) => c.price);
  return { median: robustMedian(prices), sampleSize: prices.length };
}

export async function scan({ config, store, source }) {
  const started = Date.now();
  const summary = { at: started, source: source.name, checked: 0, newDeals: 0, errors: [] };

  for (const entry of config.watchlist) {
    try {
      const { median, sampleSize } = await valueOf(source, entry);
      if (!median || sampleSize < 5) {
        summary.errors.push(`${entry.query}: not enough comparable listings (${sampleSize}) to price it safely`);
        continue;
      }
      const resale = conservativeResale(median, config.fees);
      const listings = await source.findCheap(entry);

      for (const l of listings) {
        summary.checked++;
        if (store.hasSeen(l.id)) continue;
        store.markSeen(l.id);
        if (excluded(l.title, entry.exclude)) continue;

        const estimate = estimateProfit({
          buyPrice: l.price, buyShipping: l.shipping, resalePrice: resale,
          shippingOut: entry.shippingOut, fees: config.fees,
        });
        const bank = bankroll(config.startingBankroll, store.db.inventory);
        const verdict = judgeDeal(estimate, config, { cash: bank.cash, openItems: bank.openItems });
        if (!verdict.good) continue;

        const deal = {
          id: store.newId(), foundAt: Date.now(), status: 'new',
          query: entry.query, compMedian: Math.round(median), compCount: sampleSize,
          ...l, listingId: l.id, estimate,
          affordable: verdict.affordable, affordReasons: verdict.affordReasons,
        };
        store.addDeal(deal);
        summary.newDeals++;
        await sendAlert(config.env, deal);
      }
    } catch (err) {
      summary.errors.push(`${entry.query}: ${err.message}`);
    }
  }

  store.pruneSeen();
  summary.ms = Date.now() - started;
  store.db.scans = [summary, ...store.db.scans].slice(0, 50);
  store.save();
  console.log(`[scan] ${new Date(started).toLocaleString()} checked ${summary.checked}, new deals ${summary.newDeals}` +
    (summary.errors.length ? `, errors: ${summary.errors.join(' | ')}` : ''));
  return summary;
}
