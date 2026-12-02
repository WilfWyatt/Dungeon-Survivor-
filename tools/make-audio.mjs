// Generates assets/audio/world/ambience-dungeon.wav: a seamless 20-second
// dungeon bed — a low drone, a soft air layer, water dripping somewhere and the
// occasional spit of a torch. No dependencies, no samples: just maths.
//
// Everything periodic uses frequencies that divide the loop length exactly, and
// the tail of the buffer is folded back over its head, so it loops without a
// click.
//
//   node tools/make-audio.mjs [--preview]

import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RATE = 22050;
const SECONDS = 20;
const FADE = 0.75;

const N = Math.round(RATE * SECONDS);
const FADE_N = Math.round(RATE * FADE);
const mix = new Float32Array(N + FADE_N);

const TAU = Math.PI * 2;

// --- drone -----------------------------------------------------------------
// Four partials, all whole multiples of 1/SECONDS, so they close the loop.
const partials = [
  { hz: 41.25, gain: 0.34, phase: 0.0 },
  { hz: 55.0, gain: 0.5, phase: 0.7 },
  { hz: 82.5, gain: 0.22, phase: 1.9 },
  { hz: 110.0, gain: 0.1, phase: 3.1 },
];

for (let i = 0; i < mix.length; i += 1) {
  const t = i / RATE;
  // Two slow swells, both periodic over the loop, so the drone breathes.
  const swell = 0.72 + 0.28 * Math.sin(TAU * (1 / SECONDS) * t * 2 + 0.4);
  const drift = 0.85 + 0.15 * Math.sin(TAU * (3 / SECONDS) * t + 2.2);
  let s = 0;
  for (const p of partials) s += Math.sin(TAU * p.hz * t + p.phase) * p.gain;
  mix[i] += s * 0.075 * swell * drift;
}

// --- air -------------------------------------------------------------------
// A low-passed noise bed: the room tone, not a hiss.
function noiseSource(seed) {
  let s = seed >>> 0;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return (s / 4294967296) * 2 - 1;
  };
}

const rand = noiseSource(0x51ed270b);
let lp = 0;
const coeff = 1 - Math.exp((-TAU * 320) / RATE);
for (let i = 0; i < mix.length; i += 1) {
  lp += (rand() - lp) * coeff;
  mix[i] += lp * 0.11;
}

// --- drips -----------------------------------------------------------------
// A pitch drop with a short tail: water hitting water, not a bell.
const dripTimes = [2.4, 5.9, 8.7, 12.3, 15.1, 18.4];
for (const start of dripTimes) {
  const begin = Math.round(start * RATE);
  const length = Math.round(0.55 * RATE);
  const pan = 0.5 + ((start * 13) % 7) / 14;
  for (let i = 0; i < length; i += 1) {
    const t = i / RATE;
    const env = Math.exp(-t * 11) * Math.min(1, t * 260);
    const hz = 940 * Math.exp(-t * 5.5) + 210;
    const tone = Math.sin(TAU * hz * t) * 0.6 + Math.sin(TAU * hz * 2.02 * t) * 0.16;
    const index = (begin + i) % N;
    mix[index] += tone * env * 0.3 * pan;
  }
}

// --- torch crackle ---------------------------------------------------------
// Sparse, tiny noise pops. Enough that the room feels lit and not hissing.
const crackle = noiseSource(0x2f9a1c05);
for (let n = 0; n < 90; n += 1) {
  const at = Math.floor(((n * 0.2213 + 0.13) % 1) * N);
  const length = Math.round((0.012 + (n % 5) * 0.006) * RATE);
  const gain = 0.05 + (n % 7) * 0.006;
  for (let i = 0; i < length; i += 1) {
    const env = Math.exp(-i / (length * 0.3));
    mix[(at + i) % N] += crackle() * env * gain;
  }
}

// --- close the loop --------------------------------------------------------
// Fold the extra tail back over the head so the seam is inaudible.
for (let i = 0; i < FADE_N; i += 1) {
  const k = i / FADE_N;
  mix[i] = mix[i] * k + mix[N + i] * (1 - k);
}

// --- master ----------------------------------------------------------------
let peak = 0;
for (let i = 0; i < N; i += 1) peak = Math.max(peak, Math.abs(mix[i]));
// Soft-clip anything that wandered over, then trim to a civilised level.
const ceiling = 0.72;
const scale = Math.min(1, ceiling / (peak || 1));

const pcm = Buffer.alloc(N * 2);
for (let i = 0; i < N; i += 1) {
  const v = Math.max(-1, Math.min(1, mix[i] * scale));
  pcm.writeInt16LE(Math.round(v * 32767), i * 2);
}

// 44-byte mono 16-bit WAV header.
const header = Buffer.alloc(44);
header.write('RIFF', 0, 'latin1');
header.writeUInt32LE(36 + pcm.length, 4);
header.write('WAVE', 8, 'latin1');
header.write('fmt ', 12, 'latin1');
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20);
header.writeUInt16LE(1, 22);
header.writeUInt32LE(RATE, 24);
header.writeUInt32LE(RATE * 2, 28);
header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34);
header.write('data', 36, 'latin1');
header.writeUInt32LE(pcm.length, 40);

const outPath = resolve(ROOT, 'assets/audio/world/ambience-dungeon.wav');
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, Buffer.concat([header, pcm]));

console.log(`wrote assets/audio/world/ambience-dungeon.wav (${SECONDS}s, peak ${peak.toFixed(3)}, scaled ${scale.toFixed(2)})`);

// --- report ----------------------------------------------------------------
let sum = 0;
for (let i = 0; i < N; i += 1) sum += mix[i] * mix[i];
const rms = Math.sqrt(sum / N) * scale;
console.log(`rms ${rms.toFixed(4)} (a bed under the effects, not a soundtrack)`);

// Seam check: the step across the loop point should be no bigger than a typical
// neighbouring-sample step, or it will tick.
let typical = 0;
for (let i = 0; i < 4000; i += 1) typical += Math.abs(mix[i + 1] - mix[i]);
typical /= 4000;
const seam = Math.abs(mix[0] * scale - mix[N - 1] * scale);
console.log(`seam step ${seam.toFixed(5)} vs typical ${typical.toFixed(5)} ${seam <= typical * 3 ? 'ok' : 'CLICK'}`);
