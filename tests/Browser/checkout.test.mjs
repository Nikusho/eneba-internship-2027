// Browser checks for the checkout redesign: layout, steps, summaries, confirmation, Buy now isolation.
// Registers a throwaway user (e2e-checkout-…@example.test).
// Run: npm run test:browser -- checkout   (docs/TESTING.md § Browser tests)
import fs from 'node:fs';
import path from 'node:path';
import { ensureTestStock, startBrowser } from './support/browser.mjs';

const { BASE, SHOTS, sleep, send, ev, listeners, waitFor, settle, fill, payReady, clickPay, go: goto, finish } = await startBrowser('checkout');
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

// ---- Checkout layout, steps and summaries (appended to the Buy now test preamble) ----
const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64')); };
const shell = () => ev(`(() => {
  const steps = [...document.querySelectorAll('nav[aria-label="Checkout progress"] li')].map((li) => ({
    text: li.textContent.trim(), current: li.getAttribute('aria-current') === 'step', link: li.querySelector('a')?.getAttribute('href') ?? null,
    done: /\\(completed\\)/.test(li.textContent), skipped: /\\(skipped\\)/.test(li.textContent),
  }));
  return { steps, logo: !!document.querySelector('header a[href="/"][aria-label*="home"]'), search: !!document.querySelector('header input[type="search"], header [role="search"], header input[name="q"]'), mainNav: !!document.querySelector('nav[aria-label="Main"]'), overflow: document.documentElement.scrollWidth > innerWidth };
})()`);
const stepState = (s) => s.steps.map((x) => (x.current ? 'current' : x.done ? 'done' : x.skipped ? 'skipped' : 'upcoming')).join(',');
const summary = () => ev(`[...document.querySelectorAll('#review-heading ~ ul > li')].map((li) => ({
  cover: !!li.querySelector('img[src^="/covers/"], [aria-hidden="true"][style*="linear-gradient"]'), title: li.querySelector('h3')?.textContent.trim(),
  text: li.innerText }))`);
const quoteFor = (items) => ev("fetch('/api/cart/quote', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-XSRF-TOKEN': decodeURIComponent((document.cookie.match(/XSRF-TOKEN=([^;]+)/) || [])[1] || '') }, body: JSON.stringify({ items: " + JSON.stringify(items) + " }) }).then((r) => r.json())");
const euro = (c) => '€' + (c / 100).toFixed(2);

await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
await go('/store', "document.querySelectorAll('article.group').length > 0");
// Two products with at least two in-stock offers each.
const list = (await apiJson('/api/products?per_page=48&in_stock=1')).data;
const picks = [];
for (const p of list) { const d = (await apiJson(`/api/products/${p.slug}`)).data; const ok = d.offers.filter((o) => o.in_stock && o.stock >= 3); if (ok.length >= 2) picks.push({ d, offer: ok[1] }); if (picks.length === 2) break; }
check('found two products with spare stock', picks.length === 2);
const [A, B] = picks;

// 1. Empty cart in the checkout layout
await ev(`localStorage.removeItem('marketplace-cart-v1')`);
await go('/cart', `!!document.querySelector('nav[aria-label="Checkout progress"]')`);
let s = await shell();
check('/cart (guest, empty): checkout layout with logo, no search or main navigation; steps Cart current, Payment and Get your product upcoming', s.logo && !s.search && !s.mainNav && stepState(s) === 'current,upcoming,upcoming' && /Your cart is empty/.test(await ev('document.body.innerText')), stepState(s));

// 2. Guest cart with one line → log in to check out
await ev(`localStorage.setItem('marketplace-cart-v1', JSON.stringify([{ offer_id: ${A.offer.id}, quantity: 2 }]))`);
await go('/cart', `document.querySelectorAll('section[aria-label="Items in your cart"] li').length === 1`);
await shot('1-cart-guest.png');
await ev(`[...document.querySelectorAll('a')].find((a) => a.textContent.includes('Log in to check out')).click()`);
await waitFor(`location.pathname === '/login'`);
check('guest proceeds to login (normal site layout), destination /checkout kept', (await ev('location.search')) === '?redirect=%2Fcheckout' && (await ev(`!!document.querySelector('nav[aria-label="Main"]')`)));
await ev(`document.querySelector('main a[href^="/register"]').click()`); await sleep(600);
const email = `e2e-checkout-${Date.now().toString(36)}@example.test`;
await fill('name', 'Checkout Test'); await fill('email', email); await fill('password', 'checkout-test-42');
await ev(`document.querySelector('form button[type="submit"]').click()`);
await waitFor(`location.pathname === '/checkout'`); await waitFor(payReady); await settle();

// 3. Cart checkout: steps and summary
s = await shell();
check('/checkout from the cart: Cart completed (links back to /cart), Payment current, Get your product upcoming', stepState(s) === 'done,current,upcoming' && s.steps[0].link === '/cart' && !s.steps[1].link && !s.search, JSON.stringify(s.steps));
let q = await quoteFor([{ offer_id: A.offer.id, quantity: 2 }]);
let lines = await summary();
const qa = q.data?.lines?.[0] ?? q.lines?.[0];
const qtotal = q.data?.total_cents ?? q.total_cents;
check('summary shows artwork, product name, platform · region, seller, quantity and the server price', lines.length === 1 && lines[0].cover && lines[0].title === A.d.title && lines[0].text.includes(`${A.d.platform.name} · ${A.d.region.name}`.toUpperCase()) && lines[0].text.includes(`Sold by ${A.offer.seller.name}`) && lines[0].text.includes(`Qty 2 × ${euro(A.offer.price_cents)}`) && lines[0].text.includes(euro(qa.line_total_cents)), JSON.stringify(lines));
const pay = await ev(`({ total: document.querySelector('#pay-heading').parentElement.innerText, radio: document.querySelector('input[name="payment-method"]')?.checked, method: document.querySelector('#method-heading').parentElement.innerText })`);
check('order total equals the server quote; one simulated payment method, selected; no fees, donations or payment brands', pay.total.includes(euro(qtotal)) && pay.radio && /Simulated payment/.test(pay.method) && !/fee|donat|visa|mastercard|paypal|trustpilot/i.test(pay.total + pay.method), pay.total.replace(/\n/g, ' | '));
await shot('2-checkout-cart.png');

// 4. Pay → step 3
const postsBefore = checkoutPosts.length;
await clickPay();
await waitFor(`location.pathname.startsWith('/checkout/complete/')`); await waitFor(`document.querySelectorAll('ul[aria-label="Purchased products"] > li').length > 0`); await settle();
const ref1 = (await ev('location.pathname')).split('/').pop();
s = await shell();
const order1 = (await apiJson(`/api/orders/${ref1}`)).data;
// Keys are hidden until "Display keys" (docs/CHECKOUT.md § Key reveal): reveal, then read them.
const hidden1 = await ev(`document.querySelectorAll('ul[aria-label="Purchased products"] [aria-label="Hidden key"]').length`);
await ev(`[...document.querySelectorAll('ul[aria-label="Purchased products"] > li')[0].querySelectorAll('button')].find((b) => /Display key/.test(b.textContent)).click()`);
await waitFor(`document.querySelectorAll('ul[aria-label="Purchased products"] code').length === 2`); await settle();
const revealed1 = await ev(`fetch('/api/orders/' + location.pathname.split('/').pop() + '/items/1/keys', { method: 'POST', credentials: 'include', headers: { Accept: 'application/json', 'X-XSRF-TOKEN': decodeURIComponent((document.cookie.match(/XSRF-TOKEN=([^;]+)/) || [])[1] || '') } }).then((r) => r.json())`);
const done1 = await ev(`(() => { const li = document.querySelector('ul[aria-label="Purchased products"] > li'); return { cover: !!li.querySelector('img[src^="/covers/"], [style*="linear-gradient"]'), title: li.querySelector('h2').textContent.trim(), text: li.innerText, keys: [...li.querySelectorAll('code')].map((c) => c.textContent) }; })()`);
check('after paying: /checkout/complete/{reference}, Cart and Payment completed, Get your product current', (await ev('location.search')) === '' && stepState(s) === 'done,done,current' && s.steps.every((x) => !x.link), stepState(s));
check('confirmation shows the purchased product (artwork, name, platform · region, seller, quantity) and its delivered keys', done1.cover && done1.title === A.d.title && done1.text.includes(`${A.d.platform.name} · ${A.d.region.name}`.toUpperCase()) && done1.text.includes(A.offer.seller.name) && done1.text.includes(`${euro(A.offer.price_cents)} each`) && /Quantity\s*2/.test(done1.text) && hidden1 === 2 && JSON.stringify(done1.keys) === JSON.stringify(revealed1.data.keys) && done1.keys.length === 2 && order1.items[0].key_count === 2 && !('keys' in order1.items[0]), JSON.stringify(done1).slice(0, 300));
check('exactly one checkout request; the cart was emptied (cart checkout)', checkoutPosts.length - postsBefore === 1 && (await apiJson('/api/cart')).data.items.length === 0);
await shot('3-complete.png');

// 5. Buy now with something in the cart: express isolation and the skipped Cart step
await ev(`localStorage.setItem('marketplace-cart-v1', JSON.stringify([{ offer_id: ${A.offer.id}, quantity: 1 }]))`);
await go(`/product/${A.d.slug}`, `document.querySelectorAll('#offers li').length > 0`);
await sleep(1500); // the account cart sync stores the line
const cartBefore = (await apiJson('/api/cart')).data.items;
await go(`/checkout?buy=${B.offer.id}&qty=2`, payReady);
s = await shell();
lines = await summary();
q = await quoteFor([{ offer_id: B.offer.id, quantity: 2 }]);
check('Buy now: Cart marked skipped (no link), Payment current, Get your product upcoming', stepState(s) === 'skipped,current,upcoming' && !s.steps[0].link && /Cart\s*\(skipped\)/.test(s.steps[0].text), JSON.stringify(s.steps));
check('Buy now summary: only the chosen offer with artwork, name, platform · region, seller, quantity 2 and the server price', lines.length === 1 && lines[0].cover && lines[0].title === B.d.title && lines[0].text.includes(`Sold by ${B.offer.seller.name}`) && lines[0].text.includes(`Qty 2 × ${euro(B.offer.price_cents)}`) && (await ev(`document.querySelector('#pay-heading').parentElement.innerText`)).includes(euro(q.data?.total_cents ?? q.total_cents)) && (await ev(`!!document.querySelector('[role=group][aria-label=Quantity]')`)), JSON.stringify(lines));
await shot('4-buy-now.png');
await clickPay();
await waitFor(`location.pathname.startsWith('/checkout/complete/')`); await waitFor(`document.querySelectorAll('ul[aria-label="Purchased products"] > li').length > 0`); await settle();
s = await shell();
const ref2 = (await ev('location.pathname')).split('/').pop();
const order2 = (await apiJson(`/api/orders/${ref2}`)).data;
check('Buy now confirmation: ?via=buy_now keeps Cart skipped, Get your product current; order has only that offer', (await ev('location.search')) === '?via=buy_now' && stepState(s) === 'skipped,done,current' && order2.items.length === 1 && order2.items[0].quantity === 2 && order2.items[0].seller_name === B.offer.seller.name);
check('Buy now left the cart unchanged', JSON.stringify((await apiJson('/api/cart')).data.items.map((i) => [i.offer_id, i.quantity])) === JSON.stringify(cartBefore.map((i) => [i.offer_id, i.quantity])) && cartBefore.length === 1);

// 6. Refreshing the confirmation is safe; order detail keeps the normal layout
await go(`/checkout/complete/${ref2}?via=buy_now`, `document.querySelectorAll('ul[aria-label="Purchased products"] > li').length > 0`);
const orders = (await apiJson('/api/orders')).data.length;
check('reloading the confirmation shows the same order and creates nothing new', orders === 2 && (await ev(`document.querySelectorAll('ul[aria-label="Purchased products"] [aria-label="Hidden key"]').length`)) === 2);
await go(`/orders/${ref2}`, `document.querySelectorAll('ul[aria-label="Purchased products"] > li').length > 0`);
check('/orders/{reference} keeps the full site layout (search and navigation, no checkout steps)', (await ev(`!!document.querySelector('nav[aria-label="Main"]') && !document.querySelector('nav[aria-label="Checkout progress"]')`)));

// 7. Invalid Buy now link inside the checkout layout
await go('/checkout?buy=abc', `document.body.innerText.includes('isn’t valid')`);
check('invalid Buy now link: notice in the checkout layout', (await ev(`!!document.querySelector('nav[aria-label="Checkout progress"]')`)));

// 8. Responsive layout
const geo = () => ev(`(() => { const b = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.parentElement.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top + scrollY), b: Math.round(r.bottom + scrollY) }; };
  const steps = document.querySelector('nav[aria-label="Checkout progress"]').getBoundingClientRect();
  const labels = [...document.querySelectorAll('nav[aria-label="Checkout progress"] li')].map((li) => li.getBoundingClientRect());
  return { summary: b('#review-heading'), method: b('#method-heading'), pay: b('#pay-heading'), stepsFit: steps.right <= innerWidth + 0.5 && steps.left >= -0.5, stepsOverlap: labels.some((r, i) => i && r.left < labels[i - 1].right - 0.5), overflow: document.documentElement.scrollWidth > innerWidth }; })()`);
const bad = [];
for (const w of [320, 360, 390, 640, 768, 1023, 1024, 1280, 1920]) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 1024 });
  for (const url of [`/checkout?buy=${B.offer.id}`, '/cart']) {
    await go(url, url === '/cart' ? `document.querySelectorAll('section[aria-label="Items in your cart"] li').length > 0` : payReady);
    const g = await geo();
    let ok = !g.overflow && g.stepsFit && !g.stepsOverlap;
    if (url !== '/cart') ok = ok && (w < 1024 ? g.summary.b <= g.method.t && g.method.b <= g.pay.t : g.method.r <= g.summary.l && g.pay.t >= g.summary.b - 1 && g.pay.l === g.summary.l);
    if (!ok) bad.push([w, url, g]);
  }
  if (w === 390) { await go(`/checkout?buy=${B.offer.id}`, payReady); await shot('5-phone-buy-now.png'); }
}
check('320–1920 px: no sideways scroll, steps fit without overlap; phones: summary → payment method → total; desktop: method left, summary and total right', bad.length === 0, JSON.stringify(bad[0] ?? '').slice(0, 400));

check('no console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : `  (${r.detail})`}`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
console.log(`test user: ${email}`);
finish(results);
