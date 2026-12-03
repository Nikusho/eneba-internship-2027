// Browser checks for seller profiles (headless Chromium over CDP).
// Run: npm run test:browser -- seller   (docs/TESTING.md § Browser tests)
import fs from 'node:fs';
import path from 'node:path';
import { startBrowser } from './support/browser.mjs';

const { BASE, SHOTS, sleep, send, ev, listeners, waitFor, settle, go: goto, finish } = await startBrowser('seller');
const consoleErrors = []; const inflight = new Set();
listeners.push((msg) => {
  if (msg.method === 'Network.requestWillBeSent' && msg.params.request.url.includes('/api/')) inflight.add(msg.params.requestId);
  if (msg.method === 'Network.loadingFinished' || msg.method === 'Network.loadingFailed') inflight.delete(msg.params.requestId);
  if (msg.method === 'Runtime.exceptionThrown') consoleErrors.push(msg.params.exceptionDetails.text);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
});
await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });` });

const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail });
const go = async (url, ready) => { inflight.clear(); await goto(url); if (ready) await waitFor(ready); await settle(); };
const apiJson = (u) => ev(`fetch(${JSON.stringify(u)}).then((r) => r.json())`);
const sellerReady = `!!document.querySelector('#seller-name') && document.querySelectorAll('article.group').length > 0`;

await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });

// 1. Product page links
await go('/product/elden-ring-steam-global', `document.querySelectorAll('a[href^="/sellers/"]').length > 1`);
const product = (await apiJson('/api/products/elden-ring-steam-global')).data;
const links = await ev(`[...document.querySelectorAll('main a[href^="/sellers/"]')].map((a) => ({ href: a.getAttribute('href'), text: a.textContent.trim() }))`);
const offerSellers = product.offers.map((o) => `/sellers/${o.seller.slug}`);
check('product page: the best-price box and every offer link to their own seller', links[0].href === offerSellers[0] && offerSellers.every((h) => links.some((l) => l.href === h)) && links.every((l) => product.offers.some((o) => `/sellers/${o.seller.slug}` === l.href && o.seller.name === l.text)), JSON.stringify(links));
check('product page: no nested controls', (await ev(`document.querySelectorAll('a a, a button, button a').length`)) === 0);
const best = product.offers[0].seller.slug;
await ev(`document.querySelector('main a[href^="/sellers/"]').click()`); await waitFor(sellerReady); await settle();
check('clicking the seller name opens their profile', (await ev('location.pathname')) === `/sellers/${best}`);

// 2. Profile header (PixelVault)
const slug = 'pixelvault';
await go(`/sellers/${slug}`, sellerReady);
const api = (await apiJson(`/api/sellers/${slug}`)).data;
const header = await ev(`(() => { const s = document.querySelector('section[aria-labelledby="seller-name"]'); return { name: document.querySelector('#seller-name').childNodes[0].textContent.trim(), text: s.innerText, avatar: s.querySelector('[aria-hidden="true"]')?.textContent.trim(), stats: [...s.querySelectorAll('dl > div')].map((d) => d.querySelector('dt').textContent + ':' + d.querySelector('dd').textContent) }; })()`);
check('profile: name, avatar, verified, rating and reviews from the API', header.name === api.name && header.avatar === 'P' && header.text.includes('Verified seller') && header.stats.includes(`rating · ${api.reviews_count} reviews:${api.rating.toFixed(1)}`), JSON.stringify(header));
check('profile: member since and about', header.stats.includes('member since:Mar 2019') && header.text.includes(api.about));
check('profile: completed sales and offer counts from the API', [`completed sales:${api.stats.completed_sales}`, `active offers:${api.stats.active_offers}`, `in stock:${api.stats.offers_in_stock}`].every((s) => header.stats.includes(s)), JSON.stringify(header.stats));
check('profile page title', (await ev('document.title')).startsWith('PixelVault'));
await shot('1-seller-desktop.png', { x: 0, y: 150, width: 1280, height: 850 });

// 3. Cards: this seller's own price and offer
const listing = await apiJson(`/api/products?seller=${slug}&per_page=48`);
const cards = await ev(`[...document.querySelectorAll('article.group')].map((a) => ({ slug: a.querySelector('h3 a').getAttribute('href').split('/').pop(), price: [...a.innerText.matchAll(/€(\\d+\\.\\d{2})/g)].pop()?.[1] ?? null, label: /\\bPrice\\b/.test(a.innerText) ? 'Price' : /\\bFrom\\b/.test(a.innerText) ? 'From' : null }))`);
let wrong = [];
let cheaperElsewhere = 0;
for (const card of cards) {
  const detail = (await apiJson(`/api/products/${card.slug}`)).data;
  const own = detail.offers.find((o) => o.seller.slug === slug);
  if (!own) { wrong.push(`${card.slug}: no offer from ${slug}`); continue; }
  if (own.in_stock && card.price !== (own.price_cents / 100).toFixed(2)) wrong.push(`${card.slug}: ${card.price} vs ${own.price_cents}`);
  if (own.in_stock && detail.offers[0].in_stock && detail.offers[0].price_cents < own.price_cents) cheaperElsewhere++;
}
check('cards: every product shows THIS seller\'s price (checked against the product page)', wrong.length === 0 && cards.length === Math.min(24, listing.meta.total), wrong.join('; '));
check('cards: some are cheaper elsewhere, yet show this seller\'s price', cheaperElsewhere > 0, `${cheaperElsewhere} products`);
check('cards: labelled "Price" (one seller), not "From"', cards.every((c) => c.label === 'Price' || c.price === null));

// Add to cart adds this seller's offer
await ev(`localStorage.removeItem('marketplace-cart-v1')`);
const target1 = cards.find((c) => c.price);
const own1 = (await apiJson(`/api/products/${target1.slug}`)).data.offers.find((o) => o.seller.slug === slug);
const pos = await ev(`(() => { const a = [...document.querySelectorAll('article.group')].find((x) => x.querySelector('h3 a').getAttribute('href').endsWith(${JSON.stringify(target1.slug)})); a.scrollIntoView({ block: 'center' }); const r = a.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + 80 }; })()`);
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pos.x, y: pos.y }); await sleep(450);
const btn = await ev(`(() => { const a = [...document.querySelectorAll('article.group')].find((x) => x.querySelector('h3 a').getAttribute('href').endsWith(${JSON.stringify(target1.slug)})); const r = a.querySelector('button[aria-label^="Add to cart:"]:not(.w-11)').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: btn.x, y: btn.y, button: 'left', clickCount: 1 });
await sleep(300);
const cartItems = await ev(`JSON.parse(localStorage.getItem('marketplace-cart-v1') ?? '[]')`);
check('Add to cart adds this seller\'s offer', cartItems.length === 1 && cartItems[0].offer_id === own1.id, `${JSON.stringify(cartItems)} vs ${own1.id}`);
await ev(`localStorage.removeItem('marketplace-cart-v1')`);
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 });

// 4. Faceted filters within the seller
await ev('window.scrollTo(0, 0)');
const panelCounts = async () => { await ev(`[...document.querySelectorAll('aside button')].filter((b) => /more$/.test(b.textContent.trim())).forEach((b) => b.click())`); return ev(`Object.fromEntries([...document.querySelectorAll('aside fieldset')].map((f) => [f.querySelector('legend').textContent.trim(), [...f.querySelectorAll('label')].filter((l) => l.querySelector('input')).map((l) => [l.querySelectorAll(':scope > span')[1]?.textContent.trim(), Number(l.querySelectorAll(':scope > span')[2]?.textContent ?? -1), l.querySelector('input').disabled])]))`); };
let panel = await panelCounts();
let facets = await apiJson(`/api/products/filters?seller=${slug}`);
const platformsOk = facets.platforms.every((p) => panel.Platform.some(([n, c]) => n === p.name && c === p.product_count));
check('filter counts are scoped to the seller', platformsOk && facets.platforms.reduce((s, p) => s + p.product_count, 0) === listing.meta.total, JSON.stringify(panel.Platform));
await ev(`(() => { const fs = [...document.querySelectorAll('aside fieldset')].find((f) => f.querySelector('legend').textContent.trim() === 'Platform'); [...fs.querySelectorAll('label')].find((l) => l.textContent.includes('Steam')).querySelector('input').click(); })()`);
await settle();
panel = await panelCounts();
facets = await apiJson(`/api/products/filters?seller=${slug}&platform[]=steam`);
const total = (await apiJson(`/api/products?seller=${slug}&platform[]=steam&per_page=1`)).meta.total;
check('selecting Steam: URL stays on the seller, results and faceted counts follow', decodeURIComponent(await ev('location.pathname + location.search')) === `/sellers/${slug}?platform[]=steam` && (await ev(`Number(document.body.innerText.match(/Results found:\\s*(\\d+)/)[1])`)) === total && facets.genres.every((g) => panel.Genre.some(([n, c]) => n === g.name && c === g.product_count)), JSON.stringify({ url: await ev('location.pathname + location.search'), shown: await ev(`document.body.innerText.match(/Results found:\\s*(\\d+)/)?.[1]`), total, genreDiff: facets.genres.filter((g) => !panel.Genre.some(([n, c]) => n === g.name && c === g.product_count)).map((g) => g.name + ':' + g.product_count + '/' + JSON.stringify(panel.Genre.find(([n]) => n === g.name))) }));
check('zero-count options disabled within the seller too', Object.values(panel).flat().every(([n, c, d]) => (n === 'All products' ? !d : d === (c === 0))) , '');
await ev(`document.querySelector('button[aria-label="Remove filter: Steam"]').click()`); await settle();
check('removing the chip stays on the seller page', (await ev('location.pathname + location.search')) === `/sellers/${slug}`);

// 5. Not found
await go('/sellers/no-such-seller', `document.body.innerText.includes('Seller not found')`);
check('unknown seller: "Seller not found" with a way back', await ev(`document.body.innerText.includes('Seller not found') && !!document.querySelector('main a[href="/store"]')`));

// 6. Phone
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await go(`/sellers/${slug}`, sellerReady);
const phone = await ev(`({ overflow: document.documentElement.scrollWidth > innerWidth, stats: [...document.querySelectorAll('section[aria-labelledby="seller-name"] dl > div')].map((d) => Math.round(d.getBoundingClientRect().width)), cards: document.querySelectorAll('article.group').length })`);
check('phone: no sideways scroll, five statistics in two columns, product rows', !phone.overflow && phone.stats.length === 5 && phone.stats.every((w) => w > 90) && phone.cards > 0, JSON.stringify(phone));
await shot('2-seller-phone.png', { x: 0, y: 0, width: 390, height: 844 });
await ev(`[...document.querySelectorAll('button')].find((b) => /Sort and filter/.test(b.textContent)).click()`); await sleep(500);
check('phone: the filter drawer works on the seller page', await waitFor(`document.querySelectorAll('dialog[open] input[type="radio"]').length === 5`, 3000));
check('layout shift small (CLS < 0.05)', (await ev('window.__cls')) < 0.05, `CLS ${(await ev('window.__cls')).toFixed(4)}`);

check('no console errors (expected 404 excluded)', consoleErrors.filter((e) => !/status of 404/.test(e)).length === 0, consoleErrors.slice(0, 3).join(' | '));
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
finish(results);

async function shot(name, clip) { const sy = clip ? await ev('scrollY') : 0; const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, y: clip.y + sy, scale: 1 } } : {}) }); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64')); }
