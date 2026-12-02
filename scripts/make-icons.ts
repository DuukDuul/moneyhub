// One-off generator for the committed PNG icons (no dependencies).
// Usage: node scripts/make-icons.ts   (writes into public/icons)
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const BLUE = [0x00, 0x7a, 0xff];

function crc32(buf: Uint8Array): number {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  out.set(data, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

export function encodePng(size: number, rgb: Uint8Array): Buffer {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    raw.set(rgb.subarray(y * size * 3, (y + 1) * size * 3), y * (size * 3 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

// "M" in a unit box (0..1), as a polygon. Width 0.5 and height 0.4, centered.
const M: [number, number][] = [
  [0, 1], [0, 0], [0.22, 0], [0.5, 0.5], [0.78, 0], [1, 0], [1, 1], [0.82, 1], [0.82, 0.3], [0.54, 0.8],
  [0.46, 0.8], [0.18, 0.3], [0.18, 1],
];

function inside(poly: [number, number][], x: number, y: number): boolean {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) r = !r;
  }
  return r;
}

// scale = fraction of the canvas width the M occupies (smaller for maskable safe zone).
export function drawIcon(size: number, scale: number): Buffer {
  const rgb = new Uint8Array(size * size * 3);
  const w = scale * size;
  const h = w * 0.9;
  const x0 = (size - w) / 2;
  const y0 = (size - h) / 2;
  const SS = 4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let hit = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const u = (x + (sx + 0.5) / SS - x0) / w;
          const v = (y + (sy + 0.5) / SS - y0) / h;
          if (inside(M, u, v)) hit++;
        }
      }
      const a = hit / (SS * SS);
      for (let c = 0; c < 3; c++) rgb[(y * size + x) * 3 + c] = Math.round(BLUE[c]! * (1 - a) + 255 * a);
    }
  }
  return encodePng(size, rgb);
}

if (import.meta.main) {
  mkdirSync('public/icons', { recursive: true });
  writeFileSync('public/icons/apple-touch-icon.png', drawIcon(180, 0.56));
  writeFileSync('public/icons/icon-192.png', drawIcon(192, 0.56));
  writeFileSync('public/icons/icon-512.png', drawIcon(512, 0.56));
  writeFileSync('public/icons/icon-maskable-512.png', drawIcon(512, 0.4));
  console.log('icons written');
}
