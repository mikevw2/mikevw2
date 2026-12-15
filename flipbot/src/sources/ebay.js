// eBay Browse API (official, free developer account: https://developer.ebay.com).
// Uses the client-credentials flow, which is read-only: it can search listings,
// it cannot buy, sell, or touch any money.

const API = 'https://api.ebay.com';
let token = null, tokenExpires = 0;

async function getToken(env) {
  if (token && Date.now() < tokenExpires - 60_000) return token;
  const basic = Buffer.from(`${env.ebayClientId}:${env.ebayClientSecret}`).toString('base64');
  const res = await fetch(`${API}/identity/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials&scope=' + encodeURIComponent('https://api.ebay.com/oauth/api_scope'),
  });
  if (!res.ok) throw new Error(`eBay auth failed: ${res.status} ${await res.text()}`);
  const j = await res.json();
  token = j.access_token;
  tokenExpires = Date.now() + j.expires_in * 1000;
  return token;
}

async function search(env, q, filter, sort, limit = 50) {
  const params = new URLSearchParams({ q, limit: String(limit) });
  if (filter) params.set('filter', filter);
  if (sort) params.set('sort', sort);
  const res = await fetch(`${API}/buy/browse/v1/item_summary/search?${params}`, {
    headers: { Authorization: `Bearer ${await getToken(env)}`, 'X-EBAY-C-MARKETPLACE-ID': 'EBAY_US' },
  });
  if (!res.ok) throw new Error(`eBay search failed: ${res.status} ${await res.text()}`);
  return (await res.json()).itemSummaries || [];
}

const toListing = (it) => ({
  id: `ebay:${it.itemId}`,
  source: 'eBay',
  title: it.title,
  price: Number(it.price?.value || 0),
  shipping: Number(it.shippingOptions?.[0]?.shippingCost?.value || 0),
  condition: it.condition || '',
  url: it.itemWebUrl,
  image: it.image?.imageUrl || it.thumbnailImages?.[0]?.imageUrl || '',
});

export function ebaySource(env) {
  return {
    name: 'eBay',
    /** Buy-It-Now listings priced at or under the max buy price. */
    async findCheap(entry) {
      const filter = `price:[1..${entry.maxBuyPrice}],priceCurrency:USD,buyingOptions:{FIXED_PRICE}`;
      return (await search(env, entry.query, filter, 'price')).map(toListing);
    },
    /** Prices of comparable listings, used to estimate resale value. */
    async comps(entry) {
      const filter = `price:[${Math.round(entry.maxBuyPrice * 0.5)}..],priceCurrency:USD,buyingOptions:{FIXED_PRICE},conditions:{USED}`;
      return (await search(env, entry.query, filter, null, 100)).map(toListing);
    },
  };
}
