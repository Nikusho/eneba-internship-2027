// Browser checks for Display key, Copy and the shared order layout. Registers e2e-keys-…@example.test.
//
// Run: npm run test:browser -- order-keys   (docs/TESTING.md § Browser tests)
import fs from 'node:fs';
import path from 'node:path';
import { ensureTestStock, startBrowser } from './support/browser.mjs';

const { BASE, SHOTS, sleep, send, ev, listeners, waitFor, settle, fill, payReady, clickPay, go: goto, finish } = await startBrowser('order-keys', { secureOrigin: process.env.BROWSER_SECURE === '1' });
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

// ---- Display key, Copy, activation steps, shared order layout (appended to the shared preamble) ----
const SECURE = process.env.BROWSER_SECURE === '1'; // BROWSER_SECURE=1: the local origin is treated as secure (HTTPS-like)
const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64')); };
const CODE = /DEMO-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/;
// Every API response body and its Cache-Control, to prove no code arrives before an explicit reveal.
const bodies = []; const headersById = new Map();
listeners.push(async (msg) => {
  if (msg.method === 'Network.responseReceived' && msg.params.response.url.includes('/api/')) headersById.set(msg.params.requestId, { url: msg.params.response.url, cc: msg.params.response.headers['cache-control'] ?? msg.params.response.headers['Cache-Control'] ?? '' });
  if (msg.method === 'Network.loadingFinished' && headersById.has(msg.params.requestId)) {
    const meta = headersById.get(msg.params.requestId);
    const b = await send('Network.getResponseBody', { requestId: msg.params.requestId });
    if (b && !b.__error) bodies.push({ ...meta, at: Date.now(), body: b.base64Encoded ? Buffer.from(b.body, 'base64').toString() : b.body });
  }
});
const click = async (selectorExpr) => {
  // A trusted click (real user activation), needed for clipboard writes.
  const box = await ev(`(() => { const el = ${selectorExpr}; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  await sleep(150);
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: box.x, y: box.y, button: 'left', clickCount: 1 });
};
const euro = (c) => '€' + (c / 100).toFixed(2);
if (SECURE) await send('Browser.grantPermissions', { origin: BASE, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] });

await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
await go('/store', "document.querySelectorAll('article.group').length > 0");
check(`${SECURE ? 'secure context (HTTPS-like)' : 'plain HTTP'}: isSecureContext=${await ev('window.isSecureContext')}, navigator.clipboard ${await ev('typeof navigator.clipboard')}`, (await ev('window.isSecureContext')) === SECURE);
// A Steam product (2 keys) and a PlayStation product (1 key), each with spare stock.
const list = (await apiJson('/api/products?per_page=48&in_stock=1')).data;
const pick = async (platform) => { for (const p of list.filter((x) => x.platform.slug === platform)) { const d = (await apiJson(`/api/products/${p.slug}`)).data; const o = d.offers.find((x) => x.in_stock && x.stock >= 3); if (o) return { d, o }; } };
const A = await pick('steam'); const B = await pick('playstation');
await ev(`localStorage.setItem('marketplace-cart-v1', JSON.stringify([{ offer_id: ${A.o.id}, quantity: 2 }, { offer_id: ${B.o.id}, quantity: 1 }]))`);
await go('/login?redirect=%2Fcheckout', `!!document.querySelector('main a[href^="/register"]')`);
await ev(`document.querySelector('main a[href^="/register"]').click()`); await sleep(600);
const email = `e2e-keys-${Date.now().toString(36)}@example.test`;
await fill('name', 'Keys Test'); await fill('email', email); await fill('password', 'keys-test-4242');
await ev(`document.querySelector('form button[type="submit"]').click()`);
await waitFor(`location.pathname === '/checkout'`); await waitFor(payReady); await settle();
await clickPay();
await waitFor(`location.pathname.startsWith('/checkout/complete/')`); await waitFor(`document.querySelectorAll('ul[aria-label="Purchased products"] > li').length === 2`); await settle(); await sleep(500);
const ref = (await ev('location.pathname')).split('/').pop();

// 1. Nothing revealed yet: no code in any API response, the DOM or browser storage
const page0 = await ev(`(() => { const items = [...document.querySelectorAll('ul[aria-label="Purchased products"] > li')]; return {
  html: document.documentElement.outerHTML, storage: JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }),
  masked: items.map((li) => li.querySelectorAll('[aria-label="Hidden key"]').length), buttons: items.map((li) => [...li.querySelectorAll('button')].find((b) => /Display key/.test(b.textContent))?.textContent.trim() ?? null) }; })()`);
const leaked = bodies.filter((b) => CODE.test(b.body)).map((b) => b.url);
check('after paying: no key code in any API response (checkout, order, quote, cart), in the page or in local/session storage', leaked.length === 0 && !CODE.test(page0.html) && !CODE.test(page0.storage) && bodies.some((b) => b.url.endsWith('/api/checkout')), JSON.stringify(leaked));
check('each line shows masked keys (2 and 1) and its own "Display keys" / "Display key" button', JSON.stringify(page0.masked) === '[2,1]' && JSON.stringify(page0.buttons) === '["Display keys","Display key"]', JSON.stringify(page0));
const order = (await apiJson(`/api/orders/${ref}`)).data;
const info = await ev(`[...document.querySelectorAll('ul[aria-label="Purchased products"] > li')].map((li) => ({ cover: !!li.querySelector('img[src^="/covers/"], [style*="linear-gradient"]'), text: li.innerText }))`);
check('each line: artwork, name, platform · region, seller, quantity, unit price and line total', order.items.every((it, i) => info[i].cover && info[i].text.includes(it.product_title) && info[i].text.includes(`${it.platform.name} · ${it.region}`.toUpperCase()) && info[i].text.includes(it.seller_name) && info[i].text.includes(`${euro(it.unit_price_cents)} each`) && info[i].text.includes(euro(it.line_total_cents)) && new RegExp(`Quantity\\s*${it.quantity}`).test(info[i].text)), JSON.stringify(info.map((x) => x.text.slice(0, 160))));
check('activation steps per platform equal the API (Steam and PlayStation), with the demo reminder', order.items.every((it, i) => it.activation.steps.every((s) => info[i].text.includes(s)) && info[i].text.includes(`How to activate on ${it.activation.where}`.toUpperCase()) && /can’t be redeemed/.test(info[i].text)) && order.items[0].activation.where === 'Steam' && order.items[1].activation.where === 'PlayStation Store');
await shot(`1-hidden${SECURE ? '-secure' : ''}.png`);

// 2. CSRF: a reveal without the XSRF header is refused
const noCsrf = await ev(`fetch('/api/orders/${ref}/items/1/keys', { method: 'POST', credentials: 'include', headers: { Accept: 'application/json' } }).then((r) => r.status)`);
// Laravel 13's PreventRequestForgery accepts a request the browser marks Sec-Fetch-Site: same-origin (a
// header page scripts can't set; browsers only send it to secure origins). Over plain HTTP there is no such
// header, so the XSRF token is required. A cross-site page would send "cross-site" and need the token too.
check(SECURE ? 'secure context: a same-origin reveal is accepted by Laravel’s Sec-Fetch-Site origin check (cross-site still needs the token)' : 'plain HTTP: reveal without the CSRF token → 419, nothing returned', SECURE ? noCsrf === 200 : noCsrf === 419, String(noCsrf));

// 3. Display key (trusted click)
const bodiesBefore = bodies.length;
await click(`[...document.querySelectorAll('ul[aria-label="Purchased products"] > li')[0].querySelectorAll('button')].find((b) => /Display key/.test(b.textContent))`);
await waitFor(`document.querySelectorAll('ul[aria-label="Purchased products"] > li')[0].querySelectorAll('code').length === 2`); await settle();
const reveal = bodies.slice(bodiesBefore).find((b) => /\/items\/1\/keys$/.test(b.url) && /"keys"/.test(b.body));
const shown = await ev(`[...document.querySelectorAll('ul[aria-label="Purchased products"] > li')[0].querySelectorAll('code')].map((c) => c.textContent)`);
const line1 = await ev(`document.querySelectorAll('ul[aria-label="Purchased products"] > li')[0].innerText`);
check('Display keys: line 1 shows its 2 codes from POST …/items/1/keys (Cache-Control no-store), line 2 stays hidden', reveal && JSON.stringify(JSON.parse(reveal.body).data.keys) === JSON.stringify(shown) && /no-store/.test(reveal.cc) && (await ev(`document.querySelectorAll('ul[aria-label="Purchased products"] > li')[1].querySelectorAll('code').length`)) === 0, JSON.stringify({ shown, cc: reveal?.cc }));
check('"First displayed …" appears in small secondary text', /First displayed \d{1,2} \w{3} \d{4}/.test(line1));
check('revealed codes are not written to local or session storage', !CODE.test(await ev(`JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage })`)));

// 4. Copy: a real click; the copied text is captured from the copy event (fallback) or read back (Clipboard API)
// What reaches the clipboard: over plain HTTP the fallback fires a "copy" event; in a secure context the
// Clipboard API is used. The page can't read the clipboard back (our Permissions-Policy sets clipboard-read=()),
// so record the text passed to the real writeText, which still runs; "Copied" shows only if it succeeded.
await ev(`window.__copied = null; document.addEventListener('copy', (e) => { window.__copied = e.target && 'value' in e.target ? e.target.value : document.getSelection().toString(); }, { once: true });
  if (navigator.clipboard?.writeText) { const real = navigator.clipboard.writeText.bind(navigator.clipboard); navigator.clipboard.writeText = (text) => { window.__copied = text; return real(text); }; }`);
await click(`document.querySelectorAll('ul[aria-label="Purchased products"] > li')[0].querySelector('button[aria-label^="Copy key"]')`);
await waitFor(`document.querySelectorAll('ul[aria-label="Purchased products"] > li')[0].querySelector('button[aria-label^="Copy key"]').textContent.trim() !== 'Copy'`, 3000);
const copied = await ev('window.__copied');
const fb = await ev(`(() => { const li = document.querySelectorAll('ul[aria-label="Purchased products"] > li')[0].querySelector('code').closest('li'); return { button: li.querySelector('button').textContent.trim(), status: li.querySelector('[role=status]').textContent }; })()`);
check(`Copy (${SECURE ? 'Clipboard API' : 'fallback on plain HTTP'}): the clipboard gets exactly the first key; the button says "Copied" and announces it`, copied === shown[0] && fb.button === 'Copied' && fb.status === 'Key copied.', JSON.stringify({ copied, fb }));
// Failure path: no Clipboard API and execCommand refused → visible message, key selected for Ctrl+C
await ev(`(() => { window.__exec = document.execCommand; document.execCommand = () => false; try { Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }); } catch {} })()`);
await click(`document.querySelectorAll('ul[aria-label="Purchased products"] > li')[0].querySelectorAll('button[aria-label^="Copy key"]')[1]`);
await sleep(300);
const fail = await ev(`(() => { const li = document.querySelectorAll('ul[aria-label="Purchased products"] > li')[0].querySelectorAll('code')[1].closest('li'); const st = li.querySelector('[role=status]'); return { text: st.textContent, visible: st.getBoundingClientRect().height > 0, selected: document.getSelection().toString() }; })()`);
check('Copy failure: a visible "Couldn’t copy … press Ctrl+C" message and the key is selected', /Couldn’t copy/.test(fail.text) && fail.visible && fail.selected === shown[1], JSON.stringify(fail));
await ev(`document.execCommand = window.__exec`);
await shot(`2-revealed${SECURE ? '-secure' : ''}.png`);

// 5. Concurrent reveals of line 2: one first-reveal time for all
const xsrf = `decodeURIComponent((document.cookie.match(/XSRF-TOKEN=([^;]+)/) || [])[1] || '')`;
const parallel = await ev(`Promise.all(Array.from({ length: 8 }, () => fetch('/api/orders/${ref}/items/2/keys', { method: 'POST', credentials: 'include', headers: { Accept: 'application/json', 'X-XSRF-TOKEN': ${xsrf} } }).then(async (r) => ({ s: r.status, t: (await r.json()).data?.first_revealed_at }))))`);
const after = (await apiJson(`/api/orders/${ref}`)).data.items[1].first_revealed_at;
check('8 simultaneous reveals of line 2: all 200 with the same first_revealed_at, which the order keeps', parallel.every((p) => p.s === 200 && p.t === parallel[0].t) && after === parallel[0].t, JSON.stringify(parallel.map((p) => p.s + ' ' + p.t)));

// 6. Order page: same layout, keys hidden again, first-reveal time kept, display again works
const t1 = (await apiJson(`/api/orders/${ref}`)).data.items[0].first_revealed_at;
await go(`/orders/${ref}`, `document.querySelectorAll('ul[aria-label="Purchased products"] > li').length === 2`);
const op = await ev(`(() => { const items = [...document.querySelectorAll('ul[aria-label="Purchased products"] > li')]; return { masked: items.map((li) => li.querySelectorAll('[aria-label="Hidden key"]').length), codes: document.querySelectorAll('ul[aria-label="Purchased products"] code').length, first: items[0].innerText.match(/First displayed [^\\n]+/)?.[0] ?? null, sections: items.map((li) => [...li.querySelectorAll('h2, h3')].map((h) => h.textContent.trim().replace(/\\s+/g, ' '))) }; })()`);
check('/orders/{ref}: the same line layout as the confirmation, keys hidden again, "First displayed" kept', JSON.stringify(op.masked) === '[2,1]' && op.codes === 0 && !!op.first && op.sections[0].length === 3, JSON.stringify(op));
await click(`[...document.querySelectorAll('ul[aria-label="Purchased products"] > li')[0].querySelectorAll('button')].find((b) => /Display key/.test(b.textContent))`);
await waitFor(`document.querySelectorAll('ul[aria-label="Purchased products"] > li')[0].querySelectorAll('code').length === 2`); await settle();
check('displaying again works and never changes the first-reveal time', JSON.stringify(await ev(`[...document.querySelectorAll('ul[aria-label="Purchased products"] > li')[0].querySelectorAll('code')].map((c) => c.textContent)`)) === JSON.stringify(shown) && (await apiJson(`/api/orders/${ref}`)).data.items[0].first_revealed_at === t1);

// 7. Order history: artwork thumbnails, no codes
await go('/orders', `document.querySelectorAll('main a[href^="/orders/"]').length > 0`);
const hist = await ev(`(() => { const row = document.querySelector('main a[href="/orders/${ref}"]'); return { thumbs: row.querySelectorAll('img[src^="/covers/"], [style*="linear-gradient"]').length, codes: CODE_RE.test(document.body.innerHTML) }; })()`.replace('CODE_RE', '/DEMO-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/'));
check('order history: the order row shows artwork for both lines and no code', hist.thumbs === 2 && !hist.codes, JSON.stringify(hist));

// 8. Another account can't display them
await ev(`fetch('/api/auth/logout', { method: 'POST', credentials: 'include', headers: { Accept: 'application/json', 'X-XSRF-TOKEN': ${xsrf} } })`); await sleep(500);
const guest = await ev(`fetch('/sanctum/csrf-cookie', { credentials: 'include' }).then(() => fetch('/api/orders/${ref}/items/1/keys', { method: 'POST', credentials: 'include', headers: { Accept: 'application/json', 'X-XSRF-TOKEN': ${xsrf} } })).then((r) => r.status)`);
check('signed out: reveal → 401', guest === 401, String(guest));

// 9. Phones
const bad = [];
for (const w of [320, 390, 768]) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: true });
  await go('/login?redirect=' + encodeURIComponent(`/orders/${ref}`), `!!document.querySelector('input[name="email"]')`);
  await fill('email', email); await fill('password', 'keys-test-4242');
  await ev(`document.querySelector('form button[type="submit"]').click()`);
  await waitFor(`document.querySelectorAll('ul[aria-label="Purchased products"] > li').length === 2`); await settle();
  await click(`[...document.querySelectorAll('ul[aria-label="Purchased products"] > li')[0].querySelectorAll('button')].find((b) => /Display key/.test(b.textContent))`);
  await waitFor(`document.querySelectorAll('ul[aria-label="Purchased products"] code').length === 2`);
  const g = await ev(`({ overflow: document.documentElement.scrollWidth > innerWidth, buttons: [...document.querySelectorAll('ul[aria-label="Purchased products"] button')].map((b) => Math.round(b.getBoundingClientRect().height)), fits: [...document.querySelectorAll('ul[aria-label="Purchased products"] > li')].every((li) => li.getBoundingClientRect().right <= innerWidth + 0.5) })`);
  if (g.overflow || !g.fits || g.buttons.some((h) => h < 44)) bad.push([w, g]);
  if (w === 390) await shot(`3-phone${SECURE ? '-secure' : ''}.png`);
  await ev(`fetch('/api/auth/logout', { method: 'POST', credentials: 'include', headers: { Accept: 'application/json', 'X-XSRF-TOKEN': ${xsrf} } })`); await sleep(400);
}
check('320 / 390 / 768 px: no sideways scroll, lines fit, every button at least 44 px tall', bad.length === 0, JSON.stringify(bad));

check('no console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : `  (${r.detail})`}`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
console.log(`test user: ${email}`);
finish(results);
