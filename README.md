# Project Orbitscar

Project Orbitscar is an independent sci-fi strategy prototype, re-implemented separately from Tideforge Empires through a documented independent-implementation and recovery process ([recovery history](docs/history/recovery/README.md), [recovery manifest](docs/RECOVERY_MANIFEST.md)). It is a distinct game from Tideforge Empires. This repository has no runtime dependency on Tideforge code, content, namespaces, assets, or configuration. "Clean-room" describes this documented process; the preliminary originality review in `docs/adversarial/originality-review.md` is not a legal conclusion or clearance.

> **Status: proprietary.** This repository is public for source visibility and
> transparency. It is **not open source** — there is no license grant to reuse,
> modify, or redistribute this code. See [LICENSE](LICENSE).

The working title is provisional and has not received trademark, domain, or store clearance.

## OrbitScar 3.0 · Meridian

Start the web client with `pnpm --filter @orbitscar/web dev`. Select **Play Meridian 3.0** from Home colony or visit `/meridian/` on the Vite server. Scout Cinder Yard, choose the North gate and launch the six starting Riggers. Use **Inspect blast** in the report to see which vehicles took damage and why.

Meridian runs solo and keeps a separate local colony. The original game remains at `/` with its existing saves and optional server profiles.

[First battle, comparison frames and test instructions](docs/meridian/README.md) · [AGES and Blender sources](tools/meridian/README.md)

[![Meridian's Kestrel Basin colony](docs/meridian/colony.webp)](docs/meridian/README.md)

## Classic · Build a colony. Scout a relay. Commit a breach.

[![Recorded gameplay preview — click to open the full clip](docs/showcase/preview.gif)](docs/showcase/gameplay.mp4)

Watch an AI-operated browser place a defense, train three Line Riggers, scout Cinder Yard, compose a force, and resolve a real opening battle. This attempt ends in defeat: the report preserves the losses and tactical readout for the next plan.

[Open or download the full silent recording](docs/showcase/gameplay.mp4) · [Capture notes and reproduction](docs/showcase/README.md)

<details>
<summary>Explore four screenshots and feature captions</summary>

**Start a colony.** A fresh solo save and the first sortie checklist.

![Start a colony: A fresh solo save and the first sortie checklist.](docs/showcase/01-colony.png)

**Compose the force.** Three normally trained Line Riggers fill the opening draft.

![Compose the force: Three normally trained Line Riggers fill the opening draft.](docs/showcase/03-force.png)

**Read the battlefield.** The live Phaser canvas layer, captured without the overlaid DOM command panel.

![Read the battlefield: The live Phaser canvas layer, captured without the overlaid DOM command panel.](docs/showcase/04-breach-renderer.png)

**Learn from the result.** The actual defeat report: three deployed, three casualties, no salvage.

![Learn from the result: The actual defeat report: three deployed, three casualties, no salvage.](docs/showcase/05-report.png)

</details>

## Current boundary

- `packages/simulation/` — deterministic, headless battle and persistent-colony rules.
- `packages/content/` — declarative buildings, units, defenses, commanders, authored NPC targets, and validation.
- `fixtures/` — small reproducible battle inputs.
- `apps/web/` — Phaser tactical view plus an accessible DOM command surface for colony, target, army, deployment, replay, and report states.
- `apps/server/` — loopback-only local authority for persistent profiles, versioned defender snapshots, validated rival attacks, and idempotent report settlement.
- `docs/` — recovered research plus independent product, architecture, UX, art, economy, security, testing, and roadmap records.

The local product loop includes colony development, scouting, live command combat, reports, defensive raids, and a persistent profile API. The web client can connect to that loopback authority for server-owned colony actions, PvE settlement, and attacks against versioned rival snapshots. The rival API is a closed-alpha development service; it has no accounts, remote network exposure, or production hosting.

## Local commands

```text
pnpm install
pnpm validate:content
pnpm typecheck
pnpm test
pnpm test:browser
pnpm evaluate -- --runs 1344 --out runs/eval-local
pnpm simulate -- fixtures/battle_fixture.json
pnpm --filter @orbitscar/web build
pnpm --filter @orbitscar/server dev
pnpm check
```

The browser client is intentionally Phaser-only for tactical rendering; React is not a dependency.

## Local rival authority

For the authority-backed browser flow, run the server and web client in two
terminals:

```text
pnpm --filter @orbitscar/server dev
pnpm --filter @orbitscar/web dev
```

Open the Vite URL and choose **Local profiles**. Create or load a profile ID;
the selected server profile owns all colony mutations and battle settlement,
while the solo save remains separate. Rival outposts are initialized on first
inspection under their fixed local IDs (`local-rival-drift`,
`local-rival-ember`, and `local-rival-meridian`). The web dev/preview proxy
routes `/api` to the loopback server. A production static host needs an
equivalent reverse proxy to the local authority.

The server binds to `127.0.0.1:4179` and stores versioned data at
`.orbitscar/server-state.json` by default. Set `ORBITSCAR_PORT` or
`ORBITSCAR_DATABASE` to change the local port or save path. It supports:

- `POST /profiles` to create a local profile;
- `GET /profiles/:id` and `GET /profiles/:id/snapshot` to inspect an identity
  and receive a versioned, hashed base snapshot;
- `GET /profiles/:id/sector` to inspect connected PvE and rival relay nodes;
- `POST /profiles/:id/actions` for validated `TRAIN`, `BUILD`, `UPGRADE`,
  `RESEARCH`, `COMMANDER`, `SCOUT`, `COLLECT`, and `REPAIR` actions;
- `POST /profiles/:id/campaign-attacks` to resolve scouted PvE sorties through
  the shared simulation and claim a connected relay when its command core falls;
- `POST /attacks` with attacker/defender versions, the defender snapshot hash,
  an army drawn from server reserves, and an ordered command stream. The
  server builds the battle input and resolves it through the shared simulation.
  Set `sectorNodeId` to attack the matching local rival relay; the defender ID
  must match that node and the node must be connected to the attacker frontier;
- `GET /attacks/:id` to retrieve a persisted deterministic report and replay.

Mutations require an idempotency `requestId` and expected profile version.
Attacks settle both colonies atomically and reject stale snapshots, invalid
capacity, unknown units, and client-supplied results. Direct HTTP integration
tests exercise multiple local profiles, concurrent attacks, duplicate
settlement, PvE campaign progression, restart persistence, and replay
reproduction. This API is not configured for public network use. Run one
server process per database path.
The local authority retains up to 512 compressed idempotency responses (32 MB)
and 250 attack reports. After a response expires, a retry with stale profile or
snapshot versions is rejected; attack settlement IDs are derived from the
attacker's next server profile version, so reusing an expired transport key
cannot suppress one side of settlement. Browser mutation requests require
`application/json` and an exact allowed `Origin`. The server defaults to local
Vite/preview origins; set `ORBITSCAR_ALLOWED_ORIGINS` to a comma-separated list
when serving the client from another local origin.

Human blind-test instrumentation lives in `docs/playtest/` (protocol, observation form, session checklist); the item-10 gate remains BLOCKED_ON_HUMAN_PLAYTEST until five real sessions are recorded.

The project is repo-ready but unpublished. Do not add Tideforge as a workspace, package source, Git submodule, or development dependency.

## License

Project Orbitscar is **proprietary**. This repository is public for viewing and
development transparency, but public visibility does not grant permission to
copy, modify, redistribute, sublicense, sell, commercially exploit, or create
derivative works from the project's original source, design, art, or content.
See [LICENSE](LICENSE).

Third-party dependencies (for example Phaser and Vite) remain under their own
license terms. The working title "Project Orbitscar" is provisional and has not
received trademark, domain, or store clearance.
