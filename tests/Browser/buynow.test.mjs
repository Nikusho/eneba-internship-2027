// Browser checks for offer rows, Buy now (express checkout) and the compact seller bar.
// Registers a throwaway user (e2e-buynow-…@example.test).
// Run: npm run test:browser -- buynow   (docs/TESTING.md § Browser tests)
import fs from 'node:fs';
import path from 'node:path';
import { ensureTestStock, startBrowser } from './support/browser.mjs';

const { BASE, SHOTS, sleep, send, ev, listeners, waitFor, settle, fill, payReady, clickPay, go: goto, finish } = await startBrowser('buynow');
ensureTestStock(); // controlled stock fixture (local only): purchases never depend on earlier runs
const consoleErrors = []; const inflight = new Set(); const checkoutPosts = [];
listeners.push((msg) => {
  if (msg.method === 'Network.requestWillBeSent' && msg.params.request.url.includes('/api/')) { inflight.add(msg.params.requestId); if (msg.params.request.url.endsWith('/api/checkout') && msg.params.request.method === 'POST') checkoutPosts.push({ key: msg.params.request.headers['Idempotency-Key'], body: msg.params.request.postData }); }
  if (msg.method === 'Network.loadingFinished' || msg.method === 'Network.loadingFailed') inflight.delete(msg.params.requestId);
  if (msg.method === 'Runtime.exceptionThrown') consoleErrors.push(msg.params.exceptionDetails.text);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') { const t = msg.params.args.map((a) => a.value ?? a.description).join(' '); if (!/status of (401|409|422)|Failed to fetch|ERR_/.test(t)) consoleErrors.push(t); }
});

const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail });
const go = async (url, ready) => { inflight.clear(); await goto(url); if (ready) await waitFor(ready); await settle(); };
const apiJson = (u) => ev(`fetch(${JSON.stringify(u)}, { headers: { Accept: 'application/json' } }).then((r) => r.json())`);

await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });

await go('/store', "document.querySelectorAll('article.group').length > 0");
// Pick a product where the second seller is pricier than the first.
const list = (await apiJson('/api/products?per_page=48&in_stock=1')).data;
let product, row2;
for (const p of list) {
  const d = (await apiJson(`/api/products/${p.slug}`)).data;
  // The second DISPLAYED row must be in stock (enough keys for qty 2) and pricier than the first.
  const [o1, o2] = d.offers;
  if (o1?.in_stock && o2?.in_stock && o2.stock >= 3 && o2.price_cents > o1.price_cents) { product = d; row2 = o2; break; }
}
check('found a product with a pricier second seller', !!product, product?.slug);

// 1. Offer rows
await go(`/product/${product.slug}`, `document.querySelectorAll('#offers li').length > 1`);
const rows = await ev(`[...document.querySelectorAll('#offers li')].map((li) => ({ seller: li.querySelector('a[href^="/sellers/"]').textContent.trim(), add: li.querySelector('button[aria-label^="Add to cart:"]')?.getAttribute('aria-label') ?? null, addHasIcon: !!li.querySelector('button[aria-label^="Add to cart:"] svg'), buy: li.querySelector('a[aria-label^="Buy now:"]')?.getAttribute('href') ?? null, lowest: /Lowest price/i.test(li.textContent), outOfStock: /Out of stock/.test(li.textContent) }))`);
const expected = product.offers.map((o) => ({ seller: o.seller.name, buy: o.in_stock ? `/checkout?buy=${o.id}` : null }));
check('each in-stock row has an outlined cart icon and Buy now for ITS offer', rows.every((r, i) => r.seller === expected[i].seller && r.buy === expected[i].buy && (expected[i].buy ? r.add && r.addHasIcon : !r.add)), JSON.stringify(rows.map((r) => [r.seller, r.buy])));
check('only the cheapest in-stock offer is marked "Lowest price"', rows.filter((r) => r.lowest).length === 1 && rows[0].lowest, JSON.stringify(rows.map((r) => r.lowest)));
check('no nested controls', (await ev(`document.querySelectorAll('a a, a button, button a').length`)) === 0);
await ev(`localStorage.removeItem('marketplace-cart-v1')`); await go(`/product/${product.slug}`, `document.querySelectorAll('#offers li').length > 1`);
await ev(`document.querySelectorAll('#offers li')[1].querySelector('button[aria-label^="Add to cart:"]').click()`); await sleep(300);
const guestCart = await ev(`JSON.parse(localStorage.getItem('marketplace-cart-v1') ?? '[]')`);
check('row 2 Add to cart adds the second seller\'s offer (not the cheapest)', guestCart.length === 1 && guestCart[0].offer_id === row2.id, JSON.stringify(guestCart));
// Another unrelated item in the guest cart.
const other = list.find((p) => p.slug !== product.slug && p.cheapest_offer_id);
await ev(`(() => { const c = JSON.parse(localStorage.getItem('marketplace-cart-v1')); c.push({ offer_id: ${other.cheapest_offer_id}, quantity: 1 }); localStorage.setItem('marketplace-cart-v1', JSON.stringify(c)); })()`);
await shot('1-offer-rows.png', { x: 0, y: 760, width: 1280, height: 240 });

// 2. Guest Buy now → login keeps the destination → register → back to express checkout
await go(`/product/${product.slug}`, `document.querySelectorAll('#offers li').length > 1`);
await ev(`document.querySelectorAll('#offers li')[1].querySelector('a[aria-label^="Buy now:"]').click()`);
await waitFor(`location.pathname === '/login'`);
check('guest Buy now → login, keeping the express checkout as the destination', (await ev('location.search')) === `?redirect=${encodeURIComponent(`/checkout?buy=${row2.id}`)}`, await ev('location.search'));
await ev(`document.querySelector('main a[href^="/register"]').click()`); await sleep(600);
const email = `e2e-buynow-${Date.now().toString(36)}@example.test`;
await fill('name', 'Buy Now'); await fill('email', email); await fill('password', 'buy-now-test-42');
await ev(`document.querySelector('form button[type="submit"]').click()`);
await waitFor(`location.pathname === '/checkout'`); await waitFor(payReady); await settle();
check('after registering: back on the express checkout for that offer', (await ev('location.search')) === `?buy=${row2.id}`);
const cartBefore = await apiJson('/api/cart');
check('guest cart merged into the account (2 items incl. the same offer)', cartBefore.data.items.length === 2 && cartBefore.data.items.some((i) => i.offer_id === row2.id), JSON.stringify(cartBefore.data.items));
const page = await ev(`({ h1: document.querySelector('h1').textContent, note: document.body.innerText.includes('Your cart isn’t changed'), lines: document.querySelectorAll('#review-heading ~ ul li').length, text: document.querySelector('#review-heading').parentElement.innerText, pay: [...document.querySelectorAll('button')].find((b) => /^Pay €/.test(b.textContent.trim())).textContent })`);
const price = (row2.price_cents / 100).toFixed(2);
check('express checkout: only that offer, its seller and its price', page.h1 === 'Buy now' && page.note && page.lines === 1 && page.text.includes(row2.seller.name) && page.pay.includes(price), JSON.stringify(page));
await shot('2-express-checkout.png', { x: 0, y: 150, width: 1280, height: 520 });

// 3. Quantity: + updates the URL and the total; refresh keeps it
await ev(`document.querySelector('button[aria-label="Increase quantity"]').click()`); await settle();
check('quantity +: URL qty=2 and total doubles', (await ev('location.search')) === `?buy=${row2.id}&qty=2` && (await ev(`[...document.querySelectorAll('button')].find((b) => /^Pay €/.test(b.textContent.trim())).textContent`)).includes(((row2.price_cents * 2) / 100).toFixed(2)));
await go(`/checkout?buy=${row2.id}&qty=2`, payReady);
check('refresh keeps the same purchase', (await ev(`document.querySelector('button[aria-label="Increase quantity"]').parentElement.innerText`)).includes('2'));
await ev(`document.querySelector('button[aria-label="Decrease quantity"]').click()`); await settle();

// 4. Refresh during payment, then pay again: still exactly one order
const ordersBefore = (await apiJson('/api/orders')).meta?.total ?? (await apiJson('/api/orders')).data.length;
checkoutPosts.length = 0;
await send('Network.emulateNetworkConditions', { offline: false, latency: 1500, downloadThroughput: -1, uploadThroughput: -1 });
await clickPay(); await sleep(400);
await send('Page.reload'); // the payment request is still on its way
await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
await waitFor(payReady); await settle();
await clickPay();
await waitFor(`location.pathname.startsWith('/checkout/complete/')`); await settle();
const ordersAfter = (await apiJson('/api/orders')).meta?.total ?? (await apiJson('/api/orders')).data.length;
check('refresh mid-payment + pay again: the same Idempotency-Key, exactly one order', checkoutPosts.length >= 2 && checkoutPosts[0].key === checkoutPosts[checkoutPosts.length - 1].key && ordersAfter === ordersBefore + 1, JSON.stringify({ posts: checkoutPosts.length, before: ordersBefore, after: ordersAfter }));
check('the request says source=buy_now with one item', checkoutPosts.every((p) => JSON.parse(p.body).source === 'buy_now' && JSON.parse(p.body).items.length === 1));
const order = await apiJson(`/api/orders/${(await ev('location.pathname')).split('/').pop()}`);
check('order: that seller\'s price, 1 key', order.data.total_cents === row2.price_cents && order.data.items[0].seller_name === row2.seller.name && order.data.items[0].key_count === 1 && !('keys' in order.data.items[0]), JSON.stringify({ total: order.data.total_cents, seller: order.data.items[0].seller_name }));
const cartAfter = await apiJson('/api/cart');
check('the cart is untouched after Buy now (same items and quantities, incl. the same offer)', JSON.stringify(cartAfter.data.items) === JSON.stringify(cartBefore.data.items), JSON.stringify(cartAfter.data.items));
await go('/store', "document.querySelectorAll('article.group').length > 0");
check('the header cart counter still shows 2', (await ev(`document.querySelector('header a[href="/cart"]').getAttribute('aria-label')`)) === 'Cart, 2 items');

// 5. Changed price (simulated 409): message, and the next attempt uses a new key
await go(`/checkout?buy=${row2.id}`, payReady);
const keyBefore = await ev(`Object.entries(sessionStorage).find(([k]) => k.startsWith('checkout-key:buy_now:${row2.id}x1'))?.[1] ?? null`);
await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/checkout', requestStage: 'Request' }] });
const conflict = async (msg) => { if (msg.method !== 'Fetch.requestPaused') return; const quote = await ev(`fetch('/api/cart/quote', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-XSRF-TOKEN': decodeURIComponent(document.cookie.match(/XSRF-TOKEN=([^;]+)/)[1]) }, body: JSON.stringify({ items: [{ offer_id: ${row2.id}, quantity: 1 }] }) }).then((r) => r.json())`); await send('Fetch.fulfillRequest', { requestId: msg.params.requestId, responseCode: 409, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }], body: Buffer.from(JSON.stringify({ message: 'Prices changed', code: 'price_changed', quote: quote.data })).toString('base64') }); };
listeners.push(conflict);
await clickPay(); await settle();
listeners.splice(listeners.indexOf(conflict), 1); await send('Fetch.disable');
const keyAfter = await ev(`Object.entries(sessionStorage).find(([k]) => k.startsWith('checkout-key:buy_now:${row2.id}x1'))?.[1] ?? null`);
check('changed price: explained, nothing charged, a new key for the next attempt', (await ev(`document.body.innerText.includes('The price changed')`)) && keyBefore && keyAfter && keyBefore !== keyAfter, `${keyBefore} → ${keyAfter}`);

// 6. Unavailable offer and invalid links
const inactive = await ev(`fetch('/api/products?per_page=48').then((r) => r.json())`);
await go('/checkout?buy=abc', `document.body.innerText.includes('isn’t valid')`);
check('invalid Buy now link: explained, no Pay button', (await ev(`document.body.innerText.includes('This Buy now link isn’t valid') && ![...document.querySelectorAll('button')].some((b) => /^Pay/.test(b.textContent.trim()))`)));
await go('/checkout?buy=999999', `document.body.innerText.includes('no longer available')`);
check('unknown or unavailable offer: explained, no Pay button, a way back', (await ev(`document.body.innerText.includes('This offer is no longer available') && ![...document.querySelectorAll('button')].some((b) => /^Pay/.test(b.textContent.trim())) && !!document.querySelector('main a[href="/store"]')`)));

// 7. Compact seller bar
await go('/sellers/pixelvault', `!!document.querySelector('#seller-name')`);
const api = (await apiJson('/api/sellers/pixelvault')).data;
const bar = await ev(`(() => { const s = document.querySelector('section[aria-labelledby="seller-name"]'); return { h: Math.round(s.getBoundingClientRect().height), stats: [...s.querySelectorAll('dl > div')].map((d) => ({ value: d.querySelector('dd').textContent, label: d.querySelector('dt').textContent, icon: !!d.querySelector('svg') })), about: s.querySelector('p')?.textContent, nameAbove: s.querySelector('h1').getBoundingClientRect().bottom <= s.querySelector('dl').getBoundingClientRect().top }; })()`);
check('seller bar: compact (under 190 px), name above a row of statistics', bar.h < 190 && bar.nameAbove, `${bar.h}px`);
check('seller bar: each statistic has an icon, a value and a label, all from the API', bar.stats.length === 5 && bar.stats.every((s) => s.icon && s.value && s.label) && bar.stats[1].value === String(api.stats.completed_sales) && bar.stats[2].value === String(api.stats.active_offers) && bar.stats[3].value === String(api.stats.offers_in_stock), JSON.stringify(bar.stats));
check('seller bar: the full description is shown', bar.about === api.about);
await shot('3-seller-bar.png', { x: 0, y: 180, width: 1280, height: 260 });

// 8. Phone
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await go(`/product/${product.slug}`, `document.querySelectorAll('#offers li').length > 1`);
await ev(`document.querySelector('#offers').scrollIntoView()`); await sleep(300);
const phoneRows = await ev(`({ overflow: document.documentElement.scrollWidth > innerWidth, rows: [...document.querySelectorAll('#offers li')].map((li) => { const r = li.getBoundingClientRect(); const b = li.querySelector('a[aria-label^="Buy now:"]'); return { fits: r.right <= innerWidth, buy: b ? Math.round(b.getBoundingClientRect().height) : null }; }) })`);
check('phone: offer rows fit, Buy now buttons 44px tall', !phoneRows.overflow && phoneRows.rows.every((r) => r.fits && (r.buy === null || r.buy === 44)), JSON.stringify(phoneRows));
await shot('4-phone-offers.png', { x: 0, y: 0, width: 390, height: 844 });
await go('/sellers/pixelvault', `!!document.querySelector('#seller-name')`);
check('phone: seller bar fits', !(await ev('document.documentElement.scrollWidth > innerWidth')));

check('no unexpected console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
console.log(`test user: ${email}`);
finish(results);

async function shot(name, clip) { const sy = clip ? await ev('scrollY') : 0; const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, y: clip.y + sy, scale: 1 } } : {}) }); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64')); }
