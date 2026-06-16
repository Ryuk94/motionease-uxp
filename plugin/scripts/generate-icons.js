/**
 * generate-icons.js — produce the panel entrypoint icons referenced by
 * manifest.json (assets/icon-23.png + @2x), so the plugin packages cleanly.
 *
 * Draws a rounded-square "MotionEase" mark: a brand-violet tile with a white
 * lightning bolt. Pure Node (zlib) PNG encoder — no native deps.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ASSETS = path.resolve(__dirname, '../assets');
fs.mkdirSync(ASSETS, { recursive: true });

// Brand palette (matches src/theme.js)
const BRAND_A = [0x6d, 0x5e, 0xfc];
const BRAND_B = [0x9b, 0x6d, 0xff];
const WHITE = [0xff, 0xff, 0xff];

// Normalised lightning-bolt polygon (0..1 space), drawn white on the tile.
const BOLT = [
  [0.56, 0.08], [0.30, 0.55], [0.46, 0.55],
  [0.42, 0.92], [0.70, 0.42], [0.52, 0.42], [0.56, 0.08],
];

function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function lerp(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function buildPng(size) {
  const radius = size * 0.22;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  let p = 0;
  for (let y = 0; y < size; y++) {
    raw[p++] = 0; // filter byte: none
    for (let x = 0; x < size; x++) {
      // Rounded-rect alpha mask
      const dx = Math.max(radius - x, x - (size - 1 - radius), 0);
      const dy = Math.max(radius - y, y - (size - 1 - radius), 0);
      const dist = Math.sqrt(dx * dx + dy * dy);
      let alpha = dist <= radius ? 255 : 0;
      // light antialias at the corner edge
      if (alpha === 0 && dist <= radius + 1) alpha = Math.round((radius + 1 - dist) * 255);

      // Diagonal brand gradient
      const t = (x + y) / (2 * (size - 1));
      let [r, g, b] = lerp(BRAND_A, BRAND_B, t);

      // Bolt
      if (pointInPoly(x / size, y / size, BOLT)) {
        [r, g, b] = WHITE;
      }

      raw[p++] = r;
      raw[p++] = g;
      raw[p++] = b;
      raw[p++] = alpha;
    }
  }
  return encodePng(size, size, raw);
}

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return (~c) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(width, height, raw) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type RGBA
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const targets = [
  ['icon-23.png', 23],
  ['icon-23@2x.png', 46],
];
for (const [name, size] of targets) {
  fs.writeFileSync(path.join(ASSETS, name), buildPng(size));
  console.log(`✓ assets/${name} (${size}×${size})`);
}
