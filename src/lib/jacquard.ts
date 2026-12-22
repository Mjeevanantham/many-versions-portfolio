import { deflateSync } from 'node:zlib';

export type TapestryId = 'machine-room' | 'long-desk';

export const TAPESTRY_WIDTH = 160;
export const TAPESTRY_HEIGHT = 200;

/** Dye-house thread palette from Section 3 of MASTER-PROMPT.md. */
export const PALETTE: readonly [number, number, number][] = [
  [11, 15, 38], // 0: --vat-deep (#0B0F26)
  [20, 26, 60], // 1: --vat      (#141A3C)
  [179, 18, 63], // 2: --arakku   (#B3123F)
  [31, 122, 92], // 3: --leaf     (#1F7A5C)
  [227, 174, 43], // 4: --zari     (#E3AE2B)
  [237, 239, 242], // 5: --cotton   (#EDEFF2)
];

const DEEP = 0;
const VAT = 1;
const ARAKKU = 2;
const LEAF = 3;
const ZARI = 4;
const COTTON = 5;

const mod = (n: number, m: number) => ((n % m) + m) % m;
const fold = (n: number, m: number) => {
  const r = mod(n, m * 2);
  return r < m ? r : m * 2 - 1 - r;
};

// Real textile bind structures so every region reads as woven thread picks.
const plain = (w: number, p: number) => ((w + p) & 1) === 0;
const twill = (w: number, p: number) => mod(w - p, 4) < 2;
const revTwill = (w: number, p: number) => mod(w + p, 4) < 2;
const warpSatin = (w: number, p: number) => mod(w * 2 + p, 5) !== 0;
const weftSatin = (w: number, p: number) => mod(w + p * 2, 5) === 0;
const herring = (w: number, p: number) => mod(fold(w, 6) - p, 4) < 2;
const diamond = (w: number, p: number) => mod(fold(w, 6) + fold(p, 6), 4) < 2;
const basket = (w: number, p: number) => (((w >> 1) + (p >> 1)) & 1) === 0;

function setPick(grid: Uint8Array, w: number, p: number, color: number) {
  if (w >= 0 && w < TAPESTRY_WIDTH && p >= 0 && p < TAPESTRY_HEIGHT) {
    grid[p * TAPESTRY_WIDTH + w] = color;
  }
}

function fillWeave(
  grid: Uint8Array,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  fg: number,
  bg: number,
  bind: (w: number, p: number) => boolean,
) {
  const minX = Math.max(0, Math.floor(x0));
  const maxX = Math.min(TAPESTRY_WIDTH - 1, Math.floor(x1));
  const minY = Math.max(0, Math.floor(y0));
  const maxY = Math.min(TAPESTRY_HEIGHT - 1, Math.floor(y1));
  for (let p = minY; p <= maxY; p++) {
    for (let w = minX; w <= maxX; w++) {
      grid[p * TAPESTRY_WIDTH + w] = bind(w, p) ? fg : bg;
    }
  }
}

function drawStrand(
  grid: Uint8Array,
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  fg: number,
  bg: number,
  thickness = 1.35,
) {
  const steps = 96;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const x = mt * mt * x0 + 2 * mt * t * cx + t * t * x1;
    const y = mt * mt * y0 + 2 * mt * t * cy + t * t * y1;
    const r = Math.ceil(thickness);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy <= thickness * thickness) {
          const w = Math.round(x + dx);
          const p = Math.round(y + dy);
          setPick(grid, w, p, plain(w, p) ? fg : bg);
        }
      }
    }
  }
}

function drawMillFrame(grid: Uint8Array, korvai: boolean) {
  // Selvedge cords on extreme left and right edges.
  fillWeave(grid, 0, 0, 2, 199, COTTON, VAT, plain);
  fillWeave(grid, 157, 0, 159, 199, COTTON, VAT, plain);

  // Punched selvedge tracks.
  fillWeave(grid, 3, 0, 9, 199, DEEP, VAT, weftSatin);
  fillWeave(grid, 150, 0, 156, 199, DEEP, VAT, weftSatin);
  fillWeave(grid, 9, 8, 9, 191, ARAKKU, DEEP, plain);
  fillWeave(grid, 150, 8, 150, 191, ARAKKU, DEEP, plain);

  // Top and bottom header bands.
  fillWeave(grid, 3, 0, 156, 9, DEEP, VAT, basket);
  fillWeave(grid, 3, 190, 156, 199, DEEP, VAT, basket);
  fillWeave(grid, 10, 9, 149, 10, ARAKKU, COTTON, plain);
  fillWeave(grid, 10, 189, 149, 190, ARAKKU, COTTON, plain);

  // Registration holes along the selvedge rails.
  for (let p = 14; p <= 186; p += 14) {
    for (const cx of [6, 153]) {
      fillWeave(grid, cx - 1, p - 1, cx + 1, p + 1, COTTON, VAT, warpSatin);
      setPick(grid, cx, p, DEEP);
    }
  }

  // Top/bottom geometric Jacquard diamond border.
  for (let w = 12; w < 148; w += 8) {
    for (const baseY of [4, 194]) {
      setPick(grid, w + 3, baseY - 2, COTTON);
      setPick(grid, w + 2, baseY - 1, ARAKKU);
      setPick(grid, w + 4, baseY - 1, ARAKKU);
      setPick(grid, w + 1, baseY, COTTON);
      setPick(grid, w + 3, baseY, ZARI);
      setPick(grid, w + 5, baseY, COTTON);
      setPick(grid, w + 2, baseY + 1, ARAKKU);
      setPick(grid, w + 4, baseY + 1, ARAKKU);
      setPick(grid, w + 3, baseY + 2, COTTON);
    }
  }

  // Optional Tamil korvai interlocked temple-tooth motif along inner borders.
  if (korvai) {
    for (let p = 14; p < 184; p += 10) {
      for (let row = 0; row < 9; row++) {
        const span = 4 - Math.abs(4 - row);
        for (let dx = 0; dx < span; dx++) {
          const shade = dx === span - 1 ? ZARI : ARAKKU;
          setPick(grid, 10 + dx, p + row, plain(dx, row) ? shade : ARAKKU);
          setPick(grid, 149 - dx, p + row, plain(dx, row) ? shade : ARAKKU);
        }
      }
    }
  }
}

/** Tapestry I: A machine room with warp threads for patch cables & a governance reed gate. */
function composeMachineRoom(): Uint8Array {
  const grid = new Uint8Array(TAPESTRY_WIDTH * TAPESTRY_HEIGHT);

  // Indigo machine bay wall with faint vertical structural ribs.
  fillWeave(grid, 0, 0, 159, 199, VAT, DEEP, weftSatin);
  for (let w = 16; w < 146; w += 16) {
    fillWeave(grid, w, 11, w + 1, 154, VAT, DEEP, twill);
  }

  // Diamond-twill machine-room floor.
  fillWeave(grid, 10, 155, 149, 188, LEAF, DEEP, diamond);
  fillWeave(grid, 10, 154, 149, 155, COTTON, VAT, plain);

  // Overhead Jacquard harness gantry beam.
  fillWeave(grid, 13, 14, 146, 23, COTTON, VAT, basket);
  fillWeave(grid, 13, 14, 146, 15, COTTON, VAT, warpSatin);
  fillWeave(grid, 13, 22, 146, 24, ARAKKU, DEEP, twill);
  const hooks = [20, 29, 38, 48, 58, 68, 79, 90, 100, 110, 120, 130, 139];
  for (const h of hooks) {
    fillWeave(grid, h - 1, 24, h + 1, 27, ZARI, ARAKKU, warpSatin);
  }

  // Sweeping catenary yarn-cables above the governance reed gate.
  const cables: readonly [number, number, number, number][] = [
    [20, 56, ARAKKU, VAT],
    [29, 36, COTTON, VAT],
    [38, 78, LEAF, DEEP],
    [48, 30, ARAKKU, DEEP],
    [58, 92, COTTON, VAT],
    [68, 42, LEAF, VAT],
    [79, 80, ZARI, ARAKKU],
    [90, 66, ARAKKU, VAT],
    [100, 118, LEAF, DEEP],
    [110, 74, COTTON, VAT],
    [120, 128, ARAKKU, DEEP],
    [130, 102, LEAF, VAT],
    [139, 122, COTTON, VAT],
  ];
  for (const [fromX, toX, fg, bg] of cables) {
    const midX = (fromX + toX) * 0.5 + (fromX < 80 ? 7 : -7);
    drawStrand(grid, fromX, 27, midX, 46, toX, 56, fg, bg, 1.3);
  }

  // Central governance reed / policy comb bar filtering cables into ordered channels.
  fillWeave(grid, 16, 55, 143, 64, DEEP, VAT, warpSatin);
  fillWeave(grid, 16, 55, 143, 56, ZARI, COTTON, plain);
  fillWeave(grid, 16, 63, 143, 64, ZARI, ARAKKU, plain);
  for (let w = 19; w <= 140; w += 3) {
    fillWeave(grid, w, 57, w, 62, w % 9 === 1 ? ZARI : COTTON, VAT, plain);
  }

  // Ordered vertical tenant bus channels emerging below the reed into three racks.
  const rackRanges: readonly [number, number, number][] = [
    [17, 51, 84],
    [59, 100, 76],
    [108, 142, 84],
  ];
  for (const [rx0, rx1, topY] of rackRanges) {
    for (let w = rx0 + 4; w <= rx1 - 4; w += 4) {
      const hue = w % 12 === 0 ? ARAKKU : w % 8 === 0 ? LEAF : COTTON;
      fillWeave(grid, w, 65, w + 1, topY, hue, VAT, twill);
    }
  }

  // Three woven server / Jacquard rack monoliths.
  rackRanges.forEach(([x0, x1, topY], idx) => {
    const bottomY = idx === 1 ? 172 : 167;
    // Drop shadow on floor.
    fillWeave(grid, x0 + 2, bottomY + 1, x1 + 3, bottomY + 4, DEEP, DEEP, plain);
    // Cabinet frame.
    fillWeave(grid, x0, topY, x1, bottomY, VAT, DEEP, twill);
    fillWeave(grid, x0, topY, x0 + 2, bottomY, COTTON, VAT, twill);
    fillWeave(grid, x1 - 2, topY, x1, bottomY, ARAKKU, DEEP, revTwill);
    fillWeave(grid, x0, topY, x1, topY + 2, COTTON, VAT, warpSatin);
    // Inner bay recess.
    fillWeave(grid, x0 + 4, topY + 4, x1 - 4, bottomY - 4, DEEP, VAT, weftSatin);

    // Server / loom punch blades inside each rack.
    for (let py = topY + 7, slot = 0; py <= bottomY - 12; py += 11, slot++) {
      const active = idx === 1 && slot === 2;
      fillWeave(
        grid,
        x0 + 6,
        py,
        x1 - 6,
        py + 7,
        active ? ZARI : VAT,
        active ? ARAKKU : DEEP,
        active ? basket : herring,
      );
      fillWeave(grid, x0 + 6, py, x1 - 6, py, active ? COTTON : LEAF, VAT, plain);
      // Status indicator knots on left of blade.
      const ledA = active ? COTTON : slot % 2 === 0 ? LEAF : ARAKKU;
      const ledB = active ? ZARI : COTTON;
      fillWeave(grid, x0 + 8, py + 2, x0 + 9, py + 4, ledA, ledA, plain);
      fillWeave(grid, x0 + 12, py + 2, x0 + 13, py + 4, ledB, VAT, plain);
      // Punched pattern teeth on right of blade.
      for (let bx = x0 + 17; bx <= x1 - 8; bx += 3) {
        if ((bx + slot) % 2 === 0) {
          fillWeave(grid, bx, py + 2, bx + 1, py + 5, active ? DEEP : COTTON, VAT, plain);
        }
      }
    }
  });

  // Lower inter-rack patch loops.
  drawStrand(grid, 46, 160, 55, 178, 65, 162, ARAKKU, COTTON, 1.35);
  drawStrand(grid, 95, 162, 104, 178, 113, 160, LEAF, COTTON, 1.35);

  drawMillFrame(grid, false);
  return grid;
}

/** Tapestry II: Two engineers at one very long desk beneath a mill lamp, linked by punched cards. */
function composeLongDesk(): Uint8Array {
  const grid = new Uint8Array(TAPESTRY_WIDTH * TAPESTRY_HEIGHT);

  // Deep studio room background.
  fillWeave(grid, 0, 0, 159, 199, DEEP, VAT, weftSatin);

  // Overhead mill pendant lamp and woven chiaroscuro light cone.
  for (let p = 35; p <= 119; p++) {
    const spread = 12 + (p - 35) * 0.76;
    for (let w = 13; w <= 146; w++) {
      const dist = Math.abs(w - 80);
      if (dist < spread * 0.42) {
        grid[p * TAPESTRY_WIDTH + w] = twill(w, p) ? VAT : mod(w + p, 6) === 0 ? COTTON : VAT;
      } else if (dist < spread) {
        grid[p * TAPESTRY_WIDTH + w] = revTwill(w, p) ? VAT : DEEP;
      }
    }
  }
  // Lamp cord, shade, and warm zari filament bulb.
  fillWeave(grid, 79, 11, 80, 24, COTTON, VAT, plain);
  for (let dy = 0; dy < 10; dy++) {
    const half = 4 + Math.floor(dy * 1.15);
    fillWeave(grid, 80 - half, 24 + dy, 80 + half, 24 + dy, COTTON, VAT, warpSatin);
  }
  fillWeave(grid, 65, 33, 95, 34, ARAKKU, ZARI, plain);
  fillWeave(grid, 76, 35, 84, 37, ZARI, COTTON, plain);

  // Framed weave-draft schematics on the studio wall.
  for (const fx of [20, 120]) {
    fillWeave(grid, fx, 44, fx + 19, 68, VAT, DEEP, plain);
    fillWeave(grid, fx, 44, fx + 19, 45, COTTON, VAT, plain);
    fillWeave(grid, fx, 67, fx + 19, 68, COTTON, VAT, plain);
    fillWeave(grid, fx, 44, fx + 1, 68, COTTON, VAT, plain);
    fillWeave(grid, fx + 18, 44, fx + 19, 68, COTTON, VAT, plain);
    fillWeave(grid, fx + 4, 49, fx + 15, 63, LEAF, DEEP, diamond);
  }

  // Striped studio kilim rug along the floor.
  fillWeave(grid, 14, 166, 145, 185, LEAF, DEEP, herring);
  for (let ry = 169; ry <= 182; ry += 4) {
    fillWeave(grid, 16, ry, 143, ry + 1, ry % 8 === 1 ? ARAKKU : COTTON, VAT, plain);
  }

  // Engineer 1 (left: architecture & code).
  // Stool & legs below desk.
  fillWeave(grid, 27, 146, 41, 149, COTTON, VAT, twill);
  fillWeave(grid, 30, 150, 32, 174, VAT, COTTON, plain);
  fillWeave(grid, 36, 150, 38, 174, VAT, COTTON, plain);
  fillWeave(grid, 31, 126, 43, 154, VAT, COTTON, twill);
  // Head & structured herringbone jacket.
  fillWeave(grid, 31, 75, 41, 86, COTTON, ZARI, warpSatin);
  fillWeave(grid, 30, 74, 42, 78, DEEP, VAT, warpSatin);
  fillWeave(grid, 24, 89, 45, 117, ARAKKU, COTTON, herring);
  // Forearm reaching to keyboard.
  drawStrand(grid, 39, 102, 46, 113, 55, 115, COTTON, ARAKKU, 2.2);

  // Code monitor on left-center of the long desk.
  fillWeave(grid, 50, 91, 70, 111, COTTON, VAT, twill);
  fillWeave(grid, 52, 93, 68, 109, DEEP, DEEP, plain);
  // Woven code lines on screen.
  fillWeave(grid, 54, 96, 63, 97, ZARI, COTTON, plain);
  fillWeave(grid, 54, 100, 66, 101, LEAF, COTTON, plain);
  fillWeave(grid, 56, 104, 65, 105, COTTON, VAT, plain);
  fillWeave(grid, 54, 107, 61, 108, ARAKKU, COTTON, plain);
  // Monitor stand.
  fillWeave(grid, 59, 112, 61, 117, COTTON, VAT, plain);
  fillWeave(grid, 55, 116, 65, 117, COTTON, VAT, plain);

  // Continuous ribbon of punched Jacquard cards connecting code to cost/bolts across the desk.
  for (let c = 0; c < 4; c++) {
    const cx = 72 + c * 9;
    const cy = 107 + (c % 2 === 0 ? 0 : -3);
    fillWeave(grid, cx, cy, cx + 7, cy + 9, COTTON, COTTON, warpSatin);
    for (let hx = cx + 1; hx <= cx + 5; hx += 2) {
      for (let hy = cy + 2; hy <= cy + 7; hy += 2) {
        if ((hx + hy + c) % 3 !== 0) setPick(grid, hx, hy, DEEP);
      }
    }
    if (c < 3) fillWeave(grid, cx + 7, cy + 4, cx + 9, cy + 5, ARAKKU, ZARI, plain);
  }

  // Engineer 2 (right-center: code review & product/cost decisions).
  fillWeave(grid, 107, 146, 121, 149, COTTON, VAT, twill);
  fillWeave(grid, 110, 150, 112, 174, VAT, COTTON, plain);
  fillWeave(grid, 116, 150, 118, 174, VAT, COTTON, plain);
  fillWeave(grid, 104, 126, 116, 154, VAT, COTTON, revTwill);
  fillWeave(grid, 106, 76, 116, 87, COTTON, ZARI, warpSatin);
  fillWeave(grid, 105, 75, 117, 79, DEEP, VAT, warpSatin);
  fillWeave(grid, 102, 90, 123, 117, LEAF, COTTON, twill);
  // Arm pointing toward the punched-card ribbon.
  drawStrand(grid, 106, 102, 98, 111, 91, 113, COTTON, LEAF, 2.2);

  // Stacked specification cloth bolts & brass ledger scale at the right end of the desk.
  fillWeave(grid, 126, 109, 142, 117, ARAKKU, COTTON, twill);
  fillWeave(grid, 127, 101, 141, 108, LEAF, COTTON, revTwill);
  fillWeave(grid, 129, 94, 140, 100, ZARI, ARAKKU, basket);

  // THE VERY LONG DESK spanning edge-to-edge (w = 15 .. 144).
  fillWeave(grid, 15, 118, 144, 120, COTTON, ZARI, warpSatin);
  fillWeave(grid, 15, 121, 144, 125, ARAKKU, DEEP, twill);
  // Trestle legs supporting the long span.
  for (const lx of [19, 78, 137]) {
    fillWeave(grid, lx, 126, lx + 3, 174, ARAKKU, DEEP, twill);
    fillWeave(grid, lx, 126, lx, 174, COTTON, VAT, plain);
  }
  fillWeave(grid, 22, 158, 137, 160, VAT, COTTON, twill);

  drawMillFrame(grid, true);
  return grid;
}

export function composeTapestry(id: TapestryId): Uint8Array {
  return id === 'machine-room' ? composeMachineRoom() : composeLongDesk();
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** Encodes a palette-indexed grid into a compact 8-bit PNG buffer. */
export function encodeIndexedPng(
  width: number,
  height: number,
  palette: readonly [number, number, number][],
  indices: Uint8Array,
): Uint8Array {
  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width);
  ihdrView.setUint32(4, height);
  ihdr[8] = 8; // 8-bit palette indices
  ihdr[9] = 3; // color type 3: indexed-color

  const plte = new Uint8Array(palette.length * 3);
  palette.forEach(([r, g, b], i) => {
    plte[i * 3] = r;
    plte[i * 3 + 1] = g;
    plte[i * 3 + 2] = b;
  });

  const raw = new Uint8Array(height * (width + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (width + 1)] = 0; // filter type 0 (None)
    raw.set(indices.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);
  }
  const idat = new Uint8Array(deflateSync(raw, { level: 9 }));

  const chunks = [
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('PLTE', plte),
    pngChunk('IDAT', idat),
    pngChunk('IEND', new Uint8Array(0)),
  ];
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const png = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    png.set(c, offset);
    offset += c.length;
  }
  return png;
}

export function renderTapestryPng(id: TapestryId): Uint8Array {
  return encodeIndexedPng(TAPESTRY_WIDTH, TAPESTRY_HEIGHT, PALETTE, composeTapestry(id));
}
