// Browser checks for the wishlist (headless Chromium over CDP) on the local site (development database).
// Registers two throwaway users (e2e-wl-…@example.test).
// Run: npm run test:browser -- wishlist   (docs/TESTING.md § Browser tests)
import fs from 'node:fs';
import path from 'node:path';
import { startBrowser } from './support/browser.mjs';

const { BASE, SHOTS, sleep, send, ev, listeners, settle, waitFor, fill, go: goto, finish } = await startBrowser('wishlist');

const requests = []; const consoleErrors = []; const inflight = new Set();
listeners.push((msg) => {
  if (msg.method === 'Network.requestWillBeSent' && msg.params.request.url.includes('/api/')) inflight.add(msg.params.requestId);
  if (msg.method === 'Network.loadingFinished' || msg.method === 'Network.loadingFailed') inflight.delete(msg.params.requestId);
  if (msg.method === 'Network.requestWillBeSent' && msg.params.request.url.includes('/api/wishlist')) requests.push(`${msg.params.request.method} ${msg.params.request.url.replace(BASE, '')}`);
  if (msg.method === 'Runtime.exceptionThrown') consoleErrors.push(msg.params.exceptionDetails.text);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    const text = msg.params.args.map((a) => a.value ?? a.description).join(' ');
    if (!/status of (401|419|422)/.test(text)) consoleErrors.push(text); // expected answers in the error checks
  }
});
await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });` });

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); };
const viewport = (width, height, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
const ready = async (url) => { const p = url.split('?')[0]; if (p === '/store' || p === '/') await waitFor("document.querySelectorAll('article.group').length >= 9"); else if (p.startsWith('/product/')) await waitFor("!!document.querySelector('main button[aria-label^=\"Save to wishlist:\"]')"); else if (p === '/wishlist') await waitFor("document.querySelectorAll('article.group').length > 0 || /empty|Log in to see/.test(document.querySelector('main').innerText)"); await settle(); };
const go = async (url, wait = 0) => { inflight.clear(); await goto(url); await ready(url); };
// In-app navigation (no reload), like clicking a link.
const spa = async (url) => { await ev(`(() => { window.history.pushState({}, '', ${JSON.stringify(url)}); window.dispatchEvent(new PopStateEvent('popstate')); })()`); await ready(url); };
const shot = async (name, clip) => { const sy = clip ? await ev('scrollY') : 0; const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, y: clip.y + sy, scale: 1 } } : {}) }); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64')); };
const mouse = (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
const click = async (x, y) => { await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); };
const key = async (k, code, vk, text) => { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk, ...(text ? { text } : {}) }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk }); await sleep(100); };

const hearts = () => ev(`[...document.querySelectorAll('article.group')].map((a) => { const b = a.querySelector('button[aria-label^="Save to wishlist:"]'); return { slug: a.querySelector('h3 a').getAttribute('href').split('/').pop(), pressed: b?.getAttribute('aria-pressed') === 'true' }; })`);
const heartBox = (n) => ev(`(() => { const a = document.querySelectorAll('article.group')[${n}]; const b = a.querySelector('button[aria-label^="Save to wishlist:"]'); const r = b.getBoundingClientRect(); const cover = a.querySelector('[class*="aspect-"]').getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, right: Math.round(cover.right - r.right), top: Math.round(r.top - cover.top), hit: b === t || b.contains(t), visible: getComputedStyle(b.parentElement).opacity === '1', opacity: getComputedStyle(b.parentElement).opacity }; })()`);
const badge = () => ev(`(() => { const l = [...document.querySelectorAll('a[href="/wishlist"]')].find((a) => a.offsetParent !== null); return l ? { label: l.getAttribute('aria-label'), badge: l.querySelector('span')?.textContent ?? '' } : null; })()`);
const serverList = () => ev(`fetch('/api/wishlist', { headers: { Accept: 'application/json' } }).then(async (r) => r.status === 200 ? (await r.json()).data.map((p) => p.slug) : r.status)`);
const submit = async () => { await ev(`document.querySelector('form button[type="submit"]').click()`); await sleep(2500); };
const logout = async () => { await go('/account', 2500); await ev(`[...document.querySelectorAll('button')].find((b) => /log out/i.test(b.textContent)).click()`); await sleep(2000); };
const login = async (email) => { await go('/login', 2000); await fill('email', email); await fill('password', PASSWORD); await submit(); };
const suffix = Date.now().toString(36);
const A = `e2e-wl-a-${suffix}@example.test`; const B = `e2e-wl-b-${suffix}@example.test`; const PASSWORD = 'wishlist-test-42';

// ===== 1. Guest =====
await viewport(1280, 1000);
await go('/store');
let h = await hearts();
check('guest: a heart on every product card, none pressed', h.length === 24 && h.every((x) => !x.pressed), `${h.length} hearts`);
const hb0 = await heartBox(0);
check('desktop: heart hidden until hover, still top-right of the cover, 44px target', hb0.opacity === '0' && hb0.w === 44 && hb0.h === 44 && hb0.right === 0 && hb0.top === 0, JSON.stringify(hb0));
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: hb0.x - 60, y: hb0.y + 80 }); await sleep(450);
const hb0h = await heartBox(0);
check('desktop: hovering the card reveals the heart', hb0h.visible && hb0h.hit, JSON.stringify(hb0h));
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 }); await sleep(450);
check('no nested interactive elements', (await ev(`document.querySelectorAll('a a, a button, button a, button button').length`)) === 0);
check('guest: header heart without a counter', JSON.stringify(await badge()) === JSON.stringify({ label: 'Wishlist', badge: '' }), JSON.stringify(await badge()));
check('guest: no wishlist request', requests.length === 0, requests.join(', '));
await click(hb0.x, hb0.y); await sleep(1200);
check('guest: heart opens login with a note and the way back', (await ev('location.pathname + location.search')) === '/login?reason=wishlist&redirect=%2Fstore' && (await ev(`document.body.textContent.includes('save games to your wishlist')`)));
await shot('1-guest-login-note.png', { x: 0, y: 0, width: 1280, height: 640 });
await go('/wishlist', 2000);
check('guest: /wishlist asks to log in or register', await ev(`document.body.textContent.includes('Log in to see your wishlist') && !!document.querySelector('a[href="/register?redirect=%2Fwishlist"]')`));
check('guest API: 401', (await ev(`fetch('/api/wishlist', { headers: { Accept: 'application/json' } }).then((r) => r.status)`)) === 401);

// ===== 2. Register A through the heart flow (login → "Create an account" keeps the way back) =====
await go('/store'); await click(hb0.x, hb0.y); await sleep(1200);
await ev(`document.querySelector('main a[href^="/register?"]').click()`); await sleep(1000);
check('register link keeps the reason and the way back', (await ev('location.search')) === '?reason=wishlist&redirect=%2Fstore');
requests.length = 0;
await fill('name', 'Wishlist A'); await fill('email', A); await fill('password', PASSWORD); await submit();
check('after registering: back on the store', (await ev('location.pathname')) === '/store');
await sleep(500);
check('signed in: list loaded once, header shows no count yet', requests.filter((r) => r.startsWith('GET')).length === 1 && (await badge()).badge === '', requests.join(', '));

// ===== 3. Save / remove, immediate counter =====
requests.length = 0;
if (!(await hearts()).length) { for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  (${r.detail})` : ''}`); console.log('DEBUG at', await ev('location.href'), await ev(`document.querySelector('main')?.innerText.slice(0, 400)`)); process.exit(1); }
const s0 = (await hearts())[0].slug;
await click(hb0.x, hb0.y);
const instant = { pressed: (await hearts())[0].pressed, badge: (await badge()).badge };
check('save: heart and header counter update immediately (before the server answers)', instant.pressed && instant.badge === '1', JSON.stringify(instant));
await settle();
const saveRequests = [...requests];
check('save: one PUT, then one list refresh', JSON.stringify(saveRequests) === JSON.stringify([`PUT /api/wishlist/${s0}`, 'GET /api/wishlist']), saveRequests.join(', '));
check('save: stored on the server', JSON.stringify(await serverList()) === JSON.stringify([s0]));
await shot('2-store-saved.png', { x: 20, y: 300, width: 1000, height: 500 });

// CSRF: a change without the CSRF token is refused.
check('CSRF: PUT without the token is refused (419)', (await ev(`fetch('/api/wishlist/${s0}', { method: 'PUT', headers: { Accept: 'application/json' } }).then((r) => r.status)`)) === 419);

// ===== 4. Rapid clicks =====
requests.length = 0;
const hb1 = await heartBox(1); const hb2 = await heartBox(2);
const s1 = (await hearts())[1].slug; const s2 = (await hearts())[2].slug;
for (let i = 0; i < 5; i++) await click(hb1.x, hb1.y); // odd → saved
for (let i = 0; i < 4; i++) await click(hb2.x, hb2.y); // even → not saved
check('rapid clicks: counter follows every click', (await badge()).badge === '2', (await badge()).badge);
await settle();
const afterRapid = await serverList();
h = await hearts();
check('rapid clicks: server ends in the last clicked state', JSON.stringify([...afterRapid].sort()) === JSON.stringify([s0, s1].sort()), JSON.stringify(afterRapid));
check('rapid clicks: screen agrees with the server', h[1].pressed && !h[2].pressed && (await badge()).badge === '2');
const mutations = requests.filter((r) => !r.startsWith('GET'));
check('rapid clicks: requests sent one at a time, only as needed', mutations.length <= 4 && mutations.filter((r) => r.includes(s1)).length <= 2, mutations.join(', '));

// ===== 5. Same state everywhere: product page, other pages, reload =====
await spa(`/product/${s0}`);
check('product page: heart shown and pressed', (await ev(`document.querySelector('main button[aria-label^="Save to wishlist:"]')?.getAttribute('aria-pressed')`)) === 'true');
const pp = await ev(`(() => { const b = document.querySelector('main button[aria-label^="Save to wishlist:"]').getBoundingClientRect(); const h = document.querySelector('main h1').getBoundingClientRect(); const cover = document.querySelector('main [class*="aspect-"]').getBoundingClientRect(); const chips = document.querySelector('main ul[aria-label="Platform and region"]').getBoundingClientRect(); return { rightOfTitle: b.left >= h.right - 1, besideChipsTop: Math.abs(b.top - chips.top) <= 2, offCover: b.left > cover.right, size: [b.width, b.height] }; })()`);
check('product page: heart beside the title (right side, top-aligned), not on the cover, 44px', pp.rightOfTitle && pp.besideChipsTop && pp.offCover && pp.size.join() === '44,44', JSON.stringify(pp));
await shot('3-product-page.png', { x: 0, y: 170, width: 1280, height: 420 });
await ev(`document.querySelector('main button[aria-label^="Save to wishlist:"]').click()`);
check('product page: remove updates the counter at once', (await badge()).badge === '1');
await settle();
await spa('/store');
check('store reflects the product page change', !(await hearts()).find((x) => x.slug === s0).pressed);
await go('/store');
h = await hearts();
check('after a reload: still saved (server)', h.find((x) => x.slug === s1).pressed && (await badge()).badge === '1', JSON.stringify({ s1, pressed: h.filter((x) => x.pressed).map((x) => x.slug), badge: await badge(), server: await serverList() }));

// ===== 6. Keyboard =====
await ev(`document.querySelectorAll('article.group')[3].querySelector('button[aria-label^="Save to wishlist:"]').focus()`);
await key('Tab', 'Tab', 9);
check('keyboard: Tab goes heart → title', await ev(`document.activeElement.closest('h3') !== null`));
await key('Tab', 'Tab', 9, null); await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, modifiers: 8 });
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 });
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16 }); await sleep(150);
const kbSlug = await ev(`document.activeElement.getAttribute('aria-label')`);
check('keyboard: a focused heart is revealed', await ev(`getComputedStyle(document.activeElement.parentElement).opacity === '1'`));
check('keyboard: heart has a visible focus ring', await ev(`document.activeElement.matches(':focus-visible') && getComputedStyle(document.activeElement).outlineStyle === 'solid'`), kbSlug);
await key(' ', 'Space', 32, ' ');
await sleep(150);
check('keyboard: Space on the heart saves', (await ev(`document.activeElement.getAttribute('aria-pressed')`)) === 'true' && (await badge()).badge === '2', kbSlug);
await key('Enter', 'Enter', 13, '\r');
await settle();
check('keyboard: Enter on the heart removes', (await ev(`document.activeElement.getAttribute('aria-pressed')`)) === 'false' && (await badge()).badge === '1');
await ev(`document.activeElement.blur()`);

// ===== 7. Hover panel never covers the heart =====
const c0 = await ev(`(() => { const r = document.querySelector('article.group').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + 100 }; })()`);
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c0.x, y: c0.y }); await sleep(450);
const hov = await heartBox(0);
check('hover: heart stays visible and clickable while the panel slides up', hov.visible && hov.hit);
await shot('4-store-hover-with-heart.png', { x: 20, y: 300, width: 1000, height: 500 });

// ===== 8. Wishlist page =====
await ev(`document.querySelectorAll('article.group')[4].querySelector('button[aria-label^="Save to wishlist:"]').click()`);
await settle();
await spa('/wishlist');
let page = await ev(`({ heading: document.querySelector('h1').textContent, cards: [...document.querySelectorAll('article.group h3 a')].map((a) => a.textContent) })`);
check('wishlist page: saved games as cards, newest first, with a count', page.cards.length === 2 && /\(2 games\)/.test(page.heading), JSON.stringify(page));
await shot('5-wishlist-page.png', { x: 0, y: 150, width: 1280, height: 640 });
// Add to cart from the wishlist page (card quick action)
await ev(`localStorage.removeItem('marketplace-cart-v1')`);
const w0 = await ev(`(() => { const r = document.querySelector('article.group').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + 100 }; })()`);
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: w0.x, y: w0.y }); await sleep(450);
const addBtn = await ev(`(() => { const r = document.querySelector('article.group button[aria-label^="Add to cart:"]:not(.w-11)').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
await click(addBtn.x, addBtn.y); await settle();
const accountCart = await ev(`fetch('/api/cart', { headers: { Accept: 'application/json' } }).then((r) => r.json()).then((j) => j.data.items)`);
check('wishlist page: Add to cart adds to the account cart (server) and the header counter', accountCart.length === 1 && accountCart[0].quantity === 1 && (await ev(`document.querySelector('a[href="/cart"]').getAttribute('aria-label')`)) === 'Cart, 1 item', JSON.stringify(accountCart));
await ev(`fetch('/api/cart/items/${accountCart[0]?.offer_id}', { method: 'DELETE', headers: { 'X-XSRF-TOKEN': decodeURIComponent(document.cookie.match(/XSRF-TOKEN=([^;]+)/)[1]), Accept: 'application/json' } })`);
// Remove with the keyboard: focus moves to the heading
await ev(`document.querySelector('article.group button[aria-label^="Save to wishlist:"]').focus()`);
await key('Enter', 'Enter', 13, '\r'); await sleep(200);
page = await ev(`({ heading: document.querySelector('h1').textContent, cards: document.querySelectorAll('article.group').length, focus: document.activeElement.tagName })`);
check('wishlist page: removing hides the card at once, updates the count, keeps focus on the page', page.cards === 1 && /\(1 game\)/.test(page.heading) && page.focus === 'H1' && (await badge()).badge === '1', JSON.stringify(page));
await settle();
await ev(`document.querySelector('article.group button[aria-label^="Save to wishlist:"]').click()`); await settle();
check('wishlist page: empty state after removing the last game', await ev(`document.body.textContent.includes('Your wishlist is empty')`));
check('server agrees: empty', JSON.stringify(await serverList()) === '[]');

// ===== 9. Error handling: a full wishlist (simulated 422) rolls back with a message =====
await go('/store');
await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/wishlist/*', requestStage: 'Request' }] });
const onPaused = async (msg) => {
  if (msg.method !== 'Fetch.requestPaused') return;
  const body = Buffer.from(JSON.stringify({ message: 'Your wishlist is full.', code: 'wishlist_full', limit: 100 })).toString('base64');
  await send('Fetch.fulfillRequest', { requestId: msg.params.requestId, responseCode: 422, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }], body });
};
listeners.push(onPaused);
await ev(`document.querySelectorAll('article.group')[5].querySelector('button[aria-label^="Save to wishlist:"]').click()`);
await sleep(800);
const full = await ev(`(() => { const a = document.querySelectorAll('article.group')[5]; return { pressed: a.querySelector('button[aria-label^="Save to wishlist:"]').getAttribute('aria-pressed'), alert: a.querySelector('[role="alert"]')?.textContent ?? null }; })()`);
check('full wishlist: heart rolls back and explains why', full.pressed === 'false' && /full \(100 games\)/.test(full.alert ?? '') && (await badge()).badge === '', JSON.stringify(full));
const c5 = await ev(`(() => { const a = document.querySelectorAll('article.group')[5]; a.scrollIntoView({ block: 'center' }); const r = a.getBoundingClientRect(); return { x: r.x - 20, y: r.y - 20, width: r.width + 140, height: 260 }; })()`);
await shot('6-full-message.png', c5);
listeners.splice(listeners.indexOf(onPaused), 1);
await send('Fetch.disable');

// ===== 10. Account isolation =====
await go('/store');
await ev(`document.querySelectorAll('article.group')[6].querySelector('button[aria-label^="Save to wishlist:"]').click()`);
await settle();
const s6 = (await hearts())[6].slug;
// A saves one more with a slow network and logs out before it finishes.
await send('Network.emulateNetworkConditions', { offline: false, latency: 1500, downloadThroughput: -1, uploadThroughput: -1 });
await ev(`document.querySelectorAll('article.group')[7].querySelector('button[aria-label^="Save to wishlist:"]').click()`);
const s7 = (await hearts())[7].slug;
await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
await logout();
await go('/store');
h = await hearts();
check('after logout: no hearts pressed, no counter', h.every((x) => !x.pressed) && (await badge()).badge === '');
// Register B
await go('/register', 2000);
await fill('name', 'Wishlist B'); await fill('email', B); await fill('password', PASSWORD); await submit();
await go('/store');
h = await hearts();
check("B: sees none of A's saved games", h.every((x) => !x.pressed) && (await badge()).badge === '' && JSON.stringify(await serverList()) === '[]', JSON.stringify(h.filter((x) => x.pressed)));
await go('/wishlist', 2500);
check("B: wishlist page is empty", await ev(`document.body.textContent.includes('Your wishlist is empty')`));
await go('/store');
await ev(`document.querySelectorAll('article.group')[8].querySelector('button[aria-label^="Save to wishlist:"]').click()`);
await settle();
const s8 = (await hearts())[8].slug;
await logout();
await login(A);
await go('/store');
const aList = await serverList();
h = await hearts();
check("A again: own list only (A's saves kept, B's not visible)", aList.includes(s6) && !aList.includes(s8) && h.find((x) => x.slug === s6).pressed && !h.find((x) => x.slug === s8).pressed, JSON.stringify(aList));
check('A again: the save sent just before logout belongs to A', aList.includes(s7), JSON.stringify(aList));
check('A again: counter matches the server', (await badge()).badge === String(aList.length));

// ===== 11. Phones and the mobile menu =====
await viewport(390, 844, true);
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await go('/store');
const mh = await heartBox(0);
const hdr = await ev(`(() => { const row = document.querySelector('button[aria-label="Open menu"]').parentElement; const logo = row.children[1]; const right = Math.max(...[...logo.querySelectorAll('svg, span')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.getBoundingClientRect().right)); return { overflow: document.documentElement.scrollWidth > innerWidth, logoClear: right <= row.children[2].getBoundingClientRect().left, icons: [...row.querySelectorAll(':scope > a, :scope > button')].filter((e) => e !== logo).map((e) => Math.round(e.getBoundingClientRect().width)) }; })()`);
check('phone: header fits (5 icons at 44px, logo not overlapping, no sideways scroll)', !hdr.overflow && hdr.logoClear && hdr.icons.every((w) => w === 44), JSON.stringify(hdr));
check('phone: heart on the small cover, always visible, 44px, tappable', mh.visible && mh.hit && mh.w === 44 && mh.right === 0 && mh.top === 0, JSON.stringify(mh));
await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: mh.x, y: mh.y }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(300);
check('phone: tapping the heart toggles it without opening the product', (await ev('location.pathname')) === '/store' && (await hearts())[0].pressed !== h[0].pressed);
await settle();
await shot('7-phone-store.png', { x: 0, y: 0, width: 390, height: 844 });
await ev(`document.querySelector('button[aria-label="Open menu"]').click()`); await sleep(500);
check('phone: mobile menu has a Wishlist link', await ev(`!![...document.querySelectorAll('a[href="/wishlist"]')].find((a) => a.textContent.trim() === 'Wishlist')`));
await go('/wishlist', 2500);
const pw = await ev(`({ fits: document.documentElement.scrollWidth <= innerWidth, cards: document.querySelectorAll('article.group').length, text: document.querySelector('main').innerText.slice(0, 120) })`);
check('phone: wishlist page list rows, no sideways scroll', pw.fits && pw.cards >= 1, JSON.stringify(pw));
await shot('8-phone-wishlist.png', { x: 0, y: 0, width: 390, height: 844 });
await viewport(360, 780, true); await go('/store');
const h360 = await ev(`(() => { const row = document.querySelector('button[aria-label="Open menu"]').parentElement; const logo = row.children[1]; const right = Math.max(...[...logo.querySelectorAll('svg, span')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.getBoundingClientRect().right)); return { overflow: document.documentElement.scrollWidth > innerWidth, logoClear: right <= row.children[2].getBoundingClientRect().left }; })()`);
check('360px phone: header fits', !h360.overflow && h360.logoClear, JSON.stringify(h360));
await send('Emulation.setTouchEmulationEnabled', { enabled: false });

check('layout shift stays small (CLS < 0.05 on the last page)', (await ev('window.__cls')) < 0.05, `CLS ${(await ev('window.__cls')).toFixed(4)}`);
check('no unexpected console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));

for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
console.log(`test users: e2e-wl-a/b-${suffix}@example.test`);
finish(results);
