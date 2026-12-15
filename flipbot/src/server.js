import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT } from './config.js';
import { bankroll, estimateProfit, conservativeResale, judgeDeal } from './profit.js';
import { scan, valueOf } from './scanner.js';

const num = (v, name) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw Object.assign(new Error(`${name} must be a number`), { status: 400 });
  return n;
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    let s = '';
    req.on('data', (c) => { s += c; if (s.length > 1e5) req.destroy(); });
    req.on('end', () => { try { resolve(s ? JSON.parse(s) : {}); } catch { reject(Object.assign(new Error('bad JSON'), { status: 400 })); } });
    req.on('error', reject);
  });
}

function checkAuth(req, password) {
  if (!password) return true;
  const h = req.headers.authorization || '';
  if (!h.startsWith('Basic ')) return false;
  const pass = Buffer.from(h.slice(6), 'base64').toString().split(':').slice(1).join(':');
  const a = Buffer.from(pass), b = Buffer.from(password);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function startServer({ config, store, source }) {
  const html = () => fs.readFileSync(path.join(ROOT, 'public', 'index.html'));
  let scanning = false;

  const routes = {
    'GET /api/state': () => ({
      demo: config.demo, configFile: config._file, watchlist: config.watchlist,
      rules: config.profitRules, fees: config.fees, startingBankroll: config.startingBankroll,
      bank: bankroll(config.startingBankroll, store.db.inventory),
      deals: store.db.deals.filter((d) => d.status === 'new').slice(0, 100),
      inventory: store.db.inventory, scans: store.db.scans.slice(0, 10), scanning,
    }),

    'POST /api/scan': async () => {
      if (scanning) return { busy: true };
      scanning = true;
      try { return await scan({ config, store, source }); } finally { scanning = false; }
    },

    // Price-check something you found yourself (yard sale, Marketplace, thrift store).
    'POST /api/check': async (b) => {
      const buyPrice = num(b.buyPrice, 'buyPrice');
      let resale = b.resalePrice ? num(b.resalePrice, 'resalePrice') : null, comp = null;
      if (!resale) {
        if (!b.query) throw Object.assign(new Error('Give a search term or a resale price'), { status: 400 });
        comp = await valueOf(source, { query: b.query, maxBuyPrice: buyPrice || 1, exclude: [] });
        if (!comp.median) throw Object.assign(new Error('No comparable listings found'), { status: 404 });
        resale = conservativeResale(comp.median, config.fees);
      }
      const estimate = estimateProfit({ buyPrice, resalePrice: resale, shippingOut: b.shippingOut ? num(b.shippingOut, 'shippingOut') : undefined, fees: config.fees });
      const bank = bankroll(config.startingBankroll, store.db.inventory);
      return { estimate, comp, verdict: judgeDeal(estimate, config, { cash: bank.cash, openItems: bank.openItems }) };
    },

    'POST /api/deals/dismiss': (b) => {
      const d = store.db.deals.find((x) => x.id === b.id);
      if (d) d.status = 'dismissed';
      store.save();
      return { ok: true };
    },

    // Record a purchase (from a deal, or anything you bought yourself).
    'POST /api/inventory/buy': (b) => {
      const deal = b.dealId ? store.db.deals.find((x) => x.id === b.dealId) : null;
      const item = {
        id: store.newId(), boughtAt: Date.now(), status: 'holding',
        title: String(b.title || deal?.title || 'Item').slice(0, 200),
        buyPrice: num(b.buyPrice ?? deal?.price, 'buyPrice'),
        buyShipping: num(b.buyShipping ?? deal?.shipping ?? 0, 'buyShipping'),
        expectedResale: deal?.estimate?.resalePrice ?? (b.expectedResale ? num(b.expectedResale, 'expectedResale') : null),
        url: deal?.url || '', notes: String(b.notes || '').slice(0, 500),
      };
      store.db.inventory.unshift(item);
      if (deal) deal.status = 'bought';
      store.save();
      return item;
    },

    'POST /api/inventory/sell': (b) => {
      const it = store.db.inventory.find((x) => x.id === b.id);
      if (!it) throw Object.assign(new Error('not found'), { status: 404 });
      it.soldPrice = num(b.soldPrice, 'soldPrice');
      it.saleFees = b.saleFees !== undefined && b.saleFees !== ''
        ? num(b.saleFees, 'saleFees')
        : Math.round((it.soldPrice * config.fees.marketplaceFeePct / 100 + config.fees.perOrderFee) * 100) / 100;
      it.saleShipping = num(b.saleShipping || 0, 'saleShipping');
      it.status = 'sold'; it.soldAt = Date.now();
      store.save();
      return it;
    },

    'POST /api/inventory/status': (b) => {
      const it = store.db.inventory.find((x) => x.id === b.id);
      if (!it) throw Object.assign(new Error('not found'), { status: 404 });
      if (!['holding', 'listed', 'written_off'].includes(b.status)) throw Object.assign(new Error('bad status'), { status: 400 });
      it.status = b.status;
      store.save();
      return it;
    },
  };

  const server = http.createServer(async (req, res) => {
    const send = (code, body, type = 'application/json') => {
      res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
      res.end(type === 'application/json' ? JSON.stringify(body) : body);
    };
    if (!checkAuth(req, config.env.dashboardPassword)) {
      res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="flipbot"' });
      return res.end('Login required');
    }
    const url = new URL(req.url, 'http://x');
    if (req.method === 'GET' && url.pathname === '/') return send(200, html(), 'text/html; charset=utf-8');
    const handler = routes[`${req.method} ${url.pathname}`];
    if (!handler) return send(404, { error: 'not found' });
    try {
      const body = req.method === 'POST' ? await readBody(req) : {};
      send(200, await handler(body));
    } catch (err) {
      send(err.status || 500, { error: err.message });
    }
  });

  server.listen(config.env.port, () => {
    console.log(`Dashboard: http://localhost:${config.env.port}` + (config.env.dashboardPassword ? ' (password protected)' : ' (NO PASSWORD SET - set DASHBOARD_PASSWORD before exposing to the internet)'));
  });
  return server;
}
