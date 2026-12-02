// Boot and loop. Fixed-step simulation, one draw per frame.

import { loadAssets } from './assets.js';
import { initInput, input } from './input.js';
import { loadAudio, play, unlockAudio } from './audio.js';
import { game, resetRun, updateGame } from './game.js';
import { drawFrame } from './render.js';
import { hideBootOverlay, initHud, showBootError, syncHud } from './hud.js';

const STEP = 1 / 60;
const MAX_STEPS_PER_FRAME = 5;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });

let accumulator = 0;
let lastTime = 0;

function drainEvents() {
  if (game.events.length === 0) return;
  const events = game.events.splice(0, game.events.length);
  for (const event of events) play(event);
}

function frame(now) {
  if (!lastTime) lastTime = now;
  accumulator += Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;

  let steps = 0;
  while (accumulator >= STEP && steps < MAX_STEPS_PER_FRAME) {
    updateGame(STEP, input);
    accumulator -= STEP;
    steps += 1;
  }

  drainEvents();
  drawFrame(ctx, game);
  syncHud(game);
  requestAnimationFrame(frame);
}

async function boot() {
  initHud();
  initInput({
    stick: document.getElementById('stick'),
    nub: document.getElementById('nub'),
    attack: document.getElementById('attack'),
  });

  ctx.imageSmoothingEnabled = false;

  for (const type of ['pointerdown', 'keydown']) {
    window.addEventListener(type, unlockAudio);
  }

  try {
    await loadAssets();
  } catch (error) {
    showBootError(error.message);
    throw error;
  }

  // Sound is an enhancement: the game still runs if the files cannot decode.
  try {
    await loadAudio();
  } catch (error) {
    console.warn('Audio unavailable:', error.message);
  }

  const title = document.getElementById('title');
  document.getElementById('start').addEventListener('click', () => {
    resetRun();
    title.classList.add('is-hidden');
  });

  hideBootOverlay();
  requestAnimationFrame(frame);
}

boot();
