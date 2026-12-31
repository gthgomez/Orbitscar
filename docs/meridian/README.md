# OrbitScar 3.0 · Meridian

Meridian adds a solo campaign to the web app. The classic game and its optional local server still open at `/`. Both pages ship in one Vite build. New campaigns start with six Mark I Line Riggers.

## Try the opening battle

Use Node 24 and the pnpm version in the root manifest.

```sh
pnpm install --frozen-lockfile
pnpm --filter @orbitscar/web dev
```

1. Choose **Play Meridian 3.0** in Home colony or append `/meridian/` to the displayed address. You can return from Kestrel Basin by selecting the OrbitScar emblem.
2. Select **Scout → Cinder Yard → North gate → Launch**. For the reference run, leave the squad unchanged and let it fight without commander orders.
3. Watch the vehicles negotiate the ridge. Storm Lance locks onto one target. Barrage Nest launches shells that can hit several hulls at once.
4. On the report, choose **Inspect blast**. The game pauses on the first multi-hit strike. Use **Step** to advance one simulation tick, then resume. Replaying leaves loot, losses and territory unchanged. The wells keep producing while you watch.
5. Try **Armory** at home. Upgrade one tower through Mark III, choose a specialization for IV and follow it through V. Select **Defend** to see the installation fight. The three tower families have five silhouettes apiece, with a letter marking the branch. Six vehicle families each have three marks.

![Kestrel Basin captured from the integrated web client](colony.webp)

## Comparing the battle

These paired gameplay frames are from the standalone Foundry 2.2 and Meridian 3.0 builds. Both sent six Riggers north with seed 3598235017. The comparison illustrates the timing change. The older build applies splash damage during a crowded approach. At the same tick in Meridian the vehicles are still entering the pass. The first multi-hit impact occurs later.

![Matched opening battle and colony captures from the two standalone builds](comparison.webp)

On the initial reference plan, the simulation resolves the fight in 1,044 ticks (34.8 seconds) with one casualty. Verify actual victims at impact time, including secondary targets. A 40-unit separation between ground positions can still produce overlapping sprites in the isometric projection.

## Integration boundaries

- `apps/web/src/meridian` owns the Canvas renderer, input, sound, roster progression and local session. The classic client does not import the art collection.
- `@orbitscar/simulation/meridian` isolates movement reservations, delayed projectile impacts and specialization rules from the original resolver. Both use the repository's balance catalog and hashing helpers. The classic replay format and server endpoints continue to use the original resolver. Never submit a Meridian input to classic settlement.
- Save data is scoped to the browser origin under `orbitscar.meridian.v1`. Keep the same host and port to resume. A reload during battle reconstructs that sortie from its recorded input and commands, starting at tick zero. An unreadable save is preserved. New progress then lasts for the session. Existing classic saves and server profiles stay separate.
- The local campaign is a prototype. The UI is JavaScript, the simulation is TypeScript, and the browser tests exercise their interface. The optional [Blender tools](../../tools/meridian/README.md) produce the runtime sprites.

## Reproduce the checks

```sh
pnpm test:meridian
pnpm check
pnpm exec playwright install chromium
pnpm test:browser
```

The focused simulation checks exercise deployment, traversal, lock loss, projectile timing, casualties, armory effects, command insertion, repeatable replays and 44 approach plans. Browser coverage includes a classic save round trip, a mid-attack reload, replay settlement and a touch-based tower upgrade followed by defense.

## Remaining work

Ten basic Riggers win from the north on all 11 encounters in the fixed-seed sweep. The other approaches produce five losses across the 44 total plans. Later sectors still need stronger incentives to change routes and squad composition.

The standalone evaluation left five questions open. P0.18 needs the three renderers to display equally detailed scenes under the same load. P8.22 and P8.23 need sustained 60 FPS measurements on a physical S25 Ultra and ROG-14. P8.24 requires five uncoached first battles, and P8.25 requires a human tower recognition study against the 90% target. Browser emulation cannot answer those questions.
