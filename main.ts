import * as fs from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';

const W = 1024;
const H = 1024;

// RGBA buffer
const img = Buffer.alloc(W * H * 4);

function set(x: number, y: number, r: number, g: number, b: number) {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const i = (y * W + x) * 4;
  img[i] = r; img[i + 1] = g; img[i + 2] = b; img[i + 3] = 255;
}

function rect(x0: number, y0: number, x1: number, y1: number, r: number, g: number, b: number) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) set(x, y, r, g, b);
  }
}

function circle(cx: number, cy: number, r: number, cr: number, cg: number, cb: number) {
  const r2 = r * r;
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy <= r2) set(x, y, cr, cg, cb);
    }
  }
}

function line(x0: number, y0: number, x1: number, y1: number, r: number, g: number, b: number, thickness: number = 2) {
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0, y = y0;
  while (true) {
    for (let dy2 = -thickness; dy2 <= thickness; dy2++) {
      for (let dx2 = -thickness; dx2 <= thickness; dx2++) {
        set(x + dx2, y + dy2, r, g, b);
      }
    }
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
}

// Background: warm cream
rect(0, 0, W - 1, H - 1, 255, 245, 230);

// Head
circle(W / 2, H / 2 + 60, 300, 255, 205, 160);

// Ears
circle(W / 2 - 150, H / 2 - 130, 95, 255, 205, 160);
circle(W / 2 + 150, H / 2 - 130, 95, 255, 205, 160);

// Inner ears
circle(W / 2 - 150, H / 2 - 130, 55, 255, 185, 140);
circle(W / 2 + 150, H / 2 - 130, 55, 255, 185, 140);

// Eyes (whites)
circle(W / 2 - 95, H / 2 - 15, 48, 255, 255, 255);
circle(W / 2 + 95, H / 2 - 15, 48, 255, 255, 255);
// Pupils
circle(W / 2 - 95, H / 2 - 15, 22, 60, 60, 60);
circle(W / 2 + 95, H / 2 - 15, 22, 60, 60, 60);
// Eye shine
circle(W / 2 - 100, H / 2 - 20, 12, 255, 255, 255);
circle(W / 2 + 100, H / 2 - 20, 12, 255, 255, 255);

// Nose
circle(W / 2, H / 2 + 35, 28, 255, 155, 155);

// Mouth (smile)
line(W / 2 - 18, H / 2 + 68, W / 2, H / 2 + 90, 190, 110, 110, 3);
line(W / 2, H / 2 + 90, W / 2 + 18, H / 2 + 68, 190, 110, 110, 3);

// Whiskers
line(W / 2 - 125, H / 2 + 20, W / 2 - 270, H / 2, 110, 90, 70, 2);
line(W / 2 - 125, H / 2 + 42, W / 2 - 275, H / 2 + 35, 110, 90, 70, 2);
line(W / 2 - 125, H / 2 + 64, W / 2 - 270, H / 2 + 70, 110, 90, 70, 2);
line(W / 2 + 125, H / 2 + 20, W / 2 + 270, H / 2, 110, 90, 70, 2);
line(W / 2 + 125, H / 2 + 42, W / 2 + 275, H / 2 + 35, 110, 90, 70, 2);
line(W / 2 + 125, H / 2 + 64, W / 2 + 270, H / 2 + 70, 110, 90, 70, 2);

// Cheeks
circle(W / 2 - 105, H / 2 + 55, 35, 255, 190, 190);
circle(W / 2 + 105, H / 2 + 55, 35, 255, 190, 190);

// ---------- PNG encoder ----------
// Revised in a second assistant pass: added encoder for valid PNG output.

function crc32(buf: Buffer): number {
  let crc = 0xFFFFFFFF;
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[i] = c >>> 0;
  }
  for (let i = 0; i < buf.length; i++) {
    crc = (table[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8)) >>> 0;
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const crcData = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(crcData), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

// Filter type 0 (none): each scanline prefixed with a filter byte
const filtered = Buffer.alloc(W * H * 4 + H);
let off = 0;
for (let y = 0; y < H; y++) {
  filtered[off++] = 0;
  img.copy(filtered, off, y * W * 4, (y + 1) * W * 4);
  off += W * 4;
}

const compressed = zlib.deflateSync(filtered, { level: 9 });

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8;  // bit depth
ihdr[9] = 6;  // color type: RGBA
ihdr[10] = 0; // compression method
ihdr[11] = 0; // filter method
ihdr[12] = 0; // interlace method

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), // signature
  chunk('IHDR', ihdr),
  chunk('IDAT', compressed),
  chunk('IEND', Buffer.alloc(0))
]);

// Write output
const outDir = '/output';
try { fs.mkdirSync(outDir, { recursive: true }); } catch {}
fs.writeFileSync(path.join(outDir, 'entry.png'), png);
console.log('Wrote', path.join(outDir, 'entry.png'), png.length, 'bytes');
