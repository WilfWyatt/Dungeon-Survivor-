// Simulation only. Nothing in here touches the DOM, the canvas or the audio context.
// Sound is requested by pushing event names onto `game.events`; the loop drains them.

export const VIEW = { width: 360, height: 640 };

// Sprite sheets hold four directions, four frames each, in this order.
export const DIRECTION = { down: 0, up: 1, right: 2, left: 3 };

function facingIndex(dx, dy) {
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? DIRECTION.left : DIRECTION.right;
  return dy < 0 ? DIRECTION.up : DIRECTION.down;
}

// Canvas rotation for each facing. Only used when a swing has no target to aim
// at, so a swing at empty air still follows the way the hero is looking.
const FACING_ANGLE = {
  [DIRECTION.down]: Math.PI / 2,
  [DIRECTION.up]: -Math.PI / 2,
  [DIRECTION.right]: 0,
  [DIRECTION.left]: Math.PI,
};

// Room geometry, shared with the renderer.
export const ROOM = {
  wallTop: 138,
  floorTop: 138,
  floorBottom: 590,
  wallBottom: 590,
};

const PLAYER = {
  speed: 150,
  maxHp: 10,
  damage: 1,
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

// Each kind fights its own way. The player has 10 hp so the three touch
// values read as tiny (bat), moderate (goblin) and heavy (skeleton).
const ENEMY = {
  // Bats outrun the player, circle just out of sword reach, then commit to a
  // dive. The dive and the recovery after it are the only windows to hit them.
  bat: {
    hp: 1,
    speed: 122,
    orbitRadius: 110,
    kiteTime: 1.1,
    windupTime: 0.28,
    diveSpeed: 262,
    diveTime: 0.55,
    recoverSpeed: 155,
    recoverTime: 0.7,
    touchRange: 24,
    touchCooldown: 0.9,
    touch: 1,
  },
  // Goblins walk the outside of the room and shoot from there. Slower than the
  // player, so closing them down is always the player's job.
  goblin: {
    hp: 2,
    speed: 104,
    orbitSpeed: 0.45,
    panicRange: 92,
    fireRange: 250,
    fireCooldown: 1.6,
    touchRange: 26,
    touchCooldown: 1.1,
    touch: 2,
  },
  // A lone skeleton will not take a fight. Two or more close in together, and
  // a skeleton's blade is the heaviest hit in the room.
  skeleton: {
    hp: 3,
    speed: 92,
    holdRange: 150,
    touchRange: 30,
    touchCooldown: 1,
    touch: 3,
  },
};

const ARROW = { speed: 200, radius: 11, damage: 2, life: 2.4 };

// Impact weight. Hitstop holds the whole simulation for a beat on a landed
// blow, which is what gives a 0.16s sword swing any weight at all; shake is a
// pixel amplitude the renderer applies; knockback is an initial speed (px/s)
// that damps out over a handful of frames.
const IMPACT = {
  hitStop: 0.045,
  killStop: 0.075,
  hitShake: 3,
  killShake: 4.5,
  hurtShake: 4.5,
  knockback: 105,
  knockDamp: 14,
  shakeDecay: 26,
};

// How long a body lies on the floor before it fades out. Long enough to read a
// whole fight as bodies rather than as enemies that blinked out.
export const CORPSE_LIFE = 0.7;

// Health drops. A flask is worth a couple of points; a heart is a full bar, so
// it has to stay rare. Both are rolled per kill and weighted by how dangerous
// the kill was, which keeps the reward on the fights that cost something.
//
// The chances are tuned against measured play (tools/balance-test.mjs, which
// drives these rooms with a hit-and-run bot): a room costs about 10 health and
// kills about 20 bodies, and 16% flasks plus 2% hearts give back roughly a
// third of that once overheal and flasks left on the floor are counted. Enough
// to buy one more room, never enough to coast through a floor.
const POTION_HEAL = 2;
const DROP = { potion: 0.16, heart: 0.02 };
const DROP_WEIGHT = { bat: 0.75, goblin: 1, skeleton: 1.5 };

// Drops land near the body, not under it, and never on top of each other. Coins
// scatter a few pixels; a flask or heart is thrown clear of the coin from the
// same kill, so the health pickup always has floor of its own. Both are nudged
// away from anything already lying there.
const DROP_SCATTER = { gold: [3, 9], health: [18, 24] };
const DROP_SPACING = 16;

function dropPoint(x, y, [minRadius, maxRadius]) {
  let best = { x, y };
  let bestGap = -1;

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const angle = Math.random() * Math.PI * 2;
    const radius = minRadius + Math.random() * (maxRadius - minRadius);
    const spot = {
      x: clamp(x + Math.cos(angle) * radius, BOUNDS.left + 8, BOUNDS.right - 8),
      y: clamp(y + Math.sin(angle) * radius, BOUNDS.top + 8, BOUNDS.bottom - 8),
    };

    let gap = Infinity;
    for (const other of game.pickups) {
      gap = Math.min(gap, Math.hypot(other.x - spot.x, other.y - spot.y));
    }
    if (gap > bestGap) {
      bestGap = gap;
      best = spot;
    }
    if (gap >= DROP_SPACING) break;
  }

  return best;
}

// The merchant. Every fourth room is a stall instead of a fight: nothing to
// clear, the exit already open, and three fixed upgrades to spend the run's gold
// on. Prices are set against measured earnings rather than guessed - see the
// note under SHOP_ITEMS.
export const SHOP_EVERY = 4;

// Gold on the floor is 1 per bat or goblin and 2 per skeleton. Measured with
// tools/balance-test.mjs, a room puts about 24-30 coins down and a player who
// walks over most of them reaches the first stall with roughly 70 in hand. So:
// the two cheap upgrades together are one visit's savings, the sword alone is
// one visit, and the whole shelf costs two visits. Buying is always a choice
// between breadth (health and speed) and the one thing that compounds (damage).
const SHOP_ITEMS = [
  { id: 'boots', price: 25 },
  { id: 'plates', price: 40 },
  { id: 'whetstone', price: 55 },
];

// A column of pads beside the counter, clear of the walk to the exit and of the
// trader standing at the stall's baseline.
const SHOP_SLOTS = [
  { x: 250, y: 288 },
  { x: 250, y: 372 },
  { x: 250, y: 456 },
];

// Standing on a pad and swinging is how you buy: no new input, and the swing
// already reads as reaching for the thing.
const SHOP_REACH = 30;
const SHOP_REFUSAL = 1.2;

// Where goblins walk their ring, and where waves come in.
const ROOM_CENTRE = { x: VIEW.width / 2, y: (ROOM.floorTop + ROOM.floorBottom) / 2 };
const GOBLIN_RING = { x: 146, y: 186 };

const XP_PER_LEVEL = 5;

// Three waves in a fighting room. Every fourth room is the merchant's instead
// and never spawns a wave, so this table is only ever read on a fight. Each wave
// brings in more of everything, and a room is only clear once the third group is
// down.
const WAVES = [
  { bat: 3, goblin: 2, skeleton: 0 },
  { bat: 3, goblin: 3, skeleton: 1 },
  { bat: 4, goblin: 3, skeleton: 3 },
];

const WAVE_ORDER = ['bat', 'goblin', 'skeleton'];

// Rooms past the first get longer, not just tougher: one extra body per wave,
// rotating through the kinds, and capped so the deep floors do not balloon.
const WAVE_GROWTH = ['bat', 'goblin', 'skeleton'];
const WAVE_GROWTH_CAP = 6;

// A beat between waves, so an empty room registers before the next group walks
// in rather than one wave flowing straight into the next.
const WAVE_DELAY = 1.1;

// Entry points, spread across the room and clear of the player's corner.
const SPAWN_POINTS = [
  { x: 180, y: 168 },
  { x: 78, y: 190 },
  { x: 282, y: 190 },
  { x: 40, y: 268 },
  { x: 320, y: 268 },
  { x: 112, y: 236 },
  { x: 248, y: 236 },
  { x: 180, y: 292 },
  { x: 62, y: 344 },
  { x: 298, y: 344 },
  { x: 180, y: 330 },
  { x: 100, y: 420 },
  { x: 260, y: 420 },
];

function waveTable() {
  const extra = Math.min(game.room - 1, WAVE_GROWTH_CAP);
  const table = WAVES.map((wave) => ({
    bat: wave.bat,
    goblin: wave.goblin,
    skeleton: wave.skeleton,
  }));

  for (let room = 0; room < extra; room += 1) {
    for (let index = 0; index < table.length; index += 1) {
      const kind = WAVE_GROWTH[(room + index) % WAVE_GROWTH.length];
      table[index][kind] += 1;
    }
  }

  return table;
}

function spawnWave() {
  const table = waveTable()[Math.min(game.wave, WAVES.length) - 1];
  const points = SPAWN_POINTS.slice();

  // Shuffle so the same entries are not always the same enemy.
  for (let i = points.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const swap = points[i];
    points[i] = points[j];
    points[j] = swap;
  }

  let index = 0;
  for (const kind of WAVE_ORDER) {
    for (let n = 0; n < table[kind]; n += 1) {
      const point = points[index % points.length];
      index += 1;
      game.enemies.push(spawnEnemy({ kind, x: point.x, y: point.y }));
    }
  }
}

function waveTotal() {
  return WAVES.length;
}

export const game = {
  started: false,
  over: false,
  summary: null,
  room: 1,
  wave: 1,
  waveBreak: 0,
  gold: 0,
  kills: 0,
  xp: 0,
  level: 1,
  cleared: false,
  time: 0,
  hitstop: 0,
  shake: 0,
  toast: '',
  toastTimer: 0,
  doorTimer: 0,
  doorOpen: 0,
  transition: null,
  events: [],
  shop: [],
  player: {
    x: SPAWN.x,
    y: SPAWN.y,
    hp: PLAYER.maxHp,
    maxHp: PLAYER.maxHp,
    damage: PLAYER.damage,
    speed: PLAYER.speed,
    dir: DIRECTION.down,
    moving: false,
    swing: 0,
    swingAngle: FACING_ANGLE[DIRECTION.down],
    cooldown: 0,
    hurt: 0,
  },
  enemies: [],
  pickups: [],
  arrows: [],
  sparks: [],
  corpses: [],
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
  const config = ENEMY[spec.kind];
  return {
    kind: spec.kind,
    x: spec.x,
    y: spec.y,
    hp,
    maxHp: hp,
    hurt: 0,
    cooldown: 0,
    state: 'kite',
    // Bats stagger their first dive so a wave does not dive as one block.
    stateTime: (config.kiteTime || 0) * (0.4 + Math.random() * 0.9),
    knockX: 0,
    knockY: 0,
    orbit: Math.random() * Math.PI * 2,
    orbitSign: Math.random() < 0.5 ? -1 : 1,
    aimX: 0,
    aimY: 0,
    dir: DIRECTION.down,
  };
}

export function startRoom() {
  game.cleared = false;
  game.doorTimer = 0;
  game.doorOpen = 0;
  game.wave = 1;
  game.waveBreak = 0;
  game.player.x = SPAWN.x;
  game.player.y = SPAWN.y;
  game.player.swing = 0;
  game.player.cooldown = 0;
  game.enemies = [];
  game.pickups = [];
  game.arrows = [];
  game.sparks = [];
  game.corpses = [];
  game.shop = [];
  game.hitstop = 0;
  game.shake = 0;

  // Every fourth room is the merchant instead of a fight. There is nothing to
  // clear here, so the exit is open from the moment the player walks in.
  if (isShopRoom()) {
    buildShop();
    game.cleared = true;
    return;
  }

  spawnWave();
}

function isShopRoom() {
  return game.room % SHOP_EVERY === 0;
}

function buildShop() {
  game.shop = SHOP_ITEMS.map((item, index) => ({
    id: item.id,
    price: item.price,
    x: SHOP_SLOTS[index].x,
    y: SHOP_SLOTS[index].y,
    sold: false,
    // Absolute time of the last refusal, so standing on something unaffordable
    // is not a toast machine gun.
    hint: 0,
  }));
}

export function resetRun() {
  game.started = true;
  game.over = false;
  game.summary = null;
  game.room = 1;
  game.gold = 0;
  game.kills = 0;
  game.xp = 0;
  game.level = 1;
  game.time = 0;
  game.transition = null;
  game.events = [];
  game.hitstop = 0;
  game.shake = 0;
  game.corpses = [];
  game.player.maxHp = PLAYER.maxHp;
  game.player.damage = PLAYER.damage;
  game.player.speed = PLAYER.speed;
  game.player.hp = PLAYER.maxHp;
  game.player.hurt = 0;
  game.player.swingAngle = FACING_ANGLE[DIRECTION.down];
  startRoom();
  showToast('Clear the room');
}

export function updateGame(dt, input) {
  // A finished run freezes on the frame that killed the hero.
  if (!game.started || game.over) return;

  // Hitstop: everything holds for a few frames, including the clock, so the
  // impact frame is held rather than skipped.
  if (game.hitstop > 0) {
    game.hitstop = Math.max(0, game.hitstop - dt);
    return;
  }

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
  updateCorpses(dt);
  updateRoom(dt);

  game.shake = Math.max(0, game.shake - dt * IMPACT.shakeDecay);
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

  player.x += x * player.speed * dt;
  player.y += y * player.speed * dt;
  player.moving = Math.hypot(x, y) > 0.15;
  // While the blade is out the body keeps facing what it struck, so a swing
  // taken at a run does not snap back to the travel direction mid-arc.
  if (player.moving && player.swing <= 0) player.dir = facingIndex(x, y);

  const top = game.cleared ? DOOR.openTop : BOUNDS.top;
  player.x = clamp(player.x, BOUNDS.left, BOUNDS.right);
  player.y = clamp(player.y, top, BOUNDS.bottom);

  // In a shop room the swing is a purchase rather than a strike.
  if (input.attack && player.cooldown <= 0 && !buyAtHand()) swing();
}

// Buying: stand on a pad and swing. The first unsold pad within reach is the
// one on offer, and there is never more than one, since the pads are 56px apart.
function buyAtHand() {
  const player = game.player;
  let near = null;

  for (const item of game.shop) {
    if (item.sold) continue;
    if (Math.hypot(item.x - player.x, item.y - player.y) <= SHOP_REACH) {
      near = item;
      break;
    }
  }

  if (!near) return false;

  if (game.gold < near.price) {
    if (game.time >= near.hint) {
      showToast(`Need ${near.price - game.gold} more gold`);
      near.hint = game.time + SHOP_REFUSAL;
    }
    return true;
  }

  game.gold -= near.price;
  near.sold = true;
  applyUpgrade(near.id);
  game.events.push('buy');
  return true;
}

// The three upgrades sit on the axes a level does not touch twice over: damage
// compounds with the sword every room, max HP is the rescue, speed is feel. A
// purchase and a level never quietly do the same thing.
function applyUpgrade(id) {
  const player = game.player;

  if (id === 'whetstone') {
    player.damage += 1;
    showToast('Sword honed - +1 damage');
    return;
  }

  if (id === 'plates') {
    player.maxHp += 2;
    player.hp = Math.min(player.maxHp, player.hp + 2);
    showToast('Plates fitted - +2 max HP');
    return;
  }

  if (id === 'boots') {
    player.speed += 15;
    showToast('Boots - faster feet');
  }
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

  // The arc and the facing follow whatever this swing is actually for, rather
  // than the direction of travel, so a strike on a foe beside or behind the
  // hero reads as a strike instead of a swipe into empty ground.
  if (target) {
    const aimX = target.x - player.x;
    const aimY = target.y - player.y;
    player.swingAngle = Math.atan2(aimY, aimX);
    player.dir = facingIndex(aimX, aimY);
  } else {
    player.swingAngle = FACING_ANGLE[player.dir];
  }

  if (!target) return;

  target.hp -= player.damage;
  target.hurt = 0.12;
  // The spark sits at the point of contact rather than on the target, so the
  // recoil pose underneath stays visible on the frame that matters.
  spawnSpark((player.x + target.x) / 2, (player.y + target.y) / 2 - 2);
  game.events.push('hit');
  game.hitstop = Math.max(game.hitstop, IMPACT.hitStop);
  game.shake = Math.max(game.shake, IMPACT.hitShake);

  // Shove the target along the line of the blow. Applied as a damped velocity,
  // so the body slides and settles instead of teleporting.
  const knockX = target.x - player.x;
  const knockY = target.y - player.y;
  const knockLength = Math.hypot(knockX, knockY) || 1;
  target.knockX = (knockX / knockLength) * IMPACT.knockback;
  target.knockY = (knockY / knockLength) * IMPACT.knockback;

  if (target.hp <= 0) killEnemy(target);
}

function killEnemy(enemy) {
  const index = game.enemies.indexOf(enemy);
  if (index >= 0) game.enemies.splice(index, 1);
  game.events.push('kill');
  game.hitstop = Math.max(game.hitstop, IMPACT.killStop);
  game.shake = Math.max(game.shake, IMPACT.killShake);

  // The body stays for a beat, then fades. It is presentation only: the enemy
  // is already out of the list, so clears, targeting and separation ignore it.
  game.corpses.push({ kind: enemy.kind, x: enemy.x, y: enemy.y, dir: enemy.dir, time: 0 });

  const goldSpot = dropPoint(enemy.x, enemy.y, DROP_SCATTER.gold);
  game.pickups.push({
    kind: 'gold',
    x: goldSpot.x,
    y: goldSpot.y,
    value: enemy.kind === 'skeleton' ? 2 : 1,
    bob: Math.random() * Math.PI * 2,
    life: 0,
  });

  // Health. One roll, two thresholds, so a kill can only ever drop one thing.
  const weight = DROP_WEIGHT[enemy.kind] || 1;
  const roll = Math.random();
  const heart = DROP.heart * weight;
  if (roll < heart) {
    const spot = dropPoint(goldSpot.x, goldSpot.y, DROP_SCATTER.health);
    game.pickups.push({ kind: 'heart', x: spot.x, y: spot.y, value: 0, bob: Math.random() * Math.PI * 2, life: 0 });
  } else if (roll < heart + DROP.potion * weight) {
    const spot = dropPoint(goldSpot.x, goldSpot.y, DROP_SCATTER.health);
    game.pickups.push({ kind: 'potion', x: spot.x, y: spot.y, value: 0, bob: Math.random() * Math.PI * 2, life: 0 });
  }

  game.kills += 1;
  game.xp += 1;
  while (game.xp >= XP_PER_LEVEL * game.level) {
    game.xp -= XP_PER_LEVEL * game.level;
    levelUp();
  }
}

// Levels are the run's steady power curve; the merchant (see SHOP_ITEMS) is the
// other one, and that one is paid for in gold. Every level adds a heart, and
// every third level the sword hits one harder. The health is granted on the
// spot, so a level landing mid-fight is a rescue as much as a reward.
function levelUp() {
  const player = game.player;
  game.level += 1;
  player.maxHp += 1;
  player.hp = Math.min(player.maxHp, player.hp + 1);

  const stronger = game.level % 3 === 0;
  if (stronger) player.damage += 1;

  game.events.push('level');
  showToast(stronger ? `Level ${game.level} - +1 HP, +1 sword` : `Level ${game.level} - +1 HP`);
}

function updateEnemies(dt) {
  const player = game.player;

  for (const enemy of game.enemies) {
    enemy.hurt = Math.max(0, enemy.hurt - dt);
    enemy.cooldown = Math.max(0, enemy.cooldown - dt);

    if (enemy.knockX || enemy.knockY) {
      enemy.x += enemy.knockX * dt;
      enemy.y += enemy.knockY * dt;
      const damp = Math.max(0, 1 - dt * IMPACT.knockDamp);
      enemy.knockX *= damp;
      enemy.knockY *= damp;
      if (Math.hypot(enemy.knockX, enemy.knockY) < 4) {
        enemy.knockX = 0;
        enemy.knockY = 0;
      }
    }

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

// Shared by every kind: only one touch lands per cooldown, and how hard it hits
// comes from that kind's own config.
function touchAttack(enemy, distance) {
  const config = ENEMY[enemy.kind];
  if (distance >= config.touchRange || enemy.cooldown > 0) return;
  enemy.cooldown = config.touchCooldown;
  damagePlayer(config.touch);
}

function moveGoblin(enemy, unitX, unitY, distance, dt) {
  const config = ENEMY.goblin;

  // Station on a ring by the walls and walk that ring, so a goblin is always
  // skirting the outside of the room instead of standing in the open.
  enemy.orbit += config.orbitSpeed * enemy.orbitSign * dt;
  const stationX = ROOM_CENTRE.x + Math.cos(enemy.orbit) * GOBLIN_RING.x;
  const stationY = ROOM_CENTRE.y + Math.sin(enemy.orbit) * GOBLIN_RING.y;

  let vx = stationX - enemy.x;
  let vy = stationY - enemy.y;

  // Player on top of it: break for the wall rather than trade blows.
  const panicking = distance < config.panicRange;
  if (panicking) {
    vx = -unitX;
    vy = -unitY;
  }

  const length = Math.hypot(vx, vy) || 1;
  // At the station there is nothing to walk to, but a panic still has to be a
  // full-speed break rather than a crawl.
  const travel = panicking ? config.speed * dt : Math.min(config.speed * dt, length);
  enemy.x += (vx / length) * travel;
  enemy.y += (vy / length) * travel;

  // A goblin this close claws before it shoots: firing first would put the bow
  // on cooldown and swallow the touch entirely.
  touchAttack(enemy, distance);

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

function livingSkeletons() {
  let count = 0;
  for (const enemy of game.enemies) if (enemy.kind === 'skeleton') count += 1;
  return count;
}

function moveSkeleton(enemy, unitX, unitY, distance, dt) {
  const config = ENEMY.skeleton;

  if (livingSkeletons() < 2) {
    // Alone it will not take single combat: it holds off and gives ground, and
    // only creeps back in when the player pulls well away.
    let step = 0;
    if (distance < config.holdRange) step = -config.speed;
    else if (distance > config.holdRange + 60) step = config.speed * 0.5;

    enemy.x += unitX * step * dt;
    enemy.y += unitY * step * dt;
    touchAttack(enemy, distance);
    return;
  }

  // Two or more: advance as a block, steering toward the player but keeping
  // glued to the rest of the pack so they arrive together.
  let packX = 0;
  let packY = 0;
  let count = 0;
  for (const other of game.enemies) {
    if (other === enemy || other.kind !== 'skeleton') continue;
    packX += other.x;
    packY += other.y;
    count += 1;
  }

  let vx = unitX;
  let vy = unitY;
  if (count > 0) {
    const toPackX = packX / count - enemy.x;
    const toPackY = packY / count - enemy.y;
    const length = Math.hypot(toPackX, toPackY) || 1;
    vx = unitX * 0.72 + (toPackX / length) * 0.28;
    vy = unitY * 0.72 + (toPackY / length) * 0.28;
    const normalise = Math.hypot(vx, vy) || 1;
    vx /= normalise;
    vy /= normalise;
  }

  enemy.x += vx * config.speed * dt;
  enemy.y += vy * config.speed * dt;
  touchAttack(enemy, distance);
}

function moveBat(enemy, unitX, unitY, distance, dt) {
  const config = ENEMY.bat;
  enemy.stateTime -= dt;

  if (enemy.state === 'dive') {
    // A committed straight lunge, faster than the player can walk.
    enemy.x += enemy.aimX * config.diveSpeed * dt;
    enemy.y += enemy.aimY * config.diveSpeed * dt;

    if (enemy.stateTime <= 0) {
      enemy.state = 'recover';
      enemy.stateTime = config.recoverTime;
      // Peel away instead of hovering in bite range.
      enemy.aimX = -unitX;
      enemy.aimY = -unitY;
    }
  } else if (enemy.state === 'recover') {
    enemy.x += enemy.aimX * config.recoverSpeed * dt;
    enemy.y += enemy.aimY * config.recoverSpeed * dt;

    if (enemy.stateTime <= 0) {
      enemy.state = 'kite';
      enemy.stateTime = config.kiteTime * (0.6 + Math.random() * 0.8);
    }
  } else if (enemy.state === 'windup') {
    // Hover for a beat so the dive reads as a telegraph, not a sucker punch.
    enemy.x -= unitX * config.speed * 0.4 * dt;
    enemy.y -= unitY * config.speed * 0.4 * dt;

    if (enemy.stateTime <= 0) {
      enemy.state = 'dive';
      enemy.stateTime = config.diveTime;
      enemy.aimX = unitX;
      enemy.aimY = unitY;
    }
  } else {
    // Kite: circle the player just outside sword reach.
    enemy.orbit += (config.speed / config.orbitRadius) * enemy.orbitSign * dt;
    const stationX = game.player.x + Math.cos(enemy.orbit) * config.orbitRadius;
    const stationY = game.player.y + Math.sin(enemy.orbit) * config.orbitRadius;

    const length = Math.hypot(stationX - enemy.x, stationY - enemy.y);
    if (length > 1) {
      const travel = Math.min(config.speed * dt, length);
      enemy.x += ((stationX - enemy.x) / length) * travel;
      enemy.y += ((stationY - enemy.y) / length) * travel;
    }

    if (enemy.stateTime <= 0) {
      enemy.state = 'windup';
      enemy.stateTime = config.windupTime;
    }
  }

  touchAttack(enemy, distance);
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
  if (player.hurt > 0 || game.over) return;

  player.hp = Math.max(0, player.hp - amount);
  player.hurt = PLAYER.hurtTime;
  game.shake = Math.max(game.shake, IMPACT.hurtShake);

  if (player.hp > 0) {
    game.events.push('hurt');
    return;
  }

  endRun();
}

// The run ends here. The summary is a snapshot so the card can be drawn after
// the simulation has already frozen.
function endRun() {
  const player = game.player;
  player.hp = 0;
  player.swing = 0;
  game.over = true;
  game.summary = {
    room: game.room,
    gold: game.gold,
    kills: game.kills,
    time: game.time,
    level: game.level,
  };
  game.events.push('death');
}

function updatePickups(dt) {
  const player = game.player;

  for (let i = game.pickups.length - 1; i >= 0; i -= 1) {
    const item = game.pickups[i];
    item.life += dt;
    item.bob += dt * 4;

    if (Math.hypot(item.x - player.x, item.y - player.y) >= 22) continue;

    if (item.kind === 'gold') {
      const value = item.value || 1;
      game.gold += value;
      game.pickups.splice(i, 1);
      game.events.push('coin');
      showToast(`+${value} gold`);
      continue;
    }

    // Health is only spent when it does something: a flask walked over at full
    // health stays on the floor for when it is needed.
    if (player.hp >= player.maxHp) continue;

    const heal = Math.min(player.maxHp - player.hp, item.kind === 'heart' ? player.maxHp : POTION_HEAL);
    player.hp += heal;
    game.pickups.splice(i, 1);
    game.events.push('heal');
    showToast(item.kind === 'heart' ? 'Health restored' : `+${heal} health`);
  }
}

function updateCorpses(dt) {
  for (let i = game.corpses.length - 1; i >= 0; i -= 1) {
    game.corpses[i].time += dt;
    if (game.corpses[i].time >= CORPSE_LIFE) game.corpses.splice(i, 1);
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
    if (game.enemies.length > 0) {
      game.waveBreak = 0;
      return;
    }

    // The last wave clears the room; the earlier ones follow a pause so the
    // player can reposition before the next group walks in.
    if (game.wave >= waveTotal()) {
      game.cleared = true;
      game.doorTimer = 0;
      game.events.push('clear');
      showToast('Room clear - exit open');
      return;
    }

    game.waveBreak += dt;
    if (game.waveBreak >= WAVE_DELAY) {
      game.wave += 1;
      game.waveBreak = 0;
      spawnWave();
      game.events.push('wave');
      showToast(`Wave ${game.wave} of ${waveTotal()}`);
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
    // The door you came through shuts behind you.
    game.events.push('close');
    showToast(`Room ${game.room}`);
  }

  if (transition.time >= TRANSITION.total) game.transition = null;
}

export { BOUNDS, DOOR, PLAYER, SPAWN, WAVES, XP_PER_LEVEL };
