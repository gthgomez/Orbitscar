/**
 * Reproducible matched trials for First Light guidance (P0).
 *
 * Run: pnpm tsx scripts/first-light-trials.ts
 *
 * Deterministic: fixed seed list, Tier-1 starting roster unless noted, immediate
 * single-wave deployment at tick 0 unless a commander tick is given. Simulation
 * and balance data are untouched; this script only calls the resolver.
 * Results are recorded in docs/first-light/TRIALS.md — keep them in sync.
 */
import { readFileSync } from "node:fs";
import { parseOrbitscarContent } from "../packages/content/src/index.ts";
import { resolveOrbitscarBattle } from "../packages/simulation/src/index.ts";

const content = parseOrbitscarContent(JSON.parse(readFileSync(new URL("../packages/content/data/orbitscar-v0/balance.json", import.meta.url), "utf8")));
const SEEDS = [1, 2, 3, 4, 5, 42, 777, 10000];
const Z: Record<string, { x: number; y: number }> = { west: { x: 120, y: 400 }, north: { x: 420, y: 90 }, south: { x: 420, y: 710 }, east: { x: 1080, y: 400 } };
const LR = (n: number) => ({ unitId: "line_rigger", count: n });
const PM = (n: number) => ({ unitId: "pulse_marksman", count: n });
const SH = (n: number) => ({ unitId: "salvage_hauler", count: n });

function run(label: string, encId: string, army: Array<{ unitId: string; count: number }>, zone: string, opts: { commander?: string; commanderTick?: number; focus?: string; detail?: boolean } = {}) {
  const enc = content.encounters[encId];
  let wins = 0, cas = 0, loot = 0, dur = 0;
  const capacity = army.reduce((sum, unit) => sum + content.units[unit.unitId].capacity * unit.count, 0);
  for (const seed of SEEDS) {
    const commands: Array<Record<string, unknown>> = [{ commandId: "wave-1", sequence: 1, tick: 0, type: "DEPLOY", payload: { zone, position: { ...Z[zone] }, units: army } }];
    if (opts.commander) commands.push({ commandId: "cmd", sequence: 2, tick: opts.commanderTick ?? 30, type: "COMMANDER_ABILITY", payload: { abilityId: content.commanders[opts.commander].abilityId, ...(opts.focus ? { targetStructureId: opts.focus } : {}) } });
    const input = {
      canonicalFormatVersion: 2, rulesetVersion: content.rulesetVersion, seed, maxDurationTicks: 2400,
      arena: { width: 1200, height: 800 }, deploymentCapacity: 10, maxDeploymentCharges: 3,
      commanderId: opts.commander ?? "mara_voss", rewardPreview: { ...enc.rewardPreview }, army,
      structures: enc.structures.map((structure) => ({ ...structure, position: { ...structure.position } })), commands, content,
    } as Parameters<typeof resolveOrbitscarBattle>[0];
    const result = resolveOrbitscarBattle(input);
    if (result.winner === "attacker") wins += 1;
    cas += Object.values(result.attackerCasualties).reduce((sum, count) => sum + count, 0);
    loot += result.loot.alloy ?? 0;
    dur += result.durationTicks;
    if (opts.detail && seed === SEEDS[0]) {
      const aimed = result.events.find((event) => event.type === "defense_aimed");
      const fired = aimed ? result.events.find((event) => event.type === "defense_fired" && event.entityId === aimed.entityId && event.targetId === aimed.targetId) : undefined;
      console.log(`  detail ${label} seed=${seed} firstAim=${aimed ? `${aimed.entityId}->${aimed.targetId}@${aimed.tick}` : "none"} firstFired=${fired ? `@${fired.tick} delta=${fired.tick - (aimed?.tick ?? 0)}` : "none"}`);
    }
  }
  console.log(`${label.padEnd(52)} cap=${capacity} wins=${wins}/${SEEDS.length} avgCas=${(cas / SEEDS.length).toFixed(1)} avgAlloy=${(loot / SEEDS.length).toFixed(1)} avgDur=${Math.round(dur / SEEDS.length)}`);
}

console.log(`First Light matched trials — seeds ${SEEDS.join(",")}, ruleset ${content.rulesetVersion}`);
for (const zone of ["west", "north", "south", "east"]) run(`CINDER 3xLR ${zone}`, "cinder-yard", [LR(3)], zone, { detail: zone === "west" });
for (const zone of ["west", "north"]) run(`CINDER 2LR+2PM ${zone}`, "cinder-yard", [LR(2), PM(2)], zone);
for (const zone of ["west", "north"]) run(`CINDER 4xLR ${zone}`, "cinder-yard", [LR(4)], zone);
for (const zone of ["west", "north"]) run(`CINDER 3xPM ${zone}`, "cinder-yard", [PM(3)], zone);
for (const zone of ["west", "north"]) run(`CINDER 2LR+1SH ${zone}`, "cinder-yard", [LR(2), SH(1)], zone);
for (const zone of ["west", "north"]) run(`CINDER 1LR+3PM ${zone}`, "cinder-yard", [LR(1), PM(3)], zone);
run("CINDER 10xLR north", "cinder-yard", [LR(10)], "north");
run("CINDER 5LR+5PM south +Ion@30", "cinder-yard", [LR(5), PM(5)], "south", { commander: "ion_kade", commanderTick: 30 });
run("CINDER 5LR+5PM north (no commander)", "cinder-yard", [LR(5), PM(5)], "north");
run("CINDER 5LR+5PM north +Ion@30", "cinder-yard", [LR(5), PM(5)], "north", { commander: "ion_kade", commanderTick: 30 });
run("CINDER 5LR+5PM north +Ion@300", "cinder-yard", [LR(5), PM(5)], "north", { commander: "ion_kade", commanderTick: 300 });
run("CINDER 3xLR west +Mara@30 focus arc", "cinder-yard", [LR(3)], "west", { commander: "mara_voss", commanderTick: 30, focus: "arc" });
run("CINDER 3xLR west +Ion@30", "cinder-yard", [LR(3)], "west", { commander: "ion_kade", commanderTick: 30 });
console.log("--- other relays ---");
for (const zone of ["west", "north", "east"]) run(`GLASS-SPINE 3xLR ${zone}`, "glass-spine", [LR(3)], zone, { detail: zone === "west" });
run("GLASS-SPINE 10xLR west", "glass-spine", [LR(10)], "west");
run("GLASS-SPINE 5LR+5PM west +Ion@30", "glass-spine", [LR(5), PM(5)], "west", { commander: "ion_kade", commanderTick: 30 });
for (const zone of ["west", "north"]) run(`DRIFT-LODE 3xLR ${zone} (no defenses)`, "drift-lode", [LR(3)], zone);
run("DRIFT-LODE 1xLR west", "drift-lode", [LR(1)], "west");
