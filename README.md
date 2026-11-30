# Cloudroot

[![Make Minecraft bounty](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![Leaderboard rank](https://make.fun/badge/make-minecraft-01/alvian24kei/cloudroot/rank.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01#leaderboard)
[![Reward](https://make.fun/badge/make-minecraft-01/alvian24kei/cloudroot/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

A first-person voxel sandbox on a floating island that is coming apart at the rim. Mine its
crystals, plant glowseeds in the turf, and grow Root Trees that hold the ground together
before the sky takes the rest.

![The island, a Root Tree and the crumbling rim](screenshots/2-play.jpg)

## The twist

The island does not just sit there: **it crumbles**. Exposed ground near the rim runs a
countdown in three visible stages — hairline cracks, then a heated ember glow, then the whole
column drops away as rubble. Stand on ground that is about to go and the HUD flashes
**CRUMBLING!** in red while the blocks under you glow harder. Mining anywhere near the edge
hurries it along.

Your answer is the **glowseed**. Gather seeds from the crystal blooms on the turf, plant one
(E) in bare ground, and five seconds later a Root Tree grows. Its roots anchor every block
around it: anchored ground never crumbles and glows faintly cyan. Every seed and tree lays a
**golden ring** on the turf showing the exact reach it will hold, and while a seed waits the
ring widens with it.

So the usual voxel instinct — spread out and build wide — is punished. What pays off is
rooting a small area first, then mining and building outward from ground you have saved.

## Beyond the core loop

- **Crystal blooms** — star-blue shards break through the turf, so the first crystals are in
  plain sight; deeper veins still pay for a shaft.
- **Sun Crystal** — one gold block buried near the island's core, worth **5 crystals**. Its
  aura shows through rock as a warm patch, so a gold glint under the turf means dig. Breaking
  it rings a deeper, longer bell than an ordinary shard.
- **Mining chain** — strike crystals in quick succession to build a **×2**, then **×3**
  multiplier. The window is six seconds and the HUD's bar counts it down.
- **Resonance blast** — every fifth shard of one chain detonates for **+3 bonus shards** and
  a bright gold burst. Long chains are the fastest road to twenty-five.
- **Compass moth** — a small glowing moth circles your shoulder and leans toward the nearest
  crystal still in the ground; the HUD spells out its bearing and distance.
- **Feather** — one feather floats above the turf a short walk from the middle. Walk through
  it for a **double jump** that lasts twenty seconds; the HUD shows the seconds left.
- **The hour turns** — sky, fog, sun and clouds warm toward sunset as integrity falls, and
  under a quarter integrity the island drops into blue night with stars and a moon.

## Goal

- **Collect 25 crystals** to stabilize the island and finish the run (endless mode follows).
- The HUD tracks score, crystals, glowseeds held, blocks held by roots, island integrity with
  a one-word verdict (`stable`, `cracking`, `failing`), the chain multiplier, the selected
  block and the clock.
- **You lose** if you fall off the island, or if island integrity reaches 0%.
- Score is crystals × 10 (Sun Crystal × 50) times the active chain, plus the blocks your Root
  Trees anchored.

## Controls

| Input | Action |
| --- | --- |
| W A S D | move |
| Mouse | look (click to capture the pointer) |
| Space | jump (a second time in mid-air with a Feather) |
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

Node 22 and a desktop browser with WebGL are all it needs; there is nothing to install. The
game is plain static files under `game/`, with three.js vendored at
`game/vendor/three.module.min.js`; nothing is fetched from the network at runtime and there
is no build step. Every texture is painted procedurally into one atlas at load, and every
sound is synthesised with WebAudio — there are no image or audio files.

The entry is self-contained: `main.ts` copies `game/` and `screenshots/` into the output
directory and writes `dossier.json`. Screenshot scenes are staged with
`?shot=start|play|end&seed=7`, which builds a real world, steps the real rules and freezes it.
