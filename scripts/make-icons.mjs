// Draws the Brag Board app icon as PNGs for iPhone and Android home screens,
// which don't accept the SVG icon. Run with: node scripts/make-icons.mjs
// It matches public/icon.svg: three bars on slate blue, the middle one a pale blue wash.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const INK = [0x34, 0x49, 0x5e];
const BAR = [0x5b, 0x71, 0x89];
const WASH = [0xd7, 0xe3, 0xf0];

// Bars in the SVG's 512-unit space: x, y, width, height, colour.
const BARS = [
  [96, 272, 96, 144, BAR],
  [208, 160, 96, 256, WASH],
  [320, 224, 96, 192, BAR],
];

function pixel(x, y) {
  for (const [bx, by, bw, bh, colour] of BARS) {
    if (x >= bx && x < bx + bw && y >= by && y < by + bh) return colour;
  }
  return INK;
}

function crc32(bytes) {
  let crc = ~0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function png(size) {
  const rows = [];
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 3); // filter byte 0, then RGB
    for (let x = 0; x < size; x++) {
      const [r, g, b] = pixel(((x + 0.5) * 512) / size, ((y + 0.5) * 512) / size);
      row.set([r, g, b], 1 + x * 3);
    }
    rows.push(row);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8-bit RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const [name, size] of [
  ['apple-touch-icon.png', 180],
  ['icon-192.png', 192],
  ['icon-512.png', 512],
]) {
  writeFileSync(new URL(`../public/${name}`, import.meta.url), png(size));
  console.log(`public/${name} (${size}x${size})`);
}
