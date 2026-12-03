// The HUD is real DOM. This module is the only place that reads ids.

import { isAudioRunning } from './audio.js';
import { WAVES, XP_PER_LEVEL } from './game.js';

const els = {};
const previous = {};

// Bump this when shipping. It lives in the JS on purpose: if a browser serves a
// stale module, the old stamp shows up on screen and the cache is obvious.
const BUILD = 'r20';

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
  els.best = document.getElementById('best');
  els.over = document.getElementById('over');
  els.overRoom = document.getElementById('over-room');
  els.overGold = document.getElementById('over-gold');
  els.overKills = document.getElementById('over-kills');
  els.overTime = document.getElementById('over-time');
  els.overBest = document.getElementById('over-best');
  els.again = document.getElementById('again');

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
  // A merchant room has no waves to count.
  text(els.wave, 'wave', game.shop.length > 0 ? '-' : `${game.wave}/${WAVES.length}`);

  toggle(els.toast, 'toastVisible', game.toastTimer > 0);
  if (game.toastTimer > 0) text(els.toast, 'toast', game.toast);

  // Only visible while the browser is holding the audio context suspended.
  toggle(els.sound, 'soundBlocked', !isAudioRunning());
}

export function hideBootOverlay() {
  els.boot.classList.add('is-hidden');
}

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

// The death card. `best` is the record *including* this run, so the card can say
// "BEST ROOM 4" on the run that set it.
export function showRunOver(summary, best) {
  els.overRoom.textContent = String(summary.room);
  els.overGold.textContent = String(summary.gold);
  els.overKills.textContent = String(summary.kills);
  els.overTime.textContent = formatTime(summary.time);
  els.overBest.textContent = best > 0 ? `BEST ROOM ${best}` : '';
  els.over.classList.add('is-visible');
  // The card is modal and covers the controls, so hand the keyboard the only
  // way out of it.
  els.again.focus();
}

export function hideRunOver() {
  els.over.classList.remove('is-visible');
}

// The record line on the title screen stays out of the way until there is one.
export function showBestRoom(best) {
  if (best > 0) {
    els.best.textContent = `BEST ROOM ${best}`;
    els.best.classList.remove('is-hidden');
    return;
  }
  els.best.textContent = '';
  els.best.classList.add('is-hidden');
}

export function showBootError(message) {
  els.boot.textContent = message;
}
