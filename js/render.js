// Canvas only. Reads the state, never writes to it.

import { images } from './assets.js';
import { CORPSE_LIFE, DOOR, PLAYER, ROOM, VIEW } from './game.js';

const SPRITE = 32;
const TILE = 32;
const FLOOR_VARIANTS = 12;

// The painted archway in the top wall; measured from the artwork.
const ARCH = { x: 158, y: 44, width: 44, height: 94 };

const TOP_WALL_KEYS = ['topWall1', 'topWall2', 'topWall3'];

// row 1 is the walk cycle. Bats keep a single direction block: their silhouette
// is symmetric, so four facing blocks would only break the flap cycle.
const ENEMY_SPRITES = {
  goblin: { image: 'goblin', row: 1, directional: true },
  bat: { image: 'bat', row: 1, directional: false },
  skeleton: { image: 'skeleton', row: 1, directional: true },
};

// Extra rows every enemy sheet carries: one recoil pose and two death frames.
const HURT_ROW = 3;
const DEATH_A_ROW = 4;
const DEATH_B_ROW = 5;

// The corridor art is drawn at exactly the size of the opening, so the whole
// image is the crop and the passage cannot land off-centre.
const CORRIDOR_CROP = { x: 0, y: 0, width: 58, height: 124 };

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function drawFrame(ctx, game) {
  // Shake can pull the room past the edge of the canvas, so the base is painted
  // first and the room is drawn on top of it.
  ctx.fillStyle = '#02090a';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  ctx.save();
  if (game.shake > 0.05) {
    // Frozen for the length of the hitstop, which is exactly what a held impact
    // frame wants: the scene sits off-centre for a beat, then rings back.
    const t = game.time * 78;
    ctx.translate(Math.sin(t) * game.shake, Math.cos(t * 1.7) * game.shake * 0.8);
  }

  drawFloor(ctx);
  drawTopWall(ctx, game);
  drawSconces(ctx, game);
  drawBottomWall(ctx);
  drawFloorShade(ctx);
  drawShop(ctx, game);
  drawProps(ctx, game);
  drawCorpses(ctx, game);
  drawDoor(ctx, game);
  drawPickups(ctx, game);
  drawEnemies(ctx, game);
  drawPlayer(ctx, game);
  drawShopLabels(ctx, game);
  drawArrows(ctx, game);
  drawSparks(ctx, game);
  ctx.restore();

  drawHurtOverlay(ctx, game);
  drawTransition(ctx, game);
}

// A kill leaves a body behind for half a second: the buckled frame, then the
// settled heap, fading out before the floor has to be clear again.
// --- merchant ------------------------------------------------------------

// The stall is three 48x64 sections that tile into one counter, drawn from the
// same kit as the room and the cast. It is twice the trader's height on purpose:
// a stall no taller than the shopkeeper it shelters reads as a bench. It sits on
// the left because the exit is the middle of the top wall, and the walk to it
// should stay clear.
const SHOP_STALL = { x: 24, y: 252, section: 48, height: 64 };
const SHOP_STALL_KEYS = ['stallLeft', 'stallCentre', 'stallRight'];
const SHOP_STALL_WIDTH = SHOP_STALL.section * SHOP_STALL_KEYS.length;

// The last row the counter art paints. Everything in the room stands on a line,
// so the trader and both shadows use the counter's own.
const SHOP_BASE = SHOP_STALL.y + 60;

// The trader's own 32px cell, beside the counter and on the same line.
const SHOP_MERCHANT = { x: 184 };
const SHOP_TRADER = 32;

const SHOP_ART = {
  whetstone: { image: 'weaponDrop', glow: '#ffd86a' },
  plates: { image: 'armourDrop', glow: '#9fc4e8' },
  boots: { image: 'boots', glow: '#b6e8a0' },
};

const SHOP_LABEL = {
  whetstone: '+1 SWORD',
  plates: '+2 HP',
  boots: '+15 SPEED',
};

function drawShop(ctx, game) {
  if (game.shop.length === 0) return;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // One footprint under the whole counter, centred on the line the art ends on.
  // A shadow drawn below that line is what makes a sprite look like it floats.
  drawFootprint(ctx, SHOP_STALL.x + SHOP_STALL_WIDTH / 2, SHOP_BASE, SHOP_STALL_WIDTH / 2 - 4, 6);

  for (let i = 0; i < SHOP_STALL_KEYS.length; i += 1) {
    const x = SHOP_STALL.x + i * SHOP_STALL.section;
    ctx.drawImage(images[SHOP_STALL_KEYS[i]], x, SHOP_STALL.y, SHOP_STALL.section, SHOP_STALL.height);
  }

  // The trader stands on the counter's baseline, so the two share one floor.
  drawFootprint(ctx, SHOP_MERCHANT.x, SHOP_BASE, 12, 4);
  ctx.drawImage(images.merchant, 0, 0, SHOP_TRADER, SHOP_TRADER, SHOP_MERCHANT.x - SHOP_TRADER / 2, SHOP_BASE - 31, SHOP_TRADER, SHOP_TRADER);

  // The one instruction the room needs, under the counter.
  ctx.fillStyle = 'rgba(226, 178, 86, 0.8)';
  ctx.font = '700 8px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SWING AT AN ITEM TO BUY', SHOP_STALL.x + SHOP_STALL_WIDTH / 2, SHOP_BASE + 16);
  ctx.restore();

  for (const item of game.shop) drawShopItem(ctx, game, item);
}

// Each pad is a mat and the upgrade's own icon. The name and the price are drawn
// after the player (drawShopLabels), so standing on a pad cannot hide the two
// things the room is actually asking about.
function drawShopItem(ctx, game, item) {
  const art = SHOP_ART[item.id];
  const affordable = !item.sold && game.gold >= item.price;
  const pulse = (Math.sin(game.time * 2.2 + item.y) + 1) / 2;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.textAlign = 'center';

  ctx.globalAlpha = item.sold ? 0.18 : 0.5;
  ctx.fillStyle = '#1a1014';
  ctx.beginPath();
  ctx.ellipse(item.x, item.y + 2, 18, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  if (!item.sold) {
    // The icon sits on the mat rather than floating above it: a pad is a place
    // something is laid out, not a pickup mid-bob.
    ctx.globalAlpha = affordable ? 0.28 + pulse * 0.16 : 0.1;
    ctx.fillStyle = art.glow;
    ctx.beginPath();
    ctx.arc(item.x, item.y - 10, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = affordable ? 1 : 0.62;
    ctx.drawImage(images[art.image], item.x - 13, item.y - 24, 26, 26);
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}

// The labels ride on top of everything on the floor. A pad is where the player
// stands to buy, so the mat and its icon are always partly covered; the name and
// the price never should be. The ink halo holds them against boots, cloak and
// the glow behind the icon alike. The price goes gold when the purse covers it
// and grey when it does not, so the choice is readable without opening anything.
function drawShopLabels(ctx, game) {
  if (game.shop.length === 0) return;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(4, 10, 12, 0.92)';
  ctx.lineWidth = 3;

  for (const item of game.shop) {
    const affordable = !item.sold && game.gold >= item.price;
    const name = item.sold ? 'SOLD' : SHOP_LABEL[item.id];

    ctx.font = '700 8px ui-monospace, monospace';
    ctx.strokeText(name, item.x, item.y - 28);
    ctx.fillStyle = item.sold ? 'rgba(140, 152, 154, 0.75)' : 'rgba(220, 232, 228, 0.96)';
    ctx.fillText(name, item.x, item.y - 28);

    if (item.sold) continue;

    ctx.font = '700 9px ui-monospace, monospace';
    ctx.strokeText(`${item.price}g`, item.x, item.y + 16);
    ctx.fillStyle = affordable ? '#ffd86a' : 'rgba(162, 174, 176, 0.88)';
    ctx.fillText(`${item.price}g`, item.x, item.y + 16);
  }

  ctx.restore();
}

function drawCorpses(ctx, game) {
  for (const corpse of game.corpses) {
    const sprite = ENEMY_SPRITES[corpse.kind] || ENEMY_SPRITES.bat;
    const row = corpse.time > CORPSE_LIFE * 0.45 ? DEATH_B_ROW : DEATH_A_ROW;
    const column = (sprite.directional ? corpse.dir : 0) * 4;
    const fade = Math.min(1, (CORPSE_LIFE - corpse.time) / 0.2);

    ctx.save();
    ctx.globalAlpha = clamp(fade, 0, 1);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      images[sprite.image],
      column * SPRITE, row * SPRITE, SPRITE, SPRITE,
      Math.round(corpse.x - SPRITE / 2), Math.round(corpse.y - SPRITE / 2), SPRITE, SPRITE,
    );
    ctx.restore();
  }
}

function drawFloor(ctx) {
  const height = ROOM.floorBottom - ROOM.floorTop;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, ROOM.floorTop, VIEW.width, height);
  ctx.clip();

  for (let y = ROOM.floorTop; y < ROOM.floorBottom; y += TILE) {
    for (let x = 0; x < VIEW.width; x += TILE) {
      // Stable hash rather than a plain modulo, which bands diagonally.
      const column = Math.floor(x / TILE);
      const row = Math.floor(y / TILE);
      const hash = (column * 73856093) ^ (row * 19349663);
      const variant = ((hash % FLOOR_VARIANTS) + FLOOR_VARIANTS) % FLOOR_VARIANTS;
      const sourceX = (variant % 4) * TILE;
      const sourceY = Math.floor(variant / 4) * TILE;
      ctx.drawImage(images.floorTiles, sourceX, sourceY, TILE, TILE, x, y, TILE, TILE);
    }
  }

  ctx.restore();
}

function drawTopWall(ctx, game) {
  const key = TOP_WALL_KEYS[(game.room - 1) % TOP_WALL_KEYS.length];
  ctx.drawImage(images[key], 0, 0, VIEW.width, ROOM.wallTop);
}

// Wall variant 1 has two empty iron cradles. Lighting them in code keeps the
// flame animated without a sheet, and gives the room a moving light source.
const SCONCES = [96, 264];
const FLAME_ROWS = [7, 7, 7, 6, 6, 5, 4, 4, 3, 2, 2, 1];

function drawSconces(ctx, game) {
  const key = TOP_WALL_KEYS[(game.room - 1) % TOP_WALL_KEYS.length];
  if (key !== 'topWall1') return;

  for (let index = 0; index < SCONCES.length; index += 1) {
    const cx = SCONCES[index];
    const wobble = Math.sin(game.time * 7.3 + index * 2.4) + Math.sin(game.time * 17.1 + index) * 0.5;
    const baseY = 84;

    // A soft pool of light on the wall is what makes a 7px flame read as fire.
    const glow = ctx.createRadialGradient(cx, baseY - 8, 2, cx, baseY - 8, 46);
    glow.addColorStop(0, 'rgba(255, 178, 92, 0.32)');
    glow.addColorStop(0.5, 'rgba(255, 150, 70, 0.11)');
    glow.addColorStop(1, 'rgba(255, 150, 70, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - 46, baseY - 54, 92, 92);

    // The flame is drawn as pixel rows, so it belongs to the wall art rather
    // than floating on top of it as a smooth vector blob.
    for (let i = 0; i < FLAME_ROWS.length; i += 1) {
      const w = FLAME_ROWS[i];
      const lean = (wobble * i) / FLAME_ROWS.length;
      const x = Math.round(cx - w / 2 + lean);
      const y = baseY - 1 - i;
      ctx.fillStyle = i < 3 ? '#ffd88a' : i < 7 ? '#f0a04a' : '#c04a30';
      ctx.fillRect(x, y, w, 1);
    }

    // Hot core, right at the wick.
    ctx.fillStyle = '#fff3d2';
    ctx.fillRect(cx - 1, baseY - 4, 3, 3);
  }
}

function drawBottomWall(ctx) {
  ctx.drawImage(images.bottomWall, 0, ROOM.wallBottom, VIEW.width, VIEW.height - ROOM.wallBottom);
}

// Room dressing. Drawn under everything and tucked against the walls, so no
// prop reads as something the player should be able to collide with.
const PROP_POOL = ['barrel', 'crate', 'crateStack', 'pottery', 'statue', 'pillar', 'rubble'];
const PROP_SLOTS = [
  { x: 18, y: 200 },
  { x: 342, y: 292 },
  { x: 18, y: 408 },
  { x: 342, y: 512 },
];

function drawProps(ctx, game) {
  for (let i = 0; i < PROP_SLOTS.length; i += 1) {
    const slot = PROP_SLOTS[i];
    const image = images[PROP_POOL[(game.room * 3 + i * 5) % PROP_POOL.length]];
    if (!image) continue;
    drawShadow(ctx, slot.x, slot.y + 2, 26);
    ctx.drawImage(image, Math.round(slot.x - 16), Math.round(slot.y - 16), 32, 32);
  }
}

function drawFloorShade(ctx) {
  const height = ROOM.floorBottom - ROOM.floorTop;

  // The side walls are outside the frame, so fake them with edge shadow.
  const left = ctx.createLinearGradient(0, 0, 30, 0);
  left.addColorStop(0, 'rgba(3, 9, 11, 0.9)');
  left.addColorStop(1, 'rgba(3, 9, 11, 0)');
  ctx.fillStyle = left;
  ctx.fillRect(0, ROOM.floorTop, 30, height);

  const right = ctx.createLinearGradient(VIEW.width, 0, VIEW.width - 30, 0);
  right.addColorStop(0, 'rgba(3, 9, 11, 0.9)');
  right.addColorStop(1, 'rgba(3, 9, 11, 0)');
  ctx.fillStyle = right;
  ctx.fillRect(VIEW.width - 30, ROOM.floorTop, 30, height);

  // Depth shadow cast by the top wall.
  const top = ctx.createLinearGradient(0, ROOM.floorTop, 0, ROOM.floorTop + 26);
  top.addColorStop(0, 'rgba(2, 8, 10, 0.85)');
  top.addColorStop(1, 'rgba(2, 8, 10, 0)');
  ctx.fillStyle = top;
  ctx.fillRect(0, ROOM.floorTop, VIEW.width, 26);
}

function drawDoor(ctx, game) {
  const arch = ARCH;
  const open = game.doorOpen;
  const centreX = arch.x + arch.width / 2;

  // What is actually through the doorway. The wall art has a torch niche here,
  // so the recess is painted over with the corridor to read as a passage.
  ctx.save();
  ctx.beginPath();
  ctx.rect(arch.x, arch.y, arch.width, arch.height);
  ctx.clip();
  ctx.fillStyle = '#050c0d';
  ctx.fillRect(arch.x, arch.y, arch.width, arch.height);

  ctx.drawImage(
    images.corridor,
    CORRIDOR_CROP.x, CORRIDOR_CROP.y, CORRIDOR_CROP.width, CORRIDOR_CROP.height,
    arch.x, arch.y, arch.width, arch.height,
  );

  // Deepen the sides so the opening still reads as a recess.
  const shade = ctx.createLinearGradient(arch.x, 0, arch.x + arch.width, 0);
  shade.addColorStop(0, 'rgba(3, 9, 11, 0.95)');
  shade.addColorStop(0.18, 'rgba(3, 9, 11, 0)');
  shade.addColorStop(0.82, 'rgba(3, 9, 11, 0)');
  shade.addColorStop(1, 'rgba(3, 9, 11, 0.95)');
  ctx.fillStyle = shade;
  ctx.fillRect(arch.x, arch.y, arch.width, arch.height);
  ctx.restore();

  // Light spilling out into the room as the door opens.
  if (open > 0) {
    const pulse = (0.3 + (Math.sin(game.time * 3) + 1) * 0.09) * open;
    const glow = ctx.createRadialGradient(centreX, arch.y + arch.height, 4, centreX, arch.y + arch.height, 96);
    glow.addColorStop(0, `rgba(255, 198, 104, ${pulse})`);
    glow.addColorStop(1, 'rgba(255, 198, 104, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, ROOM.floorTop - 96, VIEW.width, ROOM.floorTop + 48);
  }

  if (open >= 1) return;

  // Two timber leaves that slide apart into the jambs.
  const leafWidth = arch.width / 2;
  const slide = open * leafWidth;

  ctx.save();
  ctx.beginPath();
  ctx.rect(arch.x, arch.y, arch.width, arch.height);
  ctx.clip();
  drawDoorLeaf(ctx, arch.x - slide, arch.y, leafWidth, arch.height, 1);
  drawDoorLeaf(ctx, arch.x + leafWidth + slide, arch.y, leafWidth, arch.height, -1);
  ctx.restore();
}

// The door is drawn in code, so it has to match the painted room: dark timber,
// an ink seam between the planks, iron bands with studs and a gold ring.
function drawDoorLeaf(ctx, x, y, width, height, side) {
  ctx.fillStyle = '#2d2016';
  ctx.fillRect(x, y, width, height);

  // Planks: ink seam, then the lit edge of the next board.
  for (let px = x + 6; px < x + width; px += 6) {
    ctx.fillStyle = 'rgba(10, 7, 4, 0.85)';
    ctx.fillRect(px, y, 1, height);
    ctx.fillStyle = 'rgba(124, 90, 56, 0.35)';
    ctx.fillRect(px + 1, y, 1, height);
  }

  // Iron bands: lit along the top, inked underneath, with studs.
  for (const bandY of [y + 14, y + height - 26]) {
    ctx.fillStyle = '#3d4a56';
    ctx.fillRect(x, bandY, width, 6);
    ctx.fillStyle = '#8a9aa0';
    ctx.fillRect(x, bandY, width, 1);
    ctx.fillStyle = 'rgba(8, 6, 10, 0.9)';
    ctx.fillRect(x, bandY + 6, width, 1);
    ctx.fillStyle = '#c9d3da';
    for (let sx = x + 4; sx < x + width; sx += 8) ctx.fillRect(sx, bandY + 2, 1, 2);
  }

  // Ink the jamb edge so the leaf reads as a slab rather than a brown panel.
  ctx.fillStyle = 'rgba(10, 7, 4, 0.9)';
  ctx.fillRect(side > 0 ? x + width - 1 : x, y, 1, height);

  const midY = y + height * 0.5;

  if (side > 0) {
    // Gold ring on the leaf that opens first, inked so it holds against the
    // timber. Only one: two rings facing each other read as a pair of eyes.
    const ringX = x + width - 5;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10, 7, 4, 0.9)';
    ctx.beginPath();
    ctx.arc(ringX, midY, 3.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#e2b256';
    ctx.beginPath();
    ctx.arc(ringX, midY, 3.5, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Iron escutcheon with a keyhole on the other leaf.
    const kx = x + 6;
    ctx.fillStyle = 'rgba(10, 7, 4, 0.9)';
    ctx.fillRect(kx - 2, midY - 5, 8, 11);
    ctx.fillStyle = '#8a9aa0';
    ctx.fillRect(kx - 1, midY - 4, 6, 9);
    ctx.fillStyle = 'rgba(8, 6, 10, 0.9)';
    ctx.fillRect(kx + 1, midY - 2, 2, 5);
  }
}

// A contact shadow: two stacked ellipses centred on the line an object's art
// ends on, the wider one fainter. It has to overlap the base of the shape - a
// shadow that sits clear below the art reads as a gap, and the object floats.
function drawFootprint(ctx, x, base, rx, ry) {
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  ctx.beginPath();
  ctx.ellipse(x, base - 1, rx * 1.16, ry * 1.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.ellipse(x, base - 2, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawShadow(ctx, x, y, size) {
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.ellipse(x, y + size * 0.42, size * 0.3, size * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSprite(ctx, image, column, row, x, y, size = SPRITE, alpha = 1, scale = 1) {
  drawShadow(ctx, x, y, size);

  const drawn = Math.round(size * scale);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    image,
    column * SPRITE, row * SPRITE, SPRITE, SPRITE,
    Math.round(x - drawn / 2), Math.round(y - drawn / 2), drawn, drawn,
  );
  ctx.restore();
}

function drawEnemies(ctx, game) {
  const walkFrame = Math.floor(game.time * 7) % 4;

  for (const enemy of game.enemies) {
    const sprite = ENEMY_SPRITES[enemy.kind] || ENEMY_SPRITES.bat;
    const direction = sprite.directional ? enemy.dir : 0;
    // A bat swells a little through its windup and dive, so the lunge is telegraphed.
    const scale = enemy.state === 'windup' ? 1.14 : enemy.state === 'dive' ? 1.07 : 1;
    // Reeling: the recoil pose replaces the walk cycle outright. The white hit
    // flash that used to sit over the sprite would only hide the pose.
    const reeling = enemy.hurt > 0;
    drawSprite(
      ctx, images[sprite.image], direction * 4 + (reeling ? 0 : walkFrame),
      reeling ? HURT_ROW : sprite.row, enemy.x, enemy.y, SPRITE, 1, scale,
    );
  }
}

function drawPlayer(ctx, game) {
  const player = game.player;
  const frame = player.moving ? Math.floor(game.time * 8) % 4 : 0;
  drawSprite(ctx, images.player, player.dir * 4 + frame, player.moving ? 1 : 0, player.x, player.y);

  if (player.swing > 0) drawSwing(ctx, player);

  if (player.hurt > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, player.hurt / 0.5) * 0.22;
    ctx.fillStyle = '#ff4b4b';
    ctx.beginPath();
    ctx.arc(player.x, player.y, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// The swing arc is drawn rather than blitted: the recovered art set has no
// slash frame, and an arc keeps the reach readable at any facing.
//
// `swingAngle` is the bearing to the foe the swing was aimed at, captured when
// the blade left the scabbard. The sweep is added on top of it, so the slash
// travels across the target instead of always across the screen's right side.
function drawSwing(ctx, player) {
  const progress = 1 - player.swing / PLAYER.attackDuration;
  const sweep = -0.9 + progress * 1.8;

  ctx.save();
  ctx.translate(player.x, player.y - 4);
  ctx.rotate(player.swingAngle + sweep);
  ctx.lineCap = 'round';

  ctx.globalAlpha = 0.9 - progress * 0.45;
  ctx.strokeStyle = '#e8fbf6';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 23, -0.42, 0.42);
  ctx.stroke();

  ctx.globalAlpha = (0.9 - progress * 0.45) * 0.35;
  ctx.strokeStyle = '#7fe8d4';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(0, 0, 20, -0.3, 0.3);
  ctx.stroke();

  ctx.restore();
}

// Every pickup is a 32px file with a coloured halo behind it, so a flask reads
// as healing at a glance rather than as another coin. Sizes live in PICKUP_DRAW.
const PICKUP_ART = {
  gold: { image: 'gold', glow: '#ffd86a' },
  potion: { image: 'potion', glow: '#ff8a72' },
  heart: { image: 'heart', glow: '#ff5d5d' },
};

// Coins are drawn first and health on top of them, so a flask that lands in a
// pile is still the thing you see. Health also gets a bigger sprite, a shadowed
// plinth and its own pulse, which separates it from a coin at a glance.
const PICKUP_ORDER = { gold: 0, potion: 1, heart: 2 };
const PICKUP_DRAW = { gold: { size: 16, glow: 6 }, potion: { size: 20, glow: 8 }, heart: { size: 20, glow: 9 } };

function drawPickups(ctx, game) {
  const items = [...game.pickups].sort((a, b) => (PICKUP_ORDER[a.kind] || 0) - (PICKUP_ORDER[b.kind] || 0));

  for (const item of items) {
    const art = PICKUP_ART[item.kind] || PICKUP_ART.gold;
    const draw = PICKUP_DRAW[item.kind] || PICKUP_DRAW.gold;
    const lift = Math.sin(item.bob) * 2;
    const pulse = (Math.sin(item.bob * 1.6) + 1) / 2;
    const health = item.kind !== 'gold';

    if (health) {
      // A dark seat on the floor, then the glow, so the pickup sits on the
      // stone instead of blending into whatever it was dropped over.
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = '#04100f';
      ctx.beginPath();
      ctx.ellipse(item.x, item.y - 1, 9, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = 0.3 + pulse * 0.15;
      ctx.strokeStyle = art.glow;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(item.x, item.y - 1, 10 + pulse * 2.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.globalAlpha = health ? 0.5 + pulse * 0.25 : 0.35 + pulse * 0.15;
    ctx.fillStyle = art.glow;
    ctx.beginPath();
    ctx.arc(item.x, item.y - draw.size / 2 + lift, draw.glow, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.drawImage(
      images[art.image],
      Math.round(item.x - draw.size / 2),
      Math.round(item.y - draw.size + lift),
      draw.size, draw.size,
    );
  }
}

function drawArrows(ctx, game) {
  const size = 22;

  for (const arrow of game.arrows) {
    ctx.save();
    ctx.translate(arrow.x, arrow.y);
    // The arrow art points up, so a quarter turn aligns it with travel.
    ctx.rotate(Math.atan2(arrow.vy, arrow.vx) + Math.PI / 2);
    ctx.drawImage(images.arrow, -size / 2, -size / 2, size, size);
    ctx.restore();
  }
}

function drawSparks(ctx, game) {
  const size = 26;
  for (const spark of game.sparks) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, spark.life / spark.max);
    ctx.drawImage(images.hit, Math.round(spark.x - size / 2), Math.round(spark.y - size / 2), size, size);
    ctx.restore();
  }
}

function drawHurtOverlay(ctx, game) {
  const player = game.player;
  if (player.hp / player.maxHp > 0.4) return;

  const alpha = 0.1 + (Math.sin(game.time * 5) + 1) * 0.05;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#8f3036';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.restore();
}

function drawTransition(ctx, game) {
  const transition = game.transition;
  if (!transition) return;

  const alpha = transition.switched
    ? 1 - clamp((transition.time - 0.3) / 0.32, 0, 1)
    : clamp(transition.time / 0.3, 0, 1);

  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.fillStyle = '#02090a';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  if (alpha > 0.55) {
    ctx.globalAlpha = (alpha - 0.55) / 0.45;
    ctx.fillStyle = '#83f0d7';
    ctx.font = '700 18px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`ROOM ${game.room}`, VIEW.width / 2, VIEW.height / 2 + 6);
  }
  ctx.restore();
}
