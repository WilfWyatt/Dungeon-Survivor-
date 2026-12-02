// Generates the room set: floor tiles, the three top walls, the bottom wall and
// the corridor seen through the doorway.
//
// Same kit as tools/make-player-sheet.mjs — a Canvas of px/rect/ellipse plus a
// hand-rolled PNG encoder — so the room is drawn from the same bones as the
// knight: a 1px ink outline on every shape, lit top-left, shaded bottom-right,
// and a tight palette. The steel ramp below is the knight's own helm/torso ramp,
// so the floor and the character are cut from one set of stones.
//
// Geometry is deliberately unchanged: render.js tiles the floor with 32px cells
// out of a 4x3 sheet, draws each top wall into 360x138, and clips the corridor
// into the 44x94 arch. Change those numbers here and the room tears.
//
//   node tools/make-room-art.mjs [--preview dir]

import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const CELL = 32;
const FLOOR_COLS = 4;
const FLOOR_ROWS = 3;
const WALL = { w: 360, h: 138 };
const BOTTOM = { w: 360, h: 50 };
const CORRIDOR = { w: 58, h: 124 };

// The arch is the one thing the room and render.js have to agree on.
const ARCH = { cx: 180, half: 22, top: 44, spring: 66, floor: 138 };
const ARCH_RING = 11;

// --- palette ---------------------------------------------------------------
// The knight's outline colour: every silhouette on the board already uses it.
const INK = [22, 18, 28, 255];

// helmHi / helm / helmLo / body / bodyLo, straight out of the player sheet.
const STEEL = {
  hi: [204, 216, 232, 255],
  lit: [160, 174, 194, 255],
  mid: [110, 124, 148, 255],
  dim: [74, 84, 106, 255],
  deep: [46, 52, 72, 255],
  pit: [28, 30, 44, 255],
  void: [16, 14, 24, 255],
};

// Two more dressed-stone ramps, one pale and one shaded, so a wall can vary
// block to block without leaving the palette. stone() takes one of these whole
// objects, never a single colour.
const STEEL_PALE = {
  hi: [232, 240, 250, 255],
  lit: [204, 216, 232, 255],
  mid: [160, 174, 194, 255],
  dim: [110, 124, 148, 255],
  deep: [74, 84, 106, 255],
};

const STEEL_SHADE = {
  hi: [140, 152, 174, 255],
  lit: [110, 124, 148, 255],
  mid: [74, 84, 106, 255],
  dim: [58, 66, 86, 255],
  deep: [46, 52, 72, 255],
};

// A step darker than the walls, so the knight reads on top of the floor and
// the wall still reads as a wall. Not far enough down to lose the pattern: the
// floor is two thirds of the screen and it has to look like a place to walk.
const FLOOR = {
  hi: [116, 128, 152, 255],
  lit: [92, 104, 128, 255],
  mid: [68, 78, 98, 255],
  dim: [52, 60, 76, 255],
  deep: [38, 44, 58, 255],
};

// Mortar is not ink: a pure black grid at 16px spacing turns the floor into a
// chequerboard. This is dark enough to read as a joint and light enough to
// disappear at arm's length.
const MORTAR = [30, 34, 48, 255];

// The knight's tabard and cape, and the gold rim on its shield.
const RED = {
  hi: [182, 72, 64, 255],
  mid: [154, 56, 52, 255],
  lo: [104, 34, 32, 255],
  deep: [70, 22, 20, 255],
};

const GOLD = {
  hi: [246, 210, 128, 255],
  mid: [226, 178, 86, 255],
  lo: [150, 108, 44, 255],
};

// A worn slab, one step darker across its whole ramp, so the floor has patchy
// stones without breaking the palette.
const FLOOR_WORN = {
  hi: [98, 110, 132, 255],
  lit: [76, 86, 106, 255],
  mid: [54, 62, 80, 255],
  dim: [42, 48, 62, 255],
  deep: [30, 34, 46, 255],
};

const MOSS = [58, 82, 74, 255];

// --- canvas ----------------------------------------------------------------
class Canvas {
  constructor(w, h = w) {
    this.w = w;
    this.h = h;
    this.d = new Uint8Array(w * h * 4);
  }

  get(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return [0, 0, 0, 0];
    const i = (y * this.w + x) * 4;
    return [this.d[i], this.d[i + 1], this.d[i + 2], this.d[i + 3]];
  }

  px(x, y, c) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    this.d[i] = c[0];
    this.d[i + 1] = c[1];
    this.d[i + 2] = c[2];
    this.d[i + 3] = c.length > 3 ? c[3] : 255;
  }

  rect(x, y, w, h, c) {
    for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) this.px(x + i, y + j, c);
  }

  // cx/cy are continuous: pass 180 for the boundary between columns 179 and 180.
  ellipse(cx, cy, rx, ry, c) {
    for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry); y += 1) {
      for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx); x += 1) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.px(x, y, c);
      }
    }
  }
}

// Small, deterministic PRNG: the sheets are art, so they have to be reproducible.
function rng(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

function mix(a, b, t) {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
    255,
  ];
}

// The knight's helm has its corners cut rather than squared off; every stone in
// the room gets the same treatment.
function chamfer(g, x, y, w, h) {
  g.px(x, y, INK);
  g.px(x + w - 1, y, INK);
  g.px(x, y + h - 1, INK);
  g.px(x + w - 1, y + h - 1, INK);
}

// One dressed stone: ink joint, lit top/left, shaded bottom/right, cut corners.
function stone(g, x, y, w, h, tone) {
  g.rect(x, y, w, h, INK);
  const ix = x + 1;
  const iy = y + 1;
  const iw = w - 2;
  const ih = h - 2;
  if (iw < 2 || ih < 2) return;

  g.rect(ix, iy, iw, ih, tone.mid);
  g.rect(ix, iy, iw, 1, tone.lit);
  g.rect(ix, iy, 1, ih, tone.lit);
  // A catch light under the top face and a soft shadow above the base. Without
  // them a dressed stone is just a flat rectangle.
  if (iw > 3 && ih > 5) g.rect(ix + 1, iy + 1, iw - 3, 1, tone.hi);
  if (iw > 3 && ih > 6) g.rect(ix + 1, iy + ih - 3, iw - 3, 1, tone.dim);
  g.rect(ix, iy + ih - 2, iw, 1, tone.deep);
  g.rect(ix + iw - 1, iy, 1, ih, tone.deep);
  chamfer(g, ix, iy, iw, ih);
}

function toneFor(rand) {
  const roll = rand();
  if (roll < 0.09) return STEEL_PALE;
  if (roll < 0.36) return STEEL;
  return STEEL_SHADE;
}

// --- floor -----------------------------------------------------------------
// The floor looks like the knight, not like a chequerboard. Stones inside a cell may be inset,
// ragged flagstones with ink mortar; the outer edges stay straight so the
// next cell's mortar lines up into one line.
function flag(g, x, y, w, h, tone, rand) {
  if (w < 4 || h < 4) return;
  g.rect(x, y, w, h, tone.mid);
  g.rect(x, y, w, 1, tone.lit);
  g.rect(x, y, 1, h, tone.lit);
  g.rect(x, y + h - 1, w, 1, tone.deep);
  g.rect(x + w - 1, y, 1, h, tone.deep);
  if (rand() < 0.28) g.px(x + 1, y + 1, tone.hi);

  // A chipped corner, cut out to the mortar so the slab reads as worn stone.
  if (rand() < 0.45) {
    const corner = Math.floor(rand() * 4);
    const size = 2 + Math.floor(rand() * 2);
    for (let j = 0; j < size; j += 1) {
      for (let i = 0; i < size - j; i += 1) {
        const px = corner === 0 || corner === 2 ? x + i : x + w - 1 - i;
        const py = corner < 2 ? y + j : y + h - 1 - j;
        g.px(px, py, j === 0 && i === size - j - 1 ? tone.deep : MORTAR);
      }
    }
  }

  // A hairline crack, jogging once so it does not read as a straight line.
  if (rand() < 0.32) {
    let cx = x + 3 + Math.floor(rand() * Math.max(1, w - 6));
    let cy = y + 3;
    const length = 3 + Math.floor(rand() * 4);
    for (let step = 0; step < length; step += 1) {
      g.px(cx, cy + step, MORTAR);
      if (step === Math.floor(length / 2) && rand() < 0.7) cx += rand() < 0.5 ? -1 : 1;
    }
  }
}

// Two rows and two columns of flagstone, with the interior joints wobbling.
function floorCell(g, ox, oy, seed) {
  const rand = rng(seed);
  g.rect(ox, oy, CELL, CELL, MORTAR);

  // Now and then the floor was laid with one big slab instead of four.
  if (rand() < 0.14) {
    flag(g, ox + 1, oy + 1, CELL - 1, CELL - 1, rand() < 0.5 ? FLOOR_WORN : FLOOR, rand);
    return;
  }

  const cutX = 12 + Math.floor(rand() * 8);
  const cutY = 12 + Math.floor(rand() * 8);
  const left = cutX - 1;
  const right = CELL - cutX - 1;
  const top = cutY - 1;
  const bottom = CELL - cutY - 1;

  const tone = () => (rand() < 0.4 ? FLOOR_WORN : FLOOR);
  flag(g, ox + 1, oy + 1, left, top, tone(), rand);
  flag(g, ox + cutX + 1, oy + 1, right, top, tone(), rand);
  flag(g, ox + 1, oy + cutY + 1, left, bottom, tone(), rand);
  flag(g, ox + cutX + 1, oy + cutY + 1, right, bottom, tone(), rand);

  // Moss creeps out of the mortar joints; it is what stops the floor reading
  // as a flat grid.
  for (let n = 0; n < 3; n += 1) {
    if (rand() > 0.5) continue;
    const mx = ox + 2 + Math.floor(rand() * (CELL - 4));
    const my = oy + 2 + Math.floor(rand() * (CELL - 4));
    g.px(mx, my, MOSS);
    if (rand() < 0.5) g.px(mx + 1, my, MOSS);
    if (rand() < 0.4) g.px(mx, my + 1, MOSS);
  }
}

function floorSheet() {
  const g = new Canvas(CELL * FLOOR_COLS, CELL * FLOOR_ROWS);
  for (let row = 0; row < FLOOR_ROWS; row += 1) {
    for (let col = 0; col < FLOOR_COLS; col += 1) {
      floorCell(g, col * CELL, row * CELL, (row * FLOOR_COLS + col + 1) * 2654435761);
    }
  }
  return g;
}

// --- top wall --------------------------------------------------------------
function isOpening(x, y, grow = 0) {
  const half = ARCH.half + grow;
  if (x < ARCH.cx - half || x >= ARCH.cx + half) return false;
  if (y >= ARCH.spring) return y < ARCH.floor + 1;
  const dx = x + 0.5 - ARCH.cx;
  const dy = y + 0.5 - ARCH.spring;
  const r = ARCH.half + grow;
  return dx * dx + dy * dy <= r * r;
}

function course(g, y, h, seed, offset, rand0) {
  const rand = rng(seed);
  const stones = [];
  let x = -offset;
  while (x < WALL.w) {
    const w = 34 + Math.floor(rand() * 26);
    stones.push([x, y, w, h]);
    x += w;
  }
  for (const [sx, sy, sw, sh] of stones) stone(g, sx, sy, sw, sh, toneFor(rand));

  // A block here and there has fallen out, leaving a dark socket.
  if (rand0 < 0.5) {
    const gap = stones[Math.floor(rand() * stones.length)];
    g.rect(gap[0] + 3, gap[1] + 3, gap[2] - 6, gap[3] - 6, STEEL.void);
    g.rect(gap[0] + 4, gap[1] + 4, gap[2] - 8, gap[3] - 8, STEEL.pit);
  }
}

// The arch: wedge stones around the opening, cut proud of the courses so it
// reads as a proper arch rather than a hole in a wall.
function archRing(g) {
  const outer = ARCH_RING;
  const segments = 9;

  const inRing = (x, y) => !isOpening(x, y) && isOpening(x, y, outer);

  const segmentOf = (x, y) => {
    if (y >= ARCH.spring) return x < ARCH.cx ? 0 : segments - 1;
    const angle = Math.atan2(y + 0.5 - ARCH.spring, x + 0.5 - ARCH.cx);
    const index = Math.floor(((angle + Math.PI) / Math.PI) * segments);
    return Math.min(segments - 1, Math.max(0, index));
  };

  // Light from the top left, like every other shape on the board: the left
  // flank takes the light, the right flank falls into shade, the keystone is
  // the palest stone in the room.
  const toneOf = (index) => {
    if (index === 4) return STEEL_PALE;
    if (index < 4) return index < 2 ? STEEL_PALE : STEEL;
    return index > 6 ? STEEL_SHADE : STEEL;
  };

  const x0 = ARCH.cx - ARCH.half - outer - 1;
  const x1 = ARCH.cx + ARCH.half + outer + 1;
  const y0 = ARCH.top - outer - 1;

  for (let y = y0; y <= ARCH.floor; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (!inRing(x, y)) continue;
      g.px(x, y, toneOf(segmentOf(x, y)).mid);
    }
  }

  for (let y = y0; y <= ARCH.floor; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (!inRing(x, y)) continue;

      const index = segmentOf(x, y);
      const tone = toneOf(index);
      const joins = (dx, dy) => inRing(x + dx, y + dy) && segmentOf(x + dx, y + dy) !== index;
      const touchesOpening = isOpening(x - 1, y) || isOpening(x + 1, y) || isOpening(x, y - 1) || isOpening(x, y + 1);

      // The passage swallows the light: a hard ink line around the opening.
      if (touchesOpening) {
        g.px(x, y, INK);
        continue;
      }
      // One joint per wedge, drawn on one side only so it stays a single pixel.
      if (joins(1, 0) || joins(0, 1)) {
        g.px(x, y, INK);
        continue;
      }

      const litEdge = !inRing(x - 1, y) || !inRing(x, y - 1);
      const deepEdge = !inRing(x + 1, y) || !inRing(x, y + 1);
      if (litEdge) g.px(x, y, tone.lit);
      else if (deepEdge) g.px(x, y, tone.deep);
    }
  }

  // Recess: render.js paints the corridor over this, so it only has to hold the
  // shape and a shadow deep enough to read behind the door.
  for (let y = ARCH.top; y <= ARCH.floor; y += 1) {
    for (let x = ARCH.cx - ARCH.half; x < ARCH.cx + ARCH.half; x += 1) {
      if (!isOpening(x, y)) continue;
      const depth = Math.min(1, (y - ARCH.top) / 60);
      g.px(x, y, mix(STEEL.void, STEEL.pit, depth * 0.7));
    }
  }
}

function drawTopWall(variant) {
  const g = new Canvas(WALL.w, WALL.h);
  g.rect(0, 0, WALL.w, WALL.h, STEEL.void);

  // Ceiling void: a band above the first course, so the wall has somewhere to
  // end instead of butting into the HUD.
  g.rect(0, 0, WALL.w, 14, STEEL.void);

  const rows = [
    [14, 30, 11, 0.5],
    [44, 32, 27, 0.9],
    [76, 32, 43, 0.2],
    [108, 30, 59, 0.7],
  ];
  for (const [y, h, offset, gapChance] of rows) {
    course(g, y, h, variant * 7919 + y, offset, gapChance);
  }

  // Skirting: a tighter, darker course where the wall meets the floor.
  g.rect(0, WALL.h - 4, WALL.w, 4, STEEL.pit);
  g.rect(0, WALL.h - 5, WALL.w, 1, STEEL.deep);

  archRing(g);

  if (variant === 1) {
    // Sconce brackets: two iron cradles, no flame. The light in this room is
    // the player's problem, not the wall's.
    for (const cx of [96, 264]) {
      g.rect(cx - 7, 74, 14, 2, INK);
      g.rect(cx - 6, 75, 12, 1, STEEL.dim);
      g.rect(cx - 6, 76, 2, 8, INK);
      g.rect(cx + 4, 76, 2, 8, INK);
      g.rect(cx - 4, 84, 8, 2, STEEL.dim);
      g.rect(cx - 4, 84, 8, 1, STEEL.lit);
    }
  }

  if (variant === 2) {
    // Banners on iron rods, the same crimson as the knight's tabard. They hang
    // from 48 rather than the top of the wall: the HUD covers the first 40px,
    // and a banner whose rod you never see just reads as a red rectangle.
    for (const cx of [88, 272]) banner(g, cx, 48, 30, 52);
  }

  if (variant === 3) {
    // Old chains slung across the wall, one end on an iron ring. Everything sits
    // below y=40 so it clears the HUD and reads in play.
    chain(g, 58, 52, 244, 44, 20);
    chain(g, 244, 44, 298, 96, 10);
    ironRing(g, 298, 106, 12);
  }

  return g;
}

function banner(g, cx, topY, w, h) {
  const x = cx - Math.floor(w / 2);

  // Rod, with gold finials.
  g.rect(x - 5, topY - 4, w + 10, 3, INK);
  g.rect(x - 4, topY - 3, w + 8, 1, STEEL.lit);
  g.rect(x - 5, topY - 4, 3, 3, GOLD.mid);
  g.rect(x + w + 2, topY - 4, 3, 3, GOLD.mid);

  // Cloth: a lit fold on the left, a shaded fold on the right, and a notch in
  // the hem so it does not read as a flat rectangle.
  g.rect(x, topY, w, h, INK);
  g.rect(x + 1, topY, w - 2, h - 1, RED.mid);
  g.rect(x + 1, topY, 1, h - 1, RED.hi);
  g.rect(x + w - 2, topY, 1, h - 1, RED.lo);
  g.rect(x + Math.max(2, Math.floor(w / 3)), topY + 1, 1, h - 2, RED.lo);
  for (let i = 0; i < w; i += 1) {
    const notch = Math.round(Math.abs(i - (w - 1) / 2) * 0.35);
    g.rect(x + i, topY + h - 1 - notch, 1, 2 + notch, INK);
  }

  // Gold cross, sized to the cloth rather than a fixed 19px arm.
  const armW = Math.max(5, Math.round(w * 0.62));
  const armY = topY + Math.round(h * 0.3);
  const cx0 = Math.floor(cx);
  g.rect(cx0 - 2, armY - 10, 4, h - Math.round(h * 0.3) - 8, INK);
  g.rect(cx0 - 1, armY - 9, 2, h - Math.round(h * 0.3) - 10, GOLD.mid);
  g.rect(cx0 - armW, armY - 1, armW * 2 + 1, 5, INK);
  g.rect(cx0 - armW + 1, armY, armW * 2 - 1, 3, GOLD.mid);
  g.px(cx0 - 1, armY - 9, GOLD.hi);
}

// A chain of links along a sagging curve: each link is a ring, alternating
// along the travel direction and across it.
function chain(g, x0, y0, x1, y1, sag) {
  const steps = Math.round(Math.hypot(x1 - x0, y1 - y0) / 5);
  for (let i = 0; i <= steps; i += 1) {
    const t = steps === 0 ? 0 : i / steps;
    const x = Math.round(x0 + (x1 - x0) * t);
    const y = Math.round(y0 + (y1 - y0) * t + Math.sin(Math.PI * t) * sag);
    const along = i % 2 === 0;
    const rx = along ? 3.2 : 2.2;
    const ry = along ? 2.2 : 3.2;
    g.ellipse(x + 0.5, y + 0.5, rx + 1, ry + 1, INK);
    g.ellipse(x + 0.5, y + 0.5, rx, ry, STEEL.dim);
    g.ellipse(x + 0.5, y + 0.5, rx - 1, ry - 1, STEEL.void);
    g.px(x, y - 1, STEEL.lit);
  }
}

function ironRing(g, cx, cy, r) {
  g.ellipse(cx, cy, r + 1.5, r + 1.5, INK);
  g.ellipse(cx, cy, r, r, STEEL.dim);
  g.ellipse(cx, cy, r - 3, r - 3, STEEL.void);
  g.ellipse(cx - 1, cy - r + 1, 2, 2, STEEL.lit);
  g.ellipse(cx, cy - r - 2, 2.5, 2.5, INK);
  g.rect(cx - 1, cy - r - 8, 2, 6, STEEL.dim);
}

// --- bottom wall -----------------------------------------------------------
function drawBottomWall() {
  const g = new Canvas(BOTTOM.w, BOTTOM.h);
  g.rect(0, 0, BOTTOM.w, BOTTOM.h, INK);

  // A parapet the camera looks over: pale piers, a run of darker blocks
  // between them, and one lit coping across the whole top.
  const caps = [2, 154, 306];
  const beds = [[52, 154], [204, 306], [356, 360]];

  for (const x of caps) {
    stone(g, x, 4, 48, 46, STEEL_PALE);
    g.rect(x + 2, 8, 44, 1, STEEL.lit);
    g.rect(x + 2, 9, 44, 1, STEEL.deep);
    g.rect(x + 3, 42, 42, 1, STEEL.deep);
  }

  for (const [start, end] of beds) {
    const rand = rng(start * 31 + 11);
    let x = start;
    while (x < end) {
      const w = Math.min(end - x, 18 + Math.floor(rand() * 14));
      stone(g, x, 12, w, 38, toneFor(rand));
      x += w;
    }
  }

  g.rect(0, 0, BOTTOM.w, 4, STEEL.dim);
  g.rect(0, 0, BOTTOM.w, 1, STEEL.lit);
  g.rect(0, 1, BOTTOM.w, 1, STEEL.mid);
  g.rect(0, 4, BOTTOM.w, 1, INK);
  g.rect(0, BOTTOM.h - 5, BOTTOM.w, 5, STEEL.void);
  return g;
}

// --- corridor --------------------------------------------------------------
// Drawn at the arch's own opening size, so render.js can use the whole image.
function drawCorridor() {
  const g = new Canvas(CORRIDOR.w, CORRIDOR.h);
  const W = CORRIDOR.w;
  const H = CORRIDOR.h;
  g.rect(0, 0, W, H, STEEL.void);

  // Side walls, widening towards the camera so the passage has depth.
  for (let y = 0; y < H; y += 1) {
    const jamb = Math.round(4 + (y / H) * 6);
    g.rect(0, y, jamb, 1, STEEL_SHADE.mid);
    g.rect(W - jamb, y, jamb, 1, STEEL_SHADE.dim);
  }
  for (let y = 8; y < H - 14; y += 16) {
    const jamb = Math.round(4 + (y / H) * 6);
    g.rect(0, y, jamb, 1, INK);
    g.rect(W - jamb, y, jamb, 1, INK);
  }
  for (let y = 0; y < H; y += 1) {
    const jamb = Math.round(4 + (y / H) * 6);
    g.px(jamb, y, INK);
    g.px(W - jamb - 1, y, INK);
  }

  // Back wall of the passage: two dark courses with the banner hung on them.
  const wallTop = 22;
  const wallBottom = 86;
  const edge = 9;
  for (let y = wallTop; y < wallBottom; y += 16) {
    let x = edge - 8;
    while (x < W - edge) {
      const w = Math.min(16 + ((x * 5 + y * 3) % 12), W - edge - x);
      stone(g, x, y, w, 16, ((x * 7 + y) % 5) < 2 ? STEEL_SHADE : STEEL);
      x += w;
    }
  }

  banner(g, W / 2, 28, 14, 36);

  // Floor: flagstones running to the vanishing point, lit from the room.
  const floorTop = wallBottom - 1;
  for (let y = floorTop; y < H; y += 1) {
    const t = (y - floorTop) / (H - floorTop);
    const inset = Math.round(9 - t * 2);
    for (let x = inset; x < W - inset; x += 1) {
      const joint = (x - inset) % 11 === 0 || (y - floorTop) % 10 === 0;
      g.px(x, y, joint ? INK : FLOOR.mid);
    }
    g.px(inset, y, INK);
    g.px(W - inset - 1, y, INK);
  }
  for (let x = 9; x < W - 9; x += 1) g.px(x, floorTop, FLOOR.lit);

  // Warm light from the room falling into the doorway, brightest at the sill.
  for (let y = floorTop; y < H; y += 1) {
    const t = (y - floorTop) / (H - floorTop);
    const strength = t * t * 0.55;
    if (strength <= 0.02) continue;
    const inset = Math.round(9 - t * 2);
    for (let x = inset; x < W - inset; x += 1) {
      const fromCentre = Math.abs(x - W / 2) / (W / 2);
      const k = strength * (1 - fromCentre * 0.75);
      if (k <= 0.03) continue;
      const c = g.get(x, y);
      if (c[3] && c[0] < 150) g.px(x, y, mix(c, GOLD.mid, k));
    }
  }

  // Threshold: a lit sill where the passage floor meets the room.
  for (let x = 0; x < W; x += 1) {
    g.px(x, H - 2, FLOOR.lit);
    g.px(x, H - 1, GOLD.lo);
  }

  return g;
}

// --- png -------------------------------------------------------------------
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, body) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(body.length);
  const td = Buffer.concat([Buffer.from(type, 'latin1'), body]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function encodePNG(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y += 1) {
    raw[y * (w * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// --- write -----------------------------------------------------------------
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

const outputs = [
  ['assets/floor/floor_tiles.png', floorSheet()],
  ['assets/walls/top/top-wall-clean-1.png', drawTopWall(1)],
  ['assets/walls/top/top-wall-clean-2.png', drawTopWall(2)],
  ['assets/walls/top/top-wall-clean-3.png', drawTopWall(3)],
  ['assets/walls/bottom/bottom-wall-clean.png', drawBottomWall()],
  ['assets/corridor/corridor-choice.png', drawCorridor()],
];

for (const [path, canvas] of outputs) {
  const out = resolve(root, path);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, encodePNG(canvas.w, canvas.h, canvas.d));
  console.log(`wrote ${path} (${canvas.w}x${canvas.h})`);
}

// Shape report: catches a wall that lost its arch or a floor cell that stopped
// tiling, which is invisible until it is in the game.
console.log('');
const wall = drawTopWall(1);
let openPixels = 0;
for (let y = ARCH.top; y <= ARCH.floor; y += 1) {
  for (let x = ARCH.cx - ARCH.half; x < ARCH.cx + ARCH.half; x += 1) {
    if (isOpening(x, y)) openPixels += 1;
  }
}
console.log(`arch: ${openPixels} open pixels inside ${ARCH.half * 2}x${ARCH.floor - ARCH.top}`);

const floor = floorSheet();
let inkEdges = 0;
for (let x = 0; x < CELL * FLOOR_COLS; x += 1) if (floor.get(x, 0)[0] === MORTAR[0]) inkEdges += 1;
console.log(`floor: ${inkEdges}/${CELL * FLOOR_COLS} top-edge pixels are mortar (tiles must line up)`);

// --- optional preview ------------------------------------------------------
const flagIndex = process.argv.indexOf('--preview');
if (flagIndex !== -1) {
  const dir = resolve(process.argv[flagIndex + 1]);
  mkdirSync(dir, { recursive: true });
  const scale = 3;
  for (const [path, canvas] of outputs) {
    const pw = canvas.w * scale;
    const ph = canvas.h * scale;
    const pv = new Uint8Array(pw * ph * 4);
    for (let y = 0; y < ph; y += 1) {
      for (let x = 0; x < pw; x += 1) {
        const sx = Math.floor(x / scale);
        const sy = Math.floor(y / scale);
        const si = (sy * canvas.w + sx) * 4;
        const di = (y * pw + x) * 4;
        const checker = (Math.floor(x / 16) + Math.floor(y / 16)) % 2 ? 44 : 62;
        const a = canvas.d[si + 3];
        pv[di] = a ? canvas.d[si] : checker;
        pv[di + 1] = a ? canvas.d[si + 1] : checker;
        pv[di + 2] = a ? canvas.d[si + 2] : checker;
        pv[di + 3] = 255;
      }
    }
    const name = path.split('/').pop().replace('.png', `-${scale}x.png`);
    writeFileSync(resolve(dir, name), encodePNG(pw, ph, pv));
    console.log(`preview ${name}`);
  }
}
