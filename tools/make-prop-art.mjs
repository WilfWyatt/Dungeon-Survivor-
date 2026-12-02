// Generates the room dressing and the pickup/FX sprites:
//
//   assets/props/{barrel,crate-1,crate-stack,pottery,statue,ruined-pillar,rubble}.png
//   assets/loot/{gold,potion,heart}.png
//   assets/projectiles/goblin-arrow.png
//   assets/effects/hit-spark.png
//
// Same kit as the room and the cast: one ink outline on every shape, lit
// top-left, shaded bottom-right, the knight's ramps. Props are drawn sitting on
// the floor line (y = 29) so they do not float when the renderer centres them.
//
//   node tools/make-prop-art.mjs [--preview dir]

import { Canvas, INK, RED, GOLD, STEEL, LEATHER, BONE, RUST, bevel, outline, preview, savePNG, ROOT } from './pixel-kit.mjs';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const CELL = 32;

// A prop is one 32px sprite: draw, bevel and outline it, then write it.
function sprite(path, draw) {
  const g = new Canvas(CELL, CELL);
  draw(g);
  bevel(g);
  outline(g);
  savePNG(resolve(ROOT, path), g);
  console.log(`wrote ${path} (32x32)`);
  return g;
}

// A dressed block with its own ink joint, for rubble and masonry.
function block(g, x, y, w, h, tone) {
  g.rect(x, y, w, h, INK);
  g.rect(x + 1, y + 1, w - 2, h - 2, tone.mid);
  g.rect(x + 1, y + 1, w - 2, 1, tone.lit);
  g.rect(x + 1, y + 1, 1, h - 2, tone.lit);
  g.rect(x + 1, y + h - 2, w - 2, 1, tone.deep);
  g.rect(x + w - 2, y + 1, 1, h - 2, tone.deep);
}

// --- barrel ----------------------------------------------------------------
// Staves bowed out at the belly, three iron hoops, a lit lid. The lid is the
// read: a barrel seen from above the floor is mostly top.
function barrel(g) {
  g.poly(
    [
      [7, 10],
      [25, 10],
      [27, 16],
      [26, 24],
      [22, 29],
      [10, 29],
      [6, 24],
      [5, 16],
    ],
    LEATHER.mid,
  );

  // Staves: a dark joint, then the lit edge of the next board.
  for (const x of [10, 13, 16, 19, 22]) {
    const bow = x < 16 ? x - 1 : x + 1;
    g.rect(bow, 11, 1, 17, LEATHER.dim);
    g.rect(bow + 1, 11, 1, 17, LEATHER.hi);
  }

  // Hoops, lit along the top and inked underneath.
  for (const y of [13, 22]) {
    g.rect(5, y, 22, 3, STEEL.dim);
    g.rect(5, y, 22, 1, STEEL.lit);
    g.rect(6, y + 3, 20, 1, INK);
    for (const rx of [7, 25]) g.px(rx, y + 1, STEEL.hi);
  }

  // Lid: an ellipse in perspective, darker rim, a stave line across it.
  g.ellipse(16, 10, 10, 3.4, INK);
  g.ellipse(16, 10, 9, 2.6, LEATHER.lit);
  g.ellipse(16, 9.4, 7, 1.6, LEATHER.hi);
  g.rect(7, 10, 18, 1, LEATHER.dim);
  g.px(16, 8, LEATHER.deep);
}

// --- crate -----------------------------------------------------------------
function crateBody(g, x, y, w, h) {
  g.rect(x, y, w, h, LEATHER.lit);

  // Planks across the face, with a dark seam and a lit lip each.
  const rows = Math.max(2, Math.round(h / 8));
  for (let i = 1; i < rows; i += 1) {
    const py = y + Math.round((h / rows) * i);
    g.rect(x, py, w, 1, LEATHER.deep);
    g.rect(x, py + 1, w, 1, LEATHER.hi);
  }

  // Frame: bright top/left, dark bottom/right, like every other shape here.
  g.rect(x, y, w, 2, LEATHER.hi);
  g.rect(x, y, 2, h, LEATHER.hi);
  g.rect(x, y + h - 2, w, 2, LEATHER.dim);
  g.rect(x + w - 2, y, 2, h, LEATHER.dim);

  // Iron corner brackets: the detail that says "crate" and not "brown box".
  for (const [cx, cy] of [
    [x + 1, y + 1],
    [x + w - 3, y + 1],
    [x + 1, y + h - 3],
    [x + w - 3, y + h - 3],
  ]) {
    g.rect(cx, cy, 2, 2, STEEL.dim);
    g.px(cx, cy, STEEL.lit);
  }
}

function crate(g) {
  crateBody(g, 6, 10, 20, 19);
  // One iron band across the middle, not a seam: a vertical line down the face
  // reads as a pair of cupboard doors.
  g.rect(6, 18, 20, 2, STEEL.dim);
  g.rect(6, 18, 20, 1, STEEL.lit);
  g.rect(7, 20, 18, 1, STEEL.pit);
}

function crateStack(g) {
  crateBody(g, 5, 17, 22, 12);
  crateBody(g, 10, 6, 15, 12);
  g.rect(10, 11, 15, 1, STEEL.dim);
  g.rect(10, 11, 15, 1, STEEL.lit);
  g.px(12, 8, STEEL.hi);
}

// --- pottery ---------------------------------------------------------------
// An amphora with the knight's red band, so the room has one warm accent that
// is not gold.
function pottery(g) {
  // Handles first, behind the body.
  g.ellipse(10, 13, 3, 4, INK);
  g.ellipse(10, 13, 2, 3, LEATHER.lit);
  g.ellipse(22, 13, 3, 4, INK);
  g.ellipse(22, 13, 2, 3, LEATHER.lit);

  // Body: a fat teardrop on a small foot.
  g.poly(
    [
      [13, 9],
      [19, 9],
      [24, 16],
      [23, 24],
      [18, 29],
      [14, 29],
      [9, 24],
      [8, 16],
    ],
    LEATHER.lit,
  );

  g.rect(11, 7, 10, 2, INK);
  g.rect(12, 7, 8, 1, LEATHER.lit);
  g.rect(13, 9, 6, 3, LEATHER.dim);
  g.rect(13, 9, 1, 3, LEATHER.lit);

  // Red band round the belly and a gold hairline under the lip.
  g.rect(9, 17, 15, 3, RED.mid);
  g.rect(9, 17, 15, 1, RED.hi);
  g.rect(9, 19, 15, 1, RED.lo);
  g.rect(12, 12, 9, 1, GOLD.lo);

  // Shading: the left of the belly catches the light, the right falls away.
  g.rect(10, 20, 2, 4, LEATHER.hi);
  g.rect(21, 19, 2, 5, LEATHER.dim);
  g.rect(13, 27, 6, 2, LEATHER.deep);
}

// --- statue ----------------------------------------------------------------
// A knight of the same house as the player, cast in stone: plinth, shield,
// sword planted point-down. Ties the dressing to the character.
function statue(g) {
  // Plinth.
  g.rect(6, 25, 20, 4, STEEL.dim);
  g.rect(6, 25, 20, 1, STEEL.lit);
  g.rect(7, 24, 18, 1, STEEL.mid);
  g.rect(8, 28, 16, 1, STEEL.pit);

  // Cloak: a wedge from the shoulders to the base, which is what makes the
  // silhouette a knight rather than a mannequin.
  g.poly(
    [
      [9, 13],
      [23, 13],
      [25, 25],
      [7, 25],
    ],
    STEEL.dim,
  );
  g.rect(23, 15, 1, 9, STEEL.deep);

  // Legs and boots.
  g.rect(13, 20, 2, 5, STEEL.mid);
  g.rect(17, 20, 2, 5, STEEL.deep);
  g.rect(12, 24, 3, 2, STEEL.pit);
  g.rect(17, 24, 3, 2, STEEL.pit);

  // Torso and pauldrons.
  g.rect(12, 13, 8, 8, STEEL.mid);
  g.rect(12, 13, 8, 1, STEEL.lit);
  g.rect(12, 13, 1, 8, STEEL.lit);
  g.rect(10, 13, 2, 2, STEEL.lit);
  g.rect(20, 13, 2, 2, STEEL.dim);

  // Helm with a crest and a T-visor, the same read as the player's.
  g.rect(12, 6, 8, 7, STEEL.mid);
  g.rect(12, 6, 8, 1, STEEL.hi);
  g.rect(12, 6, 1, 7, STEEL.lit);
  g.rect(13, 9, 6, 1, STEEL.pit);
  g.rect(15, 9, 2, 3, STEEL.pit);
  g.rect(13, 12, 6, 1, STEEL.dim);
  g.rect(15, 3, 2, 4, STEEL.lit);
  g.px(15, 2, STEEL.hi);

  // Shield at the side, sword planted point-down in the stone.
  g.ellipse(11, 18, 3.6, 4.6, STEEL.lit);
  g.ellipse(11, 18, 2.4, 3.4, STEEL.dim);
  g.px(11, 17, STEEL.hi);
  g.rect(21, 14, 2, 10, STEEL.lit);
  g.rect(21, 14, 1, 10, STEEL.hi);
  g.rect(19, 14, 6, 1, STEEL.mid);
  g.rect(21, 24, 2, 1, STEEL.pit);

  // Stone is pale: a dark statue disappears into the floor shadow behind it.
  g.rect(13, 20, 2, 5, STEEL.lit);
  g.rect(17, 20, 2, 5, STEEL.mid);
  g.rect(12, 24, 3, 2, STEEL.dim);
  g.rect(17, 24, 3, 2, STEEL.dim);

  // Moss at the base: it has been standing here a while.
  g.px(9, 25, [58, 82, 74, 255]);
  g.px(10, 25, [58, 82, 74, 255]);
  g.px(24, 24, [58, 82, 74, 255]);
}

// --- ruined pillar ---------------------------------------------------------
function pillar(g) {
  g.rect(7, 25, 18, 4, STEEL.dim);
  g.rect(7, 25, 18, 1, STEEL.lit);
  g.rect(8, 24, 16, 1, STEEL.mid);

  // Shaft with flutes, snapped off at an angle.
  g.poly(
    [
      [10, 6],
      [15, 3],
      [21, 7],
      [22, 25],
      [10, 25],
    ],
    STEEL.dim,
  );
  g.rect(10, 8, 2, 16, STEEL.mid);
  for (const x of [14, 18]) g.rect(x, 8, 1, 16, STEEL.pit);
  g.rect(20, 9, 1, 16, STEEL.deep);
  g.rect(10, 8, 2, 16, STEEL.lit);
  g.rect(21, 9, 1, 15, STEEL.deep);

  // The break: a jagged cap, dark inside with a lit facet on the high side, so
  // the snap reads instead of the column just ending.
  g.poly(
    [
      [10, 6],
      [15, 3],
      [21, 7],
      [18, 8],
      [16, 6],
      [13, 9],
    ],
    STEEL.pit,
  );
  g.line(10, 6, 15, 3, STEEL.hi, 1);
  g.line(15, 3, 19, 5, STEEL.lit, 1);
  g.px(15, 6, STEEL.deep);
  g.px(17, 7, STEEL.deep);

  // A crack running down and a chunk missing from the base.
  g.rect(14, 12, 1, 4, INK);
  g.rect(15, 16, 1, 3, INK);
  g.rect(19, 24, 3, 2, STEEL.void);
}

// --- rubble ----------------------------------------------------------------
// A shade ramp one step under the wall, so a pile of rubble sits on the floor
// without competing with the masonry behind it.
const STONE_DARK = { mid: STEEL.dim, lit: STEEL.mid, deep: STEEL.pit };

function rubble(g) {
  const stones = [
    [3, 22, 10, 7, STEEL],
    [13, 24, 8, 5, STEEL],
    [20, 21, 10, 8, STONE_DARK],
    [9, 17, 6, 5, STEEL],
    [18, 16, 5, 4, STONE_DARK],
    [27, 25, 4, 4, STEEL],
    [5, 29, 5, 2, STONE_DARK],
  ];
  for (const [x, y, w, h, tone] of stones) block(g, x, y, w, h, tone);
  // Dust and a couple of chips, so it is debris and not a pile of bricks.
  g.px(24, 20, STEEL.mid);
  g.px(7, 29, STEEL.mid);
  g.rect(15, 28, 3, 1, STEEL.deep);
}

// --- loot ------------------------------------------------------------------
// Gold is drawn at 16px logical and doubled, because the renderer draws the
// 32px file at 16px: doubling keeps the downscale exact instead of crunchy.
function goldSmall(g) {
  const coin = (x, y, tone) => {
    g.rect(x, y, 10, 3, INK);
    g.rect(x + 1, y + 1, 8, 1, tone);
    g.rect(x + 1, y + 1, 8, 1, GOLD.hi);
    g.px(x + 2, y + 1, GOLD.hi);
  };

  // A little stack, seen slightly from the front.
  coin(3, 11, GOLD.mid);
  g.rect(3, 13, 10, 2, GOLD.lo);
  coin(2, 8, GOLD.mid);
  g.rect(2, 10, 10, 2, GOLD.lo);
  coin(3, 5, GOLD.mid);
  g.rect(3, 7, 10, 1, GOLD.lo);

  // Top coin: a full ellipse so the stack has a face.
  g.ellipse(8, 4, 5, 2.4, INK);
  g.ellipse(8, 4, 4, 1.6, GOLD.mid);
  g.ellipse(8, 3.6, 2.6, 0.9, GOLD.hi);
  g.px(6, 3, GOLD.hi);

  // A loose coin leaning against the stack, and one glint.
  g.ellipse(13, 12, 2.6, 1.6, INK);
  g.ellipse(13, 12, 1.8, 0.9, GOLD.mid);
  g.px(12, 11, GOLD.hi);
  g.px(12, 1, GOLD.hi);
  g.px(13, 1, GOLD.hi);
  g.px(12, 2, GOLD.hi);
}

// A squat flask with a cork. The neck is narrow and the body round, so it never
// reads as the gold stack beside it at 16px.
function potionSmall(g) {
  g.rect(6, 0, 4, 2, LEATHER.mid);
  g.rect(6, 0, 4, 1, LEATHER.hi);
  g.rect(7, 2, 2, 3, STEEL.lit);
  g.rect(7, 2, 1, 3, STEEL.hi);

  g.ellipse(8, 9.5, 5.2, 4.6, RED.mid);
  g.ellipse(8, 10.5, 3.6, 2.8, RED.lo);
  g.rect(4, 8, 1, 3, RED.hi);
  g.px(5, 12, RED.deep);
  g.px(10, 7, [236, 246, 246, 255]);
}

// Two lobes and a point: the only heart that reads at 16px.
function heartSmall(g) {
  g.ellipse(5.4, 6.4, 3.4, 3.2, RED.mid);
  g.ellipse(10.6, 6.4, 3.4, 3.2, RED.mid);
  g.poly(
    [
      [2, 7],
      [14, 7],
      [8, 14.5],
    ],
    RED.mid,
  );
  g.ellipse(4.8, 5.6, 2, 1.8, RED.hi);
  g.poly(
    [
      [3, 7],
      [6.5, 7],
      [8, 13],
    ],
    RED.hi,
  );
  g.px(4, 6, [255, 236, 226, 255]);
}

// Small loot is drawn at 16px logical and doubled, for the same reason as gold:
// the renderer draws the 32px file at 16px, so a 2:1 downscale stays exact.
function smallLoot(path, draw) {
  const small = new Canvas(16, 16);
  draw(small);
  bevel(small);
  outline(small);
  const big = new Canvas(32, 32);
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const c = small.get(x, y);
      if (c[3]) big.rect(x * 2, y * 2, 2, 2, c);
    }
  }
  savePNG(resolve(ROOT, path), big);
  console.log(`wrote ${path} (32x32, drawn at 16 and doubled)`);
  return big;
}

// --- arrow -----------------------------------------------------------------
// Points up: the renderer rotates it to the direction of travel.
function arrow(g) {
  g.rect(15, 8, 3, 18, LEATHER.mid);
  g.rect(15, 8, 1, 18, LEATHER.hi);
  g.rect(16, 8, 1, 18, LEATHER.deep);

  // Broadhead.
  g.poly(
    [
      [16.5, 1],
      [21, 10],
      [12, 10],
    ],
    STEEL.mid,
  );
  g.poly(
    [
      [16.5, 2],
      [19, 9],
      [16, 9],
    ],
    STEEL.hi,
  );
  g.rect(12, 9, 9, 1, INK);

  // Red fletching, the goblin's colour, cut as two swept vanes.
  for (const sign of [-1, 1]) {
    const x = sign < 0 ? 14 : 18;
    g.poly(
      [
        [x, 22],
        [x + sign * 6, 26],
        [x + sign * 6, 30],
        [x, 28],
      ],
      RED.mid,
    );
    g.line(x, 23, x + sign * 5, 27, RED.hi, 1);
    g.px(x + sign * 5, 29, RED.lo);
  }
  g.rect(15, 27, 3, 1, LEATHER.dim);
}

// --- hit spark -------------------------------------------------------------
// A four-point star with a hot core. Drawn 1:1 at 32px, faded out by the
// renderer over 0.14s.
function spark(g) {
  const points = [];
  for (let i = 0; i < 8; i += 1) {
    const angle = (Math.PI / 4) * i - Math.PI / 2;
    const radius = i % 2 === 0 ? 14 : 4.5;
    points.push([16 + Math.cos(angle) * radius, 16 + Math.sin(angle) * radius]);
  }
  g.poly(points, GOLD.mid);

  const inner = [];
  for (let i = 0; i < 8; i += 1) {
    const angle = (Math.PI / 4) * i - Math.PI / 2;
    const radius = i % 2 === 0 ? 8 : 3;
    inner.push([16 + Math.cos(angle) * radius, 16 + Math.sin(angle) * radius]);
  }
  g.poly(inner, BONE.hi);
  g.ellipse(16, 16, 2.6, 2.6, [255, 255, 255, 255]);

  // Chips of metal flying off the hit.
  g.px(6, 7, GOLD.hi);
  g.px(26, 9, GOLD.hi);
  g.px(8, 25, GOLD.mid);
  g.px(24, 24, GOLD.hi);
}

// --- write -----------------------------------------------------------------
const outputs = [
  ['assets/props/barrel.png', barrel],
  ['assets/props/crate-1.png', crate],
  ['assets/props/crate-stack.png', crateStack],
  ['assets/props/pottery.png', pottery],
  ['assets/props/statue.png', statue],
  ['assets/props/ruined-pillar.png', pillar],
  ['assets/props/rubble.png', rubble],
];

const done = [];
for (const [path, draw] of outputs) done.push([path.split('/').pop(), sprite(path, draw)]);

// Gold: 16px logical, doubled to 32 so the renderer's 2:1 blit lands on the
// pixel grid exactly.
const gold16 = new Canvas(16, 16);
goldSmall(gold16);
bevel(gold16);
outline(gold16);
const gold32 = new Canvas(32, 32);
for (let y = 0; y < 16; y += 1) {
  for (let x = 0; x < 16; x += 1) {
    const c = gold16.get(x, y);
    if (c[3]) gold32.rect(x * 2, y * 2, 2, 2, c);
  }
}
savePNG(resolve(ROOT, 'assets/loot/gold.png'), gold32);
console.log('wrote assets/loot/gold.png (32x32, drawn at 16 and doubled)');
done.push(['gold', gold32]);

done.push(['potion', smallLoot('assets/loot/potion.png', potionSmall)]);
done.push(['heart', smallLoot('assets/loot/heart.png', heartSmall)]);
done.push(['goblin-arrow', sprite('assets/projectiles/goblin-arrow.png', arrow)]);
done.push(['hit-spark', sprite('assets/effects/hit-spark.png', spark)]);

// --- optional preview ------------------------------------------------------
const flagIndex = process.argv.indexOf('--preview');
if (flagIndex !== -1) {
  const dir = resolve(process.argv[flagIndex + 1] || '/tmp/props');
  mkdirSync(dir, { recursive: true });
  const sheet = new Canvas(4 * CELL, Math.ceil(done.length / 4) * CELL);
  done.forEach(([, canvas], index) => {
    sheet.blit(canvas, (index % 4) * CELL, Math.floor(index / 4) * CELL);
  });
  const { canvas: pv, data } = preview(sheet, 6);
  pv.d.set(data);
  savePNG(resolve(dir, 'props-6x.png'), pv);
  console.log(`preview ${resolve(dir, 'props-6x.png')}`);
}
