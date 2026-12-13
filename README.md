# Bannerfall Vale

[![make.fun competition](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![make.fun rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/jehan771/bannerfall-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![make.fun reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/jehan771/bannerfall-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

A complete, original turn-based tactics game in the browser. Four heroes —
Ser Brann the knight, Wren the archer, Ilsa the ember mage and Mother Odde
the cleric — hold two river bridges against seven raiders (goblins, a slinger,
orc raiders, a hex shaman and Ulg the Wall, an ogre brute) on a 10×8 vale.

## Features

- **Initiative turn order** — fastest unit acts first, heroes and raiders
  interleaved, shown as a live chip strip with HP bars.
- **Move + action in any order** each activation; blue tiles are the real
  Dijkstra move range (pinewood and hills cost 2, the river blocks, foes
  block, allies can be passed through), red tiles are the weapon range ring.
- **Combat forecast** before you commit: damage, hit chance, pinewood cover
  (-20% hit), high-ground bonus (+10% hit, +1 damage, +1 DEF), and the
  counterattack you would eat.
- **Four signature abilities** on cooldowns: Shield Wall (shield + stun),
  Piercing Shot (range 2–4, ignores cover, poisons), Ember Nova (3×3 blast),
  Radiant Mend (3×3 heal + smite). Plus poison, stun and shield statuses,
  crits, damage numbers, projectiles, particles and a battle log.
- **Enemy AI** that scores every reachable tile: secures kills, focuses the
  wounded, hunts soft targets, takes cover and high ground, and marches over
  the bridges when it cannot strike.
- Objective panel, round counter, victory/defeat screens with battle stats
  and instant restart. Procedural WebAudio sound, no assets, no network.

## Controls

- **Mouse:** click a blue tile to move, a ringed foe to strike, buttons for
  ability / end turn. Hover any unit or tile to inspect it and see the forecast.
- **Keyboard:** arrows/WASD move the cursor, Enter confirms, Esc cancels,
  Q arms the ability, Space ends the turn, M mutes, R restarts.

## Run

Serve the `game/` folder with any static server and open `index.html`:

```sh
python3 -m http.server --directory game 8000
# then open http://localhost:8000/
```

Deterministic screenshot scenes: `?shot=cover|move|battle|victory&seed=1`.

Packaging (Node 22): `node main.ts` copies `game/` and `screenshots/` into
`$MAKEFUN_OUTPUT_DIR` (default `/output`) and writes `dossier.json`.

## Layout

- `game/src/config.js` — constants, terrain, roster, map
- `game/src/units.js` — unit construction, statuses, damage/healing
- `game/src/map.js` — movement range, paths, attack rings, combat forecast
- `game/src/ai.js` — enemy tile scoring
- `game/src/render.js` — all canvas drawing (vale, units, HUD, overlays)
- `game/src/input.js` — mouse + keyboard translation
- `game/src/audio.js` — procedural WebAudio effects
- `game/src/shots.js` — deterministic screenshot staging
- `game/src/main.js` — state machine: activations, strikes, abilities, phases

MIT licensed. All art, names and sounds are original and drawn/synthesised in code.
