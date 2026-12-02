// The HUD is real DOM. This module is the only place that reads ids.

import { isAudioRunning } from './audio.js';
import { WAVES, XP_PER_LEVEL } from './game.js';

const els = {};
const previous = {};

// Bump this when shipping. It lives in the JS on purpose: if a browser serves a
// stale module, the old stamp shows up on screen and the cache is obvious.
const BUILD = 'r14';

export function initHud() {
  els.hpFill = document.getElementById('hp-fill');
  els.hpText = document.getElementById('hp-text');
  els.xpFill = document.getElementById('xp-fill');
  els.level = document.getElementById('level');
  els.gold = document.getElementById('gold');
  els.room = document.getElementById('room');
  els.wave = document.getElementById('wave');
  els.toast = document.getElementById('toast');
  els.boot = document.getElementById('boot');
  els.sound = document.getElementById('sound');
  els.build = document.getElementById('build');

  if (els.build) els.build.textContent = `BUILD ${BUILD}`;
}

function text(el, key, value) {
  if (previous[key] === value) return;
  previous[key] = value;
  el.textContent = value;
}

function width(el, key, percent) {
  if (previous[key] === percent) return;
  previous[key] = percent;
  el.style.width = `${percent}%`;
}

function toggle(el, key, active) {
  if (previous[key] === active) return;
  previous[key] = active;
  el.classList.toggle('is-visible', active);
}

export function syncHud(game) {
  const player = game.player;

  width(els.hpFill, 'hpWidth', Math.max(0, (player.hp / player.maxHp) * 100));
  text(els.hpText, 'hpText', `${Math.max(0, player.hp)}/${player.maxHp}`);
  text(els.level, 'level', String(game.level));
  width(els.xpFill, 'xpWidth', Math.min(100, (game.xp / (XP_PER_LEVEL * game.level)) * 100));
  text(els.gold, 'gold', String(game.gold));
  text(els.room, 'room', String(game.room));
  text(els.wave, 'wave', `${game.wave}/${WAVES.length}`);

  toggle(els.toast, 'toastVisible', game.toastTimer > 0);
  if (game.toastTimer > 0) text(els.toast, 'toast', game.toast);

  // Only visible while the browser is holding the audio context suspended.
  toggle(els.sound, 'soundBlocked', !isAudioRunning());
}

export function hideBootOverlay() {
  els.boot.classList.add('is-hidden');
}

export function showBootError(message) {
  els.boot.textContent = message;
}
