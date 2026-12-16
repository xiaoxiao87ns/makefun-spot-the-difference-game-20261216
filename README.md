# Twin Tide: authenticate the twin harbor prints — spend the UV loupe or seal it unread · 24 scenes · 8 flaws a scene · 192 hidden differences · 6 harbor zones · 2 hunt modes

[![Best Spot the Difference Game](https://make.fun/badge/best-spot-the-difference-game-20261216-0400.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261216-0400)
[![Rank](https://make.fun/badge/best-spot-the-difference-game-20261216-0400/xiaoxiao87ns/makefun-spot-the-difference-game-20261216/rank.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261216-0400)
[![Reward](https://make.fun/badge/best-spot-the-difference-game-20261216-0400/xiaoxiao87ns/makefun-spot-the-difference-game-20261216/reward.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261216-0400)

A complete original spot-the-difference game for the desktop browser. Two
near-identical harbor prints sit side by side - each about 44% of the frame
width, fully illustrated on canvas. Click the 8 flaws in each scene; found
flaws get numbered rings and the big REMAIN counter counts down what is
still hiding. Every point is printed as one arithmetic line:
`score = finds x100 + streak bonus - wrong x40 (x80 while banked)`, with
the loupe and seal multipliers shown the moment they apply.

## How to play

- **Click a flaw on either plate.** The flaw does not have to be clicked on
  both sides - one click on the spot where the two prints differ (left
  centre or right centre) marks it on both plates with a numbered ring.
- **The tide-plate slides.** The right print rides a sliding plate: it
  nudges after every correct find and jolts harder on a wrong click, so
  the differences physically move and every find forces a re-scan. The
  plate offset is shown on its rail above the right print.
- **Wrong clicks hurt twice:** -40 points (-80 once the bank is sealed),
  the streak resets, a fog patch covers part of that print for a few
  seconds, and the plate jolts.
- **Keys:** `L` UV loupe · `B` seal unread · `T` hunt mode · `Tab` next
  scene · arrow keys + `Enter` in the atlas · `Esc`/`P` pause · `M` mute ·
  `F` fullscreen.
- **Clock:** the HUD counts your elapsed hunt time per scene against a
  1:30 par per scene (no hard limit - it holds still while paused, so
  speedruns stay honest; past par the clock turns red).

## Two hunt modes

- **PAR clock (default):** elapsed time vs the 1:30 par. No limit, no
  penalty - the clock is a speedrun target only.
- **HARD TIMER (`T`):** a 2:00 countdown per scene, shown big in the HUD
  (red under 0:30). At 0:00 the scene ends at once: your score stands,
  every unfound flaw gets a red missed X on both plates, and the reward
  card lists what you caught and what you missed. The scene counts as
  cleared-as-timeout in your campaign audit.
- `T` only works **before the first click** of a scene (no finds, no
  wrong clicks, lens unspent and unbanked), so nobody can dodge a
  running countdown or arm one after a head start. On menu screens `T`
  flips the mode the next scene will start with. Scoring is identical
  in both modes - the timer changes pressure, not points.

## The one-loupe choice (signature mechanism)

Each scene carries exactly **one UV loupe**. Two real buttons, one sentence:

- **UV LOUPE [L]** - reveals one unfound flaw right now, but that find
  pays half score (+50 instead of +100) and the seal bonus is gone.
- **SEAL UNREAD [B]** - seals the loupe away unread and unused. Find the last remaining
  flaw unaided and its base score triples (+200 extra) - but sealing is a
  real gamble: wrong clicks then cost x80 and the tide plate slides
  harder after every find. Clearing with the loupe merely unspent (never
  sealed) pays no bonus. The reward card prints which way you went.

Streaks pay +10 per consecutive find (capped at +90). Scene scores grade
into 1-3 stars at 620 / 900 points; your best run of every scene feeds the
campaign settlement audit (total score, finds, wrong clicks, accuracy,
best streak, loupe seals).

## Contents (exact counts, verified by tests)

- **24 scenes** across **6 harbor zones** - Harbor Dawn, Market Row,
  Lantern Festival, Boatyard, Lighthouse Point, Night Pier (4 variants each)
- **2 hunt modes** - PAR clock (1:30 par, no limit) and HARD TIMER
  (2:00 countdown, score kept and misses shown at 0:00), switchable
  with `T` before the first click of a scene
- **8 flaws a scene** - **192 hidden differences** in total, generated from
  authored object lists by 7 typed mutations: color change, missing object,
  added object, moved, rotated, scaled, flipped
- **24 object types** drawn as flat vector illustration (boats, sailboats,
  crates, barrels, buoys, gulls, flags, nets, stalls, lanterns, lighthouses
  and more), about 38 per scene, all seeded and reproducible
- **4 compositions per zone**: each variant owns its own placement band,
  scale band, density and one large hero subject, with its own sun
  position, far-shore skyline and lit windows - the 24 scenes are staged
  individually, not recoloured copies of 6 templates

## Source layout

| File | Job |
| --- | --- |
| `game/src/rng.js` | Seeded RNG (mulberry32) - one seed per scene |
| `game/src/scenes.js` | The 6 zones, palettes, object placement, counting title |
| `game/src/diffgen.js` | The 7 typed mutations, 8 differences per scene, hit tests |
| `game/src/state.js` | Scoring arithmetic, tide-plate, fog, lens/bank, hunt modes + HARD TIMER countdown, save/load, settlement |
| `game/src/audio.js` | Synthesized Web Audio bleeps (find pitch rises with streak) |
| `game/src/render-art.js` | Backgrounds and the 24 illustrated object types |
| `game/src/render-plates.js` | Playfield layout, plates, markers, fog, plate rail |
| `game/src/render-hud.js` | REMAIN counter, arithmetic line, lens/bank buttons, footer |
| `game/src/render-screens.js` | Title/help, scene atlas, reward card, settlement, pause |
| `game/src/shots.js` | `?shot=` screenshot staging scenes |
| `game/src/input.js` | Mouse/keyboard translation into app actions |
| `game/src/main.js` | Controller: screen flow, loop, plate animation |
| `main.ts` | Hand-in program: copies game/ + screenshots/, writes dossier.json |
| `serve.ts` | Local static server for play-testing |

## Run and test

```bash
node serve.ts            # play at http://localhost:8080
node test-drive.mjs      # headless: all 24 scenes, counts, arithmetic, save/load
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build dossier.json
```

The game is plain static files under `game/` (classic scripts, no build
step, no network requests) and also runs from `file://` offline.
