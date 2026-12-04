// Browser checks for product covers on the local site (headless Chromium over CDP).
//
// Run: npm run test:browser -- covers-browser   (docs/TESTING.md § Browser tests)
import fs from 'node:fs';
import path from 'node:path';
import { startBrowser } from './support/browser.mjs';

const { BASE, SHOTS, sleep, send, ev: evaluate, listeners, go: goto, finish } = await startBrowser('covers-browser');

const coverRequests = []; const consoleErrors = []; const failedRequests = []; const urls = new Map();
listeners.push((msg) => {
  if (msg.method === 'Network.requestWillBeSent') { urls.set(msg.params.requestId, msg.params.request.url); if (msg.params.request.url.includes('/covers/')) coverRequests.push(msg.params.request.url); }
  if (msg.method === 'Runtime.exceptionThrown') consoleErrors.push(msg.params.exceptionDetails.text);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
  if (msg.method === 'Network.loadingFailed' && !msg.params.blockedReason) failedRequests.push(`${msg.params.errorText} ${msg.params.canceled ? '(canceled) ' : ''}${urls.get(msg.params.requestId)}`);
});
// Track layout shifts from the very start of each document.
await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });` });

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); };
const viewport = (width, height, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
const go = (url) => goto(url);
const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64')); };
const imgInfo = (selector) => evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].map((i) => ({ src: i.getAttribute('src'), loading: i.loading, w: i.getAttribute('width'), h: i.getAttribute('height'), alt: i.getAttribute('alt'), complete: i.complete, natural: i.naturalWidth, fp: i.getAttribute('fetchpriority'), box: [Math.round(i.parentElement.getBoundingClientRect().width), Math.round(i.parentElement.getBoundingClientRect().height)] }))`);

// 1. Homepage, desktop: covers are lazy, and only the visible ones load before scrolling.
await viewport(1280, 900);
await go('/', 4000);
const homeImgs = await imgInfo('img[src^="/covers/"]');
check('home: product covers rendered as <img>', homeImgs.length >= 10, `${homeImgs.length} images`);
check('home: every cover is lazy, 450x600, alt=""', homeImgs.every((i) => i.loading === 'lazy' && i.w === '450' && i.h === '600' && i.alt === ''));
await shot('1-home-desktop.png');
for (let y = 0; y < 12; y++) { await evaluate('window.scrollBy(0, 700)'); await sleep(350); }
await sleep(1500);
const homeAfter = await imgInfo('img[src^="/covers/"]');
check('home: all covers load after scrolling (none broken)', homeAfter.every((i) => i.complete && i.natural === 450), `${homeAfter.filter((i) => i.natural === 450).length}/${homeAfter.length} loaded`);
check('home: cover frames are 3:4', homeAfter.every((i) => Math.abs(i.box[0] / i.box[1] - 0.75) < 0.01));
check('home: layout shift small (CLS < 0.1)', (await evaluate('window.__cls')) < 0.1, `CLS ${(await evaluate('window.__cls')).toFixed(4)}`);

// 2. Catalog page, every active product has artwork.
await viewport(390, 844, true);
await send('Network.clearBrowserCache'); await send('Network.setCacheDisabled', { cacheDisabled: true });
await go('/cart', 1500); // leave the homepage so its decoded images are dropped
coverRequests.length = 0;
await go('/store', 3500);
const far = await evaluate(`[...document.querySelectorAll('img[src^="/covers/"]')].map((i) => ({ src: i.getAttribute('src'), below: Math.round(i.getBoundingClientRect().top - window.innerHeight) }))`);
const all = far; const requestedAll = all.map((x) => ({ ...x, requested: coverRequests.some((u) => u.endsWith(x.src)) }));
console.log('store (mobile) distance below fold -> requested:', requestedAll.map((x) => `${x.below}:${x.requested ? 'Y' : 'n'}`).join(' '));
// Chrome preloads lazy images about 1250px ahead; a cover shared with a nearer product is already loaded.
const farOnes = requestedAll.filter((x) => x.below > 1300 && !requestedAll.some((n) => n.src === x.src && n.below <= 1300));
check('store: covers > 1300px below the fold are not requested before scrolling', farOnes.length > 0 && farOnes.every((x) => !x.requested), `${farOnes.length} far-off covers, ${farOnes.filter((x) => x.requested).length} requested early`);
const catalogHasCards = await evaluate(`document.querySelectorAll('article.group').length`);
await send('Network.setCacheDisabled', { cacheDisabled: false });
await viewport(1280, 900);
await go('/store', 3500);
if (catalogHasCards) {
  for (let y = 0; y < 15; y++) { await evaluate('window.scrollBy(0, 800)'); await sleep(300); }
  await sleep(1500);
  // Products in the manifest show their loaded artwork; the others (withdrawn covers, docs/ARTWORK.md) the placeholder.
  const listed = await evaluate(`fetch('/covers/manifest.json').then((r) => r.json()).then((m) => Object.values(m.covers).flatMap((c) => c.slugs))`);
  const cat = await evaluate(`[...document.querySelectorAll('article.group')].map((a) => ({ slug: a.querySelector('h3 a').getAttribute('href').split('/').pop(), img: a.querySelector('img[src^="/covers/"]')?.naturalWidth ?? null, placeholder: !!a.querySelector('[aria-hidden="true"][style*="linear-gradient"]') }))`);
  const wrong = cat.filter((c) => (listed.includes(c.slug) ? c.img !== 450 : c.img !== null || !c.placeholder));
  check('catalog: listed products show loaded artwork, the others the placeholder', cat.length >= 20 && wrong.length === 0 && cat.some((c) => c.img === 450) && cat.some((c) => c.placeholder), `${cat.filter((c) => c.img === 450).length} artwork + ${cat.filter((c) => c.placeholder).length} placeholders of ${cat.length} cards; wrong: ${wrong.map((c) => c.slug).join(', ')}`);
}

// 3. Product page: the cover is eager with high priority.
await go('/product/elden-ring-steam-global', 3000);
const pdp = await imgInfo('img[src^="/covers/"]');
const pdpBox = pdp[0]?.box;
check('product page: cover is eager + fetchpriority=high and loaded', pdp.length === 1 && pdp[0].loading === 'eager' && pdp[0].fp === 'high' && pdp[0].natural === 450, JSON.stringify(pdp[0] ?? null));
await shot('2-product-desktop.png');

// 4. Fallback: block the image, the placeholder takes its place in the same frame.
await send('Network.setBlockedURLs', { urls: ['*/covers/elden-ring.*'] });
await go('/product/elden-ring-steam-global', 3000);
const fb = await evaluate(`(() => { const ph = document.querySelector('main [aria-hidden="true"][style*="linear-gradient"]') || document.querySelector('[aria-hidden="true"][style*="linear-gradient"]'); const r = ph?.getBoundingClientRect(); return { img: document.querySelectorAll('img[src*="/covers/elden-ring."]').length, placeholder: !!ph, box: r ? [Math.round(r.width), Math.round(r.height)] : null }; })()`);
check('fallback: failed image is replaced by the placeholder', fb.img === 0 && fb.placeholder, JSON.stringify(fb));
check('fallback: placeholder keeps the same frame size', JSON.stringify(fb.box) === JSON.stringify(pdpBox), `image ${JSON.stringify(pdpBox)} vs placeholder ${JSON.stringify(fb.box)}`);
await shot('3-product-fallback.png');
await send('Network.setBlockedURLs', { urls: [] });

// 5. Search suggestions show thumbnails.
await go('/', 3000);
await evaluate(`(() => { const i = document.querySelector('input[placeholder="Search for games"]'); i.focus(); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, 'elden'); i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
await sleep(2500);
const sugg = await imgInfo('[role="listbox"] img');
check('search: suggestion thumbnails load', sugg.length >= 1 && sugg.every((i) => i.natural === 450), `${sugg.length} thumbnails`);
await shot('4-search.png');

// 6. Cart shows the cover.
const offerId = await evaluate(`fetch('/api/products/elden-ring-steam-global').then((r) => r.json()).then((j) => j.data.offers.find((o) => o.in_stock).id)`);
await evaluate(`localStorage.setItem('marketplace-cart-v1', JSON.stringify([{ offer_id: ${offerId}, quantity: 1 }]))`);
await go('/cart', 3000);
const cart = await imgInfo('img[src^="/covers/"]');
check('cart: line shows the loaded cover', cart.length === 1 && cart[0].natural === 450, `${cart.length} images`);
await shot('5-cart.png');
await evaluate(`localStorage.removeItem('marketplace-cart-v1')`);

// 7. Mobile: horizontal cards, no horizontal scroll.
await viewport(390, 844, true);
await go('/', 4000);
const mob = await evaluate(`({ overflow: document.documentElement.scrollWidth > window.innerWidth, covers: [...document.querySelectorAll('img[src^="/covers/"]')].slice(0, 3).map((i) => Math.round(i.parentElement.getBoundingClientRect().width)) })`);
check('mobile: no horizontal page scroll', !mob.overflow);
check('mobile: list-row covers are 92px wide', mob.covers.length > 0 && mob.covers.every((w) => w === 92), JSON.stringify(mob.covers));
await shot('6-home-mobile.png');

check('no console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
const coverFailures = failedRequests.filter((r) => r.includes('/covers/'));
check('no failed cover requests', coverFailures.length === 0, coverFailures.slice(0, 3).join(' | '));
console.log('info: other cancelled requests (navigation aborts):', failedRequests.length - coverFailures.length);

for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
finish(results);
