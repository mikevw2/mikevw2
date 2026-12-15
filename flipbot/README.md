# Flipbot

A reselling deal-finder. It watches for items listed below what they usually sell for, works out the real profit after fees and shipping, alerts your phone, and tracks your $1,000 bankroll as you buy and sell.

**It never spends money on its own.** It finds and prices deals; you decide what to buy. The eBay key it uses is read-only.

![Flipbot dashboard (demo mode)](docs/dashboard.png)

## How it works

1. **Watchlist.** You list items you want to flip and the most you'd pay (`config.json`).
2. **Scan.** Every 30 minutes it searches eBay Buy-It-Now listings priced under your max.
3. **Price.** For each item it pulls ~100 comparable used listings, throws out outliers, takes the median, then cuts it by 15%, because asking prices run higher than what things actually sell for.
4. **Profit check.** Resale − marketplace fees (13.6% + $0.40) − shipping to the buyer − what you pay. It only alerts when profit is at least $25 **and** at least 30% of what you'd pay.
5. **Bankroll limits.** It flags any deal costing more than 15% of your cash, and stops recommending once you hold 15 unsold items, so one bad buy can't sink you.
6. **Dashboard.** Shows deals, a price-checker for things you find yourself (yard sales, thrift stores, Marketplace), your inventory, and your running total and return.

## Try it now (no accounts needed)

Needs Node.js 18 or newer.

```bash
cd flipbot
npm start
```

Open http://localhost:3000. It runs in **demo mode** with fake listings until you add eBay keys.

## Go live

1. **eBay keys (free).** Create a developer account at developer.ebay.com, then create a *Production* keyset. Copy the App ID (Client ID) and Cert ID (Client Secret).
2. **Phone alerts (free, optional).** Install the **ntfy** app, subscribe to a hard-to-guess topic name like `flips-7f3k9q2x`.
3. **Your settings.** `cp config.example.json config.json` and edit the watchlist. Pick items you recognize and that sell often: game consoles, Apple gear, name-brand tools, kitchen appliances.
4. Run it:

```bash
export EBAY_CLIENT_ID=...
export EBAY_CLIENT_SECRET=...
export NTFY_URL=https://ntfy.sh/flips-7f3k9q2x
export DASHBOARD_PASSWORD=pick-a-long-password
npm start
```

`ALERT_WEBHOOK_URL` (Discord/Slack webhook) works too. `PORT` and `DATA_DIR` are optional.

## Putting it on a private server

Any small Linux VPS ($4–6/month) works. Install Node, copy this folder, set the variables above, and keep it running with `pm2 start src/index.js --name flipbot` or a systemd service. **Always set `DASHBOARD_PASSWORD`** and put it behind HTTPS (e.g. Caddy) before opening it to the internet.

Your data lives in `data/db.json`. Back it up.

## Using it well

- **Check every deal yourself before buying.** Look at photos, the seller's feedback, and the exact model. The bot matches on keywords and can be fooled (a "case for Switch OLED", a locked iPhone).
- **Start with 2–3 cheap flips** to learn how long things take to sell and what shipping really costs. Then adjust `shippingOut` and the rules.
- **Record everything.** Press *I bought it*, *Listed*, *Sold*. The return figure is only as honest as the ledger.
- **Items sitting 30+ days get flagged as slow.** Drop the price and free up the cash.
- **Use the price-checker** on things you see in person. That's where the best deals are: local sellers price low to avoid the hassle of shipping.

## Limits to know

- Resale estimates come from *current* listings, not confirmed sales (eBay limits sold-price data to approved partners). The 15% haircut accounts for this; before you buy, check eBay's own "Sold items" filter.
- eBay's free tier allows 5,000 searches a day. Each watchlist item uses 2 per scan, so stay under ~50 items at 30-minute scans.
- Fees vary by category. Adjust `marketplaceFeePct` for what you sell.
- Taxes: profit from reselling is taxable income. Keep the ledger.

## Development

```bash
npm test        # profit and bankroll math
npm run scan    # one scan, prints results, exits
```
