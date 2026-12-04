// Browser checks for the product card quick actions (headless Chromium over CDP).
//
// Run: npm run test:browser -- card-actions   (docs/TESTING.md § Browser tests)
import fs from 'node:fs';
import path from 'node:path';
import { startBrowser } from './support/browser.mjs';

const { BASE, SHOTS, sleep, send, ev, listeners, go: goto, finish } = await startBrowser('card-actions');

const apiRequests = []; const consoleErrors = [];
listeners.push((msg) => {
  if (msg.method === 'Network.requestWillBeSent' && msg.params.request.url.includes('/api/')) apiRequests.push(msg.params.request.url.replace(BASE, ''));
  if (msg.method === 'Runtime.exceptionThrown') consoleErrors.push(msg.params.exceptionDetails.text);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
});
await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });` });

const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail });
const viewport = (width, height, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
const go = (url) => goto(url);
const shot = async (name, clip) => { const sy = clip ? await ev('scrollY') : 0; const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, y: clip.y + sy, scale: 1 } } : {}) }); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64')); };
const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...extra });
const moveTo = (x, y) => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
const click = async (x, y) => { await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); };
const tab = async (shift = false) => { const p = { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: shift ? 8 : 0 }; await send('Input.dispatchKeyEvent', { type: 'keyDown', ...p }); await send('Input.dispatchKeyEvent', { type: 'keyUp', ...p }); await sleep(120); };
const enter = async () => { const p = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }; await send('Input.dispatchKeyEvent', { type: 'keyDown', ...p }); await send('Input.dispatchKeyEvent', { type: 'keyUp', ...p }); await sleep(200); };
const cartItems = () => ev(`JSON.parse(localStorage.getItem('marketplace-cart-v1') ?? '[]')`);
// Empty the guest cart and reload the current page; on the store, wait until the cards are rendered (no fixed wait).
const clearCart = async () => {
  await ev(`localStorage.removeItem('marketplace-cart-v1')`);
  const here = await ev('location.pathname + location.search');
  await goto(here, here.startsWith('/store') ? `document.querySelectorAll('article.group').length > 0` : undefined);
};

// Card geometry helper (n = index of the card on the page).
const card = (n) => ev(`(() => {
  const a = document.querySelectorAll('article.group')[${n}]; const r = a.getBoundingClientRect();
  const q = (sel) => { const e = a.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, top: b.top, bottom: b.bottom, w: b.width, h: b.height, visible: getComputedStyle(e).display !== 'none' }; };
  const hit = (p, e) => { if (!p) return null; const t = document.elementFromPoint(p.x, p.y); return !!t && (t === e || e.contains(t)); };
  const add = a.querySelector('button[aria-label^="Add to cart:"]:not(.w-11)'); const view = a.querySelector('a[aria-label^="View offers:"]');
  const title = a.querySelector('h3 a'); const price = [...a.querySelectorAll('p')].find((p) => p.textContent.startsWith('€'));
  const strip = a.querySelector('span.bottom-full');
  const P = (e) => e ? q(':scope ' + '') : null;
  const box = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, top: Math.round(b.top), bottom: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; };
  const within = (b) => b && b.top >= r.top - 0.5 && b.bottom <= r.bottom + 0.5;
  return { slug: title.getAttribute('href').split('/').pop(), rect: { x: r.x, y: r.y, w: r.width, h: r.height, top: r.top, bottom: r.bottom },
    add: add ? { ...box(add), within: within(box(add)), hit: hit(box(add), add), text: add.textContent } : null,
    view: view ? { ...box(view), within: within(box(view)), hit: hit(box(view), view) } : null,
    title: { ...box(title), within: within(box(title)), hit: hit(box(title), title) },
    price: price ? { ...box(price), within: within(box(price)), hit: hit(box(price), a) } : null,
    strip: strip ? { ...box(strip), within: within(box(strip)), text: strip.textContent } : null,
    scrollTop: a.scrollTop };
})()`);
const positions = () => ev(`[...document.querySelectorAll('article.group')].slice(0, 12).map((a) => { const r = a.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)].join(','); }).join(' ')`);

// ===== 1. Store, desktop, mouse =====
await viewport(1280, 1000);
await go('/store');
await clearCart();
const nested = await ev(`document.querySelectorAll('a a, a button, button a, button button').length`);
check('no nested interactive elements (store)', nested === 0, `${nested} found`);
const overlayFocusable = await ev(`[...document.querySelectorAll('article.group > a[aria-hidden="true"]')].every((a) => a.tabIndex === -1)`);
check('full-card link is hidden from keyboard and screen readers', overlayFocusable);

const before = await card(0);
const posBefore = await positions();
check('normal: actions are clipped (not visible, not clickable)', before.add && before.add.top >= before.rect.bottom - 0.5 && !before.add.hit && !before.view.within, JSON.stringify({ add: before.add?.top, cardBottom: before.rect.bottom }));
check('normal: title, platform, region and price visible', before.title.within && before.strip.within && before.price.within && before.price.hit);
const rowClip = { x: before.rect.x - 20, y: before.rect.y - 20, width: 4 * (before.rect.w + 20) + 20, height: before.rect.h + 40 };
await ev(`window.scrollTo(0, 0)`);
await shot('1-store-normal.png', rowClip);

apiRequests.length = 0;
await moveTo(before.rect.x + before.rect.w / 2, before.rect.y + 80);
await sleep(450);
const hov = await card(0);
check('hover: Add to cart and View offers slide into view and are clickable', hov.add.within && hov.add.hit && hov.view.within && hov.view.hit);
check('hover: title, platform strip, region and price stay visible', hov.title.within && hov.title.hit && hov.strip.within && hov.price.within && hov.price.hit, `strip "${hov.strip.text}"`);
check('hover: card size and grid positions unchanged', JSON.stringify(hov.rect.h) === JSON.stringify(before.rect.h) && (await positions()) === posBefore);
await shot('2-store-hover.png', rowClip);
check('desktop Add to cart is text only (no icon)', await ev(`(() => { const b = document.querySelector('article.group button[aria-label^="Add to cart:"]:not(.w-11)'); return b.querySelectorAll('svg').length === 0 && b.textContent.trim() === 'Add to cart'; })()`));

// mid-animation frame to confirm it animates (not a jump)
await moveTo(5, 5); await sleep(450);
await moveTo(before.rect.x + before.rect.w / 2, before.rect.y + 80); await sleep(120);
const mid = await card(0);
check('hover animates (mid-transition frame between start and end)', mid.add.top < before.add.top - 2 && mid.add.top > hov.add.top + 2, `add top: normal ${before.add.top}, ~120ms ${mid.add.top}, end ${hov.add.top}`);
await sleep(400);

const cartBadge = () => ev(`(() => { const a = document.querySelector('header a[href="/cart"]'); return a ? a.textContent.replace(/\\D/g, '') : ''; })()`);
const expectedOffer = await ev(`fetch('/api/products/${hov.slug}').then((r) => r.json()).then((j) => j.data.offers[0].id)`);
apiRequests.length = 0;
await click(hov.add.x, hov.add.y); await sleep(300);
const afterAdd = await card(0);
const items = await cartItems();
check('click Add to cart: adds the cheapest offer (same as the product page best offer)', items.length === 1 && items[0].offer_id === expectedOffer && items[0].quantity === 1, JSON.stringify(items) + ` expected ${expectedOffer}`);
check('click Add to cart: stays on the page and confirms "Added"', (await ev('location.pathname')) === '/store' && /Added/.test(afterAdd.add.text));
check('click Add to cart: announced to screen readers', await ev(`[...document.querySelectorAll('article.group [role="status"]')].some((s) => s.textContent.includes('Added to cart'))`));
check('click Add to cart: header cart badge shows 1', (await cartBadge()) === '1', `badge "${await cartBadge()}"`);
check('hover + add made no API request', apiRequests.filter((u) => !u.startsWith('/api/cart/quote')).length === 0 && apiRequests.length === 0, apiRequests.join(', '));
await shot('3-store-added.png', rowClip);

await click(afterAdd.view.x, afterAdd.view.y); await sleep(1500);
check('click View offers: opens the product page', (await ev('location.pathname')) === `/product/${hov.slug}`);

// clicking elsewhere on the card (cover, price) still opens the product
await go('/store');
const c1 = await card(1);
await click(c1.rect.x + c1.rect.w / 2, c1.rect.y + 60); await sleep(1500);
check('click on the cover opens the product', (await ev('location.pathname')) === `/product/${c1.slug}`);
await go('/store');
const c1b = await card(1);
await moveTo(c1b.rect.x + 30, c1b.rect.y + 60); await sleep(450);
const c1h = await card(1);
await click(c1h.price.x, c1h.price.y); await sleep(1500);
check('click on the price opens the product', (await ev('location.pathname')) === `/product/${c1.slug}`);

// ===== 2. Keyboard =====
await go('/store');
await moveTo(1270, 990);
await clearCart();
// Focus the element just before the first card, then Tab through.
await ev(`(() => { const all = [...document.querySelectorAll('a[href], button:not([disabled]), input, select, [tabindex]:not([tabindex="-1"])')].filter((e) => e.offsetParent !== null && e.tabIndex >= 0); const first = document.querySelector('article.group h3 a'); const i = all.indexOf(first); all[i - 1].focus(); })()`);
const order = [];
for (let i = 0; i < 4; i++) { await tab(); order.push(await ev(`(() => { const e = document.activeElement; return (e.getAttribute('aria-label') ?? e.textContent).trim().slice(0, 40) + (e.closest('article.group') ? '' : ' [outside]'); })()`)); }
const t0 = await ev(`document.querySelectorAll('article.group h3 a')[0].textContent`);
const t1 = await ev(`document.querySelectorAll('article.group h3 a')[1].textContent`);
check('keyboard: Tab order is title → Add to cart → View offers → next card (its heart)', order[0] === t0 && order[1] === `Add to cart: ${t0}` && order[2] === `View offers: ${t0}` && order[3] === `Save to wishlist: ${t1}`, order.join(' | '));
await tab(true); await tab(true); // back to "Add to cart" of the first card
await sleep(400);
const kb = await card(0);
check('keyboard: focus reveals the actions (no hover needed)', (await ev(`document.activeElement.getAttribute('aria-label')`)) === `Add to cart: ${t0}` && kb.add.within && kb.view.within);
check('keyboard: the card never scrolls its content', kb.scrollTop === 0);
check('keyboard: focus ring visible on the button', await ev(`getComputedStyle(document.activeElement).outlineStyle === 'solid'`));
await shot('4-store-keyboard-focus.png', rowClip);
await enter();
const kbItems = await cartItems();
check('keyboard: Enter on Add to cart adds the item', kbItems.length === 1, JSON.stringify(kbItems));
await tab(); await enter(); await sleep(1500);
check('keyboard: Enter on View offers opens the product', (await ev('location.pathname')) === `/product/${kb.slug}`);

// ===== 3. Out of stock, search results, homepage =====
await go('/store?page=2');
const oos = await ev(`[...document.querySelectorAll('article.group')].filter((a) => a.textContent.includes('Out of stock')).map((a) => ({ add: a.querySelectorAll('button[aria-label^="Add to cart:"]').length, view: !!a.querySelector('a[aria-label^="View offers:"]') }))`);
check('out of stock: no Add to cart, View offers only', oos.length > 0 && oos.every((o) => o.add === 0 && o.view), JSON.stringify(oos));

await go('/store?q=witcher');
const s0 = await card(0);
await moveTo(s0.rect.x + s0.rect.w / 2, s0.rect.y + 80); await sleep(450);
const s0h = await card(0);
check('search results: same hover actions', s0h.add?.within && s0h.view?.within, s0h.slug);
await shot('5-search-hover.png', { x: s0.rect.x - 20, y: s0.rect.y - 20, width: 2 * (s0.rect.w + 20) + 20, height: s0.rect.h + 40 });

await go('/', 4000);
await ev(`document.querySelector('article.group').scrollIntoView({ block: 'center' })`); await sleep(400);
const h0 = await card(0);
check('homepage rails: no nested interactive elements', (await ev(`document.querySelectorAll('a a, a button, button a, button button').length`)) === 0);
await moveTo(h0.rect.x + h0.rect.w / 2, h0.rect.y + 80); await sleep(450);
const h0h = await card(0);
check('homepage rails: same hover actions, text stays visible', h0h.add?.within && h0h.view?.within && h0h.title.within && h0h.price.within);
await shot('6-home-hover.png', { x: h0.rect.x - 20, y: h0.rect.y - 70, width: 5 * (h0.rect.w + 20) + 20, height: h0.rect.h + 90 });
check('layout shift stays ~0 with hover (CLS < 0.01)', (await ev('window.__cls')) < 0.01, `CLS ${(await ev('window.__cls')).toFixed(4)}`);

// ===== 4. Reduced motion =====
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await go('/store');
const rm = await ev(`(() => { const p = document.querySelector('article.group h3').parentElement; const cs = getComputedStyle(p); return { dur: cs.transitionDuration, reduce: matchMedia('(prefers-reduced-motion: reduce)').matches }; })()`);
check('reduced motion: slide is instant (< 1 ms)', rm.reduce && rm.dur.split(',').every((d) => parseFloat(d) < 0.001), JSON.stringify(rm));
await send('Emulation.setEmulatedMedia', { features: [] });
await go('/store');
const nm = await ev(`getComputedStyle(document.querySelector('article.group h3').parentElement).transitionDuration`);
check('normal motion: 300 ms slide', nm.split(',').some((d) => parseFloat(d) === 0.3), nm);
await send('Emulation.setEmulatedMedia', { features: [] });

// ===== 5. Phone =====
await viewport(390, 844, true);
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await go('/store');
await clearCart();
const m = await ev(`(() => { const a = document.querySelector('article.group'); const icon = a.querySelector('button.w-11'); const b = icon.getBoundingClientRect(); const actions = a.querySelector('a[aria-label^="View offers:"]'); return { slug: a.querySelector('h3 a').getAttribute('href').split('/').pop(), icon: { x: b.x + b.width / 2, y: b.y + b.height / 2, w: Math.round(b.width), h: Math.round(b.height), label: icon.getAttribute('aria-label') }, actionsHidden: getComputedStyle(actions.parentElement).display === 'none', overflow: document.documentElement.scrollWidth > innerWidth, priceRight: Math.round([...a.querySelectorAll('p')].find((p) => p.textContent.startsWith('€')).getBoundingClientRect().right), iconLeft: Math.round(b.left) }; })()`);
check('phone: 44×44 cart icon button (with icon) and a full name', (await ev(`document.querySelector('article.group button.w-11 svg') !== null`)) && m.icon.w === 44 && m.icon.h === 44 && m.icon.label.startsWith('Add to cart: '), JSON.stringify(m.icon));
check('phone: desktop action panel hidden, price clear of the icon, no sideways scroll', m.actionsHidden && m.priceRight <= m.iconLeft && !m.overflow, JSON.stringify({ priceRight: m.priceRight, iconLeft: m.iconLeft }));
const tap = async (x, y) => { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(400); };
apiRequests.length = 0;
await tap(m.icon.x, m.icon.y);
const mItems = await cartItems();
check('phone: tapping the icon adds to cart without leaving the page', mItems.length === 1 && (await ev('location.pathname')) === '/store' && apiRequests.length === 0, JSON.stringify(mItems));
await shot('7-phone.png', { x: 0, y: 0, width: 390, height: 844 });
const mrow = await ev(`(() => { const b = document.querySelectorAll('article.group')[1].querySelector('h3').getBoundingClientRect(); return { x: b.x + 60, y: b.y + b.height + 30 }; })()`);
await tap(mrow.x, mrow.y); await sleep(1200);
check('phone: tapping the row opens the product', (await ev('location.pathname')).startsWith('/product/'));

// ===== 6. Touch tablet (no hover) =====
await viewport(820, 1180, true);
await go('/store');
const canHover = await ev(`matchMedia('(hover: hover)').matches`);
const t = await card(0);
check('touch tablet: no hover capability detected', canHover === false);
check('touch tablet: Add to cart text only', await ev(`document.querySelector('article.group button[aria-label^="Add to cart:"]:not(.w-11) svg') === null`));
check('touch tablet: actions always visible and tappable', t.add?.within && t.add.hit && t.view.within && t.view.hit && t.price.within, JSON.stringify({ add: t.add?.within }));
const sk = await ev(`(() => { const a = document.querySelector('article.group'); return Math.round(a.getBoundingClientRect().height); })()`);
await shot('8-touch-tablet.png', { x: 0, y: t.rect.y - 20, width: 820, height: t.rect.h + 40 });
await send('Emulation.setTouchEmulationEnabled', { enabled: false });

check('no console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
await clearCart();

for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
finish(results);
