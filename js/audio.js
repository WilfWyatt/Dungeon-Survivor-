// Recovered sound library (original procedural audio — see assets/audio/MANIFEST.json).
// Kept out of game.js so the simulation stays free of browser APIs.

const FILES = {
  swing: 'assets/audio/combat/sword_swing_light.wav',
  hit: 'assets/audio/combat/enemy_hit.wav',
  kill: 'assets/audio/combat/enemy_death.wav',
  hurt: 'assets/audio/combat/player_hurt.wav',
  coin: 'assets/audio/loot/coin_pickup.wav',
  clear: 'assets/audio/world/room_clear.wav',
  door: 'assets/audio/world/door_open.wav',
  level: 'assets/audio/UI/level_up.wav',
};

const buffers = {};
let context = null;
let master = null;

export async function loadAudio() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  context = new AudioContextClass();
  master = context.createGain();
  master.gain.value = 0.6;
  master.connect(context.destination);

  await Promise.all(Object.entries(FILES).map(async ([key, src]) => {
    const response = await fetch(src);
    if (!response.ok) throw new Error(`Missing sound: ${src}`);
    buffers[key] = await context.decodeAudioData(await response.arrayBuffer());
  }));
}

// Called from every gesture. The context state is the source of truth, so a
// resume that is refused is simply retried on the next tap instead of latching
// a flag that would silence the game forever.
export function unlockAudio() {
  if (!context || context.state === 'running') return;
  const attempt = context.resume();
  if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});
}

export function isAudioRunning() {
  return context !== null && context.state === "running";
}

export function play(key, { gain = 1, rate = 1 } = {}) {
  const buffer = buffers[key];
  if (!buffer || !context || context.state !== 'running') return;

  const source = context.createBufferSource();
  const volume = context.createGain();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  volume.gain.value = gain;
  source.connect(volume);
  volume.connect(master);
  source.start();
}
