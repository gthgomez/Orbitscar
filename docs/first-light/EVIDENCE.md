# First Light evidence

All frames captured with Chromium (Playwright, headless, software WebGL via SwiftShader —
labelled emulation, not a physical device) driving the normal UI with fresh browser
contexts and no injected saves. Matched pairs use the same viewport and journey steps.

| Frame | What it shows |
| --- | --- |
| `evidence/before-phone-colony.png` | Before: command relay renders as a gold-bordered black square (dimension-less SVG rasterized black by Phaser) |
| `evidence/after-phone-colony.png` | After: relay and extractor read as distinct machines above the command panel |
| `evidence/before-desktop-battle.png` | Before: structures are small colored squares; the fight is mostly grid and DOM text |
| `evidence/after-desktop-colony.png` | After: ceramic relay with teal reactor, extractor, plinth, planet limb and torn ring behind |
| `evidence/after-desktop-battle.png` | After: true footprints, Arc Projector turret, Scatter Coil, lock line with amber brackets on the rigger, range rings from firing mounts |
| `evidence/after-deployment-exposure.png` | After: per-approach scout disclosure — WEST spends ~214px inside other rings, NORTH suggested at ~0px |
| `evidence/after-report.png` | After: recorded facts separated from labeled suggestions |

Journeys played end-to-end on the final build (fresh context each):

- **Loss:** place Arc Projector → train 3× Line Rigger → scout Cinder Yard → WEST → defeat,
  3 casualties, 0 salvage. Home shows the last-sortie card and a rebuild path (retrain
  buttons) with no save reset.
- **Victory:** place Arc Projector → train 5× Line Rigger + 5× Pulse Marksman → scout →
  suggested NORTH → FULL breach, 1 casualty, 9 survivors returned, salvage 36/14/6 →
  report replay from first contact → settle → reload (state persists) → second launch with
  a changed plan (SOUTH, Ion Kade, 5 riggers + 4 marksmen) → settled again.
- **Desktop + phone viewports**, mouse and touch taps both exercised.

Measured in the headless software renderer (SwiftShader, not representative of GPU
hardware): ~7 fps at 1280×720 canvas, ~28 fps at 390×844 canvas during battle; the
reduced-effects setting throttles battle redraws and preserves all gameplay information.
Physical S25 Ultra / ROG-14 checks remain open (not available on this host).

Asset weight: the full web bundle is ~1.35 MB minified (Phaser-dominated, gzip ~375 KB);
all First Light SVG art together is 64 KB on disk (buildings/units/portraits ~25 KB,
the two 1200×800 backdrops the rest).
