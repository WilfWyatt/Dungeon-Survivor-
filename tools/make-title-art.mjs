// Generates assets/splash/splash-screen.png: the start screen, drawn from the
// same kit as the room and the cast (ink outlines, lit top-left, the knight's
// ramps) so the first thing you see is unmistakably the same game.
//
// The composition is the game's own image: a lit archway seen through a wall,
// the knight standing before it with his back to us, torches either side.
// The wordmark is a 5x7 pixel font scaled up, so it is drawn art rather than a
// web font over art.
//
//   node tools/make-title-art.mjs [--preview path]

import { Canvas, INK, RED, GOLD, STEEL, LEATHER, BONE, mix, bevel, outline, savePNG, preview, ROOT } from './pixel-kit.mjs';
import { resolve, dirname } from 'node:path';
import { mkdirSync } from 'node:fs';

const W = 432;
const H = 768;

const FLOOR_TOP = 520;
// A narrower arch than the room's, so the knight standing on the sill fills it
// the way a person fills a doorway.
const ARCH = { cx: 216, half: 58, top: 246, spring: 372, floor: FLOOR_TOP };

// Two extra stone ramps for the splash only: the wall wants more range than the
// in-game 138px strip needs.
const STONE = {
  hi: [204, 216, 232, 255],
  lit: [160, 174, 194, 255],
  mid: [110, 124, 148, 255],
  dim: [74, 84, 106, 255],
  deep: [46, 52, 72, 255],
  pit: [28, 30, 44, 255],
};
const STONE_PALE = { mid: [160, 174, 194, 255], lit: [204, 216, 232, 255], deep: [110, 124, 148, 255] };
const STONE_DARK = { mid: [74, 84, 106, 255], lit: [110, 124, 148, 255], deep: [46, 52, 72, 255] };

function inArch(x, y, grow = 0) {
  const half = ARCH.half + grow;
  if (x < ARCH.cx - half || x >= ARCH.cx + half) return false;
  if (y >= ARCH.spring) return y < ARCH.floor;
  const dx = x + 0.5 - ARCH.cx;
  const dy = y + 0.5 - ARCH.spring;
  return dx * dx + dy * dy <= half * half;
}

// Additive light: read the pixel and pull it toward the light colour.
function glow(g, cx, cy, radius, colour, strength, x0 = 0, y0 = 0, x1 = g.w, y1 = g.h) {
  for (let y = Math.max(y0, Math.floor(cy - radius)); y < Math.min(y1, cy + radius); y += 1) {
    for (let x = Math.max(x0, Math.floor(cx - radius)); x < Math.min(x1, cx + radius); x += 1) {
      const d = Math.hypot(x - cx, y - cy) / radius;
      if (d >= 1) continue;
      const c = g.get(x, y);
      if (!c[3]) continue;
      g.px(x, y, mix(c, colour, (1 - d) * (1 - d) * strength));
    }
  }
}

// A dressed block: ink joint, lit top/left, shaded bottom/right.
function block(g, x, y, w, h, tone) {
  g.rect(x, y, w, h, INK);
  g.rect(x + 1, y + 1, w - 2, h - 2, tone.mid);
  g.rect(x + 1, y + 1, w - 2, 1, tone.lit);
  g.rect(x + 1, y + 1, 1, h - 2, tone.lit);
  g.rect(x + 1, y + h - 2, w - 2, 1, tone.deep);
  g.rect(x + w - 2, y + 1, 1, h - 2, tone.deep);
  // Cut corners, the knight's tell.
  g.px(x + 1, y + 1, tone.mid);
  g.px(x + w - 2, y + 1, tone.mid);
  g.px(x + 1, y + h - 2, tone.mid);
  g.px(x + w - 2, y + h - 2, tone.mid);
}

// --- wall ------------------------------------------------------------------
function wall(g) {
  g.rect(0, 0, W, FLOOR_TOP, STONE.pit);

  // Ceiling: a black band with a lit lip where the wall starts.
  g.rect(0, 0, W, 22, STEEL.void);
  g.rect(0, 22, W, 2, STONE.deep);

  // Courses. The stone sizes drift with a stable hash so the wall does not read
  // as wallpaper, and each course's joints are offset from the one above.
  let y = 24;
  let row = 0;
  while (y < FLOOR_TOP) {
    const h = row === 0 ? 46 : 52 + ((row * 7) % 11);
    let x = -((row * 37) % 70);
    let col = 0;
    while (x < W) {
      const w = 56 + ((row * 53 + col * 31) % 44);
      const roll = (row * 17 + col * 29) % 10;
      const tone = roll === 0 ? STONE_PALE : roll < 4 ? STONE : STONE_DARK;
      block(g, x, y, w, h, tone);
      // A few fallen blocks leave dark sockets.
      if (roll === 6 && w > 70) {
        g.rect(x + 12, y + 12, w - 24, h - 24, STEEL.void);
        g.rect(x + 12, y + 12, w - 24, 2, STONE.pit);
      }
      x += w;
      col += 1;
    }
    y += h;
    row += 1;
  }

  // Damp streaks running down from the joints.
  for (const [sx, sy, len] of [[86, 150, 90], [352, 120, 130], [154, 300, 60], [300, 250, 80]]) {
    for (let i = 0; i < len; i += 1) {
      const c = g.get(sx + Math.round(Math.sin(i / 9) * 2), sy + i);
      if (!c[3]) continue;
      g.px(sx + Math.round(Math.sin(i / 9) * 2), sy + i, mix(c, STONE.pit, 0.18));
    }
  }
}

// The arch ring: wedge stones cut proud of the courses.
function archRing(g) {
  const ring = 18;
  const segments = 11;
  const inRing = (x, y) => !inArch(x, y) && inArch(x, y, ring);
  const segmentOf = (x, y) => {
    if (y >= ARCH.spring) return x < ARCH.cx ? 0 : segments - 1;
    const angle = Math.atan2(y + 0.5 - ARCH.spring, x + 0.5 - ARCH.cx);
    return Math.min(segments - 1, Math.max(0, Math.floor(((angle + Math.PI) / Math.PI) * segments)));
  };
  const toneOf = (i) => {
    if (i === 5) return STONE_PALE;
    if (i < 5) return i < 2 ? STONE_PALE : STONE;
    return i > 7 ? STONE_DARK : STONE;
  };

  const x0 = ARCH.cx - ARCH.half - ring - 2;
  const x1 = ARCH.cx + ARCH.half + ring + 2;
  const y0 = ARCH.top - ring - 2;

  for (let y = y0; y <= ARCH.floor; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (!inRing(x, y)) continue;
      g.px(x, y, toneOf(segmentOf(x, y)).mid);
    }
  }
  for (let y = y0; y <= ARCH.floor; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (!inRing(x, y)) continue;
      const i = segmentOf(x, y);
      const tone = toneOf(i);
      const joins = (dx, dy) => inRing(x + dx, y + dy) && segmentOf(x + dx, y + dy) !== i;
      const touchesOpening = inArch(x - 1, y) || inArch(x + 1, y) || inArch(x, y - 1) || inArch(x, y + 1);
      if (touchesOpening || joins(1, 0) || joins(0, 1)) {
        g.px(x, y, INK);
        continue;
      }
      if (!inRing(x - 1, y) || !inRing(x, y - 1)) g.px(x, y, tone.lit);
      else if (!inRing(x + 1, y) || !inRing(x, y + 1)) g.px(x, y, tone.deep);
    }
  }
}

// --- passage ---------------------------------------------------------------
// What is through the arch: a corridor with a hot doorway at the end. Depth is
// faked with one elliptical falloff from the far opening, which is enough at
// this size and much steadier than drawing the passage in perspective.
const FAR = { half: 26, top: 388, spring: 416, floor: 490 };

function inFar(x, y) {
  if (x < ARCH.cx - FAR.half || x >= ARCH.cx + FAR.half) return false;
  if (y >= FAR.spring) return y < FAR.floor;
  const dx = x + 0.5 - ARCH.cx;
  const dy = y + 0.5 - FAR.spring;
  return dx * dx + dy * dy <= FAR.half * FAR.half;
}

function passage(g) {
  const left = ARCH.cx - ARCH.half;
  const right = ARCH.cx + ARCH.half;

  for (let y = ARCH.top; y < ARCH.floor; y += 1) {
    for (let x = left; x < right; x += 1) {
      if (!inArch(x, y)) continue;

      // 0 at the far doorway, 1 at the near arch: stone, then shadow.
      const dx = (x + 0.5 - ARCH.cx) / (ARCH.half * 1.02);
      const dy = (y + 0.5 - FAR.spring) / 168;
      const k = Math.min(1, Math.hypot(dx, dy));
      let c = mix(GOLD.mid, STONE.pit, Math.pow(k, 0.62));

      // The corridor floor catches more light than the walls.
      if (y > FAR.floor) c = mix(c, GOLD.hi, 0.35 * (1 - k));

      // The far doorway itself: the light source, hottest at the sill.
      if (inFar(x, y)) {
        const t = (y - FAR.top) / (FAR.floor - FAR.top);
        c = mix(GOLD.mid, GOLD.hi, 0.3 + t * 0.35);
      }
      g.px(x, y, c);
    }
  }

  // Courses receding down the passage walls, and joints across its floor.
  for (const y of [398, 430, 466, 508, 552]) {
    for (let x = left; x < right; x += 1) {
      if (!inArch(x, y) || inFar(x, y)) continue;
      const c = g.get(x, y);
      g.px(x, y, mix(c, STONE.pit, 0.45));
    }
  }
  for (const x of [ARCH.cx - 44, ARCH.cx - 20, ARCH.cx + 20, ARCH.cx + 44]) {
    for (let y = FAR.floor; y < ARCH.floor; y += 1) {
      if (!inArch(x, y)) continue;
      const c = g.get(x, y);
      g.px(x, y, mix(c, STONE.pit, 0.4));
    }
  }

  // Threshold: a lit sill where the passage meets the room floor.
  for (let x = left; x < right; x += 1) {
    if (!inArch(x, ARCH.floor - 1)) continue;
    g.px(x, ARCH.floor - 1, GOLD.hi);
    g.px(x, ARCH.floor - 2, GOLD.mid);
    g.px(x, ARCH.floor - 3, mix(GOLD.mid, STONE.dim, 0.5));
  }
}

// --- floor -----------------------------------------------------------------
function floor(g) {
  g.rect(0, FLOOR_TOP, W, H - FLOOR_TOP, STONE.pit);

  const cell = 36;
  for (let cy = 0; cy < 7; cy += 1) {
    for (let cx = 0; cx < 12; cx += 1) {
      const x = cx * cell + (cy % 2 ? -18 : 0);
      const y = FLOOR_TOP + cy * cell;
      const roll = (cx * 13 + cy * 29) % 9;
      const tone = roll === 0 ? STONE_PALE : roll < 4 ? STONE : STONE_DARK;
      block(g, x, y, cell, cell, tone);
      // Worn chips and a hairline crack here and there.
      if (roll === 3) {
        g.px(x + 8, y + 12, STONE.deep);
        g.px(x + 9, y + 13, STONE.deep);
        g.px(x + 10, y + 13, STONE.deep);
      }
      if (roll === 7) {
        g.rect(x + 20, y + 6, 1, 9, INK);
        g.rect(x + 21, y + 15, 1, 4, INK);
      }
    }
  }

  // The floor is darker at the near edge, where the camera stands.
  for (let y = FLOOR_TOP; y < H; y += 1) {
    const t = (y - FLOOR_TOP) / (H - FLOOR_TOP);
    for (let x = 0; x < W; x += 1) {
      const c = g.get(x, y);
      g.px(x, y, mix(c, STEEL.void, 0.2 + t * t * 0.6));
    }
  }

  // Light from the arch falling down the floor.
  glow(g, ARCH.cx, ARCH.floor + 10, 220, GOLD.mid, 0.3, 0, FLOOR_TOP - 20, W, H);
}

// --- torch -----------------------------------------------------------------
function torch(g, cx, baseY) {
  // Iron cradle.
  g.rect(cx - 9, baseY, 18, 3, INK);
  g.rect(cx - 8, baseY + 1, 16, 1, STONE.mid);
  g.rect(cx - 7, baseY + 3, 3, 10, INK);
  g.rect(cx + 4, baseY + 3, 3, 10, INK);
  g.rect(cx - 5, baseY + 11, 10, 3, STONE.dim);
  g.rect(cx - 5, baseY + 11, 10, 1, STONE.lit);

  // Flame: a teardrop, white at the root, blood red at the tip.
  const flame = [
    [0, -26],
    [5, -16],
    [7, -8],
    [5, -1],
    [0, 4],
    [-5, -1],
    [-7, -8],
    [-5, -16],
  ].map(([dx, dy]) => [cx + dx, baseY + dy]);
  g.poly(flame, RED.mid);
  g.poly(
    flame.map(([x, y]) => [cx + (x - cx) * 0.6, baseY + (y - baseY) * 0.62]),
    RED.hi,
  );
  g.poly(
    flame.map(([x, y]) => [cx + (x - cx) * 0.32, baseY + (y - baseY) * 0.34]),
    GOLD.hi,
  );
  glow(g, cx, baseY - 14, 86, GOLD.mid, 0.5);
}

// --- the knight ------------------------------------------------------------
// Drawn at hero scale (about 4x the 32px sheet) seen from behind, because the
// player is walking away from the camera and into the light.
function hero() {
  const g = new Canvas(88, 120);
  const cx = 44;

  // Cape: a broad wedge from the shoulders to a ragged hem, with folds.
  g.poly(
    [
      [cx - 16, 34],
      [cx + 16, 34],
      [cx + 24, 96],
      [cx + 26, 106],
      [cx + 12, 102],
      [cx, 108],
      [cx - 12, 102],
      [cx - 26, 106],
      [cx - 24, 96],
    ],
    RED.mid,
  );
  g.poly(
    [
      [cx - 16, 34],
      [cx + 16, 34],
      [cx + 18, 60],
      [cx - 18, 60],
    ],
    RED.hi,
  );
  g.rect(cx - 24, 92, 4, 14, RED.lo);
  g.rect(cx + 20, 92, 4, 14, RED.deep);
  for (const dx of [-12, 0, 12]) g.rect(cx + dx, 44, 2, 56, RED.lo);
  g.rect(cx + 2, 44, 1, 56, RED.hi);

  // Legs and boots under the hem.
  g.rect(cx - 11, 100, 8, 14, LEATHER.mid);
  g.rect(cx + 3, 100, 8, 14, LEATHER.mid);
  g.rect(cx - 13, 110, 12, 6, LEATHER.deep);
  g.rect(cx + 1, 110, 12, 6, LEATHER.deep);
  g.rect(cx - 13, 110, 12, 2, STONE.dim);
  g.rect(cx + 1, 110, 12, 2, STONE.dim);

  // Shield on the left arm: a kite with a gold rim, seen from behind. Ellipses
  // here read as a wheel, so it is built from points instead.
  g.poly(
    [
      [cx - 29, 52],
      [cx - 21, 51],
      [cx - 19, 68],
      [cx - 24, 76],
      [cx - 29, 68],
    ],
    STONE.dim,
  );
  g.poly(
    [
      [cx - 27, 54],
      [cx - 22, 53],
      [cx - 21, 67],
      [cx - 24, 73],
      [cx - 27, 67],
    ],
    GOLD.lo,
  );
  g.poly(
    [
      [cx - 26, 56],
      [cx - 23, 55],
      [cx - 22, 66],
      [cx - 24, 70],
      [cx - 26, 66],
    ],
    STONE.lit,
  );
  g.line(cx - 25, 58, cx - 25, 66, STONE.hi, 1);

  // Pauldrons, set low and flat: level with the helm they read as ears.
  g.ellipse(cx - 15, 49, 8, 5, STONE.mid);
  g.ellipse(cx + 15, 49, 8, 5, STONE.dim);
  g.ellipse(cx - 16, 47, 5, 2.4, STONE.lit);
  g.ellipse(cx + 14, 47, 4, 1.8, STONE.mid);

  // Sword arm, hand and blade held low.
  g.rect(cx + 18, 46, 6, 20, STONE.dim);
  g.rect(cx + 18, 46, 2, 20, STONE.mid);
  g.rect(cx + 17, 64, 8, 6, LEATHER.mid);
  g.rect(cx + 16, 66, 20, 4, GOLD.mid);
  g.rect(cx + 16, 66, 20, 1, GOLD.hi);
  g.poly(
    [
      [cx + 22, 70],
      [cx + 30, 70],
      [cx + 28, 106],
      [cx + 24, 106],
    ],
    STONE.lit,
  );
  g.rect(cx + 22, 70, 1, 36, STONE.hi);
  g.rect(cx + 29, 70, 1, 36, STONE.dim);

  // Helm: a rounded skull, a brow band, and a neck guard that joins it to the
  // shoulders so the head does not sit on the cape as a loose ball.
  g.ellipse(cx, 28, 12, 14, STONE.mid);
  g.ellipse(cx - 4, 23, 9, 10, STONE.lit);
  g.rect(cx - 12, 30, 24, 3, STONE.deep);
  g.rect(cx - 12, 30, 24, 1, STONE.mid);
  g.poly(
    [
      [cx - 12, 36],
      [cx + 12, 36],
      [cx + 16, 47],
      [cx - 16, 47],
    ],
    STONE.dim,
  );
  g.rect(cx - 14, 44, 28, 2, STONE.deep);
  g.rect(cx - 1, 36, 2, 8, STONE.deep);

  // Plume, swept back to the left.
  g.poly(
    [
      [cx - 2, 15],
      [cx - 16, 7],
      [cx - 24, 15],
      [cx - 18, 23],
      [cx - 6, 19],
    ],
    RED.mid,
  );
  g.line(cx - 4, 15, cx - 20, 12, RED.hi, 2);
  g.px(cx - 22, 18, RED.lo);

  bevel(g, 1.1, 0.84);
  outline(g);
  return g;
}

// --- pixel font ------------------------------------------------------------
const FONT = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
};

function glyph(g, ch, x, y, s, colour) {
  const rows = FONT[ch];
  if (!rows) return;
  for (let r = 0; r < 7; r += 1) {
    for (let c = 0; c < 5; c += 1) {
      if (rows[r][c] === '#') g.rect(x + c * s, y + r * s, s, s, colour);
    }
  }
}

// Ink outline by stamping the glyph in eight directions, then the fill, then a
// one-step shade under it: the same construction as the button.
function word(g, text, cx, top, s, fill, shade) {
  const advance = 6 * s;
  const width = text.length * advance - s;
  const x0 = Math.round(cx - width / 2);

  for (let i = 0; i < text.length; i += 1) {
    const x = x0 + i * advance;
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (!dx && !dy) continue;
        glyph(g, text[i], x + dx * s, top + dy * s, s, INK);
      }
    }
  }
  for (let i = 0; i < text.length; i += 1) glyph(g, text[i], x0 + i * advance, top + s, s, shade);
  for (let i = 0; i < text.length; i += 1) glyph(g, text[i], x0 + i * advance, top, s, fill);
}

// --- compose ---------------------------------------------------------------
function compose() {
  const g = new Canvas(W, H);
  g.rect(0, 0, W, H, STEEL.void);

  wall(g);
  passage(g);
  archRing(g);
  floor(g);

  // Torches either side of the arch.
  torch(g, 92, 300);
  torch(g, 340, 300);

  // Props: a barrel and some rubble, tucked into the corners.
  const barrel = new Canvas(32, 32);
  barrelBarrel(barrel);
  bevel(barrel);
  outline(barrel);
  g.blit(barrel, 26, 500);

  const rubble = new Canvas(32, 32);
  rubbleProp(rubble);
  bevel(rubble);
  outline(rubble);
  g.blit(rubble, 372, 512);

  // The knight stands on the threshold with his back to us, silhouetted by the
  // light he is walking into.
  const k = hero();
  g.blit(k, ARCH.cx - 44, ARCH.floor - 114);
  glow(g, ARCH.cx, ARCH.floor + 20, 150, GOLD.mid, 0.3, 90, 380, 342, 700);

  // Wordmark above the arch.
  word(g, 'DUNGEON', W / 2, 54, 8, BONE.hi, RED.lo);
  word(g, 'SURVIVOR', W / 2, 128, 8, GOLD.mid, RED.deep);

  // Vignette last: pulls the corners down and keeps the wordmark legible.
  const v = g;
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const dx = (x - W / 2) / (W / 2);
      const dy = (y - H / 2) / (H / 2);
      const d = Math.min(1, Math.hypot(dx, dy) / 1.25);
      const c = v.get(x, y);
      v.px(x, y, mix(c, STEEL.void, d * d * 0.55));
    }
  }
  return g;
}

// Small local copies of the barrel and rubble so the splash does not have to
// pull in the prop generator (which writes files as a side effect).
function barrelBarrel(g) {
  g.poly([[7, 10], [25, 10], [27, 16], [26, 24], [22, 29], [10, 29], [6, 24], [5, 16]], LEATHER.mid);
  for (const x of [10, 13, 16, 19, 22]) {
    const bow = x < 16 ? x - 1 : x + 1;
    g.rect(bow, 11, 1, 17, LEATHER.dim);
    g.rect(bow + 1, 11, 1, 17, LEATHER.hi);
  }
  for (const y of [13, 22]) {
    g.rect(5, y, 22, 3, STONE.dim);
    g.rect(5, y, 22, 1, STONE.lit);
    g.rect(6, y + 3, 20, 1, INK);
  }
  g.ellipse(16, 10, 10, 3.4, INK);
  g.ellipse(16, 10, 9, 2.6, LEATHER.lit);
  g.ellipse(16, 9.4, 7, 1.6, LEATHER.hi);
}

function rubbleProp(g) {
  const stones = [
    [3, 22, 10, 7, STONE],
    [13, 24, 8, 5, STONE],
    [20, 21, 10, 8, STONE_DARK],
    [9, 17, 6, 5, STONE],
    [18, 16, 5, 4, STONE_DARK],
  ];
  for (const [x, y, w, h, tone] of stones) block(g, x, y, w, h, tone);
}

// --- icon ------------------------------------------------------------------
// The favicon and PWA icon are the same scene, cropped to the arch and the
// knight so the tab looks like the game. Box-filtered, so 512 doubles cleanly
// and 192 does not turn to porridge.
const ICON_CROP = { x: 88, y: 264, size: 256 };

function icon(size, source) {
  const out = new Canvas(size, size);
  const step = ICON_CROP.size / size;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const sx0 = ICON_CROP.x + Math.floor(x * step);
      const sy0 = ICON_CROP.y + Math.floor(y * step);
      const sx1 = Math.max(sx0 + 1, ICON_CROP.x + Math.ceil((x + 1) * step));
      const sy1 = Math.max(sy0 + 1, ICON_CROP.y + Math.ceil((y + 1) * step));
      let r = 0;
      let g2 = 0;
      let b = 0;
      let n = 0;
      for (let sy = sy0; sy < sy1; sy += 1) {
        for (let sx = sx0; sx < sx1; sx += 1) {
          const c = source.get(sx, sy);
          r += c[0];
          g2 += c[1];
          b += c[2];
          n += 1;
        }
      }
      out.px(x, y, [Math.round(r / n), Math.round(g2 / n), Math.round(b / n), 255]);
    }
  }
  return out;
}

// --- write -----------------------------------------------------------------
const out = compose();
savePNG(resolve(ROOT, 'assets/splash/splash-screen.png'), out);
console.log(`wrote assets/splash/splash-screen.png (${W}x${H})`);

for (const size of [192, 512]) {
  savePNG(resolve(ROOT, `icon-${size}.png`), icon(size, out));
  console.log(`wrote icon-${size}.png`);
}

const flagIndex = process.argv.indexOf('--preview');
if (flagIndex !== -1) {
  const path = resolve(process.argv[flagIndex + 1] || '/tmp/splash.png');
  mkdirSync(dirname(path), { recursive: true });
  savePNG(path, out);
  console.log(`preview ${path}`);
}
