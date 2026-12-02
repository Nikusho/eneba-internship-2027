// Builds the product covers served from public/covers (docs/ARTWORK.md).
//
//   npm run covers                      # source folder: ../eneba-covers-source
//   npm run covers -- <source folder>   # or COVERS_SOURCE=<folder>
//
// For each key in scripts/covers.json it reads <key>.png|.jpg|.jpeg|.webp from the source folder
// (read only), centre-crops to 3:4, resizes to 450 x 600 and writes WebP (quality 80, all metadata
// stripped) as public/covers/<key>.<content hash>.webp. Then it writes public/covers/manifest.json,
// which the seeder and `php artisan covers:sync` read, and removes covers that are no longer listed.
// Every source is validated first: nothing is written if any file is missing, unmatched or too small.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'covers');
const WIDTH = 450;
const HEIGHT = 600;
const QUALITY = 80;
const MIN_WIDTH = 900;
const MIN_HEIGHT = 1200;
const EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];

const source = path.resolve(process.argv[2] ?? process.env.COVERS_SOURCE ?? path.join(ROOT, '..', 'eneba-covers-source'));
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'covers.json'), 'utf8'));
const keys = Object.keys(config.covers).sort();

if (!fs.existsSync(source)) fail([`source folder not found: ${source}`]);

// 1. Validate every source before writing anything.
const errors = [];
const files = fs.readdirSync(source).filter((name) => fs.statSync(path.join(source, name)).isFile());
const sources = {};
for (const name of files) {
    const ext = path.extname(name).toLowerCase();
    const key = path.basename(name, path.extname(name));
    if (!EXTENSIONS.includes(ext) || !config.covers[key]) {
        errors.push(`unmatched file: ${name} (expected <key>${EXTENSIONS.join('|')})`);
    } else if (sources[key]) {
        errors.push(`two sources for ${key}: ${sources[key]} and ${name}`);
    } else {
        sources[key] = name;
    }
}
for (const key of keys) {
    if (!sources[key]) errors.push(`missing source for ${key}`);
}
const seenSlugs = new Set();
for (const key of keys) {
    for (const slug of config.covers[key]) {
        if (seenSlugs.has(slug)) errors.push(`product ${slug} is listed under more than one cover`);
        seenSlugs.add(slug);
    }
}
for (const key of keys.filter((k) => sources[k])) {
    const { width, height } = await sharp(path.join(source, sources[key])).metadata();
    if (width < MIN_WIDTH || height < MIN_HEIGHT) errors.push(`too small: ${sources[key]} is ${width}x${height}, needs at least ${MIN_WIDTH}x${MIN_HEIGHT}`);
}
if (errors.length) fail(errors);

// 2. Encode in memory.
const covers = {};
const outputs = {};
for (const key of keys) {
    const buffer = await sharp(path.join(source, sources[key]))
        .rotate() // respect EXIF orientation before cropping
        .resize(WIDTH, HEIGHT, { fit: 'cover', position: 'centre' })
        .webp({ quality: QUALITY, effort: 6 })
        .toBuffer(); // sharp drops EXIF, ICC and XMP unless asked to keep them
    const file = `${key}.${crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 8)}.webp`;
    outputs[file] = buffer;
    covers[key] = { file, slugs: config.covers[key] };
}

// 3. Write the covers, then the manifest, then remove covers that are no longer referenced.
fs.mkdirSync(OUT, { recursive: true });
for (const [file, buffer] of Object.entries(outputs)) fs.writeFileSync(path.join(OUT, file), buffer);
const manifest = { license: config.license, width: WIDTH, height: HEIGHT, covers };
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 4) + '\n');
let removed = 0;
for (const name of fs.readdirSync(OUT)) {
    if (name.endsWith('.webp') && !outputs[name]) {
        fs.rmSync(path.join(OUT, name));
        removed++;
    }
}

const totalKb = Object.values(outputs).reduce((sum, b) => sum + b.length, 0) / 1024;
console.log(`covers: ${keys.length} written to public/covers (${totalKb.toFixed(0)} KB in total), ${removed} old file(s) removed.`);

function fail(messages) {
    console.error(`covers: nothing written.\n${messages.map((m) => `  - ${m}`).join('\n')}`);
    process.exit(1);
}
