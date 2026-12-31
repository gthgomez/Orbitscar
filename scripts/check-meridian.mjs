import assert from "node:assert/strict";
import { terrain } from "../apps/web/src/meridian/terrain.js";
import {
  resolveOrbitscarBattle as resolve,
  validateOrbitscarInput as validate,
  appendOrbitscarCommand as append,
  structureCenter,
  parseOrbitscarBattleScenario as parse,
} from "../packages/simulation/src/meridian.ts";
import { parseOrbitscarContent } from "../packages/content/src/index.ts";
import raw from "../packages/content/data/orbitscar-v0/balance.json" with { type: "json" };
const C = parseOrbitscarContent(raw),
  frozen = JSON.stringify(C);
const rig = "line_rigger",
  drone = "needle_drone",
  keys = Object.keys(C.encounters);
function scenario(idx = 0, unitId = rig, x = 420, y = 90, count = 6) {
  const e = C.encounters[keys[idx]],
    army = [{ unitId, count }];
  const payload = {
    position: { x, y },
    zone: y < 266 ? "north" : y > 533 ? "south" : x < 400 ? "west" : "east",
    units: army,
  };
  return {
    canonicalFormatVersion: 2,
    rulesetVersion: C.rulesetVersion,
    seed: 3598235017,
    maxDurationTicks: 2400,
    arena: { width: 1200, height: 800, rocks: terrain(idx).blocks },
    deploymentCapacity: 10,
    maxDeploymentCharges: 3,
    commanderId: "mara_voss",
    attackerDoctrineId: "none",
    defenderDoctrineId: "none",
    army,
    structures: structuredClone(e.structures),
    commands: [
      { commandId: "wave-1", sequence: 1, tick: 0, type: "DEPLOY", payload },
    ],
    rewardPreview: e.rewardPreview,
    content: C,
  };
}
const checks = [];
function passed(task, detail) {
  const id = "P5." + String(checks.length + 1).padStart(2, "0");
  console.log(id, task, detail);
  checks.push(task);
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const includes = (r, p) =>
  p.x >= r.left && p.x < r.right && p.y >= r.top && p.y < r.bottom;
const shots = (r) =>
  r.events.filter((e) => ["unit_attacked", "defense_fired"].includes(e.type));
const damage = (e) =>
  e.type.endsWith("_damaged") || e.type.endsWith("_destroyed");
const source = scenario(),
  original = JSON.stringify(source),
  first = resolve(source);
const deployed = first.events.filter((e) => e.type === "deployed");
assert.equal(deployed.length, 6);
assert.deepEqual(deployed[0].position, { x: 420, y: 100 });
for (const {
  position: { x, y },
} of deployed)
  assert(x % 40 === 20 && y % 40 === 20 && y < 800 / 3);
passed(
  "Form the squad on legal cells near its selected beacon",
  "Six North starts at cell centers near (420,90)",
);

function minSeparation(result) {
  let min = Infinity;
  const live = new Map();
  for (const e of result.events) {
    if (e.type === "unit_destroyed") live.delete(e.entityId);
    if (!["unit_moved", "deployed"].includes(e.type)) continue;
    live.set(e.entityId, e.position);
    for (const [id, p] of live)
      if (id !== e.entityId) min = Math.min(min, dist(p, e.position));
  }
  return min;
}
const wave = scenario();
wave.commands[0].payload.units = [{ unitId: rig, count: 3 }];
const more = append(
  wave,
  { ...wave.commands[0], tick: 5, commandId: "wave-2", sequence: 2 },
  4,
);
const split = resolve(more);
assert.equal(split.deploymentUsage.length, 2);
assert(minSeparation(split) >= 40);
passed(
  "Reserve live traffic cells across reinforcing waves",
  "Two waves share a tap five ticks apart, minimum separation " +
    minSeparation(split),
);

const retreat = resolve(
  append(
    source,
    { commandId: "back", type: "RETREAT", tick: 3, sequence: 2, payload: {} },
    2,
  ),
);
assert(retreat.retreated && retreat.durationTicks === 3);
assert.deepEqual(retreat.loot, {});
assert(shots(retreat).some((e) => e.impactTick > 3));
assert(!retreat.events.some(damage));
passed(
  "Cancel unresolved projectiles on retreat",
  "Withdrawal before first impact at tick 3, no damage or loot",
);

const bad = scenario(0, rig, 300, 170);
assert.match(validate(bad).errors.join(), /ridge/);
bad.arena.rocks = [{ left: 2, right: 1, top: 20, bottom: 40 }];
assert.match(validate(bad).errors.join(), /invalid ridge/);
passed(
  "Validate terrain and refuse ground drops on a ridge",
  "Rejected inverted ridge bounds and (300,170) on Cinder",
);

const flying = scenario(0, drone, 300, 170);
assert(validate(flying).ok);
const air = resolve(flying);
flying.arena.rocks = [];
assert.deepEqual(air.events, resolve(flying).events);
passed(
  "Let aircraft cross rock barriers",
  "Drone drop on the ridge reproduces the unobstructed event stream",
);

const moves = first.events.filter((e) => e.type === "unit_moved");
const across = moves.filter((e) => e.position.y >= 160 && e.position.y < 200);
assert.equal(new Set(across.map((e) => e.entityId)).size, 6);
assert(across.every((e) => e.position.x >= 520 && e.position.x < 640));
passed(
  "Route around the northern ridge through the actual gap",
  "All six Riggers cross between x=520 and x=640",
);

assert(minSeparation(first) >= 40);
passed(
  "Maintain physical separation during movement and combat",
  "Minimum distance " +
    minSeparation(first) +
    " across " +
    moves.length +
    " movement updates",
);

const places = new Map(source.structures.map((o) => [o.id, o]));
const box = (o) => ({
  left: o.position.x,
  top: o.position.y,
  right: o.position.x + C.buildings[o.buildingId].footprint[0] * 40,
  bottom: o.position.y + C.buildings[o.buildingId].footprint[1] * 40,
});
const destroyed = new Set();
let reclaimed = 0;
for (const e of first.events) {
  if (e.type === "defense_destroyed") destroyed.add(e.entityId);
  if (!["unit_moved", "deployed"].includes(e.type)) continue;
  for (const o of places.values()) {
    if (!includes(box(o), e.position)) continue;
    assert(destroyed.has(o.id));
    reclaimed++;
  }
}
passed(
  "Keep ground units off occupied structure footprints",
  "Checked movement against every live Cinder structure",
);
assert(reclaimed > 0);
passed(
  "Reopen terrain when structures collapse",
  reclaimed + " moves within cleared pads",
);

const positions = new Map(),
  headings = new Map(),
  strides = new Map();
let pivots = 0;
for (const e of first.events) {
  if (!["unit_moved", "deployed"].includes(e.type)) continue;
  const prev = positions.get(e.entityId);
  if (prev) {
    assert.deepEqual(e.velocity, {
      x: e.position.x - prev.x,
      y: e.position.y - prev.y,
    });
    const speed = dist(prev, e.position);
    assert(speed <= C.units[rig].speed);
    if (!strides.has(e.entityId)) strides.set(e.entityId, []);
    strides.get(e.entityId).push(speed);
    const delta = e.heading - headings.get(e.entityId);
    assert(Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) <= 0.541);
    if (!speed) pivots++;
    else
      assert(
        Math.abs(Math.sin(e.heading) * speed - e.velocity.y) < 0.001 &&
          Math.abs(Math.cos(e.heading) * speed - e.velocity.x) < 0.001,
      );
  }
  positions.set(e.entityId, e.position);
  headings.set(e.entityId, e.heading);
}
passed(
  "Report actual hull velocity to rendering",
  moves.length + " frame differences agree with speed vectors",
);
assert(
  [...strides.values()].some(
    (s) => s.join("").includes("12345") && /54[321]/.test(s.join("")),
  ),
);
passed(
  "Accelerate and brake approaching firing positions",
  "Detected ramp-up and deceleration at five-unit cruise speed",
);
assert(pivots > 0);
passed(
  "Limit hull yaw while changing direction",
  pivots + " pivot updates, turn step bounded by 0.54 radians",
);

const live = new Map(),
  fired = new Map(),
  impacts = new Map(),
  lossByTarget = new Map(),
  health = new Map();
for (const o of places.values()) {
  live.set(o.id, structureCenter(o, C));
  health.set(o.id, C.buildings[o.buildingId].maxHealth);
}
const expectedSplash = new Map();
let movedTargets = 0,
  lockLoss = 0,
  ranged = 0,
  defended = 0,
  duds = 0,
  lethalCap = 0,
  splashHits = 0;
for (const e of first.events) {
  if (e.type === "deployed") health.set(e.entityId, C.units[rig].health);
  if (["deployed", "unit_moved"].includes(e.type))
    live.set(e.entityId, e.position);
  if (e.type === "defense_lock_lost") {
    assert(
      !live.has(e.targetId) ||
        dist(live.get(e.targetId), live.get(e.entityId)) >
          C.defenses[places.get(e.entityId).buildingId].range,
    );
    lockLoss++;
  }
  if (e.type === "defense_fired" || e.type === "unit_attacked") {
    assert.deepEqual(e.origin, live.get(e.entityId));
    assert.deepEqual(e.destination, live.get(e.targetId));
    assert(!fired.has(e.projectileId));
    assert(e.impactTick > e.tick);
    fired.set(e.projectileId, e);
    if (e.type === "defense_fired") {
      assert(
        dist(e.origin, e.destination) <=
          C.defenses[places.get(e.entityId).buildingId].range,
      );
      defended++;
    } else {
      const r = box(places.get(e.targetId)),
        { x, y } = e.origin;
      assert(
        Math.hypot(
          Math.max(r.left - x, 0, x - r.right),
          Math.max(r.top - y, 0, y - r.bottom),
        ) <=
          C.units[rig].range + 10,
      );
      ranged++;
    }
  }
  if (e.type === "projectile_impact") {
    const shot = fired.get(e.projectileId);
    assert(!impacts.has(e.projectileId));
    assert.equal(e.tick, shot.impactTick);
    assert.equal(e.targetId, shot.targetId);
    assert.equal(e.entityId, shot.entityId);
    assert.equal(e.splashRadius, shot.splashRadius);
    impacts.set(e.projectileId, e);
    if (e.missed) {
      assert(!live.has(e.targetId));
      duds++;
      continue;
    }
    assert.deepEqual(e.position, live.get(e.targetId));
    if (dist(shot.destination, e.position) > 0) movedTargets++;
    if (e.splashRadius > 0)
      expectedSplash.set(
        e.projectileId,
        [...live]
          .filter(
            ([id, p]) =>
              id.includes("#") && dist(p, e.position) <= e.splashRadius,
          )
          .map(([id]) => id),
      );
  }
  if (damage(e)) {
    const hit = impacts.get(e.projectileId);
    assert(hit && !hit.missed && hit.tick === e.tick);
    assert.deepEqual(e.position, live.get(e.entityId));
    assert.equal(e.targetId, hit.entityId);
    assert.equal(health.get(e.entityId) - e.value, e.remainingHealth);
    health.set(e.entityId, e.remainingHealth);
    lossByTarget.set(e.entityId, (lossByTarget.get(e.entityId) || 0) + e.value);
    if (e.remainingHealth === 0) {
      if (e.value < fired.get(e.projectileId).value) lethalCap++;
      live.delete(e.entityId);
    }
  }
}
assert(defended > 0);
passed(
  "Measure defense range from the physical center",
  defended + " tower salvos within the displayed range",
);
assert(lockLoss > 0);
passed(
  "Release invalid defense locks",
  lockLoss + " lock losses verified against target state",
);
assert(ranged > 0);
passed(
  "Measure vehicle reach from hull to structure edge",
  ranged + " shots from legal standoff distances",
);
assert.deepEqual(structureCenter(places.get("arc"), C), { x: 520, y: 340 });
passed(
  "Expose world-space muzzle and destination centers",
  fired.size + " launch pairs match the live positions",
);
for (const e of fired.values())
  if (e.impactTick <= first.durationTicks) assert(impacts.has(e.projectileId));
passed(
  "Apply damage only at the scheduled impact tick",
  impacts.size + " impacts matched one-to-one to launch IDs",
);
assert(movedTargets > 0);
passed(
  "Follow moving targets to their true impact point",
  movedTargets + " recipient positions changed in flight",
);
assert(duds > 0);
passed(
  "Prevent a second hit on destroyed targets",
  duds + " harmless duds, no damage event",
);
assert(lethalCap > 0);
assert.deepEqual(Object.fromEntries(lossByTarget), first.damageByEntity);
passed(
  "Clamp lethal hits and account for actual hull loss",
  lethalCap + " lethal hits capped, per-victim totals reconciled",
);
for (const [id, expected] of expectedSplash) {
  const actual = first.events
    .filter((e) => damage(e) && e.projectileId === id)
    .map((e) => e.entityId);
  assert.deepEqual(actual.sort(), expected.sort());
  splashHits += actual.length - 1;
}
assert(splashHits > 0);
passed(
  "Evaluate splash against live positions",
  splashHits + " secondary hits, exact sets at every detonation",
);

function tower(id, spec, unitId = rig, level = 4) {
  const s = scenario(0, unitId);
  const o = s.structures.find((o) => o.id === "arc");
  o.buildingId = id;
  o.level = level;
  if (spec) o.specialization = spec;
  const result = resolve(s);
  const fired = shots(result).filter((e) => e.entityId === "arc");
  const victim = fired[0].targetId;
  const hits = result.events.filter(
    (e) => damage(e) && e.projectileId === fired[0].projectileId,
  );
  return {
    result,
    fired,
    hits,
    primary: hits.find((e) => e.entityId === victim),
  };
}
const snareGround = tower("snare_lattice", "A");
assert.equal(snareGround.hits.length, 1);
const snareA = tower("snare_lattice", "A", drone),
  snareB = tower("snare_lattice", "B", drone);
assert(snareA.hits.length > 1);
passed(
  "Restrict snare secondary hits to aircraft",
  "One ground victim versus " + snareA.hits.length + " air victims",
);

const cmp = scenario(),
  control = structuredClone(cmp);
control.content.units[rig].counters = [];
const neutral = resolve(control);
const scatterIndex = first.events.find(
  (e) => damage(e) && e.targetId === "scatter",
).projectileId;
const secondary = first.events.find(
  (e) =>
    e.projectileId === scatterIndex &&
    damage(e) &&
    e.entityId !== fired.get(scatterIndex).targetId,
);
const neutralHit = neutral.events.find(
  (e) =>
    e.projectileId === scatterIndex &&
    e.entityId === secondary.entityId &&
    damage(e),
);
assert(secondary.value > neutralHit.value);
passed(
  "Apply splash weakness only to vulnerable units",
  "Paired first splash loses " +
    secondary.value +
    " HP vs " +
    neutralHit.value +
    " HP with weakness removed",
);

const stormA = tower("arc_projector", "A"),
  stormB = tower("arc_projector", "B");
const normal = tower("arc_projector");
assert.equal(stormA.fired[0].impactTick, normal.fired[0].impactTick);
assert(stormA.primary.value > normal.primary.value);
passed(
  "Give Storm branch A higher per-shot damage",
  "IV first hit " +
    stormA.primary.value +
    " vs " +
    normal.primary.value +
    " HP",
);
assert.equal(stormB.fired[1].tick - stormB.fired[0].tick, 14);
assert.equal(stormA.fired[1].tick - stormA.fired[0].tick, 24);
passed("Accelerate Storm branch B fire", "IV cadence 14 ticks versus 24");
const nestA = tower("scatter_coil", "A"),
  nestB = tower("scatter_coil", "B");
assert.equal(nestA.fired[0].splashRadius, 120);
assert.equal(nestB.fired[0].splashRadius, 90);
assert(nestA.hits.length > nestB.hits.length);
passed(
  "Expand Nest branch A blast radius",
  "IV 120-unit blast hits " +
    nestA.hits.length +
    " vehicles vs " +
    nestB.hits.length,
);
assert(nestB.primary.value > nestA.primary.value);
passed(
  "Raise Nest branch B impact damage",
  "IV same primary victim loses " +
    nestB.primary.value +
    " vs " +
    nestA.primary.value +
    " HP",
);
assert.equal(
  snareGround.primary.value,
  tower("snare_lattice", "B").primary.value,
);
assert(snareA.primary.value > snareB.primary.value);
passed(
  "Give Veil branch A an anti-air bonus",
  "IV air hit " +
    snareA.primary.value +
    " vs " +
    snareB.primary.value +
    " HP, ground unchanged",
);
assert(snareB.hits.every((e) => e.slowedUntil - e.tick === 45));
const slowed = snareB.result.events.filter(
  (e) =>
    e.type === "unit_moved" &&
    e.entityId === snareB.primary.entityId &&
    e.tick > snareB.primary.tick &&
    e.tick < snareB.primary.slowedUntil,
);
assert(
  slowed.length > 0 &&
    slowed.every((e) => Math.hypot(e.velocity.x, e.velocity.y) <= 4),
);
passed(
  "Apply Veil branch B EMP to real movement",
  "IV drones capped at four units per tick for a 45-tick EMP",
);

for (const id of ["arc_projector", "scatter_coil", "snare_lattice"]) {
  const a = tower(id, "A", drone, 5),
    b = tower(id, "B", drone, 5);
  assert.notEqual(a.result.outcomeHash, b.result.outcomeHash);
  assert(
    id === "arc_projector"
      ? a.primary.value > b.primary.value
      : id === "scatter_coil"
        ? a.fired[0].splashRadius > b.fired[0].splashRadius
        : !!b.primary.slowedUntil,
  );
}
const invalid = scenario(),
  arc = invalid.structures.find((o) => o.id === "arc");
arc.level = 3;
arc.specialization = "A";
assert(!validate(invalid).ok);
arc.level = 4;
arc.specialization = "invalid";
assert(!validate(invalid).ok);
passed(
  "Gate specializations to upgraded defenses and keep branch effects at V",
  "Rejected early and unknown branches, exercised A and B for all three V towers",
);

const { content, ...input } = source;
const restored = parse(JSON.parse(JSON.stringify(input)), C);
assert.deepEqual(resolve(restored), first);
passed(
  "Preserve physical terrain through replay serialization",
  "Parsed input reproduces all " +
    first.eventCount +
    " events and final hashes",
);
const reversed = {
  ...source,
  structures:
    source.structures.toReversed?.() ?? [...source.structures].reverse(),
};
assert.deepEqual(resolve(reversed), first);
const changed = resolve({ ...source, seed: source.seed + 1 });
assert.notEqual(changed.canonicalHash, first.canonicalHash);
assert.notDeepEqual(changed.events, first.events);
assert.equal(JSON.stringify(source), original);
assert.equal(JSON.stringify(C), frozen);
passed(
  "Ensure stable seed order and immutable content",
  "Reversing placements preserved replay, changing seed changed events, inputs unchanged",
);

const cmd = append(
  source,
  {
    commandId: "order",
    tick: 50,
    sequence: 2,
    type: "COMMANDER_ABILITY",
    payload: { abilityId: "emergency_reroute", targetStructureId: "relay" },
  },
  49,
);
const directed = resolve(cmd);
assert.deepEqual(
  directed.events.filter((e) => e.tick < 50),
  first.events.filter((e) => e.tick < 50),
);
assert.equal(directed.commanderUse.count, 1);
assert(
  directed.events.some(
    (e) =>
      e.type === "unit_moved" &&
      e.tick >= 50 &&
      e.targetId === "relay" &&
      dist(e.velocity, { x: 0, y: 0 }) > 5,
  ),
);
passed(
  "Honor live command overrides without rewriting battle history",
  "Tick 50 reroute accelerates Riggers toward the core and preserves all earlier events",
);
assert.equal(first.victoryTier, "full");
assert.equal(first.destroyedStructureIds.length, source.structures.length);
assert.deepEqual(first.loot, source.rewardPreview);
assert(first.attackerCasualties[rig] > 0 && first.survivingUnits[rig] > 0);
for (let i = 1; i < 8; i++) {
  const replay = resolve({ ...source, seed: source.seed + i });
  assert.equal(replay.victoryTier, "full");
  assert(replay.attackerCasualties[rig] > 0 && replay.survivingUnits[rig] > 0);
}
for (const id of [
  rig,
  "pulse_marksman",
  drone,
  "ram_walker",
  "salvage_hauler",
  "shield_carrier",
]) {
  const n = Math.floor(10 / C.units[id].capacity);
  const solo = resolve(scenario(0, id, 420, 90, n));
  assert(solo.events.some((e) => e.type === "unit_attacked"));
  assert.equal(solo.survivingUnits[id] + solo.attackerCasualties[id], n);
}
passed(
  "Make the six-Rigger opening a full, contested victory",
  "Cinder North " +
    first.durationTicks +
    " ticks, " +
    first.survivingUnits[rig] +
    " survivors, full salvage",
);

const plans = [];
let samples = 0;
assert.equal(keys.length, 11);
for (let index = 0; index < keys.length; index++) {
  for (const [x, y] of [
    [420, 90],
    [420, 710],
    [30, 400],
    [1150, 400],
  ]) {
    const s = scenario(index, rig, x, y, 10);
    assert(validate(s).ok);
    const result = resolve(s);
    assert(minSeparation(result) >= 40);
    for (const e of result.events)
      if (e.type === "unit_moved" || e.type === "deployed") {
        assert(!s.arena.rocks.some((b) => includes(b, e.position)));
        samples++;
      }
    if (y === 90) assert.equal(result.victoryTier, "full", keys[index]);
    plans.push({
      layout: keys[index],
      zone: s.commands[0].payload.zone,
      winner: result.winner,
      tier: result.victoryTier,
      losses: result.attackerCasualties[rig],
      ticks: result.durationTicks,
    });
  }
}
assert(plans.some((p) => p.winner === "defender"));
passed(
  "Keep all eleven encounters beatable with distinct approach risks",
  "11 North full victories at capacity, " +
    plans.filter((p) => p.winner === "defender").length +
    " losses among 44 plans, " +
    samples +
    " legal positions",
);
assert.equal(checks.length, 35);
