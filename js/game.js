// Simulation only. Nothing in here touches the DOM, the canvas or the audio context.
// Sound is requested by pushing event names onto `game.events`; the loop drains them.

export const VIEW = { width: 360, height: 640 };

// Sprite sheets hold four directions, four frames each, in this order.
export const DIRECTION = { down: 0, up: 1, right: 2, left: 3 };

function facingIndex(dx, dy) {
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? DIRECTION.left : DIRECTION.right;
  return dy < 0 ? DIRECTION.up : DIRECTION.down;
}

// Room geometry, shared with the renderer.
export const ROOM = {
  wallTop: 138,
  floorTop: 138,
  floorBottom: 590,
  wallBottom: 590,
};

const PLAYER = {
  speed: 150,
  maxHp: 5,
  attackCooldown: 0.32,
  attackDuration: 0.16,
  attackReach: 58,
  hurtTime: 0.5,
};

const BOUNDS = { left: 22, right: 338, top: 152, bottom: 574 };
const SPAWN = { x: 180, y: 525 };

// The doorway is only walkable once the room is clear.
const DOOR = { x: 180, halfWidth: 26, enterY: 150, openTop: 128, hold: 0.15, openTime: 0.45 };

const TRANSITION = { fadeOut: 0.3, total: 0.62 };

const ENEMY = {
  goblin: { hp: 2, speed: 46, keepDistance: 118, fireRange: 210, fireCooldown: 1.7 },
  bat: { hp: 1, speed: 58, touchRange: 26, touchCooldown: 0.9 },
  skeleton: { hp: 3, speed: 42, touchRange: 30, touchCooldown: 1.2 },
};

const ARROW = { speed: 200, radius: 11, damage: 1, life: 2.4 };

const XP_PER_LEVEL = 5;

const ROOM_SPAWNS = [
  { kind: 'goblin', x: 112, y: 205 },
  { kind: 'goblin', x: 246, y: 250 },
  { kind: 'bat', x: 180, y: 165 },
  { kind: 'bat', x: 270, y: 365 },
  { kind: 'bat', x: 92, y: 365 },
];

// Skeletons start joining from the second room, so difficulty changes shape
// rather than just numbers.
function roomSpawns() {
  const spawns = ROOM_SPAWNS.slice();
  if (game.room >= 2) spawns.push({ kind: 'skeleton', x: 180, y: 300 });
  if (game.room >= 3) spawns.push({ kind: 'skeleton', x: 296, y: 210 });
  return spawns;
}

export const game = {
  started: false,
  room: 1,
  gold: 0,
  xp: 0,
  level: 1,
  cleared: false,
  time: 0,
  toast: '',
  toastTimer: 0,
  doorTimer: 0,
  doorOpen: 0,
  transition: null,
  events: [],
  player: {
    x: SPAWN.x,
    y: SPAWN.y,
    hp: PLAYER.maxHp,
    maxHp: PLAYER.maxHp,
    dir: DIRECTION.down,
    moving: false,
    swing: 0,
    cooldown: 0,
    hurt: 0,
  },
  enemies: [],
  pickups: [],
  arrows: [],
  sparks: [],
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function showToast(text) {
  game.toast = text;
  game.toastTimer = 1.4;
}

// Difficulty grows by shape first (skeletons join from room 2), so health only
// creeps up every third room rather than compounding with the count.
function enemyHealth(kind) {
  return ENEMY[kind].hp + Math.floor(game.room / 3);
}

function spawnEnemy(spec) {
  const hp = enemyHealth(spec.kind);
  return {
    kind: spec.kind,
    x: spec.x,
    y: spec.y,
    hp,
    maxHp: hp,
    hurt: 0,
    cooldown: 0,
    phase: Math.random() * Math.PI * 2,
    dir: DIRECTION.down,
  };
}

export function startRoom() {
  game.cleared = false;
  game.doorTimer = 0;
  game.doorOpen = 0;
  game.player.x = SPAWN.x;
  game.player.y = SPAWN.y;
  game.player.swing = 0;
  game.player.cooldown = 0;
  game.enemies = roomSpawns().map(spawnEnemy);
  game.pickups = [];
  game.arrows = [];
  game.sparks = [];
}

export function resetRun() {
  game.started = true;
  game.room = 1;
  game.gold = 0;
  game.xp = 0;
  game.level = 1;
  game.time = 0;
  game.transition = null;
  game.events = [];
  game.player.hp = game.player.maxHp;
  game.player.hurt = 0;
  startRoom();
  showToast('Clear the room');
}

export function updateGame(dt, input) {
  if (!game.started) return;

  game.time += dt;
  game.toastTimer = Math.max(0, game.toastTimer - dt);

  if (game.transition) {
    updateTransition(dt);
    return;
  }

  updatePlayer(dt, input);
  updateEnemies(dt);
  updateArrows(dt);
  updatePickups(dt);
  updateSparks(dt);
  updateRoom(dt);
}

function updatePlayer(dt, input) {
  const player = game.player;
  player.cooldown = Math.max(0, player.cooldown - dt);
  player.swing = Math.max(0, player.swing - dt);
  player.hurt = Math.max(0, player.hurt - dt);

  let { x, y } = input.move;
  const length = Math.hypot(x, y);
  if (length > 1) {
    x /= length;
    y /= length;
  }

  player.x += x * PLAYER.speed * dt;
  player.y += y * PLAYER.speed * dt;
  player.moving = Math.hypot(x, y) > 0.15;
  if (player.moving) player.dir = facingIndex(x, y);

  const top = game.cleared ? DOOR.openTop : BOUNDS.top;
  player.x = clamp(player.x, BOUNDS.left, BOUNDS.right);
  player.y = clamp(player.y, top, BOUNDS.bottom);

  if (input.attack && player.cooldown <= 0) swing();
}

function swing() {
  const player = game.player;
  player.cooldown = PLAYER.attackCooldown;
  player.swing = PLAYER.attackDuration;
  game.events.push('swing');

  let target = null;
  let closest = PLAYER.attackReach;
  for (const enemy of game.enemies) {
    const distance = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    if (distance < closest) {
      closest = distance;
      target = enemy;
    }
  }
  if (!target) return;

  target.hp -= 1;
  target.hurt = 0.12;
  spawnSpark(target.x, target.y);
  game.events.push('hit');

  if (target.hp <= 0) killEnemy(target);
}

function killEnemy(enemy) {
  const index = game.enemies.indexOf(enemy);
  if (index >= 0) game.enemies.splice(index, 1);
  game.events.push('kill');

  game.pickups.push({
    kind: 'gold',
    x: enemy.x,
    y: enemy.y,
    value: enemy.kind === 'skeleton' ? 2 : 1,
    bob: Math.random() * Math.PI * 2,
    life: 0,
  });

  game.xp += 1;
  while (game.xp >= XP_PER_LEVEL * game.level) {
    game.xp -= XP_PER_LEVEL * game.level;
    game.level += 1;
    game.events.push('level');
    showToast(`Level ${game.level}`);
  }
}

function updateEnemies(dt) {
  const player = game.player;

  for (const enemy of game.enemies) {
    enemy.hurt = Math.max(0, enemy.hurt - dt);
    enemy.cooldown = Math.max(0, enemy.cooldown - dt);

    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const distance = Math.hypot(dx, dy) || 1;
    const unitX = dx / distance;
    const unitY = dy / distance;
    enemy.dir = facingIndex(dx, dy);

    if (enemy.kind === 'goblin') {
      moveGoblin(enemy, unitX, unitY, distance, dt);
    } else if (enemy.kind === 'skeleton') {
      moveSkeleton(enemy, unitX, unitY, distance, dt);
    } else {
      moveBat(enemy, unitX, unitY, distance, dt);
    }

    enemy.x = clamp(enemy.x, BOUNDS.left, BOUNDS.right);
    enemy.y = clamp(enemy.y, BOUNDS.top, BOUNDS.bottom);
  }

  separateEnemies();
}

function moveGoblin(enemy, unitX, unitY, distance, dt) {
  const config = ENEMY.goblin;
  let step = 0;
  // Hold a firing line: close the gap, or back off when the player rushes.
  if (distance > config.keepDistance + 26) step = config.speed;
  else if (distance < config.keepDistance - 26) step = -config.speed * 0.7;

  enemy.x += unitX * step * dt;
  enemy.y += unitY * step * dt;

  if (distance < config.fireRange && enemy.cooldown <= 0) {
    enemy.cooldown = config.fireCooldown;
    game.arrows.push({
      x: enemy.x,
      y: enemy.y,
      vx: unitX * ARROW.speed,
      vy: unitY * ARROW.speed,
      life: ARROW.life,
    });
  }
}

function moveSkeleton(enemy, unitX, unitY, distance, dt) {
  const config = ENEMY.skeleton;
  if (distance > config.touchRange) {
    enemy.x += unitX * config.speed * dt;
    enemy.y += unitY * config.speed * dt;
  }
  if (distance < config.touchRange && enemy.cooldown <= 0) {
    enemy.cooldown = config.touchCooldown;
    damagePlayer(1);
  }
}

function moveBat(enemy, unitX, unitY, distance, dt) {
  const config = ENEMY.bat;
  const phase = game.time * 4 + enemy.phase;
  const sway = 0.45;
  const vx = unitX + Math.cos(phase) * sway;
  const vy = unitY + Math.sin(phase * 1.24) * sway;
  const length = Math.hypot(vx, vy) || 1;

  enemy.x += (vx / length) * config.speed * dt;
  enemy.y += (vy / length) * config.speed * dt;

  if (distance < config.touchRange && enemy.cooldown <= 0) {
    enemy.cooldown = config.touchCooldown;
    damagePlayer(1);
  }
}

function separateEnemies() {
  const minimum = 22;
  for (let i = 0; i < game.enemies.length; i += 1) {
    for (let j = i + 1; j < game.enemies.length; j += 1) {
      const a = game.enemies[i];
      const b = game.enemies[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distance = Math.hypot(dx, dy) || 1;
      if (distance >= minimum) continue;
      const push = (minimum - distance) / 2;
      const unitX = dx / distance;
      const unitY = dy / distance;
      a.x -= unitX * push;
      a.y -= unitY * push;
      b.x += unitX * push;
      b.y += unitY * push;
    }
  }
}

function updateArrows(dt) {
  const player = game.player;

  for (let i = game.arrows.length - 1; i >= 0; i -= 1) {
    const arrow = game.arrows[i];
    arrow.life -= dt;
    arrow.x += arrow.vx * dt;
    arrow.y += arrow.vy * dt;

    const offscreen = arrow.x < 0 || arrow.x > VIEW.width || arrow.y < 0 || arrow.y > VIEW.height;
    const hitPlayer = Math.hypot(arrow.x - player.x, arrow.y - player.y) < ARROW.radius;
    if (hitPlayer) damagePlayer(ARROW.damage);

    if (arrow.life <= 0 || offscreen || hitPlayer) game.arrows.splice(i, 1);
  }
}

function damagePlayer(amount) {
  const player = game.player;
  if (player.hurt > 0) return;

  player.hp -= amount;
  player.hurt = PLAYER.hurtTime;
  game.events.push('hurt');
  if (player.hp > 0) return;

  player.hp = player.maxHp;
  player.x = SPAWN.x;
  player.y = SPAWN.y;
  game.gold = Math.max(0, game.gold - 1);
  showToast('Knocked out - keep going');
}

function updatePickups(dt) {
  const player = game.player;

  for (let i = game.pickups.length - 1; i >= 0; i -= 1) {
    const item = game.pickups[i];
    item.life += dt;
    item.bob += dt * 4;

    if (Math.hypot(item.x - player.x, item.y - player.y) < 22) {
      const value = item.value || 1;
      game.gold += value;
      game.pickups.splice(i, 1);
      game.events.push('coin');
      showToast(`+${value} gold`);
    }
  }
}

function spawnSpark(x, y) {
  game.sparks.push({ x, y, life: 0.14, max: 0.14 });
}

function updateSparks(dt) {
  for (let i = game.sparks.length - 1; i >= 0; i -= 1) {
    const spark = game.sparks[i];
    spark.life -= dt;
    if (spark.life <= 0) game.sparks.splice(i, 1);
  }
}

function updateRoom(dt) {
  const player = game.player;

  if (!game.cleared) {
    if (game.enemies.length === 0) {
      game.cleared = true;
      game.doorTimer = 0;
      game.events.push('clear');
      showToast('Room clear - exit open');
    }
    return;
  }

  // The leaves need a moment to swing clear of the opening.
  game.doorOpen = Math.min(1, game.doorOpen + dt / DOOR.openTime);

  const inDoorway = player.y <= DOOR.enterY && Math.abs(player.x - DOOR.x) <= DOOR.halfWidth;
  game.doorTimer = inDoorway ? game.doorTimer + dt : 0;

  if (game.doorTimer >= DOOR.hold) {
    game.doorTimer = 0;
    game.transition = { time: 0, switched: false };
    game.events.push('door');
  }
}

function updateTransition(dt) {
  const transition = game.transition;
  transition.time += dt;

  if (!transition.switched && transition.time >= TRANSITION.fadeOut) {
    transition.switched = true;
    game.room += 1;
    startRoom();
    showToast(`Room ${game.room}`);
  }

  if (transition.time >= TRANSITION.total) game.transition = null;
}

export { BOUNDS, DOOR, PLAYER, SPAWN, XP_PER_LEVEL };
