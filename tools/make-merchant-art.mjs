// Generates the merchant's stall and the trader who keeps it:
//
//   assets/merchant-room/merchant-stall-left.png   (48x64)
//   assets/merchant-room/merchant-stall-centre.png (48x64)
//   assets/merchant-room/merchant-stall-right.png  (48x64)
//   assets/merchant-room/merchant.png              (32x32)
//
// The recovered merchant-room set was drawn in an older, softer style: no ink
// outline, no shared ramp, and a 32px stall no taller than the shopkeeper it
// sheltered. Everything here comes out of the same kit as the room, the props
// and the cast - one ink outline on every silhouette, lit top-left, shaded
// bottom-right - and the counter is twice the trader's height so it reads as a
// stall rather than as a bench.
//
// The three counter sections tile left to right, so the canopy stripes, the
// back wall and the counter slab are all computed from the global column
// `section * 48 + x`. Nothing special is needed to join them.
//
//   node tools/make-merchant-art.mjs [--preview dir]

import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  Canvas, INK, RED, GOLD, STEEL, LEATHER, RUST, PLUM, BONE,
  mix, bevel, outline, preview, savePNG, ROOT,
} from './pixel-kit.mjs';

const STALL = { w: 48, h: 64 };
const SECTIONS = ['left', 'centre', 'right'];
const TRADER = 32;

// The counter's own bands. The renderer stands the shopkeeper on BASE, which is
// the last row the art actually paints.
const BASE = 60;

// The dark behind the counter: the room's ink pushed towards plum, so the
// shelves read as shadow without turning into a hole in the wall.
const DARK = mix(INK, PLUM.deep, 0.35);

// Barely-lit skin, one ramp, used for the trader's hands and brow only.
const SKIN = {
  hi: [226, 184, 142, 255],
  mid: [188, 142, 102, 255],
  lo: [138, 98, 68, 255],
};

const STRIPE = 6;

function stripeColor(column) {
  return Math.floor(column / STRIPE) % 2 === 0 ? RED.mid : BONE.mid;
}

// --- goods -----------------------------------------------------------------

// A market pot: belly, a dark mouth and one lit shoulder.
function pot(g, x, y) {
  g.ellipse(x + 4, y - 3.5, 4.2, 3.4, RUST.mid);
  g.rect(x + 2, y - 7, 5, 1, RUST.dim);
  g.rect(x + 2, y - 6, 5, 1, RUST.dim);
  g.px(x + 1, y - 3, RUST.hi);
  g.px(x + 2, y - 4, RUST.hi);
}

// Folded cloth, stacked: three bolts with an inked gap between them.
function cloth(g, x, y) {
  for (let i = 0; i < 3; i += 1) {
    const top = y - 3 - i * 3;
    g.rect(x, top, 10, 3, i % 2 ? RED.lo : RED.mid);
    g.rect(x, top, 10, 1, i % 2 ? RED.mid : RED.hi);
    g.rect(x + 3, top + 1, 1, 2, RED.deep);
  }
}

// A tall jar for the back shelf.
function jar(g, x, y, tone) {
  g.rect(x + 1, y - 6, 4, 6, tone.mid);
  g.rect(x + 2, y - 7, 2, 1, tone.lit || tone.mid);
  g.rect(x + 1, y - 6, 1, 5, tone.hi || tone.mid);
  g.rect(x, y - 4, 1, 2, tone.mid);
}

// A stack of coins: the one thing on the counter that says "shop".
function coins(g, x, y) {
  g.ellipse(x + 5, y - 1.5, 5, 1.6, GOLD.lo);
  g.rect(x + 1, y - 3, 9, 2, GOLD.mid);
  g.rect(x + 1, y - 3, 9, 1, GOLD.hi);
  g.ellipse(x + 5, y - 5, 4.4, 1.4, GOLD.mid);
  g.rect(x + 2, y - 5, 6, 1, GOLD.hi);
}

// A tally scroll, open on the counter: a pale sheet with an ink rule or two.
function scroll(g, x, y) {
  g.rect(x, y - 6, 9, 6, BONE.mid);
  g.rect(x, y - 6, 9, 1, BONE.hi);
  g.rect(x + 1, y - 4, 6, 1, BONE.dim);
  g.rect(x + 1, y - 2, 4, 1, BONE.dim);
  g.rect(x, y - 6, 1, 6, BONE.dim);
}

// A hand lantern hanging off the right post.
function lantern(g, x, y) {
  g.rect(x, y, 1, 3, STEEL.dim);
  g.rect(x - 3, y + 3, 7, 1, STEEL.mid);
  g.rect(x - 3, y + 4, 7, 8, GOLD.lo);
  g.rect(x - 2, y + 5, 5, 6, mix(GOLD.hi, BONE.hi, 0.35));
  g.rect(x - 3, y + 12, 7, 1, STEEL.dim);
  g.px(x - 1, y + 7, BONE.hi);
}

// --- stall -----------------------------------------------------------------

function stallSection(section) {
  return (g) => {
    const w = STALL.w;
    const off = section * w;
    const column = (x) => off + x;

    // --- back wall -------------------------------------------------------
    // One dark plane behind everything, then a shelf at each end of the cell.
    g.rect(0, 18, w, 22, DARK);
    g.rect(0, 34, w, 6, mix(DARK, INK, 0.4));

    // --- canopy ----------------------------------------------------------
    for (let x = 0; x < w; x += 1) {
      const c = column(x);
      g.rect(x, 3, 1, 10, stripeColor(c));
      g.rect(x, 2, 1, 1, mix(stripeColor(c), BONE.hi, 0.45));
    }

    // Shadow the awning's underside, so the valance reads as hanging cloth.
    g.rect(0, 11, w, 2, mix(RED.deep, INK, 0.3));

    // Gold trim, then a scalloped valance with the stripes running half a step
    // out of phase with the body above it.
    g.rect(0, 13, w, 1, GOLD.mid);
    for (let x = 0; x < w; x += 1) {
      const c = column(x);
      const phase = (((c % STRIPE) + STRIPE) % STRIPE + 0.5) / STRIPE;
      const depth = 3 + Math.round(Math.sin(phase * Math.PI) * 2.4);
      const tone = stripeColor(c + Math.floor(STRIPE / 2));
      g.rect(x, 14, 1, depth, tone);
      g.rect(x, 14 + depth - 1, 1, 1, mix(tone, INK, 0.35));
    }

    // The tag end of the awning, so it does not stop dead at the cell edge.
    if (section === 2) {
      g.rect(w - 1, 15, 2, 6, RED.lo);
      g.rect(w, 19, 2, 3, RED.deep);
    }

    // --- posts -----------------------------------------------------------
    // Only the two ends of the stall get a post; the middle sections share the
    // canopy and the counter.
    const posts = [];
    if (section === 0) posts.push(2);
    if (section === 2) posts.push(w - 7);
    for (const px of posts) {
      g.rect(px, 14, 5, BASE - 16, RUST.mid);
      g.rect(px, 14, 1, BASE - 16, RUST.hi);
      g.rect(px + 4, 14, 1, BASE - 16, RUST.dim);
      // Foot: a wider block so the post sits on the floor.
      g.rect(px - 1, BASE - 4, 7, 4, RUST.dim);
      g.rect(px - 1, BASE - 4, 7, 1, RUST.mid);
    }

    // --- back shelf goods ------------------------------------------------
    // Fixed per section, not random: the shelf is part of the scenery.
    if (section === 0) {
      g.rect(1, 26, w - 2, 1, RUST.dim);
      g.rect(1, 25, w - 2, 1, RUST.lit);
      jar(g, 4, 26, BONE);
      jar(g, 12, 26, GOLD);
      jar(g, 34, 26, STEEL);
      g.rect(1, 33, w - 2, 1, RUST.dim);
      g.rect(1, 32, w - 2, 1, RUST.lit);
      pot(g, 26, 32);
    } else if (section === 1) {
      g.rect(1, 26, w - 2, 1, RUST.dim);
      g.rect(1, 25, w - 2, 1, RUST.lit);
      jar(g, 6, 26, STEEL);
      jar(g, 16, 26, BONE);
      jar(g, 26, 26, GOLD);
      jar(g, 36, 26, RUST);
      g.rect(1, 33, w - 2, 1, RUST.dim);
      g.rect(1, 32, w - 2, 1, RUST.lit);
      pot(g, 8, 32);
      pot(g, 20, 32);
    } else {
      g.rect(1, 26, w - 2, 1, RUST.dim);
      g.rect(1, 25, w - 2, 1, RUST.lit);
      jar(g, 6, 26, BONE);
      jar(g, 18, 26, STEEL);
      g.rect(1, 33, w - 2, 1, RUST.dim);
      g.rect(1, 32, w - 2, 1, RUST.lit);
      pot(g, 30, 32);
    }

    // --- counter ---------------------------------------------------------
    // Slab: an ink back edge, three rows of lit top, then the front lip.
    g.rect(0, 39, w, 1, mix(DARK, INK, 0.6));
    g.rect(0, 40, w, 1, RUST.hi);
    g.rect(0, 41, w, 2, RUST.mid);
    g.rect(0, 43, w, 1, RUST.dim);

    // Front: planks, a gold rail and studs, so it matches the room's joinery.
    g.rect(0, 44, w, BASE - 44, LEATHER.mid);
    g.rect(0, 44, w, 1, GOLD.lo);
    for (let x = 5; x < w; x += 11) {
      g.rect(x, 45, 1, BASE - 45, LEATHER.dim);
      g.rect(x + 1, 45, 1, BASE - 45, LEATHER.lit);
    }
    g.rect(0, 50, w, 1, GOLD.deep);
    for (let x = 3; x < w; x += 11) g.px(x, 52, GOLD.mid);
    g.rect(0, 56, w, 1, LEATHER.deep);
    g.rect(0, 57, w, BASE - 57, mix(LEATHER.deep, INK, 0.45));
    g.rect(0, BASE - 1, w, 1, mix(INK, PLUM.deep, 0.2));

    // A cloth thrown over the counter's end, the one spot of the awning's red
    // down at eye level: it ties the stall together and breaks the joinery.
    if (section === 0) {
      g.rect(3, 45, 12, 11, RED.mid);
      g.rect(3, 45, 12, 1, RED.hi);
      g.rect(3, 45, 1, 11, RED.hi);
      g.rect(13, 45, 2, 11, RED.deep);
      for (let x = 3; x < 15; x += 1) {
        const dip = Math.round(Math.sin(((x - 3) / 12) * Math.PI) * 1.6);
        g.rect(x, 56, 1, 1 + dip, RED.lo);
      }
      g.rect(3, 45, 12, 1, RED.hi);
    }

    // --- counter goods ---------------------------------------------------
    // Left clear of the middle of the stall: the pads in front of the counter
    // are the actual stock, and the room should not look twice as full.
    if (section === 0) cloth(g, 6, 40);
    if (section === 0) pot(g, 26, 40);
    if (section === 1) scroll(g, 4, 40);
    if (section === 1) coins(g, 22, 40);
    if (section === 2) pot(g, 4, 40);

    // A lantern on the right end, under the awning.
    if (section === 2) lantern(g, w - 12, 19);
  };
}

// --- trader ----------------------------------------------------------------

// The shopkeeper, in the cast's own 32px cell: hooded, gold-braided, one hand
// out over the counter. Feet land on row 30, which is the line the renderer
// stands them on, so a redraw cannot make them float.
function trader(g) {
  // Cloak: one silhouette, peaked at the hood and flaring to a hem on the floor.
  g.poly(
    [
      [16, 1],
      [20, 3],
      [23, 7],
      [24, 12],
      [26, 17],
      [27, 24],
      [26, 28],
      [24, 30],
      [8, 30],
      [6, 28],
      [5, 24],
      [6, 17],
      [8, 12],
      [9, 7],
      [12, 3],
    ],
    PLUM.mid,
  );

  // The lit flank, then the shaded one, so the body is a cylinder and not a
  // purple cut-out.
  g.rect(8, 13, 2, 15, PLUM.lit);
  g.rect(21, 15, 3, 13, PLUM.dim);
  g.rect(23, 21, 2, 8, PLUM.deep);

  // Hood: a lit shell with a darker one laid over its lower right, which leaves
  // the highlight as a crescent instead of a flat purple balloon.
  g.ellipse(15.4, 9.4, 8, 8.6, PLUM.lit);
  g.ellipse(16.8, 11, 7.2, 8, PLUM.mid);
  g.ellipse(16.4, 12.2, 5.6, 5.8, PLUM.deep);

  // The face stays in the hood's shadow: at 32px a drawn face reads as a mask,
  // and the two gold points say "someone is in there" without cartoon eyes.
  g.ellipse(16, 12.4, 5, 5.2, INK);
  g.rect(13, 11, 2, 1, GOLD.hi);
  g.rect(17, 11, 2, 1, GOLD.hi);
  g.px(16, 14, mix(SKIN.lo, INK, 0.5));
  g.px(16, 15, mix(SKIN.lo, INK, 0.65));

  // Gold braid along the hood's opening: one lit run down the left, one shaded
  // run down the right, so the hood has a lip instead of a halo.
  g.rect(11, 6, 1, 4, GOLD.lo);
  g.rect(12, 5, 3, 1, GOLD.lo);
  g.rect(20, 6, 1, 3, GOLD.deep);

  // A red scarf at the throat: the one warm note that ties him to the knight.
  g.rect(12, 17, 9, 2, RED.mid);
  g.rect(12, 17, 9, 1, RED.hi);
  g.rect(12, 19, 9, 1, RED.deep);

  // Apron with a pocket, and the belt over it.
  g.rect(11, 19, 10, 11, LEATHER.mid);
  g.rect(11, 19, 1, 11, LEATHER.lit);
  g.rect(20, 19, 1, 11, LEATHER.dim);
  g.rect(10, 22, 11, 1, GOLD.lo);
  g.rect(15, 23, 2, 2, GOLD.hi);
  g.rect(13, 25, 6, 3, LEATHER.dim);
  g.rect(13, 25, 6, 1, LEATHER.hi);

  // Arms: the left one hangs along the cloak, the right hand rests at the belt
  // with the purse.
  g.rect(6, 17, 3, 7, PLUM.mid);
  g.rect(6, 16, 1, 8, PLUM.lit);
  g.rect(5, 23, 4, 3, SKIN.mid);
  g.rect(20, 18, 3, 6, PLUM.dim);
  g.rect(19, 23, 4, 3, SKIN.mid);
  g.rect(19, 23, 4, 1, SKIN.hi);
  g.px(22, 25, SKIN.lo);
  // The purse hangs off the belt behind that hand: leather, a gold clasp, and
  // one lit edge so it does not read as part of the hand.
  g.rect(24, 24, 4, 4, LEATHER.dim);
  g.rect(24, 24, 1, 4, LEATHER.mid);
  g.rect(25, 25, 2, 1, GOLD.hi);
  g.rect(24, 27, 4, 1, LEATHER.deep);

  // Hem: a deep fold, so the cloak meets the floor instead of hovering over it.
  g.rect(7, 27, 18, 2, PLUM.dim);
  g.rect(7, 29, 18, 1, PLUM.deep);
}

// --- write -----------------------------------------------------------------

const written = [];
for (let section = 0; section < SECTIONS.length; section += 1) {
  const g = new Canvas(STALL.w, STALL.h);
  stallSection(section)(g);
  bevel(g);
  outline(g);
  const path = `assets/merchant-room/merchant-stall-${SECTIONS[section]}.png`;
  savePNG(resolve(ROOT, path), g);
  console.log(`wrote ${path} (${STALL.w}x${STALL.h})`);
  written.push([SECTIONS[section], g]);
}

const shopkeeper = new Canvas(TRADER, TRADER);
trader(shopkeeper);
bevel(shopkeeper);
outline(shopkeeper);
savePNG(resolve(ROOT, 'assets/merchant-room/merchant.png'), shopkeeper);
console.log(`wrote assets/merchant-room/merchant.png (${TRADER}x${TRADER})`);
written.push(['trader', shopkeeper]);

// The stall has to read as one object, so the preview stitches the three cells
// back together next to the trader at the same 6x.
const flagIndex = process.argv.indexOf('--preview');
if (flagIndex !== -1) {
  const dir = resolve(process.argv[flagIndex + 1] || '/tmp/merchant');
  mkdirSync(dir, { recursive: true });
  const sheet = new Canvas(STALL.w * 3, STALL.h);
  for (let i = 0; i < 3; i += 1) sheet.blit(written[i][1], i * STALL.w, 0);
  const { canvas: pv, data } = preview(sheet, 6);
  pv.d.set(data);
  savePNG(resolve(dir, 'stall-6x.png'), pv);

  const pair = new Canvas(STALL.w * 3 + TRADER, STALL.h);
  pair.blit(sheet, 0, 0);
  pair.blit(shopkeeper, STALL.w * 3, STALL.h - TRADER);
  const { canvas: pv2, data: d2 } = preview(pair, 6);
  pv2.d.set(d2);
  savePNG(resolve(dir, 'merchant-6x.png'), pv2);
  console.log(`preview ${resolve(dir, 'merchant-6x.png')}`);
}
