// World in One Day — Saturday 28 November 2026.
// Draws a 1024x1024 news poster PNG with Node's standard library only.
// No network, no randomness, no timestamps: two runs write identical bytes.
//
// Run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Output: $MAKEFUN_OUTPUT_DIR/entry.png (or ./out/entry.png)

import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync, chmodSync } from "node:fs";
import { join } from "node:path";

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------------------
// Pixel canvas (RGBA, row-major)
// ---------------------------------------------------------------------------

const px = new Uint8Array(W * H * 4);

type RGB = [number, number, number];

function setPixel(x: number, y: number, c: RGB): void {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const i = (y * W + x) * 4;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
  px[i + 3] = 255;
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(W, x + w);
  const y1 = Math.min(H, y + h);
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const i = (yy * W + xx) * 4;
      px[i] = c[0];
      px[i + 1] = c[1];
      px[i + 2] = c[2];
      px[i + 3] = 255;
    }
  }
}

function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r * r) setPixel(x, y, c);
    }
  }
}

function drawLine(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0;
  let y = y0;
  for (;;) {
    setPixel(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
}

// A thick line: stamp a small disc along the Bresenham path.
function thickLine(x0: number, y0: number, x1: number, y1: number, w: number, c: RGB): void {
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0;
  let y = y0;
  const r = Math.max(1, Math.floor(w / 2));
  for (;;) {
    fillCircle(x, y, r, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
}

// ---------------------------------------------------------------------------
// 5x7 bitmap font. Each glyph is 7 rows; each row holds 5 bits, bit 4 = left.
// ---------------------------------------------------------------------------

const FONT: Record<string, number[]> = {
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  "0": [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  "1": [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  "2": [0x0e, 0x11, 0x01, 0x06, 0x08, 0x10, 0x1f],
  "3": [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  "4": [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  "5": [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  "6": [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  "7": [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  "8": [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  "9": [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  " ": [0, 0, 0, 0, 0, 0, 0],
  ".": [0, 0, 0, 0, 0, 0x0c, 0x0c],
  ",": [0, 0, 0, 0, 0x0c, 0x04, 0x08],
  ":": [0, 0x0c, 0x0c, 0, 0x0c, 0x0c, 0],
  ";": [0, 0x0c, 0x0c, 0, 0x0c, 0x04, 0x08],
  "'": [0x04, 0x04, 0x08, 0, 0, 0, 0],
  "-": [0, 0, 0, 0x1f, 0, 0, 0],
  "/": [0x01, 0x02, 0x02, 0x04, 0x08, 0x08, 0x10],
  "(": [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ")": [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  "%": [0x19, 0x19, 0x02, 0x04, 0x08, 0x13, 0x13],
  "+": [0, 0x04, 0x04, 0x1f, 0x04, 0x04, 0],
  "!": [0x04, 0x04, 0x04, 0x04, 0x04, 0, 0x04],
  "?": [0x0e, 0x11, 0x01, 0x02, 0x04, 0, 0x04],
  "&": [0x0c, 0x12, 0x14, 0x08, 0x15, 0x12, 0x0d],
  $: [0x04, 0x0f, 0x14, 0x0e, 0x05, 0x1e, 0x04],
  "·": [0, 0, 0, 0x0e, 0x0e, 0, 0],
};

function drawChar(x: number, y: number, ch: string, scale: number, c: RGB): void {
  const glyph = FONT[ch] ?? FONT["?"];
  for (let row = 0; row < 7; row++) {
    const bits = glyph[row];
    for (let col = 0; col < 5; col++) {
      if ((bits >> (4 - col)) & 1) {
        fillRect(x + col * scale, y + row * scale, scale, scale, c);
      }
    }
  }
}

function textWidth(s: string, scale: number): number {
  if (s.length === 0) return 0;
  return s.length * 6 * scale - scale;
}

function drawText(x: number, y: number, s: string, scale: number, c: RGB): void {
  const up = s.toUpperCase();
  for (let i = 0; i < up.length; i++) {
    drawChar(x + i * 6 * scale, y, up[i], scale, c);
  }
}

function drawTextCentered(cx: number, y: number, s: string, scale: number, c: RGB): void {
  drawText(cx - Math.floor(textWidth(s, scale) / 2), y, s, scale, c);
}

// Greedy word wrap; returns lines that fit maxWidth at the given scale.
function wrapText(s: string, maxWidth: number, scale: number): string[] {
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const trial = cur === "" ? w : cur + " " + w;
    if (textWidth(trial, scale) <= maxWidth || cur === "") {
      cur = trial;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

// ---------------------------------------------------------------------------
// PNG encoding (stdlib zlib + hand-rolled CRC32)
// ---------------------------------------------------------------------------

const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = W * 4 + 1;
  const raw = Buffer.alloc(stride * H);
  for (let y = 0; y < H; y++) {
    raw[y * stride] = 0; // filter: none
    Buffer.from(px.buffer, y * W * 4, W * 4).copy(raw, y * stride + 1);
  }
  const idat = deflateSync(raw, { level: 9 });

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Poster layout — Saturday 28 November 2026
// ---------------------------------------------------------------------------

const NAVY: RGB = [13, 21, 38];
const MASTHEAD: RGB = [18, 35, 63];
const PANEL: RGB = [22, 39, 63];
const PANEL_LINE: RGB = [36, 54, 90];
const GOLD: RGB = [212, 160, 23];
const WHITE: RGB = [244, 246, 250];
const MUTE: RGB = [199, 211, 232];
const INK: RGB = [13, 21, 38];

interface Story {
  kicker: string;
  headline: string;
  sub: string;
  accent: RGB;
  icon: "blast" | "ballot" | "drone" | "flag" | "bars";
}

const STORIES: Story[] = [
  {
    kicker: "AFGHANISTAN",
    headline: "BLAST BESIDE SCHOOL KILLS 10 IN KUNAR",
    sub: "Depot explosion wounds about 110; most victims are students",
    accent: [229, 72, 77],
    icon: "blast",
  },
  {
    kicker: "TAIWAN",
    headline: "TAIWAN VOTES AS CHINA SENDS WARPLANES",
    sub: "KMT holds Taipei and New Taipei; voters decide nuclear future",
    accent: [47, 191, 155],
    icon: "ballot",
  },
  {
    kicker: "UKRAINE",
    headline: "RUSSIA CLAIMS RECORD 1,246 DRONES DOWNED",
    sub: "Kyiv says nine killed as the drone war grinds into winter",
    accent: [245, 165, 36],
    icon: "drone",
  },
  {
    kicker: "SPAIN",
    headline: "SPAIN HEADS TO SNAP ELECTION SUNDAY",
    sub: "Polls put conservatives ahead of Sanchez before Sunday vote",
    accent: [139, 124, 246],
    icon: "flag",
  },
  {
    kicker: "AUSTRALIA",
    headline: "VICTORIA ENDS 12 YEARS OF LABOR RULE",
    sub: "Coalition sweeps state election in a landslide after 12 years",
    accent: [70, 167, 88],
    icon: "bars",
  },
];

function drawIcon(x0: number, y0: number, kind: Story["icon"]): void {
  const cx = x0 + 59;
  const cy = y0 + 59;
  if (kind === "blast") {
    // Starburst: twelve rays around a bright core.
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const len = i % 2 === 0 ? 46 : 30;
      const x1 = Math.round(cx + Math.cos(a) * len);
      const y1 = Math.round(cy + Math.sin(a) * len);
      thickLine(cx, cy, x1, y1, 5, WHITE);
    }
    fillCircle(cx, cy, 15, WHITE);
    fillCircle(cx, cy, 7, INK);
  } else if (kind === "ballot") {
    // Ballot box with a check mark.
    fillRect(x0 + 32, y0 + 34, 54, 48, WHITE);
    fillRect(x0 + 38, y0 + 40, 42, 36, INK);
    thickLine(x0 + 42, y0 + 62, x0 + 54, y0 + 74, 6, WHITE);
    thickLine(x0 + 54, y0 + 74, x0 + 80, y0 + 44, 6, WHITE);
  } else if (kind === "drone") {
    // Quadcopter seen from above: hub, four arms, four rotors.
    thickLine(cx - 34, cy - 34, cx + 34, cy + 34, 5, WHITE);
    thickLine(cx + 34, cy - 34, cx - 34, cy + 34, 5, WHITE);
    fillCircle(cx, cy, 11, WHITE);
    fillCircle(cx, cy, 5, INK);
    for (const [dx, dy] of [[-34, -34], [34, -34], [-34, 34], [34, 34]] as const) {
      fillCircle(cx + dx, cy + dy, 10, WHITE);
      fillCircle(cx + dx, cy + dy, 4, INK);
    }
  } else if (kind === "flag") {
    // Flag on a pole.
    thickLine(cx - 24, y0 + 24, cx - 24, y0 + 94, 6, WHITE);
    fillRect(cx - 24, y0 + 26, 58, 34, WHITE);
    fillRect(cx - 24, y0 + 26, 58, 11, GOLD);
    fillRect(cx - 24, y0 + 49, 58, 11, NAVY);
  } else {
    // Rising bars: a landslide chart.
    const heights = [26, 40, 54, 68];
    for (let i = 0; i < 4; i++) {
      const bx = x0 + 26 + i * 20;
      const bh = heights[i];
      fillRect(bx, y0 + 92 - bh, 14, bh, WHITE);
    }
    thickLine(x0 + 22, y0 + 92, x0 + 96, y0 + 92, 4, WHITE);
  }
}

function drawPoster(): void {
  fillRect(0, 0, W, H, NAVY);

  // Masthead.
  fillRect(0, 0, W, 168, MASTHEAD);
  drawTextCentered(512, 40, "THE WORLD IN ONE DAY", 4, WHITE);
  drawTextCentered(512, 96, "SATURDAY 28 NOVEMBER 2026", 3, GOLD);
  drawTextCentered(512, 132, "FIVE STORIES THAT SHAPED THE DAY", 2, MUTE);
  fillRect(0, 168, W, 4, GOLD);

  // Story panels.
  const panelX = 24;
  const panelW = 976;
  const panelH = 138;
  const gap = 14;
  let y = 188;
  for (const s of STORIES) {
    fillRect(panelX, y, panelW, panelH, PANEL);
    // Panel border: top and bottom hairlines.
    fillRect(panelX, y, panelW, 2, PANEL_LINE);
    fillRect(panelX, y + panelH - 2, panelW, 2, PANEL_LINE);
    // Accent bar on the left edge.
    fillRect(panelX, y, 6, panelH, s.accent);
    // Icon square.
    fillRect(panelX + 16, y + 10, 118, 118, s.accent);
    drawIcon(panelX + 16, y + 10, s.icon);
    // Text block.
    const tx = panelX + 152;
    drawText(tx, y + 16, s.kicker, 2, s.accent);
    const lines = wrapText(s.headline, panelW - 152 - 16, 3);
    drawText(tx, y + 46, lines[0] ?? "", 3, WHITE);
    if (lines[1] !== undefined) drawText(tx, y + 72, lines[1], 3, WHITE);
    drawText(tx, y + 104, s.sub, 2, MUTE);
    y += panelH + gap;
  }

  // Footer: markets strip and source line.
  drawTextCentered(
    512,
    956,
    "MARKETS: S&P 500 +1.6% · SHANGHAI +3.7% · BRENT CRUDE $91",
    2,
    WHITE,
  );
  drawTextCentered(512, 986, "DRAWN IN CODE · NO PHOTOS · SOURCES: AP / REUTERS", 2, MUTE);
}

function main(): void {
  drawPoster();
  const png = encodePng();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "out";
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, "entry.png");
  writeFileSync(outPath, png);
  chmodSync(outPath, 0o644);
  // eslint-disable-next-line no-console
  console.log(`wrote ${outPath} (${png.length} bytes, ${W}x${H})`);
}

main();
