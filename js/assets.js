// Every image the game draws, in one place. No fallback path lists:
// if a file is missing we want to know at boot, not mid-frame.

const MANIFEST = {
  floorTiles: 'assets/floor/floor_tiles.png',
  topWall1: 'assets/walls/top/top-wall-clean-1.png',
  topWall2: 'assets/walls/top/top-wall-clean-2.png',
  topWall3: 'assets/walls/top/top-wall-clean-3.png',
  bottomWall: 'assets/walls/bottom/bottom-wall-clean.png',
  corridor: 'assets/corridor/corridor-choice.png',
  player: 'assets/sprites/player.png',
  goblin: 'assets/sprites/goblin.png',
  bat: 'assets/sprites/bat.png',
  skeleton: 'assets/sprites/skeleton.png',
  barrel: 'assets/props/barrel.png',
  crate: 'assets/props/crate-1.png',
  crateStack: 'assets/props/crate-stack.png',
  pottery: 'assets/props/pottery.png',
  statue: 'assets/props/statue.png',
  pillar: 'assets/props/ruined-pillar.png',
  rubble: 'assets/props/rubble.png',
  gold: 'assets/loot/gold.png',
  potion: 'assets/loot/potion.png',
  heart: 'assets/loot/heart.png',
  arrow: 'assets/projectiles/goblin-arrow.png',
  hit: 'assets/effects/hit-spark.png',
  merchant: 'assets/merchant-room/merchant.png',
  stallLeft: 'assets/merchant-room/merchant-stall-left.png',
  stallCentre: 'assets/merchant-room/merchant-stall-centre.png',
  stallRight: 'assets/merchant-room/merchant-stall-right.png',
  weaponDrop: 'assets/loot/weapon-drop.png',
  armourDrop: 'assets/loot/armour-drop.png',
  boots: 'assets/armour/boots.png',
};

export const images = {};

export function loadAssets() {
  const entries = Object.entries(MANIFEST);
  return Promise.all(
    entries.map(([key, src]) => new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        images[key] = img;
        resolve();
      };
      img.onerror = () => reject(new Error(`Missing asset: ${src}`));
      img.src = src;
    })),
  );
}
