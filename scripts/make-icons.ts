// One-off generator for the committed PNG icons (no dependencies).
// Usage: node scripts/make-icons.ts   (writes into public/icons)
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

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

// Icon A "Rising line" in Teal, drawn in a 100x100 design space (same shapes as the approved mockup).
const ACCENT = [0x0a, 0x8f, 0xa8];
const mix = (c: number[], t: number, to: number): number[] => c.map((v) => v * t + to * (1 - t));
const C0 = mix(ACCENT, 0.65, 255); // top-left of the gradient
const C1 = mix(ACCENT, 0.8, 0); // bottom-right of the gradient
const AREA: [number, number][] = [[18, 70], [38, 50], [52, 60], [80, 30], [80, 82], [18, 82]];
const LINE: [number, number][] = [[18, 70], [38, 50], [52, 60], [80, 30]];
const DOT = { x: 80, y: 30, r: 7 };
const STROKE = 3.5; // half of the 7-unit line width

function inside(poly: [number, number][], x: number, y: number): boolean {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) r = !r;
  }
  return r;
}

function distToSegment(px: number, py: number, a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy));
}

function shade(u: number, v: number): number[] {
  const g = (u + v) / 200; // diagonal gradient 0..1
  let c = C0.map((x, i) => x + (C1[i]! - x) * g);
  if (inside(AREA, u, v)) {
    const a = 0.35 * (1 - Math.max(0, Math.min(1, (v - 30) / 52))); // white fill fading downwards
    c = c.map((x) => x * (1 - a) + 255 * a);
  }
  let hit = Math.hypot(u - DOT.x, v - DOT.y) <= DOT.r;
  for (let i = 0; i + 1 < LINE.length && !hit; i++) hit = distToSegment(u, v, LINE[i]!, LINE[i + 1]!) <= STROKE;
  return hit ? [255, 255, 255] : c;
}

// scale = size of the drawing relative to the canvas (1 = full; smaller keeps the maskable safe zone).
export function drawIcon(size: number, scale: number): Buffer {
  const rgb = new Uint8Array(size * size * 3);
  const SS = 4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const acc = [0, 0, 0];
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const u = ((x + (sx + 0.5) / SS) / size - 0.5) * 100 / scale + 50;
          const v = ((y + (sy + 0.5) / SS) / size - 0.5) * 100 / scale + 50;
          const c = shade(Math.max(0, Math.min(100, u)), Math.max(0, Math.min(100, v)));
          for (let k = 0; k < 3; k++) acc[k]! += c[k]!;
        }
      }
      for (let k = 0; k < 3; k++) rgb[(y * size + x) * 3 + k] = Math.round(acc[k]! / (SS * SS));
    }
  }
  return encodePng(size, rgb);
}

if (import.meta.main) {
  mkdirSync('public/icons', { recursive: true });
  writeFileSync('public/icons/apple-touch-icon.png', drawIcon(180, 1));
  writeFileSync('public/icons/icon-192.png', drawIcon(192, 1));
  writeFileSync('public/icons/icon-512.png', drawIcon(512, 1));
  writeFileSync('public/icons/icon-maskable-512.png', drawIcon(512, 0.76));
  console.log('icons written');
}
