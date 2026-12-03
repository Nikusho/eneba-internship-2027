// Browser checks for the homepage banners and platform shortcuts (headless Chromium over CDP).
//
// Run: npm run test:browser -- home-banners   (docs/TESTING.md § Browser tests)
import fs from 'node:fs';
import path from 'node:path';
import { startBrowser } from './support/browser.mjs';

const { BASE, SHOTS, sleep, send, ev, listeners, waitFor, go: goto, finish } = await startBrowser('home-banners');

const consoleErrors = []; const bannerRequests = [];
listeners.push((msg) => {
  if (msg.method === 'Network.requestWillBeSent' && msg.params.request.url.includes('/banners/')) bannerRequests.push(msg.params.request.url.split('/banners/')[1]);
  if (msg.method === 'Runtime.exceptionThrown') consoleErrors.push(msg.params.exceptionDetails.text);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
});
await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });` });

const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail });
const viewport = (width, height, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
const load = async (url = '/') => { bannerRequests.length = 0; await goto(url); await waitFor(`document.querySelectorAll('[aria-roledescription="slide"]').length === 4 && document.querySelectorAll('nav[aria-label="Browse by platform"] a').length === 6`); await waitFor(`[...document.querySelectorAll('[aria-roledescription="slide"] img')][0]?.complete`); await sleep(500); };
const shot = async (name, clip) => { const sy = clip ? await ev('scrollY') : 0; const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, y: clip.y + sy, scale: 1 } } : {}) }); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64')); };
const state = () => ev(`(() => {
  const slides = [...document.querySelectorAll('[aria-roledescription="slide"]')];
  const dots = [...document.querySelectorAll('button[aria-label^="Show slide"]')];
  const car = document.querySelector('[aria-roledescription="carousel"]').getBoundingClientRect();
  const below = document.querySelector('nav[aria-label="Browse by platform"]').getBoundingClientRect();
  return { inert: slides.map((s) => s.inert), current: dots.findIndex((d) => d.getAttribute('aria-current') === 'true'), carH: Math.round(car.height), belowTop: Math.round(below.top + scrollY), heights: slides.map((s) => Math.round(s.getBoundingClientRect().height)) };
})()`);
const clickSel = async (sel) => { const b = await ev(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`); for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: b.x, y: b.y, button: 'left', clickCount: 1 }); await sleep(700); };
const moveAway = () => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 995 });

// ===== Desktop =====
await viewport(1280, 1000);
await load();
await moveAway();
let st = await state();
check('desktop: 4 slides, only the first is interactive (others inert)', JSON.stringify(st.inert) === '[false,true,true,true]' && st.current === 0, JSON.stringify(st));
const img0 = await ev(`(() => { const i = document.querySelector('[aria-roledescription="slide"] img'); return { loading: i.loading, fp: i.getAttribute('fetchpriority'), src: i.currentSrc.split('/').pop(), alt: i.alt }; })()`);
check('desktop: first slide image eager, high priority, wide crop sized for the screen, decorative', img0.loading === 'eager' && img0.fp === 'high' && /-wide-(1152|1536)\./.test(img0.src) && img0.alt === '', JSON.stringify(img0));
const loadingAttrs = await ev(`[...document.querySelectorAll('[aria-roledescription="slide"] img')].map((i) => i.loading)`);
check('desktop: slide 2 fetched ahead, slides 3 and 4 lazy', JSON.stringify(loadingAttrs) === '["eager","eager","lazy","lazy"]', JSON.stringify(loadingAttrs));
check('desktop: slides 3 and 4 not downloaded before they are needed', !bannerRequests.some((u) => u.startsWith('best-sellers') || u.startsWith('rpg-adventures')), bannerRequests.join(', '));
const sideImgs = await ev(`[...document.querySelectorAll('section[aria-label="Featured"] ul a img')].map((i) => ({ src: i.currentSrc.split('/').pop(), loading: i.loading }))`);
check('desktop: side banners lazy, wide crops', sideImgs.length === 2 && sideImgs.every((i) => i.loading === 'lazy' && /-wide-/.test(i.src)), JSON.stringify(sideImgs));
await shot('1-desktop-slide-1.png', { x: 0, y: 180, width: 1280, height: 520 });

const before = st;
await clickSel('button[aria-label="Next slide"]');
st = await state();
check('next arrow: slide 2 shown, dot updated, slide 1 inert', st.current === 1 && JSON.stringify(st.inert) === '[true,false,true,true]', JSON.stringify(st));
check('switching slides: no layout shift (carousel height and content below unchanged)', st.carH === before.carH && st.belowTop === before.belowTop, `${before.carH}/${before.belowTop} → ${st.carH}/${st.belowTop}`);
await shot('2-desktop-slide-2.png', { x: 0, y: 180, width: 1280, height: 520 });
await clickSel('button[aria-label^="Show slide 4"]');
st = await state();
check('dot: jumps to slide 4', st.current === 3);
await clickSel('button[aria-label="Next slide"]');
check('next from the last slide wraps to the first', (await state()).current === 0);
await clickSel('button[aria-label="Previous slide"]');
check('previous from the first slide wraps to the last', (await state()).current === 3);
check('slide 4 image loaded once needed', await waitFor(`[...document.querySelectorAll('[aria-roledescription="slide"] img')][3].complete && [...document.querySelectorAll('[aria-roledescription="slide"] img')][3].naturalWidth > 0`, 5000));

// Keyboard: Tab reaches the controls; Left/Right on a control switch slides and keep focus.
await ev(`document.querySelector('button[aria-label^="Show slide 1"]').focus()`);
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
await sleep(800);
check('keyboard: → on a control moves one slide and focus stays on the control', (await state()).current === 0 && (await ev(`document.activeElement.getAttribute('aria-label')?.startsWith('Show slide')`)), `current ${(await state()).current}`);
check('keyboard: the active slide’s button is reachable, hidden slides are not', await ev(`(() => { const all = [...document.querySelectorAll('[aria-roledescription="slide"] a')]; return all.filter((a) => !a.closest('[inert]')).length === 1; })()`));
check('keyboard: focus ring visible on carousel controls', await ev(`(() => { const b = document.querySelector('button[aria-label^="Show slide 1"]'); b.focus(); return getComputedStyle(b).outlineStyle === 'solid' || b.matches(':focus-visible'); })()`));
await ev(`document.activeElement.blur()`);

// Autoplay: advances by itself, pauses on hover, on the pause button and when the tab is hidden.
await load();
await moveAway();
const a0 = (await state()).current;
await sleep(7800);
check('autoplay: advances after 7 s', (await state()).current === a0 + 1, `${a0} → ${(await state()).current}`);
const car = await ev(`(() => { const r = document.querySelector('[aria-roledescription="carousel"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + 60 }; })()`);
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: car.x, y: car.y });
const h0 = (await state()).current;
await sleep(7800);
check('autoplay: pauses while hovered', (await state()).current === h0);
await moveAway();
await clickSel('button[aria-label="Pause slideshow"]');
await moveAway();
const p0 = (await state()).current;
check('pause button: becomes "Play slideshow" (pressed)', await ev(`!!document.querySelector('button[aria-label="Play slideshow"][aria-pressed="true"]')`));
await sleep(7800);
check('pause button: no autoplay while paused', (await state()).current === p0);
await clickSel('button[aria-label="Play slideshow"]');
await moveAway();
await ev(`(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); })()`);
const v0 = (await state()).current;
await sleep(7800);
check('autoplay: stops while the tab is hidden', (await state()).current === v0);
check('live region polite only when not autoplaying', (await ev(`document.querySelector('[aria-roledescription="carousel"] [aria-live]').getAttribute('aria-live')`)) === 'polite');

// Side banners and platform shortcuts
await load();
const sides = await ev(`[...document.querySelectorAll('section[aria-label="Featured"] ul a')].map((a) => ({ href: a.getAttribute('href'), text: a.textContent.trim() }))`);
check('side banners: two whole-banner links to their genres', JSON.stringify(sides.map((s) => s.href)) === '["/store?genre[]=indie","/store?genre[]=racing"]', JSON.stringify(sides));
check('no nested interactive elements on the homepage', (await ev(`document.querySelectorAll('a a, a button, button a, button button').length`)) === 0);
const ctas = await ev(`[...document.querySelectorAll('[aria-roledescription="slide"] a')].map((a) => a.getAttribute('href'))`);
check('hero CTAs link to the approved destinations', JSON.stringify(ctas) === JSON.stringify(['/store?discount_min=1', '/store?sort=newest', '/store?sort=bestselling', '/store?genre[]=rpg']), JSON.stringify(ctas));
const sb = await ev(`(() => { const r = document.querySelector('section[aria-label="Featured"] ul a').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sb.x, y: sb.y }); await sleep(700);
check('side banner: artwork zooms on hover', (await ev(`getComputedStyle(document.querySelector('section[aria-label="Featured"] ul a img')).scale`)) === '1.05' || /matrix\(1\.05/.test(await ev(`getComputedStyle(document.querySelector('section[aria-label="Featured"] ul a img')).transform`)), await ev(`getComputedStyle(document.querySelector('section[aria-label="Featured"] ul a img')).scale + ' ' + getComputedStyle(document.querySelector('section[aria-label="Featured"] ul a img')).transform`));
await moveAway();
const tiles = await ev(`[...document.querySelectorAll('nav[aria-label="Browse by platform"] a')].map((a) => ({ href: a.getAttribute('href'), icon: a.querySelector('svg').getAttribute('class').split(' ').find((c) => c.startsWith('lucide-') && c !== 'lucide-icon'), text: a.textContent }))`);
const counts = await ev(`fetch('/api/products/filters').then((r) => r.json()).then((j) => Object.fromEntries(j.platforms.map((p) => [p.slug, p.product_count])))`);
check('platform shortcuts: six distinct icons', new Set(tiles.map((t) => t.icon)).size === 6, tiles.map((t) => t.icon).join(', '));
check('platform shortcuts: game counts from the API', tiles.every((t) => { const slug = decodeURIComponent(t.href).split('platform[]=')[1]; return t.text.includes(`${counts[slug]} game`); }), JSON.stringify(tiles.map((t) => t.text)));
await shot('3-desktop-full.png');
check('desktop: CLS < 0.01', (await ev('window.__cls')) < 0.01, `CLS ${(await ev('window.__cls')).toFixed(4)}`);

// Reduced motion: no autoplay, instant switching
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await load();
await moveAway();
const r0 = (await state()).current;
check('reduced motion: autoplay off, button offers "Play"', await ev(`!!document.querySelector('button[aria-label="Play slideshow"]')`));
await sleep(7800);
check('reduced motion: no slide change on its own', (await state()).current === r0);
await ev(`document.querySelector('button[aria-label="Next slide"]').click()`);
await sleep(80);
check('reduced motion: arrows switch instantly (no smooth scroll)', (await state()).current === 1);
await send('Emulation.setEmulatedMedia', { features: [] });

// Fallback when artwork fails to load
await send('Network.setBlockedURLs', { urls: ['*/banners/winter-deals-*'] });
await load();
check('failed artwork: the gradient fallback shows instead', await waitFor(`!document.querySelector('[aria-roledescription="slide"] img[src*="winter-deals"]') && !!document.querySelector('[aria-roledescription="slide"] span[style*="linear-gradient"]')`, 5000));
await send('Network.setBlockedURLs', { urls: [] });

// Independent blocks: banners endpoint down → only that block disappears
await send('Network.setBlockedURLs', { urls: ['*/api/home/banners'] });
await goto('/'); await waitFor(`document.querySelectorAll('article.group').length > 0`); await sleep(1500);
check('banners endpoint failing hides only the banners', (await ev(`!document.querySelector('[aria-roledescription="carousel"]') && document.querySelectorAll('nav[aria-label="Browse by platform"] a').length === 6 && document.querySelectorAll('article.group').length >= 10`)));
await send('Network.setBlockedURLs', { urls: ['*/api/products/filters'] });
await goto('/'); await waitFor(`!!document.querySelector('[aria-roledescription="carousel"]')`); await sleep(2500);
check('filters endpoint failing hides only the platform shortcuts', (await ev(`!document.querySelector('nav[aria-label="Browse by platform"]') && !!document.querySelector('[aria-roledescription="carousel"]') && document.querySelectorAll('article.group').length >= 10`)));
await send('Network.setBlockedURLs', { urls: [] });

// ===== Phone =====
await viewport(390, 844, true);
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await load();
await waitFor(`document.querySelectorAll('article.group').length > 0`);
st = await state();
const phone = await ev(`(() => {
  const car = document.querySelector('[aria-roledescription="carousel"]').getBoundingClientRect();
  const side = document.querySelector('section[aria-label="Featured"] ul').getBoundingClientRect();
  const nav = document.querySelector('nav[aria-label="Browse by platform"]').getBoundingClientRect();
  const best = [...document.querySelectorAll('h2[id^="block-"]')].find((h) => h.textContent.trim() === 'Best sellers').getBoundingClientRect();
  const firstCard = document.querySelector('article.group').getBoundingClientRect();
  const main = document.querySelector('main').getBoundingClientRect();
  return { carousel: Math.round(car.height), side: Math.round(side.height), shortcuts: Math.round(nav.height), promoBlock: Math.round(nav.bottom - main.top), bestHeadingTop: Math.round(best.top), firstProductTop: Math.round(firstCard.top), viewport: innerHeight, overflow: document.documentElement.scrollWidth > innerWidth, src: document.querySelector('[aria-roledescription="slide"] img').currentSrc.split('/').pop(), arrows: getComputedStyle(document.querySelector('button[aria-label="Next slide"]')).display };
})()`);
check('phone: 4:3 narrow crop, no arrows (swipe instead), no sideways page scroll', /-narrow-/.test(phone.src) && phone.arrows === 'none' && !phone.overflow, JSON.stringify(phone));
check('phone: all slides the same height (no jump when switching)', new Set(st.heights).size === 1, JSON.stringify(st.heights));
check('phone: product catalog starts within the first screen and a half', phone.firstProductTop < phone.viewport * 1.5 && phone.bestHeadingTop < phone.viewport * 1.2, `promo ${phone.promoBlock}px (carousel ${phone.carousel}, side row ${phone.side}, shortcuts ${phone.shortcuts}); "Best sellers" at ${phone.bestHeadingTop}px, first product at ${phone.firstProductTop}px of ${phone.viewport}px`);
await shot('4-phone-top.png', { x: 0, y: 0, width: 390, height: 844 });
const sw = await ev(`(() => { const r = document.querySelector('[aria-roledescription="carousel"]').getBoundingClientRect(); return { x: r.x + r.width * 0.8, y: r.y + 120 }; })()`);
// A real finger swipe: touch down on the right, move left in steps, lift.
await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sw.x, y: sw.y }] });
for (let step = 1; step <= 12; step++) { await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: sw.x - step * 22, y: sw.y }] }); await sleep(16); }
await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await sleep(900);
const afterSwipe = await state();
check('phone: swiping left shows the next slide, height unchanged', afterSwipe.current === 1 && afterSwipe.carH === st.carH && afterSwipe.belowTop === st.belowTop, JSON.stringify({ current: afterSwipe.current, carH: afterSwipe.carH }));
await shot('5-phone-slide-2.png', { x: 0, y: 0, width: 390, height: 844 });
check('phone: CLS < 0.01', (await ev('window.__cls')) < 0.01, `CLS ${(await ev('window.__cls')).toFixed(4)}`);
await send('Emulation.setTouchEmulationEnabled', { enabled: false });

// Tablet
await viewport(820, 1180, true);
await load();
const tab = await ev(`(() => { const s = [...document.querySelectorAll('section[aria-label="Featured"] ul li')].map((l) => Math.round(l.getBoundingClientRect().width)); return { sides: s, src: document.querySelector('[aria-roledescription="slide"] img').currentSrc.split('/').pop(), overflow: document.documentElement.scrollWidth > innerWidth }; })()`);
check('tablet: wide hero crop, side banners side by side', /-wide-/.test(tab.src) && tab.sides.length === 2 && Math.abs(tab.sides[0] - tab.sides[1]) <= 1 && !tab.overflow, JSON.stringify(tab));
await shot('6-tablet.png', { x: 0, y: 0, width: 820, height: 900 });

check('no console errors (blocked requests excluded)', consoleErrors.filter((e) => !/ERR_BLOCKED|Failed to load resource/.test(e)).length === 0, consoleErrors.slice(0, 3).join(' | '));
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
finish(results);
