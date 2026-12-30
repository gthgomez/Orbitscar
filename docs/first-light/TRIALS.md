# Orbitscar First Light — matched Cinder Yard trials

Deterministic resolver trials against `cinder-yard` (ruleset 0.10.0, unchanged by this
pass), 8 seeds each, Tier-1 starting roster unless noted. No balance values were changed:
the failures found were in guidance, defaults and rendering, not in the simulation.

## The recorded plan always loses

| Plan | Wins | Avg casualties | Avg alloy | Notes |
| --- | --- | --- | --- | --- |
| 3× Line Rigger, WEST, immediate (the old guided plan) | 0/8 | 3.0 | 0 | Reproduced in browser: 3 deployed, 3 lost, Scatter Coil credited with most damage |
| 3× Line Rigger, NORTH | 2/8 | 2.1 | 22.5 | Only approach where the small squad ever won |
| 3× Line Rigger, SOUTH / EAST | 0/8 | 3.0 | 0 | |
| 3× Line Rigger, WEST + Mara Voss reroute @30 | 0/8 | 3.0 | 0 | Commander cannot rescue the plan |
| 3× Line Rigger, WEST + Ion Kade overcharge @30 | 0/8 | 3.0 | 0 | |

Simply bringing more units does explain most of the gap:

| Plan | Wins | Avg casualties | Avg alloy |
| --- | --- | --- | --- |
| 5× Line Rigger, WEST | 5/8 | 3.1 | 22.5 |
| 8× Line Rigger, WEST | 8/8 | 1.0 | 36 |
| 10× Line Rigger, NORTH or SOUTH | 8/8 | 0.0 | 36 |
| 10× Pulse Marksman, WEST | 8/8 | 0.0 | 0 (core only; extractor alive pays no salvage) |
| 5× Line Rigger + 5× Pulse Marksman, SOUTH, Ion @30 | 8/8 | 0.0 | 36 |

Two viable opening plans with a real tradeoff exist at full capacity:

1. **10× Line Rigger from NORTH** — cheapest (80 alloy / 20 volatile / 10 signal), zero
   average casualties, but slow and wholly dependent on the screen surviving both weapons.
2. **5× Line Rigger + 5× Pulse Marksman from SOUTH with Ion Kade at tick 30** — similar
   casualties, fastest resolution, but costs more signal (25) and spends the commander charge.

Staged plans (5/5 split, probe-then-reinforce) also win 8/8 but take more casualties
(3.1–4.0) and roughly double the duration — a fair price for information, not a free win.
Salvage Haulers alone never win (they attack resource structures first and die extracting);
4× Line Rigger + 3× Hauler from NORTH wins 8/8 with 0 casualties and full salvage, which is
the economy-oriented third option once a player understands targeting.

## Approach geometry (why WEST was the wrong default)

Ranges in the resolver are measured from each structure's position (its northwest corner).
Straight-line exposure to the nearest weapon, sampled against the other weapon's ring:

| Approach | Nearest weapon | Spawn inside a ring? | ~px inside other rings |
| --- | --- | --- | --- |
| WEST | Scatter Coil @370 | no | ~214 (crosses Arc ring) |
| NORTH | Arc Projector @218 | Arc | ~0 |
| SOUTH | Scatter Coil @196 | Scatter | ~41 |
| EAST | Arc Projector @608 | no | ~0 but longest walk |

The new deployment screen discloses exactly this (labeled as a straight-line estimate) and
preselects NORTH for Cinder Yard. This is a default, not a scripted advantage: WEST remains
choosable and its exposure is shown honestly.

## Rendering failure found by playing

All six original SVGs loaded with HTTP 200 and `textures.exists()` was true, yet the colony
relay rendered as an opaque black square in Chromium. Root cause: Phaser's SVG loader
rasterizes SVGs without explicit `width`/`height` attributes to black textures. Adding
`width`/`height` to one file made its art appear immediately, confirming the diagnosis.
Secondary issue: battle structures were drawn as 36×36 color squares although footprints are
up to 120×120 world units, so the visible footprint disagreed with collision/touch/selection.

Fixes shipped: every SVG declares intrinsic dimensions; all six buildings, the three Tier-1
units, Ram Walker and Needle Drone have layered art; battle/colony footprints are drawn at
true footprint size with the range ring from the same origin the resolver uses. A browser
regression test samples the relay's canvas pixels and fails if it ever renders black/flat again.

## First Light 2.0 — the small-force warning was overgeneralized

Reproducible with `pnpm trials` (fixed seeds 1,2,3,4,5,42,777,10000; same resolver).
The previous army screen claimed any force of capacity ≤4 against ≥2 scouted weapons
"lost every trial" and that filling the budget "broke through". Matched reruns falsify
both halves:

| Plan (Cinder Yard, no commander unless noted) | Wins | Avg casualties |
| --- | --- | --- |
| 3× Line Rigger WEST (recorded plan) | 0/8 | 3.0 |
| 3× Line Rigger NORTH | 2/8 | 2.1 |
| 2× Rigger + 2× Marksman WEST (cap 4) | **8/8** | 2.0 |
| 2× Rigger + 2× Marksman NORTH (cap 4) | 0/8 | 4.0 |
| 3× Pulse Marksman WEST (cap 3) | **8/8** | 0.0 |
| 3× Pulse Marksman NORTH (cap 3) | 0/8 | 3.0 |
| 4× Line Rigger NORTH (cap 4) | **8/8** | 1.0 |
| 4× Line Rigger WEST (cap 4) | 0/8 | 4.0 |
| 10× Line Rigger NORTH (cap 10) | 8/8 | 0.0 |
| 5+5 NORTH, Ion Kade @tick 30 | 8/8 | 0.0 |
| 5+5 NORTH, Ion Kade @tick 300 | 8/8 | 1.0 |
| GLASS-SPINE 10× Line Rigger WEST (cap 10) | **0/8** | 10.0 |
| GLASS-SPINE 5+5 WEST + Ion @30 | 8/8 | 5.4 |
| DRIFT-LODE (no defenses) 1× Line Rigger WEST | 8/8 | 0.0 |

Same-capacity forces flip from 8/8 to 0/8 with approach alone, and a full-capacity
rigger-only force still loses 0/8 at Glass Spine. The army screen now shows measured
Cinder numbers only for Cinder Yard, composition advice derived from scouted ranges
and counters everywhere else, and explicitly makes no trial claim for unmeasured
targets/rosters.

Commander timing (measured, resolver semantics): a weapon fires on the same tick it
first acquires a target (`defense_aimed` → `defense_fired` delta 0, verified at
Cinder and Glass Spine) — there is no wind-up reaction window before the first hit.
Follow-up shots are cadence-spaced (Arc 24 ticks, Scatter 18). Ion Kade @30 on
5+5 NORTH cut average casualties 1.0 → 0.0 vs no commander; @300 did not. Mara Voss
or Ion @30 does not rescue 3 Riggers WEST (still 0/8). Guidance now teaches: scout
and choose approach/mix before deploying; activate the 180-tick commander window at
first contact to cover follow-up shots.

Straight-line exposure vs real routes: deployment exposure measures a straight line
from spawn to the nearest weapon's northwest corner. Actual squads BFS-route around
alive structures toward their nearest priority target (defenses first for
Riggers/Marksmen), stepping axis-aligned. At Cinder the EAST straight line spends
~0px in other rings, yet a real 3-Rigger EAST squad's movement events spent 54 ticks
inside the Arc ring and 66 inside the Scatter ring before first attack. The
deployment screen labels this explicitly; the suggested approach is a hint, not a
route prediction.

## What did not change

`packages/content/data/orbitscar-v0/balance.json` and the simulation are untouched, so all
existing balance gates, replay hashes for identical inputs, and save digests are preserved.
Human blind playtesting (5 sessions in `docs/playtest/`) remains outstanding; automated
journeys cannot establish enjoyment.
