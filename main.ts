// The World in One Day — Saturday 28 November 2026.
// Draws a 1024x1024 news poster with a hand-rolled rasterizer,
// a 5x7 bitmap font and a PNG encoder. Pure Node 22 standard
// library: no network, no clock, no randomness, so two runs write
// identical bytes.
//
// Usage: MAKEFUN_OUTPUT_DIR=out node main.ts   (writes out/entry.png)

import { writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------- palette
const PAPER = [247, 243, 234];
const INK = [20, 33, 61];
const NAVY = [20, 33, 61];
const NAVY_LIGHT = [38, 55, 92];
const GOLD = [201, 162, 39];
const WHITE = [255, 255, 255];
const CARD = [255, 255, 255];
const MUTED = [90, 96, 110];
const LINE = [214, 206, 190];
const RED = [178, 44, 36];
const BLUE = [36, 84, 160];
const TEAL = [18, 128, 118];
const GREEN = [46, 125, 50];
const PURPLE = [104, 66, 150];
const ORANGE = [196, 94, 20];

// ---------------------------------------------------------------- framebuffer
const fb = new Uint8Array(W * H * 3);
function fill(c: number[]) {
  for (let i = 0; i < W * H; i++) {
    fb[i * 3] = c[0];
    fb[i * 3 + 1] = c[1];
    fb[i * 3 + 2] = c[2];
  }
}
function px(x: number, y: number, c: number[]) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  fb[i] = c[0];
  fb[i + 1] = c[1];
  fb[i + 2] = c[2];
}
function rect(x: number, y: number, w: number, h: number, c: number[]) {
  for (let j = y; j < y + h; j++)
    for (let i = x; i < x + w; i++) px(i, j, c);
}
function line(x0: number, y0: number, x1: number, y1: number, c: number[]) {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    px(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}
function thickLine(x0: number, y0: number, x1: number, y1: number, t: number, c: number[]) {
  const half = Math.floor(t / 2);
  for (let a = -half; a <= half; a++)
    for (let b = -half; b <= half; b++) line(x0 + a, y0 + b, x1 + a, y1 + b, c);
}
function disc(cx: number, cy: number, r: number, c: number[]) {
  for (let y = cy - r; y <= cy + r; y++)
    for (let x = cx - r; x <= cx + r; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r * r) px(x, y, c);
    }
}
function ring(cx: number, cy: number, r: number, t: number, c: number[]) {
  for (let y = cy - r - t; y <= cy + r + t; y++)
    for (let x = cx - r - t; x <= cx + r + t; x++) {
      const d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy));
      if (Math.abs(d - r) <= t / 2) px(x, y, c);
    }
}
function triangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: number[]) {
  const minX = Math.min(x0, x1, x2);
  const maxX = Math.max(x0, x1, x2);
  const minY = Math.min(y0, y1, y2);
  const maxY = Math.max(y0, y1, y2);
  const d = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
  if (d === 0) return;
  for (let y = minY; y <= maxY; y++)
    for (let x = minX; x <= maxX; x++) {
      const a = ((x1 - x) * (y2 - y) - (y1 - y) * (x2 - x)) / d;
      const b = ((x2 - x) * (y0 - y) - (y2 - y) * (x0 - x)) / d;
      const g = 1 - a - b;
      if (a >= 0 && b >= 0 && g >= 0) px(x, y, c);
    }
}

// ---------------------------------------------------------------- 5x7 font
// Each glyph: 7 rows of 5 characters, '#' = ink.
const FONT: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "01100", "00100", "01000"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  ";": ["00000", "01100", "01100", "00000", "01100", "00100", "01000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00010", "00100", "00000", "00100"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  '"': ["01010", "01010", "00000", "00000", "00000", "00000", "00000"],
  "=": ["00000", "00000", "11111", "00000", "11111", "00000", "00000"],
  a: ["00000", "00000", "01110", "00001", "01111", "10001", "01111"],
  b: ["10000", "10000", "10110", "11001", "10001", "10001", "11110"],
  c: ["00000", "00000", "01110", "10000", "10000", "10001", "01110"],
  d: ["00001", "00001", "00111", "01001", "10001", "10001", "01111"],
  e: ["00000", "00000", "01110", "10001", "11111", "10000", "01110"],
  f: ["00110", "01001", "01000", "11110", "01000", "01000", "01000"],
  g: ["00000", "01111", "10001", "10001", "01111", "00001", "01110"],
  h: ["10000", "10000", "10110", "11001", "10001", "10001", "10001"],
  i: ["00100", "00000", "01100", "00100", "00100", "00100", "01110"],
  j: ["00010", "00000", "00110", "00010", "00010", "10010", "01100"],
  k: ["10000", "10000", "10010", "10100", "11000", "10100", "10010"],
  l: ["01100", "00100", "00100", "00100", "00100", "00100", "01110"],
  m: ["00000", "00000", "11010", "10101", "10101", "10101", "10101"],
  n: ["00000", "00000", "10110", "11001", "10001", "10001", "10001"],
  o: ["00000", "00000", "01110", "10001", "10001", "10001", "01110"],
  p: ["00000", "00000", "10110", "11001", "10001", "11110", "10000"],
  q: ["00000", "00000", "00111", "01001", "10001", "01111", "00001"],
  r: ["00000", "00000", "10110", "11001", "10000", "10000", "10000"],
  s: ["00000", "00000", "01111", "10000", "01110", "00001", "11110"],
  t: ["01000", "01000", "11110", "01000", "01000", "01001", "00110"],
  u: ["00000", "00000", "10001", "10001", "10001", "10011", "01101"],
  v: ["00000", "00000", "10001", "10001", "10001", "01010", "00100"],
  w: ["00000", "00000", "10001", "10101", "10101", "10101", "01010"],
  x: ["00000", "00000", "10001", "01010", "00100", "01010", "10001"],
  y: ["00000", "00000", "10001", "10001", "01111", "00001", "01110"],
  z: ["00000", "00000", "11111", "00010", "00100", "01000", "11111"],
};

function textWidth(s: string, scale: number): number {
  return s.length * 6 * scale - scale;
}
function drawText(x: number, y: number, s: string, scale: number, c: number[]) {
  let cx = x;
  for (const ch of s) {
    const g = FONT[ch] || FONT["?"];
    for (let r = 0; r < 7; r++)
      for (let col = 0; col < 5; col++)
        if (g[r][col] === "1")
          for (let dy = 0; dy < scale; dy++)
            for (let dx = 0; dx < scale; dx++)
              px(cx + col * scale + dx, y + r * scale + dy, c);
    cx += 6 * scale;
  }
}
function drawTextCentered(y: number, s: string, scale: number, c: number[]) {
  drawText(Math.floor((W - textWidth(s, scale)) / 2), y, s, scale, c);
}
function wrap(s: string, maxW: number, scale: number): string[] {
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur === "" ? w : cur + " " + w;
    if (textWidth(next, scale) <= maxW) {
      cur = next;
    } else {
      if (cur !== "") lines.push(cur);
      cur = w;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

// ---------------------------------------------------------------- PNG encode
const CRC_TABLE: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}
function encodePNG(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    raw.set(fb.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- pictograms
function star(cx: number, cy: number, r: number, c: number[]) {
  // five-point star as 10 triangles from centre
  for (let i = 0; i < 5; i++) {
    const a1 = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    const a2 = -Math.PI / 2 + ((i + 0.5) * 2 * Math.PI) / 5;
    const a3 = -Math.PI / 2 + ((i + 1) * 2 * Math.PI) / 5;
    const x1 = Math.round(cx + Math.cos(a1) * r);
    const y1 = Math.round(cy + Math.sin(a1) * r);
    const x2 = Math.round(cx + Math.cos(a2) * r * 0.42);
    const y2 = Math.round(cy + Math.sin(a2) * r * 0.42);
    const x3 = Math.round(cx + Math.cos(a3) * r);
    const y3 = Math.round(cy + Math.sin(a3) * r);
    triangle(cx, cy, x1, y1, x2, y2, c);
    triangle(cx, cy, x2, y2, x3, y3, c);
  }
}

// Explosion burst: jagged starburst with smoke puffs.
function iconBlast(x: number, y: number) {
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const r1 = i % 2 === 0 ? 46 : 26;
    const x1 = Math.round(x + 48 + Math.cos(a) * r1);
    const y1 = Math.round(y + 48 + Math.sin(a) * r1);
    const a2 = ((i + 1) * Math.PI) / 6;
    const r2 = (i + 1) % 2 === 0 ? 46 : 26;
    const x2 = Math.round(x + 48 + Math.cos(a2) * r2);
    const y2 = Math.round(y + 48 + Math.sin(a2) * r2);
    triangle(x + 48, y + 48, x1, y1, x2, y2, i % 2 === 0 ? ORANGE : GOLD);
  }
  disc(x + 48, y + 48, 16, RED);
  disc(x + 30, y + 20, 12, NAVY_LIGHT);
  disc(x + 66, y + 16, 10, NAVY_LIGHT);
  disc(x + 70, y + 74, 11, NAVY_LIGHT);
}
// Drone: central body, four arms, four rotors.
function iconDrone(x: number, y: number, c: number[]) {
  thickLine(x + 18, y + 18, x + 78, y + 78, 5, c);
  thickLine(x + 78, y + 18, x + 18, y + 78, 5, c);
  rect(x + 38, y + 38, 20, 20, c);
  disc(x + 48, y + 48, 6, WHITE);
  for (const [rx, ry] of [[18, 18], [78, 18], [18, 78], [78, 78]] as const) {
    disc(x + rx, y + ry, 11, c);
    disc(x + rx, y + ry, 4, WHITE);
  }
}
// Ballot box with a tick.
function iconBallot(x: number, y: number) {
  rect(x + 14, y + 40, 68, 48, INK);
  rect(x + 8, y + 32, 80, 10, INK);
  rect(x + 40, y + 18, 8, 16, WHITE);
  rect(x + 18, y + 44, 60, 40, PAPER);
  thickLine(x + 28, y + 64, x + 40, y + 76, 5, GREEN);
  thickLine(x + 40, y + 76, x + 66, y + 48, 5, GREEN);
  disc(x + 74, y + 20, 12, RED);
  drawText(x + 70, y + 13, "1", 2, WHITE);
}
// Parliament building: pediment, columns, steps.
function iconParliament(x: number, y: number) {
  triangle(x + 10, y + 34, x + 48, y + 10, x + 86, y + 34, INK);
  rect(x + 14, y + 34, 68, 6, INK);
  for (const cx of [22, 38, 54, 70]) rect(x + cx, y + 40, 8, 34, INK);
  rect(x + 14, y + 74, 68, 6, INK);
  rect(x + 8, y + 80, 80, 6, INK);
  disc(x + 48, y + 24, 5, GOLD);
}
// Scales of justice: post, beam, two pans.
function iconScales(x: number, y: number) {
  thickLine(x + 48, y + 12, x + 48, y + 84, 5, INK);
  thickLine(x + 16, y + 22, x + 80, y + 22, 5, INK);
  thickLine(x + 30, y + 84, x + 66, y + 84, 5, INK);
  line(x + 16, y + 22, x + 8, y + 48, INK);
  line(x + 16, y + 22, x + 24, y + 48, INK);
  line(x + 80, y + 22, x + 72, y + 48, INK);
  line(x + 80, y + 22, x + 88, y + 48, INK);
  triangle(x + 4, y + 48, x + 28, y + 48, x + 16, y + 60, GOLD);
  triangle(x + 68, y + 48, x + 92, y + 48, x + 80, y + 60, GOLD);
  disc(x + 48, y + 12, 7, GOLD);
}
// Budget: rising bars with a coin on top.
function iconBudget(x: number, y: number) {
  rect(x + 14, y + 62, 16, 26, BLUE);
  rect(x + 38, y + 46, 16, 42, TEAL);
  rect(x + 62, y + 28, 16, 60, GREEN);
  thickLine(x + 12, y + 60, x + 82, y + 20, 4, GOLD);
  disc(x + 78, y + 16, 11, GOLD);
  ring(x + 78, y + 16, 11, 2, WHITE);
  drawText(x + 74, y + 9, "E", 2, WHITE);
}
// Small globe for the header.
function iconGlobe(cx: number, cy: number, r: number) {
  disc(cx, cy, r, BLUE);
  ring(cx, cy, r, 3, WHITE);
  // meridians and parallels
  for (let i = -2; i <= 2; i++) {
    const off = (i * r) / 2.4;
    line(cx + Math.round(off), cy - r + 2, cx + Math.round(off), cy + r - 2, WHITE);
  }
  for (const dy of [-r / 2, 0, r / 2]) {
    const half = Math.round(Math.sqrt(r * r - dy * dy));
    line(cx - half, Math.round(cy + dy), cx + half, Math.round(cy + dy), WHITE);
  }
  disc(cx - Math.round(r * 0.3), cy - Math.round(r * 0.25), 7, GREEN);
  disc(cx + Math.round(r * 0.35), cy + Math.round(r * 0.3), 6, GREEN);
}

// ---------------------------------------------------------------- stories
type Story = {
  kicker: string;
  title: string;
  body: string;
  accent: number[];
  icon: (x: number, y: number) => void;
};

const STORIES: Story[] = [
  {
    kicker: "AFGHANISTAN",
    title: "SCHOOL BLAST KILLS 10",
    body: "An explosion at a mining depot beside a school in Asadabad, Kunar, kills 10 and wounds 110, most of them children.",
    accent: RED,
    icon: (x, y) => iconBlast(x, y),
  },
  {
    kicker: "TAIWAN",
    title: "TAIWAN VOTES",
    body: "The KMT holds Taipei and New Taipei in local elections, and voters back a return to nuclear power in a referendum.",
    accent: BLUE,
    icon: (x, y) => iconBallot(x, y),
  },
  {
    kicker: "UKRAINE",
    title: "RECORD DRONE NIGHT",
    body: "Russia says it downed 1,246 Ukrainian drones overnight, a record claim. Kyiv offers a Black Sea ceasefire.",
    accent: TEAL,
    icon: (x, y) => iconDrone(x, y, INK),
  },
  {
    kicker: "AUSTRALIA",
    title: "VICTORIA SWINGS",
    body: "Conservatives win a landslide in Victoria's state election, ending 12 years of Labor government.",
    accent: GREEN,
    icon: (x, y) => iconParliament(x, y),
  },
  {
    kicker: "KENYA",
    title: "CULT LEADER GUILTY",
    body: "Doomsday pastor Paul Mackenzie is convicted of the manslaughter of 123 followers told to fast to death.",
    accent: ORANGE,
    icon: (x, y) => iconScales(x, y),
  },
  {
    kicker: "GERMANY",
    title: "RECORD BUDGET",
    body: "The Bundestag passes a record EUR 556bn budget for 2027, with EUR 210bn in new borrowing.",
    accent: PURPLE,
    icon: (x, y) => iconBudget(x, y),
  },
];

// ---------------------------------------------------------------- draw poster
function draw() {
  fill(PAPER);

  // Header band.
  rect(0, 0, W, 148, NAVY);
  rect(0, 148, W, 5, GOLD);
  iconGlobe(86, 74, 44);
  drawText(160, 34, "THE WORLD IN ONE DAY", 5, WHITE);
  drawText(160, 100, "SATURDAY 28 NOVEMBER 2026", 3, GOLD);

  // Six story cards: 2 columns x 3 rows.
  const colW = 492;
  const rowH = 262;
  const gapX = 16;
  const gapY = 12;
  const top = 168;
  STORIES.forEach((s, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 16 + col * (colW + gapX);
    const y = top + row * (rowH + gapY);
    rect(x, y, colW, rowH, CARD);
    rect(x, y, colW, 8, s.accent);
    // thin border
    rect(x, y + rowH - 2, colW, 2, LINE);
    rect(x + colW - 2, y, 2, rowH, LINE);
    rect(x, y, 2, rowH, LINE);
    // kicker + title
    drawText(x + 20, y + 24, s.kicker, 2, s.accent);
    drawText(x + 20, y + 48, s.title, 3, INK);
    // pictogram on the left, body on the right
    const iconY = y + 96;
    s.icon(x + 16, iconY);
    const bodyLines = wrap(s.body, colW - 20 - 128 - 16, 2);
    bodyLines.slice(0, 5).forEach((ln, li) => {
      drawText(x + 148, y + 104 + li * 22, ln, 2, MUTED);
    });
  });

  // Footer.
  drawTextCentered(988, "SOURCES: AP, REUTERS, BBC - 28 NOVEMBER 2026", 2, MUTED);
}

// ---------------------------------------------------------------- main
draw();
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "out";
mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/entry.png`, encodePNG());
