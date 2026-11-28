# Cloudroot

[![Make Minecraft bounty](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![Leaderboard rank](https://make.fun/badge/make-minecraft-01/alvian24kei/cloudroot/rank.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01#leaderboard)
[![Reward](https://make.fun/badge/make-minecraft-01/alvian24kei/cloudroot/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

A first-person voxel sandbox on a floating island that is coming apart at the rim.
Mine its crystals, plant glowseeds in the turf, and grow root trees that hold the ground
together before the sky takes the rest.

![The island, a root tree and the crumbling rim](screenshots/2-play.jpg)

## The twist

The island does not just sit there: **it crumbles**. Exposed ground near the rim runs a
countdown in three visible stages — hairline cracks, then a heated glow, then the whole
column drops away as rubble. Mining anywhere near the edge hurries it along.

Your answer is the **glowseed**. Harvest seeds from the crystal flowers on the turf, plant
one (E) in bare ground, and twenty seconds later a root tree grows. Its roots anchor every
block around it: anchored ground never crumbles and glows faintly cyan.

So the usual voxel instinct — spread out and build wide — is punished. What pays off is
rooting a small area first, then building and mining outward from ground you have saved.
Every block you anchor is score, and every crystal is score.

## Goal

- **Collect 25 crystals** to stabilize the island and finish the run (endless mode follows).
- The HUD tracks crystals, glowseeds held, island integrity, the selected block and the clock.
- **You lose** if you fall off the island, or if island integrity reaches 0%.
- Score is crystals × 10 plus the blocks your root trees anchored.

## Controls

| Input | Action |
| --- | --- |
| W A S D | move |
| Mouse | look (click to capture the pointer) |
| Space | jump |
| Shift | sprint |
| Left click | mine |
| Right click | place block |
| 1 – 5 / mouse wheel | select block: cloudgrass, loam, skyrock, rootplank, crystal |
| E | plant a glowseed |
| Esc / P | pause |
| R | restart |

## Run it

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Node 22 and a desktop browser with WebGL are all it needs; there is nothing to install.
The game is plain static files under `game/`, with three.js vendored at
`game/vendor/three.module.min.js`; nothing is fetched from the network at runtime and there
is no build step. Every texture is drawn procedurally into one atlas at load, and every
sound is synthesised with WebAudio — there are no image or audio files.

`?seed=N` generates a different island; `?shot=start|play|end` stages the screenshot scenes.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` to the output directory and writes `dossier.json`.

## How it is built

- `game/src/world.js` — seeded island generation, crystal veins, flowers, anchoring, integrity.
- `game/src/mesher.js` — chunk geometry merged per face, with culled neighbour faces and UVs from the atlas.
- `game/src/crumble.js` — the three-stage rim decay and its column collapses.
- `game/src/roots.js` — glowseeds, growth and the anchoring radius.
- `game/src/game.js` — the state machine, mining, placing, scoring and the loop.
- `game/src/render.js`, `textures.js`, `particles.js`, `audio.js` — look and feel.
- `game/src/shots.js` — deterministic screenshot scenes driven by the real rules.
- `game/src/player.js`, `input.js`, `hud.js`, `screens.js`, `config.js` — the rest.

Seeded generation makes the island, its veins and the staged scenes identical for a given
seed. Chunks are merged so a whole 48×48 island draws in a handful of calls.
