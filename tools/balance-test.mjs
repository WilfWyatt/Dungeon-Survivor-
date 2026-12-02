// Balance harness for the health economy. Drives the real simulation with a
// hit-and-run bot and reports, per room: damage taken, flasks and hearts
// dropped, health actually recovered, and how deep runs get.
//
//   node tools/balance-test.mjs [runs] [maxRooms] [sweep]
//
// The bot is deliberately simple: step to the sword's reach, give ground while
// the blade is busy, slip dives and arrows. It clears slower than a person, so
// treat its damage as the upper end of what a room costs.
//
// Pass "sweep" as the third argument to make it collect every pickup on the
// floor before taking the door, which is the ceiling on what the drops are
// worth (and the floor the health economy is actually balanced against).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RUNS = Number(process.argv[2] ?? 40);
const MAX_ROOMS = Number(process.argv[3] ?? 8);
const SWEEP = process.argv[4] === 'sweep';
const DT = 1 / 60;
const MAX_ROOM_TIME = 180;
const REACH = 57;

// game.js is an ES module without a package.json "type", so Node will not load
// it directly. Copy it out with an .mjs extension and import that.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(path.join(root, 'js', 'game.js'), 'utf8');
const modulePath = path.join(os.tmpdir(), `dungeon-balance-${process.pid}.mjs`);
fs.writeFileSync(modulePath, source);
const { game, resetRun, updateGame } = await import(`file://${modulePath}`);
fs.rmSync(modulePath, { force: true });

const healthPickups = () => game.pickups.filter((x) => x.kind === 'potion' || x.kind === 'heart');
const seen = new WeakSet();
let stats = null;

function botInput() {
  const player = game.player;
  let target = null;
  let bestScore = Infinity;
  let inReach = false;

  for (const enemy of game.enemies) {
    const distance = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    if (distance < REACH) inReach = true;
    // A circling bat outruns the sword; wait for the dive instead of chasing.
    let score = distance;
    if (enemy.kind === 'bat' && enemy.state === 'kite') score += 400;
    if (distance < REACH) score -= 1000;
    if (score < bestScore) {
      bestScore = score;
      target = enemy;
    }
  }

  let mx = 0;
  let my = 0;

  // A cleared room: pick the floor clean first, then take the door. Health at
  // full is left alone (walking over it does nothing), so it is not targeted.
  let loot = null;
  if (game.cleared && SWEEP) {
    let closest = Infinity;
    for (const item of game.pickups) {
      if (item.kind !== 'gold' && player.hp >= player.maxHp) continue;
      const distance = Math.hypot(item.x - player.x, item.y - player.y);
      if (distance < closest) {
        closest = distance;
        loot = item;
      }
    }
  }

  if (loot) {
    mx = loot.x - player.x;
    my = loot.y - player.y;
  } else if (game.cleared || !target) {
    mx = 180 - player.x;
    my = 136 - player.y;
  } else {
    const distance = Math.hypot(target.x - player.x, target.y - player.y) || 1;
    const ux = (target.x - player.x) / distance;
    const uy = (target.y - player.y) / distance;
    const armed = player.cooldown <= 0.02;
    const goal = armed && distance > REACH ? 48 : 66;
    if (distance > goal + 4) {
      mx = ux;
      my = uy;
    } else if (distance < goal - 6) {
      mx = -ux;
      my = -uy;
    } else {
      mx = -uy;
      my = ux;
    }
  }

  for (const enemy of game.enemies) {
    if (enemy.kind !== 'bat' || (enemy.state !== 'dive' && enemy.state !== 'windup')) continue;
    if (Math.hypot(enemy.x - player.x, enemy.y - player.y) > 150) continue;
    const ax = enemy.aimX || (player.x - enemy.x);
    const ay = enemy.aimY || (player.y - enemy.y);
    const length = Math.hypot(ax, ay) || 1;
    mx += (-ay / length) * 2.2;
    my += (ax / length) * 2.2;
  }

  let arrow = null;
  let closestArrow = Infinity;
  for (const shot of game.arrows) {
    const distance = Math.hypot(shot.x - player.x, shot.y - player.y);
    if (distance < 100 && distance < closestArrow) {
      closestArrow = distance;
      arrow = shot;
    }
  }
  if (arrow) {
    const speed = Math.hypot(arrow.vx, arrow.vy) || 1;
    mx += (-arrow.vy / speed) * 2.4;
    my += (arrow.vx / speed) * 2.4;
  }

  if (player.x < 45) mx += 1.4;
  if (player.x > 315) mx -= 1.4;
  if (player.y < 175) my += 1.4;
  if (player.y > 550) my -= 1.4;

  const length = Math.hypot(mx, my);
  if (length > 1) {
    mx /= length;
    my /= length;
  }
  return { move: { x: mx, y: my }, attack: inReach };
}

function frame() {
  const player = game.player;
  const hpBefore = player.hp;
  const levelBefore = game.level;
  const before = new Set(healthPickups());

  updateGame(DT, botInput());
  stats.time += DT;

  const delta = player.hp - hpBefore;
  const levels = game.level - levelBefore;
  if (delta > 0) stats.heal += delta - levels;
  else if (delta < 0) stats.damage -= delta;
  stats.levels += levels;

  const after = new Set(healthPickups());
  for (const item of before) {
    if (after.has(item)) continue;
    if (item.kind === 'potion') stats.flasksTaken += 1;
    else stats.heartsTaken += 1;
  }
  for (const item of after) {
    if (seen.has(item)) continue;
    seen.add(item);
    if (item.kind === 'potion') stats.flasks += 1;
    else stats.hearts += 1;
  }
}

function run() {
  const rooms = [];
  resetRun();

  for (let depth = 1; depth <= MAX_ROOMS; depth += 1) {
    const room = game.room;
    const killsBefore = game.kills;
    stats = {
      room, damage: 0, heal: 0, flasks: 0, hearts: 0, flasksTaken: 0, heartsTaken: 0,
      time: 0, kills: 0, levels: 0, died: false, endHp: 0, endMax: 0,
    };

    while (!game.cleared && !game.over && stats.time < MAX_ROOM_TIME) frame();
    stats.kills = game.kills - killsBefore;
    stats.endHp = game.player.hp;
    stats.endMax = game.player.maxHp;

    if (game.over) {
      stats.died = true;
      rooms.push(stats);
      break;
    }

    while (!game.over && game.room === room && stats.time < MAX_ROOM_TIME + 12) frame();
    stats.endHp = game.player.hp;
    stats.endMax = game.player.maxHp;
    if (game.over) stats.died = true;
    rooms.push(stats);
    if (game.over) break;
  }

  return rooms;
}

const byRoom = new Map();
const reached = [];
const mean = (list, pick) => (list.length ? list.reduce((sum, item) => sum + pick(item), 0) / list.length : 0);

for (let r = 0; r < RUNS; r += 1) {
  const rooms = run();
  reached.push(rooms.length ? rooms[rooms.length - 1].room : 1);
  for (const room of rooms) {
    if (!byRoom.has(room.room)) byRoom.set(room.room, []);
    byRoom.get(room.room).push(room);
  }
  resetRun();
}

reached.sort((a, b) => a - b);
const histogram = {};
for (const room of reached) histogram[room] = (histogram[room] || 0) + 1;

console.log(`${RUNS} runs, depth reached: ${Object.keys(histogram).sort((a, b) => a - b).map((k) => `${k} rooms x${histogram[k]}`).join(', ')}`);
console.log('room  runs  damage  healed  healed%  flasks  hearts  kills  secs  hp at clear');
for (const key of [...byRoom.keys()].sort((a, b) => a - b)) {
  const rooms = byRoom.get(key);
  const cleared = rooms.filter((room) => !room.died);
  const damage = mean(rooms, (room) => room.damage);
  const healed = mean(rooms, (room) => room.heal);
  console.log(
    `${String(key).padStart(4)}  ${String(rooms.length).padStart(4)}  ${damage.toFixed(1).padStart(6)}  ${healed.toFixed(2).padStart(6)}  ${(healed / (damage || 1) * 100).toFixed(0).padStart(6)}%  ${mean(rooms, (room) => room.flasks).toFixed(2).padStart(6)}  ${mean(rooms, (room) => room.hearts).toFixed(2).padStart(6)}  ${mean(rooms, (room) => room.kills).toFixed(1).padStart(5)}  ${mean(rooms, (room) => room.time).toFixed(0).padStart(4)}  ${mean(cleared, (room) => room.endHp).toFixed(1)}/${mean(cleared, (room) => room.endMax).toFixed(1)}`
  );
}

const all = [...byRoom.values()].flat();
const damage = mean(all, (room) => room.damage);
const healed = mean(all, (room) => room.heal);
console.log(`\nall rooms: ${damage.toFixed(2)} damage, ${healed.toFixed(2)} healed (${(healed / (damage || 1) * 100).toFixed(0)}%), ${mean(all, (room) => room.flasks).toFixed(2)} flasks and ${mean(all, (room) => room.hearts).toFixed(3)} hearts per room, ${mean(all, (room) => room.levels).toFixed(2)} levels per room`);
