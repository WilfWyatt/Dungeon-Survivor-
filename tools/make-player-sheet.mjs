// Generates assets/sprites/player.png.
//
// The recovered player sheet was inconsistent: the left-facing block had two
// frames 5-7px higher and ~35% denser than the other two, so walking left made
// the knight jump and grow. Drawing the sheet from a single parametric body
// makes every frame share one baseline, one silhouette and one palette.
//
// Layout matches the rest of the art set: 16 cols x 3 rows of 32x32,
// column = direction * 4 + frame, rows = idle / walk / strike.
//
//   node tools/make-player-sheet.mjs [output] [--preview out.png]

import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const CELL = 32;
const COLS = 16;
const ROWS = 3;

// Tones are separated on purpose: bright helm, dark tunic, red cloth. Sharing
// one steel tone across helm/torso/shield is what made the first pass read as
// a single grey lump.
const C = {
  outline: [20, 16, 26, 255],
  helmHi: [204, 216, 232, 255],
  helm: [160, 174, 194, 255],
  helmLo: [104, 118, 140, 255],
  visor: [14, 12, 20, 255],
  body: [60, 64, 86, 255],
  bodyLo: [38, 42, 58, 255],
  tabard: [154, 56, 52, 255],
  tabardLo: [104, 34, 32, 255],
  cape: [168, 62, 56, 255],
  capeLo: [116, 38, 34, 255],
  capeDeep: [76, 24, 22, 255],
  capeDev: [96, 30, 28, 255],
  leather: [124, 86, 54, 255],
  leatherLo: [78, 52, 32, 255],
  gold: [226, 178, 86, 255],
  goldLo: [150, 108, 44, 255],
  blade: [240, 246, 255, 255],
  bladeLo: [160, 176, 198, 255],
  shield: [188, 202, 220, 255],
  shieldLo: [116, 130, 152, 255],
};

class Cel {
  constructor(n = CELL) {
    this.n = n;
    this.d = new Uint8Array(n * n * 4);
  }

  px(x, y, c) {
    if (x < 0 || y < 0 || x >= this.n || y >= this.n) return;
    const i = (y * this.n + x) * 4;
    this.d[i] = c[0];
    this.d[i + 1] = c[1];
    this.d[i + 2] = c[2];
    this.d[i + 3] = 255;
  }

  rect(x, y, w, h, c) {
    for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) this.px(x + i, y + j, c);
  }

  // cx/cy are continuous: pass 16 for the boundary between columns 15 and 16.
  ellipse(cx, cy, rx, ry, c) {
    for (let y = 0; y < this.n; y += 1) {
      for (let x = 0; x < this.n; x += 1) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.px(x, y, c);
      }
    }
  }

  // Draws c only where a pixel is already opaque.
  over(cx, cy, rx, ry, c, test) {
    const probe = new Cel(this.n);
    probe.ellipse(cx, cy, rx, ry, c);
    for (let i = 0; i < this.d.length; i += 4) {
      if (probe.d[i + 3] && this.d[i + 3] && (!test || test((i / 4) % this.n, Math.floor(i / 4 / this.n)))) {
        this.d[i] = c[0];
        this.d[i + 1] = c[1];
        this.d[i + 2] = c[2];
      }
    }
  }

  // Lit top-left / shaded bottom-right on every part, so flat colour blocks get
  // the volume the hand-painted enemy sprites already have.
  bevel(lit = 1.15, shade = 0.8) {
    const src = this.d.slice();
    const a = (x, y) => (x < 0 || y < 0 || x >= this.n || y >= this.n ? 0 : src[(y * this.n + x) * 4 + 3]);
    for (let y = 0; y < this.n; y += 1) {
      for (let x = 0; x < this.n; x += 1) {
        const i = (y * this.n + x) * 4;
        if (!src[i + 3]) continue;
        const litEdge = !a(x - 1, y) || !a(x, y - 1);
        const shadeEdge = !a(x + 1, y) || !a(x, y + 1);
        if (litEdge === shadeEdge) continue;
        const f = litEdge ? lit : shade;
        this.d[i] = Math.min(255, Math.round(src[i] * f));
        this.d[i + 1] = Math.min(255, Math.round(src[i + 1] * f));
        this.d[i + 2] = Math.min(255, Math.round(src[i + 2] * f));
      }
    }
  }

  // 1px dark border around the silhouette, so every frame reads against stone.
  outline(c) {
    const src = this.d.slice();
    const at = (x, y) => (x < 0 || y < 0 || x >= this.n || y >= this.n ? 0 : src[(y * this.n + x) * 4 + 3]);
    for (let y = 0; y < this.n; y += 1) {
      for (let x = 0; x < this.n; x += 1) {
        if (at(x, y)) continue;
        if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) this.px(x, y, c);
      }
    }
  }

  mirror() {
    const out = new Cel(this.n);
    for (let y = 0; y < this.n; y += 1) {
      for (let x = 0; x < this.n; x += 1) {
        const from = (y * this.n + (this.n - 1 - x)) * 4;
        const to = (y * this.n + x) * 4;
        out.d[to] = this.d[from];
        out.d[to + 1] = this.d[from + 1];
        out.d[to + 2] = this.d[from + 2];
        out.d[to + 3] = this.d[from + 3];
      }
    }
    return out;
  }
}

// Every pose is built from the same numbers: boots on FEET, head centred on 16.
const FEET = 29;

// Four distinct walk poses. Frames 0 and 2 differ by which leg leads (the
// leading leg is drawn lighter), frames 1 and 3 by which boot is lifted, so
// no two frames of the cycle are the same image.
const WALK = [
  { lx: 11, rx: 18, liftL: 0, liftR: 0, lead: 'L' },
  { lx: 12, rx: 17, liftL: 1, liftR: 0, lead: 'L' },
  { lx: 11, rx: 18, liftL: 0, liftR: 0, lead: 'R' },
  { lx: 12, rx: 17, liftL: 0, liftR: 1, lead: 'R' },
];

function drawLeg(cel, x, top, bottom, light, lift) {
  cel.rect(x, top, 3, bottom - top + 1 - lift, light ? C.leather : C.leatherLo);
  cel.rect(x, bottom - 1 - lift, 3, 2, C.leatherLo);
}

function drawKnight(cel, dir, row, frame) {
  const walking = row === 1;
  const striking = row === 2;
  const side = dir === 'right';
  const back = dir === 'up';

  const pose = walking ? WALK[frame] : { lx: 12, rx: 17, liftL: 0, liftR: 0, lead: null };
  const bob = walking && (frame === 1 || frame === 3) ? -1 : 0;
  const lean = striking ? 1 : 0;

  const tX = side ? 12 : 11;
  const tW = side ? 9 : 10;
  const tTop = 13 + bob;

  // Cloak: a narrow drape, not a blob. Painted first so the tunic, arms and
  // legs cover all but its edges and hem.
  cel.rect(side ? 9 : 9, 12 + bob, side ? 5 : 14, 12, C.cape);
  cel.rect(side ? 9 : 9, 20 + bob, side ? 5 : 14, 4, C.capeDev);
  cel.rect(side ? 9 : 15, 12 + bob, 1, 12, C.capeLo);

  // Legs: always rooted on FEET, so the walk never floats.
  drawLeg(cel, pose.lx, 21 + bob, FEET, pose.lead === 'L', pose.liftL);
  drawLeg(cel, pose.rx, 21 + bob, FEET, pose.lead === 'R', pose.liftR);

  // Tunic.
  cel.rect(tX, tTop, tW, 9, C.body);
  cel.rect(tX, tTop, tW, 1, C.bodyLo);
  cel.rect(tX, tTop + 1, 1, 7, C.bodyLo);
  cel.rect(side ? tX + 4 : 14, tTop + 1, 4, 8, C.tabard);
  cel.rect(side ? tX + 4 : 14, tTop + 1, 1, 8, C.tabardLo);
  cel.rect(tX, 21 + bob, tW, 1, C.leatherLo);
  cel.rect(side ? tX + 4 : 15, 21 + bob, 2, 1, C.gold);

  if (back) {
    // From behind the cloak hides the tunic.
    cel.rect(tX, tTop, tW, 9, C.cape);
    cel.rect(tX, tTop, tW, 1, C.capeLo);
    cel.rect(tX + 4, tTop + 1, 2, 8, C.capeDev);
  }

  // Pauldrons.
  cel.rect(tX - 2, tTop, 3, 3, C.helmLo);
  cel.rect(tX - 2, tTop, 3, 1, C.helm);
  cel.rect(tX + tW - 1, tTop, 3, 3, C.helmLo);
  cel.rect(tX + tW - 1, tTop, 3, 1, C.helm);

  // Arms, so the gear has something to hang from.
  cel.rect(tX - 1, tTop + 3, 2, 5, C.leather);
  cel.rect(tX + tW - 1, tTop + 3, 2, 5, C.leather);

  // Head: great helm with a T-visor and a plume. The visor is what makes a
  // helmet read as a helmet at this size, so it gets three dark rows.
  const hy = 8 + bob;
  const hX = side ? 13 : 12;

  // plume first, so the helm covers where it meets the crown
  cel.rect(15, hy - 6, 2, 3, C.cape);
  cel.rect(15, hy - 6, 1, 3, C.capeLo);

  cel.rect(hX, hy - 4, 8, 2, C.helm);
  cel.rect(hX, hy - 3, 1, 4, C.helmHi);
  cel.rect(hX, hy - 2, 8, 1, C.visor);
  cel.rect(hX + 3, hy - 2, 2, 3, C.visor);
  cel.rect(hX, hy + 1, 8, 1, C.helmLo);
  cel.rect(hX + 1, hy + 2, 6, 1, C.helmLo);
  cel.rect(15, hy + 3, 2, 1, C.bodyLo); // neck

  if (back) {
    cel.rect(hX, hy - 2, 8, 3, C.helmLo);
    cel.rect(hX + 2, hy - 4, 4, 2, C.helm);
  } else if (side) {
    cel.rect(hX + 5, hy - 2, 3, 3, C.visor);
    cel.rect(hX + 4, hy - 3, 1, 4, C.helmLo);
  }

  // Gear: hands swap sides when the knight turns away.
  const gearFlip = back;
  const shieldX = side ? 20 : gearFlip ? 20 : 5;
  const swordX = side ? 9 : gearFlip ? 6 : 23;

  // Dark face with a gold rim: a bright shield the same tone as the helm made
  // two grey blobs competing for the eye.
  const shieldY = 18 + bob + lean;
  cel.ellipse(shieldX + 3, shieldY, 3.8, 4.2, C.gold);
  cel.ellipse(shieldX + 3, shieldY, 3, 3.4, C.body);
  cel.ellipse(shieldX + 3, shieldY, 1.2, 1.3, C.gold);

  const handY = 17 + bob;
  if (striking) {
    const dirn = gearFlip ? -1 : 1;
    const startX = gearFlip ? 14 : 19;
    for (let i = 0; i < 8; i += 1) {
      cel.rect(startX + dirn * i, handY - 1 + Math.floor(i / 3), 1, 2, i < 6 ? C.blade : C.bladeLo);
    }
    cel.rect(gearFlip ? 14 : 21, handY, 2, 3, C.gold);
  } else {
    cel.px(swordX + 1, 9 + bob, C.blade); // tapered point
    cel.rect(swordX, 10 + bob, 2, 8, C.blade);
    cel.rect(swordX + 1, 10 + bob, 1, 8, C.bladeLo);
    cel.rect(swordX - 1, 18 + bob, 4, 1, C.gold); // crossguard
    cel.rect(swordX, 19 + bob, 2, 2, C.leather); // grip
    cel.rect(swordX, 21 + bob, 2, 1, C.gold); // pommel
  }
}

function buildCel(dir, row, frame) {
  if (dir === 'left') return buildCel('right', row, frame).mirror();
  const cel = new Cel();
  drawKnight(cel, dir, row, frame);
  cel.bevel();
  cel.outline(C.outline);
  return cel;
}

// --- sheet ----------------------------------------------------------------
const sheet = new Cel(CELL);
const width = CELL * COLS;
const height = CELL * ROWS;
const data = new Uint8Array(width * height * 4);
const dirs = ['down', 'up', 'right', 'left'];

const report = [];
for (let row = 0; row < ROWS; row += 1) {
  for (let d = 0; d < 4; d += 1) {
    for (let f = 0; f < 4; f += 1) {
      const cel = buildCel(dirs[d], row, f);
      const ox = (d * 4 + f) * CELL;
      const oy = row * CELL;
      let minX = 99, minY = 99, maxX = -1, maxY = -1, opaque = 0;
      for (let y = 0; y < CELL; y += 1) {
        for (let x = 0; x < CELL; x += 1) {
          const si = (y * CELL + x) * 4;
          if (!cel.d[si + 3]) continue;
          opaque += 1;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          const di = ((oy + y) * width + ox + x) * 4;
          data[di] = cel.d[si];
          data[di + 1] = cel.d[si + 1];
          data[di + 2] = cel.d[si + 2];
          data[di + 3] = 255;
        }
      }
      report.push({ cell: `r${row} ${dirs[d]}${f}`, h: maxY - minY + 1, y0: minY, px: opaque });
    }
  }
}

// --- png ------------------------------------------------------------------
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

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, '..', 'assets', 'sprites', 'player.png');
writeFileSync(out, encodePNG(width, height, data));
console.log(`wrote ${out} (${width}x${height})`);

// Consistency check: every frame of a row must share a baseline and height.
for (let row = 0; row < ROWS; row += 1) {
  for (const dir of dirs) {
    const frames = report.filter((r) => r.cell.startsWith(`r${row} ${dir}`));
    const hs = frames.map((f) => f.h);
    const y0s = frames.map((f) => f.y0);
    const px = frames.map((f) => f.px);
    const okH = Math.max(...hs) - Math.min(...hs) <= 1;
    const okY = Math.max(...y0s) - Math.min(...y0s) <= 1;
    const okPx = (Math.max(...px) - Math.min(...px)) / Math.max(...px) < 0.15;
    console.log(
      `r${row} ${dir.padEnd(5)} h=${hs.join(',')} y0=${y0s.join(',')} px=${px.join(',')} ` +
        `${okH && okY && okPx ? 'ok' : 'INCONSISTENT'}`,
    );
  }
}

// --- optional 3x preview on a checkerboard --------------------------------
const previewFlag = process.argv.indexOf('--preview');
if (previewFlag !== -1) {
  const scale = 3;
  const pw = width * scale;
  const ph = height * scale;
  const pv = new Uint8Array(pw * ph * 4);
  for (let y = 0; y < ph; y += 1) {
    for (let x = 0; x < pw; x += 1) {
      const sx = Math.floor(x / scale);
      const sy = Math.floor(y / scale);
      const si = (sy * width + sx) * 4;
      const di = (y * pw + x) * 4;
      const checker = (Math.floor(x / 8) + Math.floor(y / 8)) % 2 ? 58 : 82;
      if (data[si + 3]) {
        pv[di] = data[si];
        pv[di + 1] = data[si + 1];
        pv[di + 2] = data[si + 2];
      } else {
        pv[di] = checker;
        pv[di + 1] = checker;
        pv[di + 2] = checker;
      }
      pv[di + 3] = 255;
    }
  }
  const previewPath = process.argv[previewFlag + 1];
  writeFileSync(previewPath, encodePNG(pw, ph, pv));
  console.log(`wrote ${previewPath} (${pw}x${ph})`);
}
