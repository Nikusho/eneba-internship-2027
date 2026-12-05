// Rebuilds the raster browser icons from their SVG sources (docs/DESIGN.md §7):
//   public/favicon.svg                    -> public/favicon.ico (16, 32 and 48 px PNG entries)
//   resources/branding/apple-touch-icon.svg -> public/apple-touch-icon.png (180 x 180)
// Run: npm run icons. Uses sharp, which the cover and banner scripts already use; no other dependency.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = (p) => path.join(ROOT, p);

/** Render an SVG square to a PNG of `size` pixels (rasterised at that size, so pixel-grid shapes stay crisp). */
async function png(svgPath, size) {
    const svg = fs.readFileSync(svgPath);
    const viewBox = /viewBox="0 0 (\d+(?:\.\d+)?) /.exec(svg.toString())?.[1];
    const density = viewBox ? (72 * size) / Number(viewBox) : 72;
    return sharp(svg, { density }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();
}

/** An ICO file whose entries are PNG images (supported by every current browser). */
function ico(images) {
    const header = Buffer.alloc(6 + images.length * 16);
    header.writeUInt16LE(0, 0); // reserved
    header.writeUInt16LE(1, 2); // type: icon
    header.writeUInt16LE(images.length, 4);
    let offset = header.length;
    images.forEach(({ size, data }, i) => {
        const e = 6 + i * 16;
        header.writeUInt8(size >= 256 ? 0 : size, e); // width
        header.writeUInt8(size >= 256 ? 0 : size, e + 1); // height
        header.writeUInt8(0, e + 2); // palette colours
        header.writeUInt8(0, e + 3); // reserved
        header.writeUInt16LE(1, e + 4); // colour planes
        header.writeUInt16LE(32, e + 6); // bits per pixel
        header.writeUInt32LE(data.length, e + 8);
        header.writeUInt32LE(offset, e + 12);
        offset += data.length;
    });
    return Buffer.concat([header, ...images.map((i) => i.data)]);
}

const sizes = [16, 32, 48];
const entries = await Promise.all(sizes.map(async (size) => ({ size, data: await png(file('public/favicon.svg'), size) })));
fs.writeFileSync(file('public/favicon.ico'), ico(entries));
fs.writeFileSync(file('public/apple-touch-icon.png'), await png(file('resources/branding/apple-touch-icon.svg'), 180));
console.log(`public/favicon.ico (${sizes.join(', ')} px) and public/apple-touch-icon.png (180 px) rebuilt.`);
