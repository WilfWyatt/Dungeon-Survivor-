// Generates the three enemy sheets: assets/sprites/{bat,goblin,skeleton}.png.
//
// Same layout and same kit as the knight: 16 cols x 6 rows of 32x32,
// column = direction * 4 + frame, row = idle / walk / strike / hurt / death A /
// death B. Every enemy is built from the shared ramps in pixel-kit.mjs, gets the
// same 1px ink outline, lit top-left and shaded bottom-right, so the whole cast
// is one family.
//
// The hurt and death rows repeat one pose across the four frames of a direction
// block: a recoil is a single beat and a corpse does not animate, so the
// renderer only ever samples frame 0 of those rows.
//
//   node tools/make-enemy-sheets.mjs [--preview dir]

import { Canvas, INK, RED, GOLD, GREEN, BONE, RUST, LEATHER, PLUM, STEEL, mix, preview, savePNG, sheet, reportRows, ROOT } from './pixel-kit.mjs';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const CELL = 32;
const COLS = 16;
const ROWS = 6;
const DIRS = ['down', 'up', 'right', 'left'];

// Four walk poses: which leg leads and whether the trailing foot is lifted.
// Frames 0/2 differ by lead leg, 1/3 by the lifted boot, so no two are equal.
const WALK = [
  { lead: 'L', lift: 0, bob: 0 },
  { lead: 'L', lift: 1, bob: -1 },
  { lead: 'R', lift: 0, bob: 0 },
  { lead: 'R', lift: 1, bob: -1 },
];
const IDLE = { lead: null, lift: 0, bob: 0 };

// --- goblin ----------------------------------------------------------------
// A hunched, big-headed skirmisher: green skin, leather vest, a short bow and a
// quiver. Shorter than the knight so it reads as a different silhouette, and
// the ears are the tell at one glance.

// out = -1 for the left ear (it points left), +1 for the right. y is the top of
// the root; the leaf sweeps out and slightly up from the side of the head.
function goblinEar(g, x, y, out) {
  g.poly(
    [
      [x, y + 1],
      [x + out * 5, y - 2],
      [x + out * 4, y + 3],
      [x, y + 5],
    ],
    GREEN.dim,
  );
  g.line(x + out * 2, y + 1, x + out * 4, y - 1, GREEN.lit, 1);
  g.px(x + out * 3, y + 2, GREEN.deep);
}

function goblinBow(g, x, top, bottom, tone) {
  // A short recurve: the arc bulges away from the body, the string runs straight.
  // The string is dark on purpose — a bright one reads as a spear haft.
  const span = bottom - top;
  for (let i = 0; i <= span; i += 1) {
    const t = i / span;
    const bow = Math.round(Math.sin(Math.PI * t) * 2.4);
    g.px(x + bow, top + i, tone.mid);
    g.px(x + bow + 1, top + i, tone.deep);
    g.px(x + bow - 1, top + i, INK);
    if (i % 3 === 1) g.px(x + bow, top + i, BONE.dim);
  }
  g.line(x, top, x, bottom, LEATHER.deep, 1);
  g.px(x, top - 1, BONE.mid);
  g.px(x, bottom + 1, BONE.mid);
}

function goblinHead(g, dir, bob, stunned = false) {
  const y = 10 + bob;

  if (dir === 'up') {
    // Back of the skull: no face, ears out sideways, a scruff of hair.
    g.ellipse(16, y - 1, 5.4, 4.8, GREEN.mid);
    g.rect(12, y - 5, 8, 2, GREEN.dim);
    g.rect(14, y - 6, 4, 1, GREEN.deep);
    goblinEar(g, 11, y - 3, -1);
    goblinEar(g, 21, y - 3, 1);
    g.rect(14, y + 3, 4, 2, GREEN.dim);
    return;
  }

  if (dir === 'right') {
    // A wedge of a skull, deepest at the back, with the nose as the rightmost
    // point. Drawn as a polygon so the profile has a direction at all — an
    // ellipse plus a muzzle reads as a green ball with a bump.
    g.poly(
      [
        [10, y - 4],
        [17, y - 5],
        [21, y - 2],
        [21, y + 2],
        [15, y + 5],
        [10, y + 3],
      ],
      GREEN.mid,
    );

    // Ear from the back of the skull, level with the eye and swept back.
    g.poly(
      [
        [12, y + 1],
        [6, y + 2],
        [8, y + 5],
        [12, y + 4],
      ],
      GREEN.mid,
    );
    g.line(11, y + 2, 7, y + 3, GREEN.lit, 1);
    g.px(9, y + 4, GREEN.deep);

    // Brow and a single eye under it, screwed shut if it has just been hit.
    g.rect(16, y - 3, 5, 1, GREEN.dim);
    if (stunned) {
      g.rect(18, y, 2, 1, INK);
    } else {
      g.rect(18, y - 1, 2, 2, GOLD.hi);
      g.px(19, y - 1, INK);
    }

    // Nose and jaw; the tusk pokes out past the lip.
    g.poly(
      [
        [19, y],
        [25, y + 2],
        [19, y + 3],
      ],
      GREEN.lit,
    );
    g.line(20, y + 2, 23, y + 2, GREEN.dim, 1);
    g.rect(17, y + 3, 5, 2, GREEN.dim);
    g.rect(19, y + 3, 3, 1, INK);
    g.px(22, y + 2, BONE.hi);
    g.px(22, y + 3, BONE.hi);
    return;
  }

  // Facing the camera: wide brow, two eyes, a flat nose and a row of tusks.
  g.ellipse(16, y - 1, 5.4, 4.8, GREEN.mid);
  goblinEar(g, 11, y - 3, -1);
  goblinEar(g, 21, y - 3, 1);
  g.rect(12, y - 4, 9, 1, GREEN.dim);
  g.rect(13, y - 3, 7, 1, GREEN.lit);

  if (stunned) {
    // Two ink slits do more for "that hurt" than any amount of extra shading.
    g.rect(12, y - 1, 3, 1, INK);
    g.rect(18, y - 1, 3, 1, INK);
  } else {
    g.rect(12, y - 2, 3, 2, GOLD.hi);
    g.rect(18, y - 2, 3, 2, GOLD.hi);
    g.px(13, y - 2, INK);
    g.px(19, y - 2, INK);
    g.px(14, y - 1, GOLD.mid);
    g.px(18, y - 1, GOLD.mid);
  }

  g.rect(15, y + 1, 3, 2, GREEN.lit);
  g.px(16, y + 2, GREEN.deep);

  // A narrow jaw with a hard ink mouth, then three tusks over it.
  g.rect(13, y + 4, 7, 2, GREEN.dim);
  g.rect(13, y + 4, 7, 1, INK);
  for (const tx of [13, 16, 19]) g.px(tx, y + 4, BONE.hi);
  g.px(14, y + 5, BONE.hi);
  g.px(18, y + 5, BONE.hi);
}

function drawGoblin(g, dir, row, frame) {
  const side = dir === 'right';
  const back = dir === 'up';
  const walking = row === 1;
  const striking = row === 2;
  const pose = walking ? WALK[frame] : IDLE;
  const bob = pose.bob + (striking ? -1 : 0);
  const lean = striking ? 1 : 0;

  const liftL = pose.lead === 'L' ? 0 : pose.lift;
  const liftR = pose.lead === 'R' ? 0 : pose.lift;

  // Quiver. Facing the camera it is hidden behind the goblin; from behind it
  // is the whole point of the back view, and in profile it peeks past the back.
  if (back) {
    for (let i = 0; i < 3; i += 1) {
      g.line(13 + i * 2, 16 + bob, 11 + i * 2, 8 + bob, LEATHER.mid, 1);
      g.px(11 + i * 2, 8 + bob, RED.hi);
      g.px(10 + i * 2, 9 + bob, RED.mid);
    }
    g.rect(11, 14 + bob, 8, 3, LEATHER.dim);
    g.rect(12, 14 + bob, 6, 1, LEATHER.lit);
  } else if (side) {
    for (let i = 0; i < 2; i += 1) {
      g.line(14 + i * 2, 17 + bob, 11 + i * 2, 11 + bob, LEATHER.mid, 1);
      g.px(11 + i * 2, 11 + bob, RED.hi);
    }
    g.rect(11, 15 + bob, 4, 3, LEATHER.dim);
    g.rect(11, 15 + bob, 4, 1, LEATHER.lit);
  }

  // Legs, rooted on FEET.
  const feet = 29;
  const legTop = 23 + bob;
  g.rect(12 + (pose.lead === 'R' ? 0 : 1), legTop, 3, feet - legTop - liftL, GREEN.mid);
  g.rect(18 - (pose.lead === 'L' ? 0 : 1), legTop, 3, feet - legTop - liftR, GREEN.dim);
  g.rect(11, feet - 2 - liftL, 4, 2, LEATHER.dim);
  g.rect(18, feet - 2 - liftR, 4, 2, LEATHER.deep);

  // Hunched torso.
  const tTop = 15 + bob;
  g.rect(12, tTop, 9, 9, LEATHER.lit);
  g.rect(12, tTop, 9, 1, LEATHER.hi);
  g.rect(12, tTop + 1, 1, 7, LEATHER.mid);
  g.rect(20, tTop + 1, 1, 7, LEATHER.dim);
  if (!back) {
    // Chest strap and a bone charm: two accents so it is not a brown lump.
    g.line(13, tTop + 1, 19, tTop + 6, LEATHER.dim, 1);
    g.rect(14, tTop + 5, 2, 2, BONE.mid);
    g.rect(15, tTop + 2, 3, 3, GREEN.dim);
  } else {
    g.rect(15, tTop + 1, 3, 7, LEATHER.deep);
    g.rect(12, tTop + 3, 9, 1, LEATHER.mid);
  }
  g.rect(12, tTop + 8, 9, 2, LEATHER.deep);
  g.rect(12, tTop + 8, 9, 1, LEATHER.mid);

  // Arms.
  const armY = tTop + 3;
  if (side) {
    g.line(14, armY, 21 + lean, armY + 5, GREEN.mid, 2);
    g.rect(21 + lean, armY + 4, 2, 2, GREEN.lit);
  } else {
    g.line(12, armY, 10 + lean, armY + 5, GREEN.mid, 2);
    g.line(20, armY, 22 + lean, armY + 5, GREEN.dim, 2);
    g.rect(9 + lean, armY + 4, 2, 2, GREEN.lit);
    g.rect(22 + lean, armY + 4, 2, 2, GREEN.lit);
  }

  goblinHead(g, dir, bob);

  // The bow: held out in front of the shooting hand, raised on the strike frame.
  // In profile it sits below the nose, or it covers the only thing that says
  // which way the goblin is facing.
  if (side) {
    goblinBow(g, 24, 13 + bob + (striking ? -4 : 0), 24 + bob + (striking ? -4 : 0), LEATHER);
  } else {
    goblinBow(g, 24, 12 + bob + (striking ? -3 : 0), 25 + bob + (striking ? -3 : 0), LEATHER);
  }

  if (striking) {
    // A nocked arrow across the grip, so the shot has a visual source.
    g.line(16, 17 + bob, 26, 15 + bob, BONE.lit, 1);
    g.px(26, 15 + bob, STEEL.hi);
    g.px(15, 17 + bob, RED.hi);
    g.px(14, 18 + bob, RED.mid);
  }
}

// --- skeleton --------------------------------------------------------------
// Taller and thinner than the knight, all bone with a rusted blade and a scrap
// of red cloth. The red eye pinpricks are the only colour in the skull, which
// is what makes it read as alive at 32px.

function skeletonHead(g, dir, bob, stunned = false) {
  const y = 8 + bob;

  if (dir === 'up') {
    // The occiput: a smooth dome with the jaw hinge tucked under it. No face,
    // so the ink has to come from the hinge sockets and the neck.
    g.ellipse(16, y, 4.2, 4, BONE.mid);
    g.rect(14, y - 3, 4, 1, BONE.hi);
    g.rect(12, y + 1, 2, 2, BONE.dim);
    g.rect(18, y + 1, 2, 2, BONE.dim);
    g.rect(15, y + 3, 2, 2, BONE.deep);
    return;
  }

  if (dir === 'right') {
    // Profile: one socket under a deep brow, and a jaw hanging past the cranium.
    g.ellipse(15, y, 4, 3.8, BONE.mid);
    g.rect(13, y - 3, 5, 1, BONE.hi);
    g.rect(16, y - 2, 3, 1, BONE.lit);
    g.rect(17, y - 1, 2, 2, INK);
    if (!stunned) g.px(18, y - 1, RED.hi);
    g.rect(14, y + 1, 2, 1, BONE.deep);
    g.poly(
      [
        [17, y + 2],
        [23, y + 2],
        [22, y + 5],
        [16, y + 5],
      ],
      BONE.lit,
    );
    g.line(18, y + 3, 22, y + 3, INK, 1);
    g.px(19, y + 4, INK);
    g.px(21, y + 4, INK);
    return;
  }

  // Front: sockets, a nasal cavity and a grin. Ink carries the skull at this
  // size — without it a bone ramp just reads as a pale ball.
  g.ellipse(16, y, 4.4, 4, BONE.mid);
  g.rect(13, y - 4, 6, 1, BONE.hi);
  g.rect(12, y - 2, 8, 1, BONE.lit);
  g.rect(13, y - 1, 2, 2, INK);
  g.rect(17, y - 1, 2, 2, INK);
  // The eye lights go out when it is reeling, and the jaw drops open.
  if (!stunned) {
    g.px(13, y - 1, RED.hi);
    g.px(17, y - 1, RED.hi);
  }
  g.rect(16, y + 1, 1, 2, INK);
  g.rect(13, y + 3, 6, stunned ? 2 : 1, INK);
  g.rect(13, y + 4, 6, 2, BONE.dim);
  for (const tx of [13, 15, 17]) g.rect(tx, y + 4, 1, 2, BONE.lit);
  g.rect(14, y + 6, 4, 1, BONE.deep);
}

function drawSkeleton(g, dir, row, frame) {
  const side = dir === 'right';
  const back = dir === 'up';
  const walking = row === 1;
  const striking = row === 2;
  const pose = walking ? WALK[frame] : IDLE;
  const bob = pose.bob + (striking ? -1 : 0);

  const liftL = pose.lead === 'L' ? 0 : pose.lift;
  const liftR = pose.lead === 'R' ? 0 : pose.lift;

  const feet = 29;
  const hip = 22 + bob;
  const shoulder = 15 + bob;

  // Legs: one bone each with an ink knee, so the two legs never merge into a
  // single pale column.
  const legs = [
    { x: 13, lift: liftL, tone: BONE.lit },
    { x: 18, lift: liftR, tone: BONE.mid },
  ];
  for (const leg of legs) {
    g.rect(leg.x, hip + 1, 2, feet - leg.lift - hip - 3, leg.tone);
    g.rect(leg.x, feet - 2 - leg.lift, 3, 2, BONE.dim);
    g.rect(leg.x, feet - 2 - leg.lift, 3, 1, BONE.mid);
    g.px(leg.x, hip + 3, BONE.deep);
  }

  // Pelvis: a ring with ink sockets where the legs hang, then a scrap of tabard.
  g.rect(12, hip - 1, 8, 3, BONE.mid);
  g.rect(12, hip - 1, 8, 1, BONE.lit);
  g.rect(13, hip + 1, 1, 1, BONE.deep);
  g.rect(18, hip + 1, 1, 1, BONE.deep);
  g.rect(12, hip + 2, 8, 4, RED.lo);
  g.rect(12, hip + 2, 8, 1, RED.mid);
  g.rect(12, hip + 2, 1, 4, RED.deep);
  g.px(15, hip + 5, RED.deep);
  g.px(17, hip + 5, RED.deep);

  // Ribcage: a dark cavity with light ribs laid over it. At 32px a chest of
  // bone-on-bone is mush; the ink between the ribs is what makes it a ribcage.
  if (back) {
    g.rect(12, shoulder, 8, hip - shoulder, BONE.dim);
    g.rect(12, shoulder, 8, 1, BONE.lit);
    g.rect(15, shoulder + 1, 2, hip - shoulder - 1, BONE.mid);
    g.rect(12, shoulder + 2, 2, 3, BONE.lit);
    g.rect(18, shoulder + 2, 2, 3, BONE.lit);
    g.rect(12, shoulder + 5, 8, 1, BONE.deep);
    g.rect(14, shoulder - 1, 4, 1, BONE.deep);
  } else {
    g.rect(12, shoulder, 8, hip - shoulder, BONE.deep);
    g.rect(12, shoulder, 8, 1, BONE.hi);
    for (const y of [shoulder + 2, shoulder + 4, shoulder + 6]) {
      g.rect(11, y, 4, 1, BONE.lit);
      g.rect(17, y, 4, 1, BONE.lit);
      g.px(11, y, BONE.mid);
      g.px(20, y, BONE.mid);
    }
    g.rect(15, shoulder + 1, 2, hip - shoulder - 1, BONE.mid);
    g.rect(15, shoulder + 1, 1, hip - shoulder - 1, BONE.lit);
  }

  // Arms: thin bones with a shoulder ball and a hand, so they read as limbs
  // rather than slabs of bone beside the ribs.
  const handY = shoulder + 7;
  if (side) {
    g.rect(14, shoulder, 2, 2, BONE.lit);
    g.rect(15, shoulder + 2, 3, 5, BONE.dim);
    g.rect(20, handY, 2, 2, BONE.lit);
  } else {
    g.rect(10, shoulder, 2, 2, BONE.lit);
    g.rect(19, shoulder, 2, 2, BONE.lit);
    g.rect(10, shoulder + 2, 2, 5, BONE.dim);
    g.rect(20, shoulder + 2, 2, 5, BONE.dim);
    g.rect(9, handY, 3, 2, BONE.lit);
    g.rect(20, handY, 3, 2, BONE.lit);
  }

  skeletonHead(g, dir, bob);

  // The blade: a rusted arming sword. A dark body with one offset bright edge
  // is the only way a narrow blade reads at all against stone.
  if (striking) {
    g.line(24, handY, 20, shoulder - 6, STEEL.dim, 2);
    g.line(23, handY - 1, 19, shoulder - 7, STEEL.hi, 1);
    g.rect(20, shoulder - 1, 5, 1, RUST.mid);
  } else {
    const hx = side ? 21 : 23;
    g.line(hx, handY, hx + 4, handY + 5, STEEL.dim, 2);
    g.line(hx, handY - 1, hx + 4, handY + 4, STEEL.hi, 1);
    g.px(hx + 5, handY + 5, STEEL.hi);
    g.rect(hx - 2, handY - 1, 4, 1, RUST.mid);
  }
}

// --- bat -------------------------------------------------------------------
// Symmetric silhouette, so the sheet repeats one flap cycle in every direction
// block and the renderer only ever samples the first four columns.

const FLAP = [
  { lift: 0, fold: 0 },
  { lift: 4, fold: -1 },
  { lift: -4, fold: 1 },
  { lift: 2, fold: 0 },
];

function batWing(g, frame, side) {
  const flap = FLAP[frame].lift;
  const sign = side ? -1 : 1;
  const x = (n) => 16 + sign * n;

  const shoulder = [x(3), 17];
  const elbow = [x(9), 15 - Math.round(flap * 0.55)];
  const tip = [x(14.4), 9 - flap];

  // Trailing edge: three finger tips with the membrane scalloped in between,
  // so the wing reads as skin stretched over bones and not a red triangle.
  const trail = [
    [x(12.5), 17 - Math.round(flap * 0.4)],
    [x(11), 13.5 - Math.round(flap * 0.3)],
    [x(9.5), 19 - Math.round(flap * 0.3)],
    [x(8), 15.5],
    [x(6), 21.5],
    [x(4.5), 18],
    [x(2), 21],
  ];

  g.poly([shoulder, elbow, tip, ...trail], RED.mid);
  // A lit inner membrane and a shaded outer one: flat red has no bone under it.
  g.poly([shoulder, elbow, [x(8), 15.5], [x(6), 19], [x(3.5), 17.5]], RED.hi);
  g.poly([elbow, tip, trail[0], trail[1]], RED.lo);

  // The ribs are what make it a wing.
  g.line(shoulder[0], shoulder[1], tip[0], tip[1], RED.lo, 1);
  g.line(elbow[0], elbow[1], trail[0][0], trail[0][1], RED.lo, 1);
  g.line(elbow[0], elbow[1], trail[2][0], trail[2][1], RED.deep, 1);
  g.line(shoulder[0], shoulder[1], elbow[0], elbow[1], RED.hi, 1);
  g.px(tip[0], tip[1], RED.hi);
}

function drawBat(g, dir, row, frame) {
  const striking = row === 2;
  const walking = row === 1;
  const flapFrame = walking ? frame : striking ? 1 : 0;
  const bob = striking ? -1 : 0;

  batWing(g, flapFrame, true);
  batWing(g, flapFrame, false);

  // Body: a small, heavy little teardrop with a hunched back.
  g.ellipse(16, 19 + bob, 3.6, 4.8, PLUM.mid);
  g.ellipse(16, 21 + bob, 2.6, 2.6, PLUM.dim);
  g.px(15, 15 + bob, PLUM.hi);

  // Head, ears and fangs.
  g.ellipse(16, 14 + bob, 3.2, 2.8, PLUM.lit);
  g.poly(
    [
      [13, 12 + bob],
      [12, 7 + bob],
      [15, 11 + bob],
    ],
    PLUM.mid,
  );
  g.poly(
    [
      [19, 12 + bob],
      [20, 7 + bob],
      [17, 11 + bob],
    ],
    PLUM.mid,
  );
  g.px(14, 13 + bob, RED.hi);
  g.px(18, 13 + bob, RED.hi);
  g.rect(15, 16 + bob, 1, 2, BONE.hi);
  g.rect(17, 16 + bob, 1, 2, BONE.hi);
  g.rect(15, 15 + bob, 3, 1, RED.deep);

  // Feet, tucked up in flight.
  g.line(14, 23 + bob, 13, 26 + bob, PLUM.deep, 1);
  g.line(18, 23 + bob, 19, 26 + bob, PLUM.deep, 1);

  if (striking) {
    // Wings swept back and a red flare at the claws: the dive tell.
    g.rect(13, 25 + bob, 1, 2, RED.hi);
    g.rect(18, 25 + bob, 1, 2, RED.hi);
  }
}

// --- hurt and death --------------------------------------------------------
// One pose each, repeated across the direction block. The recoil is built from
// the same parts as the walk so the character stays recognisable: legs brace,
// the body is thrown back off the blow, the arms fly out and the eyes shut.

function goblinHurt(g, dir) {
  const side = dir === 'right';
  const back = dir === 'up';

  // Planted wide, still taking the weight.
  g.rect(11, 21, 3, 8, GREEN.mid);
  g.rect(19, 21, 3, 8, GREEN.dim);
  g.rect(10, 28, 4, 2, LEATHER.dim);
  g.rect(19, 28, 4, 2, LEATHER.deep);

  // Torso thrown up and back, two pixels clear of the legs.
  g.rect(11, 12, 10, 10, LEATHER.lit);
  g.rect(11, 12, 10, 1, LEATHER.hi);
  g.rect(11, 13, 1, 8, LEATHER.mid);
  g.rect(20, 13, 1, 8, LEATHER.dim);
  g.rect(11, 21, 10, 2, LEATHER.deep);
  g.rect(11, 21, 10, 1, LEATHER.mid);
  if (back) {
    g.rect(14, 13, 3, 8, LEATHER.deep);
  } else {
    g.line(12, 13, 18, 18, LEATHER.dim, 1);
    g.rect(13, 18, 2, 2, BONE.mid);
  }

  // Arms flung wide and unevenly — one up, one down — so the recoil reads as a
  // body spun by the blow rather than a scarecrow.
  g.line(11, 15, 5, 11, GREEN.mid, 2);
  g.line(21, 15, 27, 19, GREEN.dim, 2);
  g.rect(3, 10, 3, 2, GREEN.lit);
  g.rect(27, 19, 3, 2, GREEN.lit);

  // Head snapped back on the neck.
  goblinHead(g, dir, -1, true);

  // The bow knocked loose of the grip and hanging low.
  goblinBow(g, side ? 25 : 26, 17, 24, LEATHER);
}

function goblinDeathA(g, dir) {
  const back = dir === 'up';

  // Knees folded under: only the shins and boots are left upright.
  g.rect(9, 24, 4, 5, GREEN.dim);
  g.rect(19, 24, 4, 5, GREEN.dim);
  g.rect(7, 27, 5, 2, LEATHER.dim);
  g.rect(20, 27, 5, 2, LEATHER.deep);

  // Torso sunk two pixels, hunched over the knees.
  const top = 17;
  g.rect(11, top, 10, 9, LEATHER.lit);
  g.rect(11, top, 10, 1, LEATHER.hi);
  g.rect(11, top + 1, 1, 7, LEATHER.mid);
  g.rect(20, top + 1, 1, 7, LEATHER.dim);
  g.rect(11, top + 7, 10, 2, LEATHER.deep);
  g.rect(11, top + 7, 10, 1, LEATHER.mid);
  if (back) {
    g.rect(14, top + 1, 3, 7, LEATHER.deep);
  } else {
    g.line(12, top + 1, 18, top + 6, LEATHER.dim, 1);
    g.rect(13, top + 5, 2, 2, BONE.mid);
  }

  // Arms hanging as dead weight, the bow dropped on the floor behind.
  g.line(11, top + 2, 8, top + 8, GREEN.dim, 2);
  g.line(21, top + 2, 24, top + 8, GREEN.dim, 2);
  g.px(7, top + 8, GREEN.mid);
  g.px(24, top + 8, GREEN.mid);
  g.line(26, 29, 30, 28, LEATHER.mid, 1);

  goblinHead(g, dir, 2, true);
}

function goblinDeathB(g, dir) {
  // A heap: the torso has collapsed into the legs.
  g.ellipse(16, 26, 9, 3.6, LEATHER.lit);
  g.rect(8, 25, 16, 4, LEATHER.lit);
  g.rect(8, 25, 16, 1, LEATHER.hi);
  g.rect(8, 28, 16, 1, LEATHER.deep);
  g.rect(11, 26, 10, 1, LEATHER.mid);

  // Limbs sticking out of the pile.
  g.rect(5, 27, 4, 2, GREEN.dim);
  g.rect(23, 27, 4, 2, GREEN.dim);
  g.rect(3, 25, 3, 2, GREEN.mid);
  g.rect(26, 25, 3, 2, GREEN.mid);

  // The head lolling forward over the mound, eyes shut.
  goblinHead(g, dir, 12, true);

  // The bow, fallen flat on the floor.
  g.line(1, 30, 7, 30, LEATHER.mid, 1);
  g.line(2, 29, 4, 30, LEATHER.dim, 1);
}

function skeletonHurt(g, dir) {
  // Legs braced, one knee turned out.
  g.rect(10, 22, 2, 7, BONE.lit);
  g.rect(19, 23, 2, 6, BONE.mid);
  g.rect(9, 27, 3, 2, BONE.dim);
  g.rect(19, 27, 3, 2, BONE.dim);
  g.px(10, 24, BONE.deep);

  // Pelvis tipped back, tabard swinging.
  g.rect(12, 19, 8, 3, BONE.mid);
  g.rect(12, 19, 8, 1, BONE.lit);
  g.rect(12, 22, 8, 4, RED.lo);
  g.rect(12, 22, 8, 1, RED.mid);

  // Ribcage shortened by the blow, with one bar knocked out of line.
  g.rect(12, 11, 8, 8, BONE.deep);
  g.rect(12, 11, 8, 1, BONE.hi);
  for (const y of [13, 15, 17]) {
    g.rect(11, y, 4, 1, BONE.lit);
    g.rect(17, y, 4, 1, BONE.lit);
    g.px(11, y, BONE.mid);
    g.px(20, y, BONE.mid);
  }
  g.rect(15, 12, 2, 7, BONE.mid);
  g.rect(17, 18, 4, 1, BONE.hi);
  g.px(21, 19, BONE.lit);

  // One arm thrown up, one dragged down: a body that has been spun.
  g.line(11, 12, 5, 8, BONE.dim, 2);
  g.line(20, 12, 26, 17, BONE.dim, 2);
  g.rect(3, 7, 3, 2, BONE.lit);
  g.rect(26, 17, 3, 2, BONE.lit);

  // Skull snapped back off the neck.
  skeletonHead(g, dir, -1, true);

  // The blade spun out of the grip and sticking in the floor.
  g.line(5, 26, 11, 30, STEEL.dim, 1);
  g.line(4, 25, 10, 29, STEEL.hi, 1);
  g.rect(10, 29, 5, 1, RUST.mid);
}

function skeletonDeathA(g, dir) {
  // Knees folded under and the skull dropped onto the chest, so the figure
  // gathers into the bottom of its own frame. At 32px that shift is the read;
  // the heap in the next row finishes the job.
  g.rect(11, 26, 2, 3, BONE.lit);
  g.rect(19, 26, 2, 3, BONE.mid);
  g.rect(10, 28, 3, 1, BONE.dim);
  g.rect(19, 28, 3, 1, BONE.dim);

  // Pelvis, and the torn tabard falling over the folded legs.
  g.rect(12, 23, 8, 3, BONE.mid);
  g.rect(12, 23, 8, 1, BONE.lit);
  g.rect(12, 25, 8, 3, RED.lo);
  g.rect(12, 25, 8, 1, RED.mid);

  // Ribcage tipping forward, ribs sliding apart.
  g.rect(11, 14, 9, 9, BONE.deep);
  g.rect(11, 14, 9, 1, BONE.hi);
  for (const y of [16, 18, 20]) {
    g.rect(10, y, 4, 1, BONE.lit);
    g.rect(17, y, 4, 1, BONE.lit);
  }
  g.rect(15, 15, 2, 7, BONE.mid);
  g.rect(17, 21, 4, 1, BONE.lit);

  // Arms hanging dead at the sides.
  g.line(11, 16, 8, 23, BONE.dim, 2);
  g.line(20, 16, 23, 23, BONE.dim, 2);
  g.line(26, 28, 30, 30, STEEL.dim, 1);

  // Head dropped onto the chest.
  skeletonHead(g, dir, 4, true);
}

function skeletonDeathB(g, dir) {
  // A skull and a scatter of bone: the whole skeleton, undone.
  skeletonHead(g, dir, 12, true);

  // Ribs, snapped and lying in a fan on the floor.
  g.rect(5, 28, 8, 1, BONE.lit);
  g.rect(13, 29, 9, 1, BONE.mid);
  g.rect(3, 30, 7, 1, BONE.dim);
  g.px(6, 27, BONE.mid);
  g.px(21, 28, BONE.dim);

  // Pelvis on its side, and a scrap of the tabard.
  g.rect(23, 26, 5, 3, BONE.mid);
  g.rect(23, 26, 5, 1, BONE.lit);
  g.rect(23, 29, 6, 2, RED.lo);
  g.rect(23, 29, 6, 1, RED.mid);

  // The sword, flat on the stone.
  g.rect(2, 24, 8, 1, STEEL.dim);
  g.rect(2, 23, 7, 1, STEEL.hi);
  g.rect(10, 23, 3, 2, RUST.mid);
}

// Bat wings have no folded pose in the flap cycle, so the hurt and death cels
// close them into a small crumpled leaf instead.
function batFoldWing(g, side, droop) {
  const sign = side ? -1 : 1;
  const x = (n) => 16 + sign * n;
  g.poly(
    [
      [x(2), 16],
      [x(7), 17 + droop],
      [x(6), 23 + droop],
      [x(2), 22],
    ],
    PLUM.dim,
  );
  g.poly(
    [
      [x(2), 17],
      [x(5), 18 + droop],
      [x(5), 21 + droop],
      [x(2), 21],
    ],
    PLUM.mid,
  );
  g.line(x(2), 17, x(6), 22 + droop, PLUM.deep, 1);
  g.px(x(7), 18 + droop, PLUM.mid);
}

function batHurt(g) {
  batFoldWing(g, true, 0);
  batFoldWing(g, false, 0);

  // Curled round the blow.
  g.ellipse(16, 18, 4, 4.6, PLUM.mid);
  g.ellipse(16, 20, 3, 2.6, PLUM.dim);
  g.ellipse(16, 13, 3.2, 2.8, PLUM.lit);

  // Ears flattened back, eyes screwed shut.
  g.poly(
    [
      [13, 11],
      [12, 8],
      [15, 11],
    ],
    PLUM.mid,
  );
  g.poly(
    [
      [19, 11],
      [20, 8],
      [17, 11],
    ],
    PLUM.mid,
  );
  g.px(14, 13, INK);
  g.px(18, 13, INK);
  g.rect(15, 15, 3, 1, RED.deep);

  // Feet clenched.
  g.line(14, 22, 13, 25, PLUM.deep, 1);
  g.line(18, 22, 19, 25, PLUM.deep, 1);
}

function batDeathA(g) {
  batFoldWing(g, true, 3);
  batFoldWing(g, false, 3);

  // Dropping: the body has slid down its own wings.
  g.ellipse(16, 22, 4, 4.4, PLUM.mid);
  g.ellipse(16, 24, 3, 2.4, PLUM.dim);
  g.ellipse(16, 17, 3, 2.6, PLUM.lit);
  g.px(14, 17, INK);
  g.px(18, 17, INK);
  g.line(14, 25, 13, 28, PLUM.deep, 1);
  g.line(18, 25, 19, 28, PLUM.deep, 1);
}

function batDeathB(g) {
  // One wing splayed on the floor, the other folded over the body.
  g.poly(
    [
      [16, 26],
      [26, 22],
      [30, 27],
      [24, 29],
      [17, 30],
    ],
    RED.lo,
  );
  g.poly(
    [
      [16, 26],
      [24, 23],
      [27, 27],
      [22, 28],
    ],
    RED.mid,
  );
  g.line(17, 26, 26, 23, RED.deep, 1);
  g.line(18, 27, 23, 25, RED.lo, 1);

  // The body, flattened.
  g.ellipse(14, 26, 5, 3, PLUM.mid);
  g.ellipse(13, 27, 3.4, 2.2, PLUM.dim);
  g.px(13, 25, PLUM.lit);

  // Head tucked down at the left, ears limp.
  g.ellipse(9, 26, 2.8, 2.4, PLUM.lit);
  g.poly(
    [
      [7, 25],
      [5, 22],
      [9, 24],
    ],
    PLUM.mid,
  );
  g.poly(
    [
      [11, 25],
      [13, 22],
      [11, 24],
    ],
    PLUM.mid,
  );
  g.px(8, 26, INK);
  g.px(10, 26, INK);
}

// --- sheet -----------------------------------------------------------------
const HURT_ROW = 3;
const DEATH_A_ROW = 4;
const DEATH_B_ROW = 5;

function build(kind, dir, row, frame) {
  const facing = dir === 'left' ? 'right' : dir;
  const cel = new Canvas(CELL, CELL);

  if (row === HURT_ROW || row === DEATH_A_ROW || row === DEATH_B_ROW) {
    const pose = row === HURT_ROW ? 'hurt' : row === DEATH_A_ROW ? 'deathA' : 'deathB';
    if (kind === 'goblin') {
      if (pose === 'hurt') goblinHurt(cel, facing);
      else if (pose === 'deathA') goblinDeathA(cel, facing);
      else goblinDeathB(cel, facing);
    } else if (kind === 'skeleton') {
      if (pose === 'hurt') skeletonHurt(cel, facing);
      else if (pose === 'deathA') skeletonDeathA(cel, facing);
      else skeletonDeathB(cel, facing);
    } else {
      if (pose === 'hurt') batHurt(cel);
      else if (pose === 'deathA') batDeathA(cel);
      else batDeathB(cel);
    }
    return dir === 'left' ? cel.mirror() : cel;
  }

  const draw = kind === 'goblin' ? drawGoblin : kind === 'skeleton' ? drawSkeleton : drawBat;
  draw(cel, facing, row, frame);
  return dir === 'left' ? cel.mirror() : cel;
}

const outputs = [
  ['bat', 'assets/sprites/bat.png'],
  ['goblin', 'assets/sprites/goblin.png'],
  ['skeleton', 'assets/sprites/skeleton.png'],
];

const previews = [];

for (const [kind, path] of outputs) {
  console.log(kind);
  const { canvas, report } = sheet({
    cols: COLS,
    rows: ROWS,
    cell: CELL,
    path,
    draw: (cel, col, row) => {
      // A bat has no meaningful facing, so every block repeats the same cycle.
      const dir = kind === 'bat' ? DIRS[0] : DIRS[Math.floor(col / 4)];
      const frame = col % 4;
      const drawn = build(kind, dir, row, frame);
      cel.blit(drawn, 0, 0);
    },
  });
  reportRows(report, COLS, ROWS, 4, 4);
  previews.push([kind, canvas]);
}

// --- optional preview ------------------------------------------------------
const flagIndex = process.argv.indexOf('--preview');
if (flagIndex !== -1) {
  const dir = resolve(process.argv[flagIndex + 1] || '/tmp/enemies');
  mkdirSync(dir, { recursive: true });
  for (const [kind, canvas] of previews) {
    const { canvas: pv, data } = preview(canvas, 3);
    pv.d.set(data);
    const out = resolve(dir, `${kind}-sheet-3x.png`);
    savePNG(out, pv);
    console.log(`preview ${out}`);
  }
  console.log(`assets root ${ROOT}`);
}
