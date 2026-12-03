# Dungeon Survivor — Foundation 0.4

A small dungeon crawler in plain HTML, CSS and JavaScript. No build step, no
dependencies, no framework.

## Run it

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000>. It has to be served over HTTP because the game
uses ES modules.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Move | WASD / arrow keys | left stick |
| Swing | Space | SWING button |

## Core loop

Move → fight → kill → physically collect gold → clear the room → the door slides
open and light spills through → walk through the north exit → fade to the next
room.

A fighting room is three waves, and the door only opens once the third is down:

| Wave | Bats | Goblins | Skeletons |
| --- | --- | --- | --- |
| 1 | 3 | 2 | 0 |
| 2 | 3 | 3 | 1 |
| 3 | 4 | 3 | 3 |

That table is room one. Every room after it adds one more body to each wave,
rotating bat → goblin → skeleton, capped after six rooms so the deep floors do
not balloon.

There is a short pause between waves so an empty room registers before the next
group walks in. Skeletons are worth two gold instead of one, and every third
room adds 1 HP to everything.

Not every room is a fight: every fourth one is the merchant's, and arrives with
nothing to clear and the door already open (see below).

Each kind fights in its own way:

- **Bats** outrun the player, circle just outside sword reach, hover for a beat
  and then dive. The dive and the recovery after it are the windows to hit them.
- **Goblins** walk a ring around the walls and shoot from there. They are slower
  than the player, so closing them down is the player's job.
- **Skeletons** will not take single combat — alone, one gives ground and only
  creeps back in when the player pulls well away. Two or more advance together
  as a block.

Damage is tiered against a 10 HP player: a bat's touch is tiny (1), a goblin's is
moderate (2, and its arrows hit as hard as its claws) and a skeleton's is heavy
(3).

Every blow has weight. A landed hit freezes the simulation for 45ms, kicks the
view a couple of pixels and shoves the target back along the line of the swing;
a kill holds for 75ms and shakes harder. Enemies show a recoil pose while they
are reeling, and a killed body buckles, settles and fades over half a second, so
a fight leaves a floor rather than a puff of sparks.

Kills occasionally leave health behind: a flask is worth 2 HP and a heart tops
the bar up. Both are rolled per kill at 16% and 2%, weighted by how dangerous
the kill was (bats 0.75x, goblins 1x, skeletons 1.5x), so the reliable healing
comes off the enemies that cost something. Health is only spent when it heals:
walk over a flask at full health and it stays on the floor for later.

Those two numbers are measured rather than guessed. `tools/balance-test.mjs`
drives the real simulation with a hit-and-run bot and reports damage taken
against health recovered, room by room. A room costs roughly 10 health and
kills roughly 20 bodies, which at 16% / 2% leaves about 2.4 flasks and a heart
every third room on the floor; once overheal and flasks abandoned at the exit
are counted, that is a bit over a third of the damage taken, so drops buy a
room but not a floor.

## The merchant

Every fourth room is a stall rather than a fight. The room arrives already clear
and the exit already open, so a visit is optional: walk on and you keep the gold.
A hooded shopkeeper stands at a counter twice their height, and three upgrades
sit on pads beside it. Stand on a pad and swing to buy — the same button the
sword uses, and the swing reads as reaching for the thing. The pad's name and
price are drawn over everything on the floor, so standing on one never hides
what it does or what it costs. The price goes gold when the purse covers it,
grey when it does not.

| Item | Effect | Price |
| --- | --- | --- |
| Boots | +15 walk speed | 25 |
| Plates | +2 max HP, granted on the spot | 40 |
| Whetstone | +1 sword damage, permanent | 55 |

Those prices are set against measured earnings, not guessed. Gold is 1 per bat or
goblin and 2 per skeleton, so room one puts 24 coins on the floor and later rooms
put a little more. `tools/balance-test.mjs` played twenty runs with the same bot
the health economy is tuned against, and it reached the first stall carrying
about 70 gold. So the two cheap upgrades together are one visit's savings, the
whetstone alone is one visit, and the whole shelf is two visits. Every visit
restocks, so the sword can be honed again on the next pass.

The three upgrades deliberately sit on the axes a level does not: damage, max HP
and speed, against the level-up's own +1 HP and every-third-level +1 sword.

## Run structure

A run has a beginning and an end. Hit 0 HP and the dungeon keeps you: the room
freezes on the killing frame, then a card in the splash screen's style reports
the room reached, gold carried, kills made and time survived, and offers the
door again.

Levels are the run's steady power curve and the merchant is the other one: what
the stall sells is bought with gold, so it grows as the player chooses rather
than with time. Every level adds 1 max HP — granted on the spot, so a level
landed mid-fight is a rescue as well as a reward — and every third level the
sword hits one harder (level 3, 6, 9 …). Enemy health creeps up one per three
rooms, so the curves are deliberately matched.

The deepest room reached is kept in `localStorage` under
`dungeon-survivor.best-room` and printed above the start button. Storage is
treated as optional: private modes and blocked storage simply have no record.

Intentionally excluded: treasure rooms, bosses, elites, procedural generation and
inferred collision.

## Layout

```
index.html        markup only — no inline styles, no inline handlers
css/style.css     palette as custom properties, one rule per line
js/assets.js      one manifest, fails loudly on a missing file
js/audio.js       sound library loader, unlocked on first gesture
js/input.js       keyboard + touch, one move vector and an attack flag
js/game.js        state, room loop, player, enemies, pickups, sound events
js/render.js      canvas drawing: composed room, props, entities, effects
js/hud.js         the only module that touches HUD ids
js/progress.js    the best-room record, stored defensively in localStorage
js/main.js        boot and the fixed-timestep loop
tools/            dependency-free art and audio generators
assets/           art and audio
```

## Art pipeline

Every image in the game is generated from source by a tool in `tools/`, with no
dependencies and no third-party art. They all share `tools/pixel-kit.mjs`: an
RGBA canvas, a 1px ink outline pass, a lit-top-left / shaded-bottom-right bevel,
a hand-rolled PNG encoder and one palette borrowed from the knight's sheet. That
is why the knight, the bat, the barrel and the wall are cut from the same stone.

| Tool | Writes |
| --- | --- |
| `make-player-sheet.mjs` | the knight: 16×3 sheet of 32px frames |
| `make-enemy-sheets.mjs` | bat, goblin and skeleton, in the same layout |
| `make-room-art.mjs` | floor tiles, the three top walls, the bottom wall, the corridor |
| `make-prop-art.mjs` | props, gold, the flask, the heart, the goblin arrow and the hit spark |
| `make-merchant-art.mjs` | the merchant's counter, in three tiling sections, and the trader |
| `make-title-art.mjs` | the start screen and both icons |
| `make-audio.mjs` | the seamless dungeon ambience bed |

Run any of them with `node tools/<name>.mjs`; the art tools take an optional
`--preview <dir>` that writes scaled copies for eyeballing. The enemy and player
sheets also print a per-frame report, because a walk cycle that drifts one frame
up is invisible until it is moving.

`node tools/balance-test.mjs [runs] [rooms]` is the odd one out: it makes no
art. It plays the real simulation with a bot and prints the health economy room
by room, which is where the drop rates above come from.

## How the room is drawn

The room is composed at runtime from modular art rather than drawn from one
baked image. The set is generated by `node tools/make-room-art.mjs`, in the same
style as the knight: a 1px ink outline on every stone, lit top-left, shaded
bottom-right, and the knight's own steel ramp borrowed as the stone ramp. The
arch is a constant shared with the renderer — the corridor is clipped into it,
so the two have to agree.

- `assets/floor/floor_tiles.png` — a 4×3 sheet of 32px stone tiles, tiled across
  the floor and chosen per cell by a stable hash so it never flickers
- `assets/walls/top/top-wall-clean-{1,2,3}.png` — the 360px wall with the
  archway, rotated per room number
- `assets/walls/bottom/bottom-wall-clean.png` — the 360px base course

The door, its glow and the edge shadow are drawn in code, so the room state does
not depend on having separate open and closed artwork. Wall variant 1 has two
empty iron cradles, and the renderer lights them with a pixel flame and a soft
pool of light that flickers on `game.time`.

## Sound

Effects are short samples, fired by name from `game.events`: the simulation
never touches the audio context. A light swing occasionally lands heavy, and
hits, kills and coins are pitched a little differently each time, so a fight
does not sound like one sample on repeat.

Underneath them runs `assets/audio/world/ambience-dungeon.wav`, a seamless
20-second bed — a low drone, a soft air layer, water dripping and the occasional
spit of a torch. It is synthesized by `node tools/make-audio.mjs`: every periodic
partial divides the loop length exactly and the tail is folded back over the
head, so it repeats without a click. It starts on the first tap, fades in, and
sits well under the effects.

`game.js` imports nothing and touches no browser API. It asks for sound by
pushing event names onto `game.events`, and the loop drains them — which is what
lets the whole simulation run under Node in tests.
