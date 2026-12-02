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

Each room is three waves, and the door only opens once the third is down:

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

Intentionally excluded: merchants, treasure rooms, bosses, elites, procedural
generation and inferred collision.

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
js/main.js        boot and the fixed-timestep loop
assets/           art and audio, recovered from the 0.3.8 web snapshot
```

## How the room is drawn

The room is composed at runtime from the recovered modular art rather than drawn
from one baked image:

- `assets/floor/floor_tiles.png` — a 4×3 sheet of 32px stone tiles, tiled across
  the floor and chosen per cell by a stable hash so it never flickers
- `assets/walls/top/top-wall-clean-{1,2,3}.png` — the 360px wall with the
  archway, rotated per room number
- `assets/walls/bottom/bottom-wall-clean.png` — the 360px base course

The door, its glow and the edge shadow are drawn in code, so the room state does
not depend on having separate open and closed artwork.

`game.js` imports nothing and touches no browser API. It asks for sound by
pushing event names onto `game.events`, and the loop drains them — which is what
lets the whole simulation run under Node in tests.
