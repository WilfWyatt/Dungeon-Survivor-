// Boot and loop. Fixed-step simulation, one draw per frame.

import { loadAssets } from './assets.js';
import { initInput, input } from './input.js';
import { loadAudio, play, startAmbience, unlockAudio } from './audio.js';
import { game, resetRun, updateGame } from './game.js';
import { drawFrame } from './render.js';
import {
  hideBootOverlay, hideRunOver, initHud, showBestRoom, showBootError, showRunOver, syncHud,
} from './hud.js';
import { loadBestRoom, saveBestRoom } from './progress.js';

const STEP = 1 / 60;
const MAX_STEPS_PER_FRAME = 5;

// A beat of frozen room before the card fades in, so the killing blow is seen
// rather than covered up instantly.
const DEATH_DELAY = 0.9;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });

let accumulator = 0;
let lastTime = 0;
// Footsteps are presentation, not simulation: the loop times them off the walk
// so the player's boots land with the animation.
let stepClock = 0;
let deathTimer = 0;
let deathShown = false;

function drainEvents() {
  if (game.events.length === 0) return;
  const events = game.events.splice(0, game.events.length);
  for (const event of events) play(event);
}

function showDeathCard() {
  deathShown = true;
  const best = saveBestRoom(game.summary.room);
  showRunOver(game.summary, best);
  // The title is behind the card, but keeping it current means the record is
  // already right when the player lands back on it.
  showBestRoom(best);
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

    if (game.started && !game.over && !game.transition && game.player.moving) {
      stepClock += STEP;
      if (stepClock >= 0.33) {
        stepClock = 0;
        play('step', { gain: 0.3, rate: 0.92 + Math.random() * 0.16 });
      }
    } else {
      stepClock = 0;
    }

    if (game.started && game.over && !deathShown) {
      deathTimer += STEP;
      if (deathTimer >= DEATH_DELAY) showDeathCard();
    }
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

  // Both entrances into the dungeon — the title and the death card — do the
  // same three things: clear the previous run's presentation, reset the sim and
  // put the title away.
  function enterDungeon() {
    unlockAudio();
    startAmbience();
    deathTimer = 0;
    deathShown = false;
    hideRunOver();
    resetRun();
    title.classList.add('is-hidden');
  }

  document.getElementById('start').addEventListener('click', enterDungeon);
  document.getElementById('again').addEventListener('click', enterDungeon);

  showBestRoom(loadBestRoom());

  hideBootOverlay();
  requestAnimationFrame(frame);
}

boot();
