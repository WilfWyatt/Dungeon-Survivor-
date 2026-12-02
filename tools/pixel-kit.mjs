// Shared drawing kit for the art generators: a small RGBA canvas, a pixel
// bevel/outline pass and a PNG writer, so every sprite in the game is built
// from the same bones as the knight. No dependencies.
//
//   import { Canvas, INK, RED, bevel, outline, encodePNG } from './pixel-kit.mjs';

import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// The outline every silhouette on the board uses.
export const INK = [20, 16, 26, 255];

// The knight's own ramps, shared so characters and scenery read as one set.
export const STEEL = {
  hi: [204, 216, 232, 255],
  lit: [160, 174, 194, 255],
  mid: [110, 124, 148, 255],
  dim: [74, 84, 106, 255],
  deep: [46, 52, 72, 255],
  pit: [28, 30, 44, 255],
  void: [16, 14, 24, 255],
};

export const RED = {
  hi: [182, 72, 64, 255],
  mid: [154, 56, 52, 255],
  lo: [104, 34, 32, 255],
  deep: [70, 22, 20, 255],
};

export const GOLD = {
  hi: [246, 210, 128, 255],
  mid: [226, 178, 86, 255],
  lo: [150, 108, 44, 255],
  deep: [92, 64, 26, 255],
};

export const GREEN = {
  hi: [168, 206, 124, 255],
  lit: [126, 172, 92, 255],
  mid: [88, 132, 66, 255],
  dim: [58, 96, 48, 255],
  deep: [36, 64, 36, 255],
};

// Bone sits a step below white: the bevel pass brightens every edge by 1.14,
// and a white ramp turns the whole skull into one lit blob at 32px.
export const BONE = {
  hi: [234, 228, 206, 255],
  lit: [204, 194, 168, 255],
  mid: [166, 156, 130, 255],
  dim: [122, 114, 94, 255],
  deep: [80, 74, 62, 255],
};

export const RUST = {
  hi: [196, 146, 104, 255],
  lit: [160, 112, 78, 255],
  mid: [118, 80, 56, 255],
  dim: [82, 54, 38, 255],
  deep: [52, 34, 26, 255],
};

export const LEATHER = {
  hi: [166, 120, 78, 255],
  lit: [124, 86, 54, 255],
  mid: [92, 62, 38, 255],
  dim: [60, 40, 26, 255],
  deep: [38, 25, 18, 255],
};

export const PLUM = {
  hi: [138, 90, 126, 255],
  lit: [106, 66, 98, 255],
  mid: [76, 46, 74, 255],
  dim: [50, 30, 54, 255],
  deep: [32, 20, 38, 255],
};

export class Canvas {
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

  // cx/cy are continuous: pass 16 for the boundary between columns 15 and 16.
  ellipse(cx, cy, rx, ry, c) {
    for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry); y += 1) {
      for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx); x += 1) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.px(x, y, c);
      }
    }
  }

  // A square-capped stroke, sampled so diagonal limbs stay 1-3px thick.
  line(x0, y0, x1, y1, c, width = 1) {
    const steps = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) * 2));
    const half = (width - 1) / 2;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      if (width === 1) this.px(Math.round(x), Math.round(y), c);
      else {
        for (let dy = -half; dy <= half; dy += 1) {
          for (let dx = -half; dx <= half; dx += 1) this.px(Math.round(x + dx), Math.round(y + dy), c);
        }
      }
    }
  }

  // Even-odd scanline fill. Points are [x, y] in pixel space.
  poly(points, c) {
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [, y] of points) {
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    for (let y = Math.floor(minY); y <= Math.ceil(maxY); y += 1) {
      const cy = y + 0.5;
      const hits = [];
      for (let i = 0; i < points.length; i += 1) {
        const [ax, ay] = points[i];
        const [bx, by] = points[(i + 1) % points.length];
        if (ay === by) continue;
        if (cy >= Math.min(ay, by) && cy < Math.max(ay, by)) {
          hits.push(ax + ((cy - ay) / (by - ay)) * (bx - ax));
        }
      }
      hits.sort((a, b) => a - b);
      for (let i = 0; i + 1 < hits.length; i += 2) {
        for (let x = Math.round(hits[i]); x < Math.round(hits[i + 1]); x += 1) this.px(x, y, c);
      }
    }
  }

  blit(source, ox, oy) {
    for (let y = 0; y < source.h; y += 1) {
      for (let x = 0; x < source.w; x += 1) {
        const i = (y * source.w + x) * 4;
        if (!source.d[i + 3]) continue;
        this.px(ox + x, oy + y, [source.d[i], source.d[i + 1], source.d[i + 2], source.d[i + 3]]);
      }
    }
  }

  mirror() {
    const out = new Canvas(this.w, this.h);
    for (let y = 0; y < this.h; y += 1) {
      for (let x = 0; x < this.w; x += 1) {
        const from = (y * this.w + (this.w - 1 - x)) * 4;
        const to = (y * this.w + x) * 4;
        out.d[to] = this.d[from];
        out.d[to + 1] = this.d[from + 1];
        out.d[to + 2] = this.d[from + 2];
        out.d[to + 3] = this.d[from + 3];
      }
    }
    return out;
  }

  bounds() {
    let minX = this.w, minY = this.h, maxX = -1, maxY = -1, opaque = 0;
    for (let y = 0; y < this.h; y += 1) {
      for (let x = 0; x < this.w; x += 1) {
        if (!this.d[(y * this.w + x) * 4 + 3]) continue;
        opaque += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    return { minX, minY, maxX, maxY, opaque, h: maxY - minY + 1, w: maxX - minX + 1 };
  }
}

// Small, deterministic PRNG: the sheets are art, so they have to be reproducible.
export function rng(seed) {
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

export function mix(a, b, t) {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
    255,
  ];
}

// Lit top-left / shaded bottom-right on every opaque pixel that touches the
// silhouette edge, so a flat colour block gets the volume the knight has.
export function bevel(g, lit = 1.14, shade = 0.82) {
  const src = g.d.slice();
  const a = (x, y) => (x < 0 || y < 0 || x >= g.w || y >= g.h ? 0 : src[(y * g.w + x) * 4 + 3]);
  for (let y = 0; y < g.h; y += 1) {
    for (let x = 0; x < g.w; x += 1) {
      const i = (y * g.w + x) * 4;
      if (!src[i + 3]) continue;
      const litEdge = !a(x - 1, y) || !a(x, y - 1);
      const shadeEdge = !a(x + 1, y) || !a(x, y + 1);
      if (litEdge === shadeEdge) continue;
      const f = litEdge ? lit : shade;
      g.d[i] = Math.min(255, Math.round(src[i] * f));
      g.d[i + 1] = Math.min(255, Math.round(src[i + 1] * f));
      g.d[i + 2] = Math.min(255, Math.round(src[i + 2] * f));
    }
  }
}

// 1px ink border around the silhouette, so every sprite reads against stone.
export function outline(g, c = INK) {
  const src = g.d.slice();
  const at = (x, y) => (x < 0 || y < 0 || x >= g.w || y >= g.h ? 0 : src[(y * g.w + x) * 4 + 3]);
  for (let y = 0; y < g.h; y += 1) {
    for (let x = 0; x < g.w; x += 1) {
      if (at(x, y)) continue;
      if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) g.px(x, y, c);
    }
  }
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

export function encodePNG(w, h, rgba) {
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

export function savePNG(path, canvas) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, encodePNG(canvas.w, canvas.h, canvas.d));
}

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Nearest-neighbour upscale on a checkerboard, for eyeballing a sprite.
export function preview(canvas, scale = 3) {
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
      pv[di] = canvas.d[si + 3] ? canvas.d[si] : checker;
      pv[di + 1] = canvas.d[si + 3] ? canvas.d[si + 1] : checker;
      pv[di + 2] = canvas.d[si + 3] ? canvas.d[si + 2] : checker;
      pv[di + 3] = 255;
    }
  }
  return { canvas: new Canvas(pw, ph), data: pv };
}

// Builds a cols x rows sheet of `cell`-sized cels, passes each through the
// bevel/outline pass, writes it, and reports the per-cell silhouette so a
// frame that drifts or balloons is caught before it is in the game.
export function sheet({ cols, rows, cell, draw, path, name = path }) {
  const width = cols * cell;
  const height = rows * cell;
  const out = new Canvas(width, height);
  const report = [];

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const cel = new Canvas(cell, cell);
      draw(cel, col, row);
      bevel(cel);
      outline(cel);
      out.blit(cel, col * cell, row * cell);
      report.push({ col, row, ...cel.bounds() });
    }
  }

  const full = resolve(ROOT, path);
  savePNG(full, out);
  console.log(`wrote ${path} (${width}x${height})`);
  return { canvas: out, report, name };
}

// Per-row consistency report: every frame of a direction must share a baseline
// and a height, or the walk cycle makes the sprite jump.
export function reportRows(report, cols, rows, dirs, frames) {
  let bad = 0;
  for (let row = 0; row < rows; row += 1) {
    for (let d = 0; d < dirs; d += 1) {
      const group = report.filter((r) => r.row === row && Math.floor(r.col / frames) === d);
      if (group.length === 0) continue;
      const hs = group.map((r) => r.h);
      const y0s = group.map((r) => r.minY);
      const px = group.map((r) => r.opaque);
      const okH = Math.max(...hs) - Math.min(...hs) <= 1;
      const okY = Math.max(...y0s) - Math.min(...y0s) <= 1;
      const okPx = (Math.max(...px) - Math.min(...px)) / Math.max(...px) < 0.16;
      if (!okH || !okY || !okPx) bad += 1;
      console.log(
        `  r${row} d${d} h=${hs.join(',')} y0=${y0s.join(',')} px=${px.join(',')} ${okH && okY && okPx ? 'ok' : 'INCONSISTENT'}`,
      );
    }
  }
  return bad;
}
