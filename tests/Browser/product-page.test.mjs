// Browser checks for the product page details and "Works on" (headless Chromium over CDP).
// Run: npm run test:browser -- product-page   (docs/TESTING.md § Browser tests)
import fs from 'node:fs';
import path from 'node:path';
import { startBrowser } from './support/browser.mjs';

const { BASE, SHOTS, sleep, send, ev, listeners, waitFor, go: goto, finish } = await startBrowser('product-page');
const consoleErrors = [];
listeners.push((msg) => {
  if (msg.method === 'Runtime.exceptionThrown') consoleErrors.push(msg.params.exceptionDetails.text);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
});

const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail });
const go = async (url) => { await goto(url); await waitFor(`!!document.querySelector('#about-heading') && document.querySelectorAll('#offers li').length > 0`); await sleep(400); };
const apiJson = (u) => ev(`fetch(${JSON.stringify(u)}).then((r) => r.json())`);
const pageInfo = () => ev(`(() => {
  const main = document.querySelector('main');
  const text = main.innerText;
  const about = document.querySelector('#about-heading').parentElement;
  const offers = document.querySelector('#offers');
  const works = document.querySelector('#works-on-heading');
  return {
    chips: works ? [...works.parentElement.querySelectorAll('li')].map((l) => l.textContent.trim()) : null,
    worksAfterFacts: works ? !!(document.querySelector('[aria-label="Activation details"]').compareDocumentPosition(works) & Node.DOCUMENT_POSITION_FOLLOWING) : null,
    publisherCount: (text.match(/\\bPublisher\\b/g) || []).length,
    developerCount: (text.match(/\\bDeveloper\\b/g) || []).length,
    detailsInAbout: /Publisher/.test(about.innerText) && /Release date/.test(about.innerText) && /Genres/.test(about.innerText),
    aboutAfterOffers: !!(offers.compareDocumentPosition(about) & Node.DOCUMENT_POSITION_FOLLOWING),
    genreLinks: [...about.querySelectorAll('dd a')].map((a) => ({ text: a.textContent, href: a.getAttribute('href') })),
    overflow: document.documentElement.scrollWidth > innerWidth,
  };
})()`);

await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
await goto('/');

for (const slug of ['stardew-valley-steam-global', 'cyberpunk-2077-steam-global', 'god-of-war-ragnarok-playstation-eu', 'forza-horizon-5-xbox-global', 'mario-kart-8-deluxe-nintendo-eshop-uk']) {
  const api = (await apiJson(`/api/products/${slug}`)).data;
  await go(`/product/${slug}`);
  const p = await pageInfo();
  check(`${slug}: "Works on" shows the API's devices, under the activation facts`, JSON.stringify(p.chips) === JSON.stringify(api.works_on.map((d) => d.name)) && p.worksAfterFacts, JSON.stringify(p.chips));
  check(`${slug}: details once, in About below the offers`, p.publisherCount === 1 && p.developerCount === 1 && p.detailsInAbout && p.aboutAfterOffers, JSON.stringify({ pub: p.publisherCount, dev: p.developerCount }));
  check(`${slug}: every genre links to the store genre filter`, p.genreLinks.length === api.genres.length && p.genreLinks.every((g, i) => g.text === api.genres[i].name && g.href === `/store?genre%5B%5D=${api.genres[i].slug}`), JSON.stringify(p.genreLinks));
}

// Layout: geometry of cover, title, facts, "Works on", buy box (docs/DESIGN.md ProductPage)
const geo = () => ev(`(() => {
  const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top + scrollY), b: Math.round(r.bottom + scrollY), w: Math.round(r.width), h: Math.round(r.height) }; };
  const facts = document.querySelector('[aria-label="Activation details"]');
  const works = document.querySelector('#works-on-heading')?.parentElement;
  return {
    cover: box(document.querySelector('main img[src^="/covers/"]') ?? document.querySelector('main [aria-hidden="true"][style*="linear-gradient"]')),
    h1: box(document.querySelector('h1')), facts: box(facts), works: box(works),
    worksBorder: works ? getComputedStyle(works).borderTopWidth : null,
    buy: box(document.querySelector('main div[class*="lg:sticky"]')),
    offers: box(document.querySelector('#offers')), about: box(document.querySelector('#about-heading')),
    icons: [...facts.querySelectorAll('li > span > svg')].map((s) => Math.round(s.getBoundingClientRect().width) + 'x' + Math.round(s.getBoundingClientRect().height)),
    factCount: facts.querySelectorAll(':scope > li').length,
    overflow: document.documentElement.scrollWidth > innerWidth,
  };
})()`);
const products = (await apiJson('/api/products?per_page=48')).data.map((p) => p.slug);
let bad = [];
for (const slug of products) {
  await go(`/product/${slug}`);
  const g = await geo();
  const ok = g.factCount === 4 && g.icons.every((i) => i === '24x24') && g.facts.l >= g.cover.r && g.facts.t > g.h1.b && g.facts.t < g.cover.b && g.buy.l > g.facts.r && (g.works ? g.works.t >= g.facts.b && g.worksBorder === '1px' && g.works.l === g.facts.l : true) && g.offers.t > Math.max(g.cover.b, g.works?.b ?? g.facts.b) && !g.overflow;
  if (!ok) bad.push([slug, g]);
}
check(`desktop, all ${products.length} product pages: facts stacked beside the cover under the title, 24px icons, divider + "Works on" below, buy box right, offers below`, bad.length === 0 && products.length > 30, JSON.stringify(bad[0] ?? '').slice(0, 400));

for (const w of [320, 360, 390, 480, 640, 767, 768, 900, 1023, 1024, 1180, 1440, 1920]) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 1024 });
  for (const slug of ['the-legend-of-zelda-tears-of-the-kingdom-nintendo-eshop-eu', 'cyberpunk-2077-xbox-na']) {
    await go(`/product/${slug}`);
    const g = await geo();
    let ok;
    if (w < 768) ok = g.h1.l >= g.cover.r && g.buy.t > g.cover.b && g.facts.t > g.buy.b && g.facts.l < g.cover.r && g.works.t >= g.facts.b && g.offers.t > g.works.b && g.about.t > g.offers.b; // phone: title → buy box → facts → offers → About
    else if (w < 1024) ok = g.facts.l >= g.cover.r && g.facts.t < g.cover.b && g.buy.t > Math.max(g.cover.b, g.works.b) && g.offers.t > g.buy.b; // tablet: facts beside cover, buy box below
    else ok = g.facts.l >= g.cover.r && g.buy.l > g.facts.r && g.buy.t < g.facts.b && g.offers.t > g.works.b;
    check(`${w}px ${slug.split('-')[0]}: layout order, no overlap, no sideways scroll`, ok && !g.overflow, JSON.stringify(ok ? '' : g).slice(0, 300));
  }
}
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
await go('/product/stardew-valley-steam-global');
await shot('1-desktop-stardew.png', { x: 0, y: 500, width: 1280, height: 500 });

// Genre link opens the filtered store
await go('/product/god-of-war-ragnarok-playstation-eu');
const g = (await pageInfo()).genreLinks[0];
await ev(`document.querySelector('#about-heading').parentElement.querySelector('dd a').click()`);
await waitFor(`location.pathname === '/store' && !!document.querySelector('aside input[type="checkbox"]:checked')`); await sleep(1200);
const slug0 = decodeURIComponent(g.href).split('genre[]=')[1];
const total = (await apiJson(`/api/products?genre[]=${slug0}&per_page=1`)).meta.total;
check('clicking a genre opens the store with that genre filter', decodeURIComponent(await ev('location.search')) === `?genre[]=${slug0}` && (await ev(`Number(document.body.innerText.match(/Results found:\\s*(\\d+)/)[1])`)) === total && (await ev(`[...document.querySelectorAll('aside input[type="checkbox"]:checked')].some((c) => c.closest('label').textContent.includes(${JSON.stringify(g.text)}))`)), `${slug0}: ${total}`);

// No verified devices → no "Works on"
await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/products/elden-ring-steam-global', requestStage: 'Response' }] });
const strip = async (msg) => {
  if (msg.method !== 'Fetch.requestPaused') return;
  const body = await send('Fetch.getResponseBody', { requestId: msg.params.requestId });
  const json = JSON.parse(body.base64Encoded ? Buffer.from(body.body, 'base64').toString() : body.body);
  json.data.works_on = [];
  await send('Fetch.fulfillRequest', { requestId: msg.params.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }], body: Buffer.from(JSON.stringify(json)).toString('base64') });
};
listeners.push(strip);
await go('/product/elden-ring-steam-global');
check('no verified devices: no "Works on" section at all', (await pageInfo()).chips === null && !(await ev(`document.body.innerText.includes('Works on')`)));
listeners.splice(listeners.indexOf(strip), 1); await send('Fetch.disable');

// Phone
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
for (const slug of ['stardew-valley-steam-global', 'cyberpunk-2077-xbox-na']) {
  await go(`/product/${slug}`);
  const p = await pageInfo();
  check(`phone ${slug}: chips shown, details once, no sideways scroll`, p.chips?.length > 0 && p.publisherCount === 1 && !p.overflow, JSON.stringify({ chips: p.chips, pub: p.publisherCount }));
}
await ev(`document.querySelector('#works-on-heading').scrollIntoView({ block: 'center' })`); await sleep(300);
await shot('2-phone-xbox.png', { x: 0, y: 0, width: 390, height: 844 });

check('no console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
finish(results);

async function shot(name, clip) { const sy = clip ? await ev('scrollY') : 0; const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, y: clip.y + sy, scale: 1 } } : {}) }); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64')); }
