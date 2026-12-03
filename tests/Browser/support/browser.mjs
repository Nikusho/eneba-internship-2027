// Shared helper for the browser suites (docs/TESTING.md § Browser tests): starts a headless Chromium-based
// browser, talks to it over the DevTools protocol, and provides navigation and assertion helpers.
//
// Configuration (environment variables, all optional):
//   BROWSER_BASE_URL  the running app (default: APP_URL from .env, else http://localhost:8000)
//   BROWSER_PATH      Chrome, Edge or Chromium executable (default: the first one found on this machine)
//   BROWSER_SHOTS     folder for screenshots (default: tests/Browser/output/<suite>)
//   BROWSER_HEADFUL=1 show the browser window
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The app URL: BROWSER_BASE_URL, else APP_URL from the project's .env, else Laravel's default dev server. */
export function baseUrl() {
    if (process.env.BROWSER_BASE_URL) return process.env.BROWSER_BASE_URL.replace(/\/$/, '');
    try {
        const line = fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/).find((l) => /^APP_URL=/.test(l));
        const value = line?.slice('APP_URL='.length).trim().replace(/^["']|["']$/g, '');
        if (value) return value.replace(/\/$/, '');
    } catch {
        // no .env: fall through
    }
    return 'http://localhost:8000';
}

/** A Chromium-based browser: BROWSER_PATH, else the usual install locations on Windows, macOS and Linux. */
export function browserPath() {
    if (process.env.BROWSER_PATH) return process.env.BROWSER_PATH;
    const candidates = {
        win32: [
            `${process.env['PROGRAMFILES(X86)'] ?? 'C:/Program Files (x86)'}/Microsoft/Edge/Application/msedge.exe`,
            `${process.env.PROGRAMFILES ?? 'C:/Program Files'}/Microsoft/Edge/Application/msedge.exe`,
            `${process.env.PROGRAMFILES ?? 'C:/Program Files'}/Google/Chrome/Application/chrome.exe`,
            `${process.env.LOCALAPPDATA ?? ''}/Google/Chrome/Application/chrome.exe`,
        ],
        darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Chromium.app/Contents/MacOS/Chromium'],
        linux: ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'],
    }[process.platform] ?? [];
    const found = candidates.find((p) => p && fs.existsSync(p));
    if (!found) throw new Error('No Chrome, Edge or Chromium found. Set BROWSER_PATH to its executable.');
    return found;
}

/**
 * Suites that register users, sign in, buy keys or otherwise write data. They must never run against a
 * deployed site (production): checkTarget() refuses them there, with no override.
 */
export const WRITING_SUITES = ['header', 'wishlist', 'account-cart', 'checkout', 'buynow', 'order-keys', 'logout', 'csp'];

/** A local development address: localhost, a loopback IP, or a *.test / *.localhost host (Herd, Valet). */
export function isLocalTarget(url) {
    let host;
    try {
        host = new URL(url).hostname.toLowerCase().replace(/^\[|\]$/g, '');
    } catch {
        return false;
    }
    return host === 'localhost' || host === '::1' || /^127(\.\d{1,3}){3}$/.test(host) || host.endsWith('.test') || host.endsWith('.localhost');
}

/**
 * Why `suite` must not run against `url`, or null when it may (docs/TESTING.md § Browser tests).
 * Local targets: everything. Any other target (e.g. the Render deployment): refused unless
 * BROWSER_ALLOW_REMOTE=1, and even then only the read-only suites; writing suites never.
 */
export function checkTarget(suite, url = baseUrl()) {
    if (isLocalTarget(url)) return null;
    if (WRITING_SUITES.includes(suite)) {
        return `"${suite}" registers users or buys keys, so it only runs against a local address, never ${new URL(url).host}.`;
    }
    if (process.env.BROWSER_ALLOW_REMOTE !== '1') {
        return `${new URL(url).host} is not a local address. Read-only suites can run against it only with BROWSER_ALLOW_REMOTE=1.`;
    }
    return null;
}

/** Local-only stock fixture for the purchasing suites (php artisan e2e:stock; it refuses anywhere else). */
export function ensureTestStock(min = 10) {
    // PHP_BINARY overrides; on Windows, `php` is often a .bat shim (Herd, Scoop), which needs a shell to run.
    execFileSync(process.env.PHP_BINARY ?? 'php', ['artisan', 'e2e:stock', `--min=${min}`], { cwd: ROOT, stdio: 'pipe', shell: process.platform === 'win32' });
}

/**
 * Start the browser and connect to its first tab. Returns the helpers the suites use.
 * `name` is used for the screenshot folder and in messages.
 */
export async function startBrowser(name, { secureOrigin = false } = {}) {
    const BASE = baseUrl();
    // Safety: never run a writing suite against a deployed site, even when a suite file is started directly.
    const refusal = checkTarget(name, BASE);
    if (refusal) {
        console.error(`Refused: ${refusal}`);
        process.exit(2);
    }
    const SHOTS = process.env.BROWSER_SHOTS ? path.join(process.env.BROWSER_SHOTS, name) : path.join(ROOT, 'tests', 'Browser', 'output', name);
    fs.mkdirSync(SHOTS, { recursive: true });
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), `browser-${name}-`));
    const args = [
        ...(process.env.BROWSER_HEADFUL ? [] : ['--headless=new']),
        '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars',
        '--remote-debugging-port=0', `--user-data-dir=${profile}`,
        // Treat a plain-HTTP local origin like HTTPS (secure context), to test HTTPS-only browser APIs locally.
        ...(secureOrigin ? [`--unsafely-treat-insecure-origin-as-secure=${BASE}`] : []),
        ...(process.env.BROWSER_EXTRA_ARGS ? process.env.BROWSER_EXTRA_ARGS.split(' ') : []), 'about:blank',
    ];
    const proc = spawn(browserPath(), args, { stdio: ['ignore', 'ignore', 'pipe'] });

    // The browser picks a free port and announces it on stderr ("DevTools listening on ws://…").
    const port = await new Promise((resolve, reject) => {
        let buffer = '';
        const timer = setTimeout(() => reject(new Error('The browser did not start within 20 s.')), 20000);
        proc.stderr.on('data', (chunk) => {
            buffer += chunk;
            const match = buffer.match(/DevTools listening on ws:\/\/[^:]+:(\d+)\//);
            if (match) { clearTimeout(timer); resolve(Number(match[1])); }
        });
        proc.on('exit', (code) => reject(new Error(`The browser exited early (code ${code}).`)));
    });
    let target;
    for (let i = 0; i < 50 && !target; i++) {
        try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch { /* starting */ }
        if (!target) await sleep(100);
    }
    const tab = await connect(target.webSocketDebuggerUrl, BASE);

    /** Another tab in the same browser (shares cookies), with the same helpers. */
    async function newTab() {
        const { targetId } = await tab.send('Target.createTarget', { url: 'about:blank' });
        const info = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.id === targetId);
        return connect(info.webSocketDebuggerUrl, BASE);
    }

    /** Close everything and exit: code 1 when any check failed (or `ok` is false). */
    function finish(results, ok = results.every((r) => r.ok)) {
        for (const t of [tab, ...tab.extra]) try { t.ws.close(); } catch { /* closed */ }
        proc.kill();
        setTimeout(() => { try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* still locked */ } process.exit(ok ? 0 : 1); }, 400);
    }

    return { ...tab, BASE, SHOTS, sleep, newTab, finish, port };
}

/** One DevTools connection with the navigation and query helpers. */
async function connect(wsUrl, BASE) {
    const ws = new WebSocket(wsUrl);
    await new Promise((resolve) => ws.addEventListener('open', resolve));
    let id = 0;
    const pending = new Map();
    const listeners = [];
    const inflight = new Set(); // API requests in progress, for settle()
    ws.addEventListener('message', (m) => {
        const msg = JSON.parse(m.data);
        if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg.error ? { __error: msg.error } : msg.result); pending.delete(msg.id); }
        else if (msg.method) listeners.forEach((l) => l(msg));
    });
    listeners.push((msg) => {
        if (msg.method === 'Network.requestWillBeSent' && msg.params.request.url.includes('/api/')) inflight.add(msg.params.requestId);
        if (msg.method === 'Network.loadingFinished' || msg.method === 'Network.loadingFailed') inflight.delete(msg.params.requestId);
    });
    const send = (method, params = {}) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async (expr) => {
        const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(`${expr.slice(0, 100)} :: ${JSON.stringify(r.exceptionDetails).slice(0, 300)}`);
        return r.result.value;
    };
    await send('Page.enable'); await send('Network.enable'); await send('Runtime.enable');
    // Headless tabs aren't reliably "focused"; some browser APIs (clipboard reads) require it.
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });

    /** Poll a page expression until it's truthy (default 15 s). Returns false on timeout. */
    const waitFor = async (expr, max = 15000) => {
        const end = Date.now() + max;
        while (Date.now() < end) { try { if (await ev(expr)) return true; } catch { /* page changing */ } await sleep(80); }
        return false;
    };
    /** Wait until no API request has been in flight for 500 ms (max 15 s). */
    const settle = async (max = 15000) => {
        const end = Date.now() + max; let quiet = 0;
        await sleep(150);
        while (Date.now() < end) {
            if (inflight.size === 0) { if (!quiet) quiet = Date.now(); if (Date.now() - quiet >= 500) return; } else quiet = 0;
            await sleep(50);
        }
    };
    /**
     * Open a path and wait for the NEW document (not the previous page), then for `ready` (a page expression)
     * when given, then for the API to go quiet. A number as `ready` is accepted for old callers and ignored.
     */
    const go = async (url, ready) => {
        await ev('document.title = "__leaving__"').catch(() => {});
        inflight.clear();
        await send('Page.navigate', { url: BASE + url });
        await waitFor(`document.title !== '__leaving__' && document.readyState === 'complete'`, 20000);
        if (typeof ready === 'string') await waitFor(ready);
        await settle();
    };
    const apiJson = (u) => ev(`fetch(${JSON.stringify(u)}, { credentials: 'include', headers: { Accept: 'application/json' } }).then((r) => r.json())`);
    /** Set a React-controlled input's value by name and fire the input event. */
    const fill = (name, value) => ev(`(() => { const i = document.querySelector('input[name="${name}"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(value)}); i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    const payReady = `!![...document.querySelectorAll('button')].find((b) => /^Pay €/.test(b.textContent.trim()) && !b.disabled)`;
    const clickPay = () => ev(`[...document.querySelectorAll('button')].find((b) => /^Pay €/.test(b.textContent.trim())).click()`);
    const shotTo = (dir) => async (name, clip) => {
        const sy = clip ? await ev('scrollY') : 0;
        const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, y: clip.y + sy, scale: 1 } } : {}) });
        fs.writeFileSync(path.join(dir, name), Buffer.from(r.data, 'base64'));
    };
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
    return { ws, send, ev, listeners, inflight, waitFor, settle, go, apiJson, fill, payReady, clickPay, shotTo, extra: [] };
}
