// Favicon and brand checks in headless Edge: head tags on several routes, served types, decoded sizes, ICO entries,
// the 16 px N, and the customer-facing Nevio wordmark, titles, tagline and disclaimers.
// Run: npm run test:browser -- favicon   (docs/TESTING.md § Browser tests)
import fs from 'node:fs';
import path from 'node:path';
import { startBrowser } from './support/browser.mjs';

const { BASE, SHOTS, sleep, send, ev, listeners, go: goto, finish } = await startBrowser('favicon');
const errors = []; // page exceptions and console errors
listeners.push((msg) => { if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.text); if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map((a) => a.value ?? a.description).join(' ')); });
const results = []; const check = (n, ok, d = '') => results.push({ n, ok: !!ok, d });

for (const route of ['/', '/store', '/product/hades-steam-global', '/cart', '/no-such-page']) {
  await goto(route);
  const head = await ev(`[...document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"], meta[name="theme-color"]')].map((l) => l.outerHTML).join('|')`);
  check(`${route}: icon, SVG icon, Apple touch icon and theme colour in <head>`, head.includes('href="/favicon.ico" sizes="32x32"') && head.includes('href="/favicon.svg" type="image/svg+xml"') && head.includes('rel="apple-touch-icon" href="/apple-touch-icon.png"') && head.includes('content="#4618ac"'), head);
}
const files = await ev(`Promise.all(['/favicon.svg', '/favicon.ico', '/apple-touch-icon.png'].map(async (u) => { const r = await fetch(u, { cache: 'no-store' }); const b = await r.arrayBuffer(); return { u, status: r.status, type: r.headers.get('content-type'), bytes: b.byteLength }; }))`);
for (const f of files) check(`${f.u}: 200 with an image type`, f.status === 200 && /^image\//.test(f.type) && f.bytes > 0, JSON.stringify(f));
const decoded = await ev(`Promise.all([['/favicon.svg', 64], ['/apple-touch-icon.png', 0], ['/favicon.ico', 0]].map((u) => new Promise((res) => { const i = new Image(); if (u[1]) { i.width = u[1]; } i.onload = () => res({ u: u[0], w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => res({ u: u[0], error: true }); i.src = u[0]; })))`);
check('SVG decodes square', decoded[0].w > 0 && decoded[0].w === decoded[0].h, JSON.stringify(decoded[0]));
check('Apple touch icon decodes at 180 x 180', decoded[1].w === 180 && decoded[1].h === 180, JSON.stringify(decoded[1]));
check('ICO decodes in the browser', decoded[2].w > 0 && !decoded[2].error, JSON.stringify(decoded[2]));
const ico = fs.readFileSync('public/favicon.ico'); const n = ico.readUInt16LE(4);
const sizes = [...Array(n)].map((_, i) => ico.readUInt8(6 + i * 16) || 256);
check('ICO holds 16, 32 and 48 px PNG images', ico.readUInt16LE(2) === 1 && JSON.stringify(sizes) === '[16,32,48]' && [...Array(n)].every((_, i) => ico.subarray(ico.readUInt32LE(6 + i * 16 + 12), ico.readUInt32LE(6 + i * 16 + 12) + 4).toString('latin1') === '\x89PNG'), JSON.stringify(sizes));
// Rendered pixels: the SVG at 16px is an N (2px legs, a diagonal from top left to bottom right, open space above
// and below the diagonal) on a bright diamond with transparent corners.
const px = await ev(`new Promise((res) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 16, 16); const d = x.getImageData(0, 0, 16, 16).data; const at = (px, py) => [...d.slice((py * 16 + px) * 4, (py * 16 + px) * 4 + 4)]; res({ legL: at(5, 8), legR: at(10, 8), diagTop: at(7, 6), diagMid: at(8, 7), diagLow: at(9, 8), openAbove: at(9, 6), openBelow: at(7, 9), corner: at(0, 0), edge: at(8, 2) }); }; i.src = '/favicon.svg'; })`);
const dark = (p) => p[3] > 200 && p[0] + p[1] + p[2] < 150; const bright = (p) => p[3] > 200 && p[0] + p[1] + p[2] > 400;
check('at 16 px: dark N legs and diagonal, open space above and below the diagonal, bright diamond, transparent corners', dark(px.legL) && dark(px.legR) && dark(px.diagTop) && dark(px.diagMid) && dark(px.diagLow) && bright(px.openAbove) && bright(px.openBelow) && bright(px.edge) && px.corner[3] === 0, JSON.stringify(px));
// Customer-facing brand: wordmark, home label, tab titles, tagline and the unchanged disclaimers.
await goto('/');
const brand = await ev(`({ word: [...document.querySelectorAll('a[aria-label="Nevio, home"]')].map((a) => a.textContent.trim()), title: document.title, footer: document.querySelector('footer')?.textContent ?? '', h1: document.querySelector('h1')?.textContent })`);
check('logo: "Nevio, home" links show only the "nevio" wordmark (no DEMO tag)', brand.word.length > 0 && brand.word.every((t) => t === 'nevio'), JSON.stringify(brand.word));
check('home: default title and the tagline heading', brand.title === 'Nevio – Digital Games Marketplace' && brand.h1 === 'Nevio: Unlock your next adventure.', JSON.stringify([brand.title, brand.h1]));
check('footer: tagline, Nevio disclaimer (not affiliated with Eneba) and copyright', brand.footer.includes('Unlock your next adventure.') && brand.footer.includes('Nevio is a fictional marketplace built for the Eneba Intern Assignment 2027. It is not affiliated with, endorsed by or connected to Eneba.') && brand.footer.includes('© 2026 Nevio (demo project).'), brand.footer.slice(-400));
await goto('/store');
check('store tab title ends with "· Nevio"', /· Nevio$/.test(await ev('document.title')), await ev('document.title'));
await goto('/cart');
const cart = await ev(`({ title: document.title, bar: document.body.textContent.includes('Demo project for an internship assignment. Not affiliated with Eneba. No real payments.'), foot: document.body.textContent.includes('© 2026 Nevio (demo project). Payments are simulated; keys are fictional.') })`);
check('checkout layout: Nevio logo without a DEMO tag, unchanged disclaimer bar and footer notice; title "Cart · Nevio"', cart.title === 'Cart · Nevio' && cart.bar && cart.foot && (await ev(`document.querySelector('a[aria-label="Nevio, home"]')?.textContent.trim() === 'nevio'`)), JSON.stringify(cart));
check('no old "marketplace demo" brand text on the page', !(await ev(`/marketplace demo/i.test(document.body.textContent + document.title)`)));
check('no page errors', errors.length === 0, errors.join(' | '));
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.n}${r.ok ? '' : '  (' + r.d + ')'}`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
finish(results);
