// Builds the homepage banner images served from public/banners (docs/HOMEPAGE.md § Banner artwork).
//
//   npm run banners                                  # source: ../eneba-banners-source → public/banners
//   npm run banners -- <source folder> [out folder]  # or BANNERS_SOURCE=<folder>
//
// For each key in scripts/banners.json it reads <key>.png|.jpg|.jpeg|.webp (read only, at least
// 1536 × 1000, about 3:2) and writes WebP (quality 80, metadata stripped) with content-hashed names:
//   hero: "wide" 12:5 crops (1536, 1152, 768 px) for desktop, "narrow" 4:3 crops (1024, 640 px) for phones
//   side: 5:2 crops (960, 480 px)
// Crops keep the whole width (wide/side) or height (narrow); `focusX` / `focusY` (0–1, default
// 0.5, narrow focusX 0.6 since subjects sit on the right) choose where the crop sits. It then writes
// manifest.json, which HomepageSeeder reads, and removes images that are no longer referenced.
// Every source is validated first: nothing is written if any file is missing, unmatched or too small.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.resolve(process.argv[2] ?? process.env.BANNERS_SOURCE ?? path.join(ROOT, '..', 'eneba-banners-source'));
const OUT = path.resolve(process.argv[3] ?? path.join(ROOT, 'public', 'banners'));
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'banners.json'), 'utf8'));
const QUALITY = 80;
const MIN_WIDTH = 1536;
const MIN_HEIGHT = 1000;
const EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];
const VARIANTS = {
    hero: [
        { crop: 'wide', ratio: 12 / 5, widths: [1536, 1152, 768] },
        { crop: 'narrow', ratio: 4 / 3, widths: [1024, 640] },
    ],
    side: [{ crop: 'wide', ratio: 5 / 2, widths: [960, 480] }],
};

const keys = Object.keys(config.banners);
if (!fs.existsSync(source)) fail([`source folder not found: ${source}`]);

// 1. Validate everything before writing anything.
const errors = [];
const sources = {};
for (const name of fs.readdirSync(source).filter((n) => fs.statSync(path.join(source, n)).isFile())) {
    const ext = path.extname(name).toLowerCase();
    const key = path.basename(name, path.extname(name));
    if (!EXTENSIONS.includes(ext) || !config.banners[key]) errors.push(`unmatched file: ${name}`);
    else if (sources[key]) errors.push(`two sources for ${key}: ${sources[key]} and ${name}`);
    else sources[key] = name;
}
for (const key of keys) {
    if (!sources[key]) errors.push(`missing source for ${key}`);
    if (!VARIANTS[config.banners[key].placement]) errors.push(`${key}: placement must be hero or side`);
}
for (const key of keys.filter((k) => sources[k])) {
    const { width, height } = await sharp(path.join(source, sources[key])).metadata();
    if (width < MIN_WIDTH || height < MIN_HEIGHT) errors.push(`too small: ${sources[key]} is ${width}x${height}, needs at least ${MIN_WIDTH}x${MIN_HEIGHT}`);
}
if (errors.length) fail(errors);

// 2. Encode in memory.
const outputs = {};
const banners = {};
for (const key of keys) {
    const { placement, focusX, focusY } = config.banners[key];
    const file = path.join(source, sources[key]);
    const { width: sw, height: sh } = await sharp(file).metadata();
    const variants = [];
    for (const { crop, ratio, widths } of VARIANTS[placement]) {
        // The largest crop of this ratio, positioned by the focus point.
        const cw = Math.min(sw, Math.round(sh * ratio));
        const ch = Math.min(sh, Math.round(sw / ratio));
        const fx = focusX ?? (crop === 'narrow' ? 0.6 : 0.5);
        const fy = focusY ?? 0.5;
        const region = { left: Math.round((sw - cw) * fx), top: Math.round((sh - ch) * fy), width: cw, height: ch };
        for (const w of widths) {
            const h = Math.round(w / ratio);
            const buffer = await sharp(file).rotate().extract(region).resize(w, h).webp({ quality: QUALITY, effort: 6 }).toBuffer();
            const name = `${key}-${crop}-${w}.${crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 8)}.webp`;
            outputs[name] = buffer;
            variants.push({ file: name, width: w, height: h, crop });
        }
    }
    banners[key] = { placement, variants };
}

// 3. Write the images, then the manifest, then remove images no longer referenced.
fs.mkdirSync(OUT, { recursive: true });
for (const [name, buffer] of Object.entries(outputs)) fs.writeFileSync(path.join(OUT, name), buffer);
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({ license: config.license, banners }, null, 4) + '\n');
let removed = 0;
for (const name of fs.readdirSync(OUT)) {
    if (name.endsWith('.webp') && !outputs[name]) {
        fs.rmSync(path.join(OUT, name));
        removed++;
    }
}
const kb = Object.values(outputs).reduce((sum, b) => sum + b.length, 0) / 1024;
console.log(`banners: ${keys.length} banners, ${Object.keys(outputs).length} images written to ${path.relative(ROOT, OUT) || OUT} (${kb.toFixed(0)} KB), ${removed} old removed.`);

function fail(messages) {
    console.error(`banners: nothing written.\n${messages.map((m) => `  - ${m}`).join('\n')}`);
    process.exit(1);
}
