# First Light evidence (2.0)

All frames captured with Chromium (Playwright, headless, software WebGL via
SwiftShader — labelled emulation, not a physical device) driving the normal UI
with fresh browser contexts and no injected saves, gifted resources, or debug
wins. Before frames are the inherited PR head `d6e7c06` build; after frames are
this revision, same journey steps, viewports, and HUD state. Full-resolution
captures and the continuous HUD-on journey recording (19 MB WebM) are kept in
the private mission evidence folder (`/tmp/opencode/fl2/` on the build host:
`before/`, `after3/`, `journey/`, `sizes/`); repo frames below are downscaled
copies for review without video input.

| Frame | What it shows |
| --- | --- |
| `evidence/fl2-compare-desktop-colony.png` | Before/after colony: flat SVG wireframe icons, panel clipping the extractor — vs Blender relay/extractor machines on a dressed deck beside a narrower panel, planet limb + torn ring behind |
| `evidence/fl2-compare-desktop-battle.png` | Before/after battle (same 3-Rigger WEST plan, ~tick 140): the 760px panel buried the entire battlefield — vs panel-aware camera framing the whole Cinder Yard beside the panel, layered Blender structures, Arc/Scatter tracers |
| `evidence/fl2-compare-phone-colony.png` | Before/after phone: tall wrapped topbar + 48vh tray, Place button below the fold — vs slim resource strip, shallow 38vh tray, relay visible mid-screen, Place Arc Projector reachable without scrolling |
| `evidence/fl2-after-placement-phone.png` | Placement ghost + range ring from the NW mount + relay link line visible together above the tray, with the sticky placement bar (live cost, Cancel/Place) |
| `evidence/fl2-after-battle2.png` | Recovery battle (5+5 NORTH, Ion Kade focused on Arc): shooter/victim tracers, lock brackets, health bars, commander card |
| `evidence/fl2-after-report.png` | FULL victory report: salvage 36/14/6, recorded facts separated from suggestions, same-tick first-shot fact |
| `evidence/fl2-landscape.png` | 844×390 landscape: slim 40px strip, panel compacted, relay/extractor visible, Place reachable without scrolling |

## Journeys played end-to-end (ordinary inputs only)

Desktop wipe→recovery journey (recorded, `journey/` frames a01–a14):

1. Place Arc Projector → train 3× Line Rigger → scout Cinder Yard → WEST →
   genuine wipe (3 lost, 0 salvage, report tick 207 defeat) → decisive-exchange
   replay → settle once → reload (wipe persisted: 1 report, 0 reserves).
2. Retrain 5 Riggers + 5 Marksmen through the normal economy → assign Ion Kade →
   suggested NORTH preselected → focus Arc + commander at tick 351 → FULL
   victory (10 deployed, 1 casualty, salvage 36/14/6) → settle → reload:
   reserves reconcile (5 Riggers + 4 Marksmen = 10 − 1), alloy stable across
   two further reloads (exactly-once; the observed +42 alloy delta at settle
   is the 36 salvage plus 6 alloy of extractor production accrued since the
   previous production settle, per `applyBattleResult`).
3. Same save: Drift Lode (adjacent frontier; 3 Riggers WEST, partial win,
   settled as report 3 of 4 newest-first) and an untuned EAST Cinder
   re-attack (8 Riggers, partial win on the secured node, no repeat salvage,
   settled as report 4). Final save verified by reopening the profile:
   4 reports, secured `[cinder-yard, drift-lode]`, alloy unchanged on reload.

Phone loop (390×844, `after3/phone-*`): same wipe journey through the compact
layout; placement ghost/bar/relay visible together. Touch taps are exercised
by the browser suite's keyboard/touch test (placement + training via
touchscreen). Sizes 360×740 and 844×390 checked for fresh-open placement
reachability (`sizes/`).

## Performance (labelled emulation — not device evidence)

Headless Chromium + SwiftShader on this host. During the busiest sampled
exchanges (Cinder battles, 3 s windows):

| Mode | Viewport | rAF frames | Median | p95 | World draws | Replay ticks advanced |
| --- | --- | --- | --- | --- | --- | --- |
| Standard | 1280×720 | 36 (12 fps) | 83 ms | 100 ms | 37 (≈every rendered frame) | — |
| Low effects | 1280×720 | 36 (12 fps) | 83 ms | 100 ms | 37 (no 400 ms throttle) | — |
| Journey battle 2 | 1280×720 | 30 (10 fps) | 100 ms | 117 ms | 31 | 96 ticks / 3 s (≈30 tps nominal) |

Rendered frames (rAF) and world updates (replay ticks) are distinct: the
resolver advances on wall-clock ticks even when SwiftShader renders at ~10 fps,
and low-effects mode now draws at the same rate as standard (decoration is
cut, not the update rate; a <400 ms shot tracer is visible in both modes and
the replay hash is unchanged). Canvas fallback with WebGL disabled was also
exercised (Phaser CanvasRenderer, draws advancing, no page errors). Physical
S25 Ultra / ROG-14 rates remain unmeasured — never inferred from SwiftShader —
and the five-person blind playtest remains open per `docs/playtest/`.

Asset weight: Blender sprite pack 18 PNGs ≈ 98 KB on disk; web bundle
≈1.38 MB minified (Phaser-dominated, gzip ≈384 KB). Evaluation rerun:
3,080 plans, 0 invariant violations (simulation untouched).
