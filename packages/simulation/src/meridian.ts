import type {
  OrbitscarContent,
  OrbitscarTargetPriority,
  OrbitscarTargetTag,
} from "@orbitscar/content";
import {
  authoritativeDigest,
  canonicalSerialize,
  fastStateHash,
} from "./hash.js";

export const CANONICAL_FORMAT_VERSION = 2;
export const MAX_STRUCTURE_LEVEL = 20;
export type OrbitscarPosition = { x: number; y: number };
export type OrbitscarArena = {
  width: number;
  height: number;
  rocks?: { left: number; top: number; right: number; bottom: number }[];
};
export type OrbitscarArmyEntry = { unitId: string; count: number };
export type OrbitscarStructurePlacement = {
  id: string;
  buildingId: string;
  position: OrbitscarPosition;
  level?: number;
  specialization?: "A" | "B";
  currentHealth?: number;
};
export type OrbitscarDeploymentZone = "north" | "south" | "west" | "east";
export type OrbitscarDeployPayload = {
  zone: OrbitscarDeploymentZone;
  position: OrbitscarPosition;
  units: OrbitscarArmyEntry[];
};
export type OrbitscarAbilityPayload = {
  abilityId: string;
  targetStructureId?: string;
};
export type OrbitscarCommand =
  | {
      commandId: string;
      sequence: number;
      tick: number;
      type: "DEPLOY";
      payload: OrbitscarDeployPayload;
    }
  | {
      commandId: string;
      sequence: number;
      tick: number;
      type: "COMMANDER_ABILITY";
      payload: OrbitscarAbilityPayload;
    }
  | {
      commandId: string;
      sequence: number;
      tick: number;
      type: "RETREAT";
      payload: Record<string, never>;
    };
export type OrbitscarBattleInput = {
  canonicalFormatVersion: number;
  rulesetVersion: string;
  seed: number;
  maxDurationTicks: number;
  arena: OrbitscarArena;
  deploymentCapacity: number;
  maxDeploymentCharges: number;
  commanderId: string;
  attackerDoctrineId?: string;
  defenderDoctrineId?: string;
  army: OrbitscarArmyEntry[];
  structures: OrbitscarStructurePlacement[];
  commands: OrbitscarCommand[];
  rewardPreview: Record<string, number>;
  content: OrbitscarContent;
};
export type OrbitscarBattleEvent = {
  sequence: number;
  tick: number;
  type:
    | "battle_started"
    | "deployed"
    | "ability"
    | "unit_moved"
    | "unit_attacked"
    | "unit_damaged"
    | "unit_destroyed"
    | "defense_aimed"
    | "defense_lock_lost"
    | "defense_fired"
    | "defense_damaged"
    | "defense_destroyed"
    | "battle_ended"
    | "projectile_impact";
  origin?: OrbitscarPosition;
  destination?: OrbitscarPosition;
  impactTick?: number;
  projectileId?: number;
  splashRadius?: number;
  missed?: boolean;
  heading?: number;
  velocity?: OrbitscarPosition;
  slowedUntil?: number;
  entityId?: string;
  targetId?: string;
  value?: number;
  remainingHealth?: number;
  position?: OrbitscarPosition;
};
export type OrbitscarDeploymentUsage = {
  commandId: string;
  tick: number;
  capacityUsed: number;
  units: OrbitscarArmyEntry[];
};
export type OrbitscarBattleResult = {
  canonicalFormatVersion: number;
  rulesetVersion: string;
  seed: number;
  winner: "attacker" | "defender" | "draw";
  victoryTier: "full" | "partial" | "defeat";
  retreated: boolean;
  durationTicks: number;
  attackerCasualties: Record<string, number>;
  survivingUnits: Record<string, number>;
  destroyedStructureIds: string[];
  loot: Record<string, number>;
  damageByEntity: Record<string, number>;
  deploymentUsage: OrbitscarDeploymentUsage[];
  commanderUse: { commanderId: string; abilityId: string; count: number };
  eventCount: number;
  events: OrbitscarBattleEvent[];
  baseSnapshotHash: string;
  armySnapshotHash: string;
  canonicalHash: string;
  outcomeHash: string;
};
export type OrbitscarValidation = { ok: boolean; errors: string[] };

const MAX_BATTLE_UNITS = 100;
export const MAX_BATTLE_DURATION_TICKS = 2400;

type BattleUnit = Traffic & {
  id: string;
  unitId: string;
  tags: OrbitscarTargetTag[];
  counters: string[];
  targetPriority: OrbitscarTargetPriority[];
  maxHealth: number;
  health: number;
  power: number;
  bonusDamageVsDefenses: number;
  range: number;
  speed: number;
  cadence: number;
  position: OrbitscarPosition;
  nextAttackTick: number;
  status: "reserve" | "active" | "destroyed" | "retreated";
  forcedTargetId?: string;
  boostedUntil: number;
  overchargedUntil: number;
};
type BattleStructure = {
  center: OrbitscarPosition;
  specialization?: "A" | "B";
  id: string;
  buildingId: string;
  defenseId?: string;
  tags: OrbitscarTargetTag[];
  health: number;
  maxHealth: number;
  position: OrbitscarPosition;
  weapon?: {
    range: number;
    damage: number;
    cadence: number;
    splashRadius: number;
    splashDamageMultiplier: number;
    splashTargetTags: OrbitscarTargetTag[];
    splashWeaknessBonus: boolean;
    targetPriority: OrbitscarTargetPriority[];
    nextAttackTick: number;
    lockedTargetId?: string;
  };
};

const COUNTER_DAMAGE_MULTIPLIER = 1.4;

function stableCompare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
function isInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}
function duplicate(values: string[]): boolean {
  return new Set(values).size !== values.length;
}
function validPosition(
  position: unknown,
  arena: OrbitscarArena,
): position is OrbitscarPosition {
  if (
    typeof position !== "object" ||
    position === null ||
    Array.isArray(position)
  )
    return false;
  const candidate = position as { x?: unknown; y?: unknown };
  return (
    typeof candidate.x === "number" &&
    Number.isFinite(candidate.x) &&
    typeof candidate.y === "number" &&
    Number.isFinite(candidate.y) &&
    candidate.x >= 0 &&
    candidate.y >= 0 &&
    candidate.x <= arena.width &&
    candidate.y <= arena.height
  );
}
function commandCompare(a: OrbitscarCommand, b: OrbitscarCommand): number {
  return (
    a.tick - b.tick ||
    a.sequence - b.sequence ||
    stableCompare(a.commandId, b.commandId)
  );
}
function sortedArmy(army: OrbitscarArmyEntry[]): OrbitscarArmyEntry[] {
  return [...army]
    .map((entry) => ({ ...entry }))
    .sort((a, b) => stableCompare(a.unitId, b.unitId));
}
function sortedStructures(
  structures: OrbitscarStructurePlacement[],
): OrbitscarStructurePlacement[] {
  return [...structures]
    .map((structure) => ({ ...structure, position: { ...structure.position } }))
    .sort((a, b) => stableCompare(a.id, b.id));
}
function canonicalCommand(command: OrbitscarCommand): OrbitscarCommand {
  if (command.type === "DEPLOY")
    return {
      ...command,
      payload: {
        ...command.payload,
        position: { ...command.payload.position },
        units: sortedArmy(command.payload.units),
      },
    };
  if (command.type === "COMMANDER_ABILITY")
    return { ...command, payload: { ...command.payload } };
  return { ...command, payload: {} };
}
export function canonicalizeOrbitscarInput(
  input: OrbitscarBattleInput,
): OrbitscarBattleInput {
  return {
    ...input,
    attackerDoctrineId: input.attackerDoctrineId ?? "none",
    defenderDoctrineId: input.defenderDoctrineId ?? "none",
    arena: { ...input.arena },
    army: sortedArmy(input.army),
    structures: sortedStructures(input.structures),
    commands: input.commands.map(canonicalCommand).sort(commandCompare),
  };
}
export function canonicalReplayPayload(input: OrbitscarBattleInput): unknown {
  const canonical = canonicalizeOrbitscarInput(input);
  return {
    canonicalFormatVersion: canonical.canonicalFormatVersion,
    rulesetVersion: canonical.rulesetVersion,
    contentDigest: authoritativeDigest(canonical.content),
    seed: canonical.seed,
    maxDurationTicks: canonical.maxDurationTicks,
    arena: canonical.arena,
    deploymentCapacity: canonical.deploymentCapacity,
    maxDeploymentCharges: canonical.maxDeploymentCharges,
    commanderId: canonical.commanderId,
    attackerDoctrineId: canonical.attackerDoctrineId,
    defenderDoctrineId: canonical.defenderDoctrineId,
    army: canonical.army,
    structures: canonical.structures,
    commands: canonical.commands,
    rewardPreview: canonical.rewardPreview,
  };
}
export function hashOrbitscarCanonicalInput(
  input: OrbitscarBattleInput,
): string {
  return authoritativeDigest(canonicalReplayPayload(input));
}
function distanceSquared(a: OrbitscarPosition, b: OrbitscarPosition): number {
  const x = a.x - b.x;
  const y = a.y - b.y;
  return x * x + y * y;
}
function priorityMatches(
  priority: OrbitscarTargetPriority,
  tags: readonly string[],
): boolean {
  return (
    priority.selector === "any" ||
    priority.tag === undefined ||
    tags.includes(priority.tag)
  );
}
function chooseStructure(
  unit: BattleUnit,
  structures: BattleStructure[],
): BattleStructure | undefined {
  const alive = structures.filter((structure) => structure.health > 0);
  for (const priority of unit.targetPriority) {
    const candidates = alive.filter((structure) =>
      priorityMatches(priority, structure.tags),
    );
    if (candidates.length > 0) {
      return [...candidates].sort((a, b) => {
        if (priority.selector === "lowest_health")
          return (
            a.health - b.health ||
            distanceSquared(unit.position, a.center) -
              distanceSquared(unit.position, b.center) ||
            stableCompare(a.id, b.id)
          );
        return (
          distanceSquared(unit.position, a.center) -
            distanceSquared(unit.position, b.center) ||
          stableCompare(a.id, b.id)
        );
      })[0];
    }
  }
  return [...alive].sort(
    (a, b) =>
      distanceSquared(unit.position, a.center) -
        distanceSquared(unit.position, b.center) || stableCompare(a.id, b.id),
  )[0];
}
function chooseUnit(
  structure: BattleStructure,
  units: BattleUnit[],
): BattleUnit | undefined {
  const alive = units.filter(
    (unit) => unit.status === "active" && unit.health > 0,
  );
  if (!structure.weapon) return undefined;
  for (const priority of structure.weapon.targetPriority) {
    const candidates = alive.filter((unit) =>
      priorityMatches(priority, unit.tags),
    );
    if (candidates.length > 0)
      return [...candidates].sort(
        (a, b) =>
          distanceSquared(structure.center, a.position) -
            distanceSquared(structure.center, b.position) ||
          stableCompare(a.id, b.id),
      )[0];
  }
  return [...alive].sort(
    (a, b) =>
      distanceSquared(structure.center, a.position) -
        distanceSquared(structure.center, b.position) ||
      stableCompare(a.id, b.id),
  )[0];
}
const NAV_TILE = 40;
// Range starts at the hull surface, using the same margin as pathfinding.
export const HULL_RADIUS = 10;
function structureRect(
  structure: BattleStructure,
  content: OrbitscarContent,
): { left: number; top: number; right: number; bottom: number } {
  const footprint = content.buildings[structure.buildingId].footprint;
  return {
    left: structure.position.x,
    top: structure.position.y,
    right: structure.position.x + footprint[0] * NAV_TILE,
    bottom: structure.position.y + footprint[1] * NAV_TILE,
  };
}
function pointToRectDistanceSquared(
  point: OrbitscarPosition,
  rect: { left: number; top: number; right: number; bottom: number },
): number {
  const dx = Math.max(rect.left - point.x, 0, point.x - rect.right);
  const dy = Math.max(rect.top - point.y, 0, point.y - rect.bottom);
  return dx * dx + dy * dy;
}
function deploymentZoneContains(
  zone: OrbitscarDeploymentZone,
  position: OrbitscarPosition,
  arena: OrbitscarArena,
): boolean {
  if (zone === "west") return position.x < arena.width / 3;
  if (zone === "east") return position.x >= (arena.width * 2) / 3;
  if (zone === "north") return position.y < arena.height / 3;
  if (zone === "south") return position.y >= (arena.height * 2) / 3;
  return false;
}
export function structureCenter(
  structure: Pick<OrbitscarStructurePlacement, "position" | "buildingId">,
  content: OrbitscarContent,
): OrbitscarPosition {
  const [w, h] = content.buildings[structure.buildingId].footprint;
  return {
    x: structure.position.x + (w * NAV_TILE) / 2,
    y: structure.position.y + (h * NAV_TILE) / 2,
  };
}

type Point = OrbitscarPosition;
type Obstacle = ReturnType<typeof structureRect>;
type Traffic = {
  cell: number;
  next: number;
  speedNow: number;
  heading: number;
  slowedUntil: number;
  retryTick: number;
  waiting: number;
};
const headingByZone = {
  north: Math.PI / 2,
  south: -Math.PI / 2,
  west: 0,
  east: Math.PI,
};
const headingFor = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x);
const turn = (a: number, b: number) =>
  Math.atan2(Math.sin(b - a), Math.cos(b - a));

// Orthogonal edges reserve both endpoints for their entire traversal. This keeps
// bodies apart even when two files merge at a gap or another wave lands mid-tick.
class TrafficGrid {
  cells: Point[] = [];
  neighbors: number[][] = [];
  occupied: Uint8Array;
  ground: Uint8Array;
  air: Uint8Array;
  queue: Int32Array;
  first: Int32Array;
  arena: OrbitscarArena;
  fields = new Map<Obstacle, Map<number, Int32Array>>();

  constructor(arena: OrbitscarArena) {
    this.arena = arena;
    const cols = Math.floor(arena.width / NAV_TILE),
      rows = Math.floor(arena.height / NAV_TILE);
    const n = cols * rows;
    this.occupied = new Uint8Array(n);
    this.ground = new Uint8Array(n);
    this.air = new Uint8Array(n);
    this.queue = new Int32Array(n);
    this.first = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const x = i % cols,
        y = Math.floor(i / cols);
      this.cells.push({ x: (x + 0.5) * NAV_TILE, y: (y + 0.5) * NAV_TILE });
      this.neighbors.push(
        [
          i - cols,
          x < cols - 1 ? i + 1 : -1,
          i + cols,
          x > 0 ? i - 1 : -1,
        ].filter((k) => k >= 0 && k < n),
      );
    }
  }

  refresh(obstacles: Obstacle[]) {
    this.fields.clear();
    this.cells.forEach((p, i) => {
      // Non-grid-aligned legacy footprints also need a small turning margin.
      const pad = obstacles.some(
        (rect) => pointToRectDistanceSquared(p, rect) < HULL_RADIUS ** 2,
      );
      this.air[i] = Number(pad);
      this.ground[i] = Number(
        pad ||
          this.arena.rocks?.some(
            (rect) => pointToRectDistanceSquared(p, rect) < HULL_RADIUS ** 2,
          ),
      );
    });
  }

  deploy(unit: BattleUnit, payload: OrbitscarDeployPayload) {
    const { position: anchor, zone } = payload,
      horizontal = zone === "north" || zone === "south";
    const blocked = unit.tags.includes("air") ? this.air : this.ground;
    // Flood from the closest passable cell, so a formation cannot teleport
    // through a ridge to reach a geometrically nearer empty cell.
    let start = -1,
      best = Infinity;
    for (let i = 0; i < this.cells.length; i++) {
      const p = this.cells[i],
        d = distanceSquared(p, anchor);
      if (
        !blocked[i] &&
        d < best &&
        deploymentZoneContains(zone, p, this.arena)
      ) {
        start = i;
        best = d;
      }
    }
    this.first.fill(-1);
    let cell = -1,
      read = 0,
      write = 0,
      score = Infinity;
    if (start >= 0) {
      this.queue[write++] = start;
      this.first[start] = 0;
    }
    while (read < write) {
      const i = this.queue[read++],
        p = this.cells[i];
      const depth = horizontal ? p.y - anchor.y : p.x - anchor.x;
      const d =
        distanceSquared(p, anchor) +
        depth * depth +
        this.first[i] * NAV_TILE * NAV_TILE;
      if (!this.occupied[i] && d < score) {
        cell = i;
        score = d;
      }
      for (const j of this.neighbors[i]) {
        if (
          this.first[j] >= 0 ||
          blocked[j] ||
          !deploymentZoneContains(zone, this.cells[j], this.arena)
        )
          continue;
        this.first[j] = this.first[i] + 1;
        this.queue[write++] = j;
      }
    }
    if (cell < 0)
      throw new Error("INVALID_BATTLE_COMMAND: no free deployment cell");
    this.occupied[cell] = 1;
    unit.cell = cell;
    unit.position = this.cells[cell];
    unit.heading = headingByZone[zone];
  }

  release(unit: BattleUnit) {
    this.occupied[unit.cell] = 0;
    if (unit.next >= 0) this.occupied[unit.next] = 0;
  }

  // Reverse breadth-first fields account for real obstacles but ignore transient
  // traffic. Wait for a file to clear before taking a potentially long detour.
  field(rect: Obstacle, blocked: Uint8Array, range2: number) {
    const key = blocked === this.air ? -range2 : range2;
    if (!this.fields.has(rect)) this.fields.set(rect, new Map());
    const cached = this.fields.get(rect)!;
    const previous = cached.get(key);
    if (previous) return previous;
    const field = new Int32Array(this.cells.length).fill(-1);
    let read = 0,
      write = 0;
    for (let i = 0; i < this.cells.length; i++) {
      if (
        blocked[i] ||
        pointToRectDistanceSquared(this.cells[i], rect) > range2
      )
        continue;
      this.queue[write++] = i;
      field[i] = 0;
    }
    while (read < write) {
      const i = this.queue[read++];
      for (const j of this.neighbors[i]) {
        if (blocked[j] || field[j] >= 0) continue;
        field[j] = field[i] + 1;
        this.queue[write++] = j;
      }
    }
    cached.set(key, field);
    return field;
  }

  findStep(unit: BattleUnit, rect: Obstacle) {
    const blocked = unit.tags.includes("air") ? this.air : this.ground;
    const from = unit.cell,
      range2 = (unit.range + HULL_RADIUS) ** 2;
    this.first.fill(-1);
    this.first[from] = from;
    let write = 1,
      read = 0;
    // Stable tie-breaks prefer continuing straight to reduce staircase turns.
    const exits = [...this.neighbors[from]].sort(
      (i, j) =>
        Math.abs(turn(unit.heading, headingFor(unit.position, this.cells[i]))) -
        Math.abs(turn(unit.heading, headingFor(unit.position, this.cells[j]))),
    );
    const field = this.field(rect, blocked, range2);
    if (field[from] < 0) return -1;
    let allowed = exits;
    if (unit.waiting < 6)
      allowed = exits.filter(
        (j) =>
          (unit.waiting >= 2 || field[j] <= field[from]) &&
          Math.abs(
            turn(unit.heading, headingFor(unit.position, this.cells[j])),
          ) < 2.5,
      );
    if (!allowed.length) return -1;
    this.queue[0] = from;
    while (read < write) {
      const i = this.queue[read++];
      for (const j of i === from ? allowed : this.neighbors[i]) {
        if (this.first[j] >= 0 || blocked[j] || this.occupied[j]) continue;
        this.first[j] = i === from ? j : this.first[i];
        if (pointToRectDistanceSquared(this.cells[j], rect) <= range2)
          return this.first[j];
        this.queue[write++] = j;
      }
    }
    return -1;
  }

  drive(unit: BattleUnit, rect: Obstacle, maxSpeed: number, tick: number) {
    if (unit.next < 0) {
      if (
        pointToRectDistanceSquared(unit.position, rect) <=
          (unit.range + HULL_RADIUS) ** 2 ||
        tick < unit.retryTick
      ) {
        unit.speedNow = 0;
        return;
      }
      unit.next = this.findStep(unit, rect);
      if (unit.next < 0) {
        unit.speedNow = 0;
        unit.retryTick = tick + 3;
        unit.waiting++;
        return;
      }
      unit.waiting = 0;
      this.occupied[unit.next] = 1;
    }
    const goal = this.cells[unit.next],
      p = unit.position,
      angle = headingFor(p, goal);
    const delta = turn(unit.heading, angle),
      yawRate = 0.24 + maxSpeed * 0.06;
    if (Math.abs(delta) > yawRate) {
      unit.heading += Math.sign(delta) * yawRate;
      unit.speedNow = Math.max(0, unit.speedNow - 2);
      return { x: 0, y: 0 }; // A stationary pivot is a visible heading update.
    }
    unit.heading = angle;
    const speedLimit =
      unit.slowedUntil > tick
        ? Math.max(1, Math.floor(maxSpeed * 0.6))
        : maxSpeed;
    unit.speedNow = Math.min(speedLimit, unit.speedNow + 1);
    const distance = Math.abs(goal.x - p.x) + Math.abs(goal.y - p.y);
    const braking =
      pointToRectDistanceSquared(goal, rect) <= (unit.range + HULL_RADIUS) ** 2;
    const stride = Math.min(
      unit.speedNow,
      distance,
      braking ? Math.ceil(Math.sqrt(2 * distance)) : Infinity,
    );
    const velocity = {
      x: Math.sign(goal.x - p.x) * stride,
      y: Math.sign(goal.y - p.y) * stride,
    };
    unit.position = { x: p.x + velocity.x, y: p.y + velocity.y };
    if (distance === stride) {
      this.occupied[unit.cell] = 0;
      unit.cell = unit.next;
      unit.next = -1;
    }
    return velocity;
  }
}

type Projectile = {
  projectileId: number;
  impactTick: number;
  value: number;
  splashRadius: number;
  source: BattleUnit | BattleStructure;
  victim: BattleUnit | BattleStructure;
};
const entityCenter = (o: BattleStructure | BattleUnit) =>
  "center" in o ? o.center : o.position;

function nextRandom(seed: number): { seed: number; value: number } {
  const next = (seed + 0x6d2b79f5) >>> 0;
  let value = next;
  value = Math.imul(value ^ (value >>> 15), value | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  return { seed: next, value: ((value ^ (value >>> 14)) >>> 0) / 4294967296 };
}
function addDamage(
  damageByEntity: Record<string, number>,
  id: string,
  damage: number,
): void {
  damageByEntity[id] = (damageByEntity[id] ?? 0) + damage;
}

export function validateOrbitscarInput(
  input: OrbitscarBattleInput,
): OrbitscarValidation {
  const errors: string[] = [];
  const content = input.content;
  const structureIds = input.structures.map((entry) => entry.id);
  const commandIds = input.commands.map((command) => command.commandId);
  const sequences = input.commands.map((command) => command.sequence);
  const deployCommands = input.commands.filter(
    (command) => command.type === "DEPLOY",
  );
  const abilityCommands = input.commands.filter(
    (command) => command.type === "COMMANDER_ABILITY",
  );
  if (input.canonicalFormatVersion !== CANONICAL_FORMAT_VERSION)
    errors.push(`canonicalFormatVersion must be ${CANONICAL_FORMAT_VERSION}`);
  if (!input.rulesetVersion || input.rulesetVersion !== content.rulesetVersion)
    errors.push("rulesetVersion must match loaded content");
  if (!isInteger(input.seed) || input.seed < 0 || input.seed > 0xffffffff)
    errors.push("seed must be an unsigned integer");
  if (!isInteger(input.maxDurationTicks) || input.maxDurationTicks <= 0)
    errors.push("maxDurationTicks must be a positive integer");
  else if (input.maxDurationTicks > MAX_BATTLE_DURATION_TICKS)
    errors.push(
      `maxDurationTicks must be at most ${MAX_BATTLE_DURATION_TICKS}`,
    );
  if (!isInteger(input.deploymentCapacity) || input.deploymentCapacity < 0)
    errors.push("deploymentCapacity must be a non-negative integer");
  if (!isInteger(input.maxDeploymentCharges) || input.maxDeploymentCharges < 0)
    errors.push("maxDeploymentCharges must be a non-negative integer");
  if (
    !Number.isFinite(input.arena.width) ||
    !Number.isFinite(input.arena.height) ||
    input.arena.width <= 0 ||
    input.arena.height <= 0
  )
    errors.push("arena dimensions must be positive finite numbers");

  if (
    input.arena.width < NAV_TILE ||
    input.arena.height < NAV_TILE ||
    input.arena.width * input.arena.height > NAV_TILE ** 2 * 65536
  )
    errors.push("arena outside navigation grid limits");
  if (
    input.arena.rocks !== undefined &&
    (!Array.isArray(input.arena.rocks) ||
      input.arena.rocks.some(
        (r) =>
          !r ||
          ![r.left, r.top, r.right, r.bottom].every(Number.isFinite) ||
          r.right <= r.left ||
          r.bottom <= r.top ||
          r.left < 0 ||
          r.top < 0 ||
          r.right > input.arena.width ||
          r.bottom > input.arena.height,
      ))
  )
    errors.push("invalid ridge bounds");
  for (const placement of input.structures) {
    if (
      placement.specialization !== undefined &&
      ((placement.level ?? 1) < 4 ||
        !["A", "B"].includes(placement.specialization) ||
        !content.buildings[placement.buildingId]?.defenseId)
    )
      errors.push("invalid tower specialization");
  }
  if (!content.commanders[input.commanderId]) errors.push("unknown commander");
  if (!content.doctrines[input.attackerDoctrineId ?? "none"])
    errors.push("unknown attacker doctrine");
  if (!content.doctrines[input.defenderDoctrineId ?? "none"])
    errors.push("unknown defender doctrine");
  for (const [resourceId, amount] of Object.entries(input.rewardPreview))
    if (!Number.isFinite(amount) || amount < 0)
      errors.push(
        `rewardPreview.${resourceId} must be a non-negative finite number`,
      );
  if (duplicate(input.army.map((entry) => entry.unitId)))
    errors.push("army contains duplicate unit IDs");
  if (duplicate(structureIds)) errors.push("structures contain duplicate IDs");
  if (duplicate(commandIds))
    errors.push("commands contain duplicate command IDs");
  if (new Set(sequences).size !== sequences.length)
    errors.push("command sequence numbers must be globally unique");
  if (
    input.commands.some(
      (command) => !isInteger(command.sequence) || command.sequence < 0,
    )
  )
    errors.push("command sequence must be a non-negative integer");
  if (
    input.commands.some(
      (command) =>
        !isInteger(command.tick) ||
        command.tick < 0 ||
        command.tick > input.maxDurationTicks,
    )
  )
    errors.push("command tick is outside the battle window");
  if (deployCommands.length > input.maxDeploymentCharges)
    errors.push("deployment charge limit exceeded");
  if (
    abilityCommands.length >
    (content.commanders[input.commanderId]?.charges ?? 0)
  )
    errors.push("commander ability charge limit exceeded");
  for (const entry of input.army) {
    if (!content.units[entry.unitId])
      errors.push(`army references unknown unit '${entry.unitId}'`);
    if (!isInteger(entry.count) || entry.count < 0)
      errors.push(
        `army count for '${entry.unitId}' must be a non-negative integer`,
      );
  }
  if (
    input.army.reduce(
      (total, entry) =>
        total + (isInteger(entry.count) && entry.count > 0 ? entry.count : 0),
      0,
    ) > MAX_BATTLE_UNITS
  )
    errors.push(`army exceeds ${MAX_BATTLE_UNITS} unit simulation limit`);
  for (const structure of input.structures) {
    const building = content.buildings[structure.buildingId];
    if (!building)
      errors.push(
        `structure '${structure.id}' references unknown building '${structure.buildingId}'`,
      );
    if (!validPosition(structure.position, input.arena))
      errors.push(`structure '${structure.id}' has an invalid position`);
    if (
      structure.level !== undefined &&
      (!isInteger(structure.level) ||
        structure.level < 1 ||
        structure.level > MAX_STRUCTURE_LEVEL)
    )
      errors.push(`structure '${structure.id}' has invalid level`);
    const structureMaxHealth =
      building === undefined
        ? 0
        : building.maxHealth * (1 + ((structure.level ?? 1) - 1) * 0.25);
    if (
      structure.currentHealth !== undefined &&
      (!Number.isFinite(structure.currentHealth) ||
        structure.currentHealth < 0 ||
        structure.currentHealth > structureMaxHealth)
    )
      errors.push(`structure '${structure.id}' has invalid currentHealth`);
  }
  const reserves = new Map(
    input.army.map((entry) => [entry.unitId, entry.count]),
  );
  for (const command of input.commands) {
    if (command.type === "DEPLOY") {
      const { payload } = command;
      if (!validPosition(payload.position, input.arena)) {
        errors.push(
          `deployment '${command.commandId}' has an invalid position`,
        );
        continue;
      }
      if (!deploymentZoneContains(payload.zone, payload.position, input.arena))
        errors.push(
          `deployment '${command.commandId}' position is outside the ${payload.zone} approach zone`,
        );
      if (duplicate(payload.units.map((entry) => entry.unitId)))
        errors.push(
          `deployment '${command.commandId}' contains duplicate unit IDs`,
        );
      let capacity = 0;
      for (const entry of payload.units) {
        const definition = content.units[entry.unitId];
        if (!definition) {
          errors.push(
            `deployment '${command.commandId}' references unknown unit '${entry.unitId}'`,
          );
          continue;
        }
        if (!isInteger(entry.count) || entry.count <= 0)
          errors.push(
            `deployment '${command.commandId}' count for '${entry.unitId}' must be a positive integer`,
          );
        const remaining = reserves.get(entry.unitId) ?? 0;
        if (isInteger(entry.count) && entry.count > remaining)
          errors.push(
            `deployment '${command.commandId}' reuses more '${entry.unitId}' than remains in reserve`,
          );
        if (!isInteger(entry.count) || entry.count <= 0) continue;
        capacity += entry.count * definition.capacity;
        reserves.set(entry.unitId, remaining - entry.count);

        const spawn = payload.position;
        if (
          !definition.targetTags.includes("air") &&
          Array.isArray(input.arena.rocks) &&
          input.arena.rocks.some(
            (r) =>
              r &&
              spawn.x >= r.left &&
              spawn.x < r.right &&
              spawn.y >= r.top &&
              spawn.y < r.bottom,
          )
        )
          errors.push("Ground troops cannot land on a ridge");
        const occupied = input.structures.find((structure) => {
          const footprint = content.buildings[structure.buildingId]?.footprint;
          if (!footprint || !validPosition(structure.position, input.arena))
            return false;
          return (
            spawn.x >= structure.position.x &&
            spawn.x < structure.position.x + footprint[0] * NAV_TILE &&
            spawn.y >= structure.position.y &&
            spawn.y < structure.position.y + footprint[1] * NAV_TILE
          );
        });
        if (occupied)
          errors.push(
            `deployment '${command.commandId}' intersects structure '${occupied.id}'`,
          );
      }
      if (capacity > input.deploymentCapacity)
        errors.push(
          `deployment '${command.commandId}' exceeds deployment capacity`,
        );
    } else if (command.type === "COMMANDER_ABILITY") {
      const commander = content.commanders[input.commanderId];
      if (
        !commander ||
        commander.abilityId !== command.payload.abilityId ||
        !content.abilities[command.payload.abilityId]
      )
        errors.push(
          `command '${command.commandId}' references an invalid commander ability`,
        );
      if (
        command.payload.targetStructureId !== undefined &&
        !structureIds.includes(command.payload.targetStructureId)
      )
        errors.push(
          `command '${command.commandId}' references an unknown structure target`,
        );
    }
  }
  return { ok: errors.length === 0, errors };
}

/** Append one deterministic live command after the simulation has advanced to currentTick. */
export function appendOrbitscarCommand(
  input: OrbitscarBattleInput,
  command: OrbitscarCommand,
  currentTick: number,
  terminalTick = input.maxDurationTicks,
): OrbitscarBattleInput {
  if (
    !isInteger(currentTick) ||
    currentTick < 0 ||
    currentTick >= input.maxDurationTicks
  )
    throw new Error("current tick is outside the active battle window");
  if (
    !isInteger(terminalTick) ||
    terminalTick < 0 ||
    terminalTick > input.maxDurationTicks
  )
    throw new Error("terminal tick is outside the battle window");
  if (
    terminalTick < input.maxDurationTicks &&
    (currentTick >= terminalTick || command.tick >= terminalTick)
  )
    throw new Error("battle has ended; no further commands are accepted");
  const existingValidation = validateOrbitscarInput(input);
  if (!existingValidation.ok)
    throw new Error(
      `INVALID_BATTLE_INPUT: ${existingValidation.errors.join(", ")}`,
    );
  const canonical = canonicalizeOrbitscarInput(input);
  const last = canonical.commands.at(-1);
  if (
    command.tick <= currentTick ||
    (last !== undefined && command.tick <= last.tick)
  )
    throw new Error("stale or out-of-order battle command tick");
  if (command.tick > currentTick + 30)
    throw new Error("battle command is too far ahead of the live tick");
  const nextSequence =
    Math.max(0, ...canonical.commands.map((entry) => entry.sequence)) + 1;
  if (command.sequence !== nextSequence)
    throw new Error(`battle command sequence must be ${nextSequence}`);
  if (canonical.commands.some((entry) => entry.commandId === command.commandId))
    throw new Error("battle command ID must be unique");
  const next = {
    ...canonical,
    commands: [...canonical.commands, canonicalCommand(command)],
  };
  const validation = validateOrbitscarInput(next);
  if (!validation.ok)
    throw new Error(`INVALID_BATTLE_COMMAND: ${validation.errors.join(", ")}`);
  return next;
}

/** Reject commands that the deterministic resolver would never reach after an early terminal state. */
export function assertCommandsBeforeTerminal(
  input: Pick<OrbitscarBattleInput, "commands" | "maxDurationTicks">,
  terminalTick: number,
): void {
  if (
    !isInteger(terminalTick) ||
    terminalTick < 0 ||
    terminalTick > input.maxDurationTicks
  )
    throw new Error("terminal tick is outside the battle window");
  if (
    terminalTick < input.maxDurationTicks &&
    input.commands.some((command) => command.tick >= terminalTick)
  )
    throw new Error("battle command is scheduled after the battle ended");
}

export function calculateOrbitscarReward(
  input: Pick<OrbitscarBattleInput, "rewardPreview" | "structures" | "content">,
  destroyedStructureIds: readonly string[],
): Record<string, number> {
  const destroyed = new Set(destroyedStructureIds);
  const rewardStructures = input.structures.filter((structure) => {
    const building = input.content.buildings[structure.buildingId];
    return (
      building?.targetTags.includes("resource") ||
      building?.targetTags.includes("economy")
    );
  });
  if (rewardStructures.length === 0) return {};
  const multiplier = Math.min(
    1,
    rewardStructures.filter((structure) => destroyed.has(structure.id)).length /
      rewardStructures.length,
  );
  return Object.fromEntries(
    Object.entries(input.rewardPreview)
      .map(([resourceId, amount]) => [
        resourceId,
        Math.floor(amount * multiplier),
      ])
      .filter(([, amount]) => typeof amount === "number" && amount > 0),
  );
}

function instantiateUnit(
  definition: OrbitscarContent["units"][string],
  id: string,
  doctrine: OrbitscarContent["doctrines"][string],
): BattleUnit {
  return {
    id,
    unitId: definition.id,
    tags: [...definition.targetTags],
    counters: [...definition.counters],
    targetPriority: [...definition.targetPriority],
    maxHealth: definition.health,
    health: definition.health,
    power: definition.power * doctrine.unitDamageMultiplier,
    bonusDamageVsDefenses: doctrine.bonusDamageVsDefenses,
    range: definition.range,
    speed: definition.speed,
    cadence: definition.cadence,
    position: { x: 0, y: 0 },
    nextAttackTick: 0,
    status: "reserve",
    boostedUntil: 0,
    overchargedUntil: 0,
    speedNow: 0,
    heading: 0,
    slowedUntil: 0,
    cell: -1,
    next: -1,
    retryTick: 0,
    waiting: 0,
  };
}

export function resolveOrbitscarBattle(
  input: OrbitscarBattleInput,
): OrbitscarBattleResult {
  const validation = validateOrbitscarInput(input);
  if (!validation.ok)
    throw new Error(`INVALID_BATTLE_INPUT: ${validation.errors.join(", ")}`);
  const canonical = canonicalizeOrbitscarInput(input);
  const content = canonical.content;
  const attackerDoctrine =
    content.doctrines[canonical.attackerDoctrineId ?? "none"];
  const defenderDoctrine =
    content.doctrines[canonical.defenderDoctrineId ?? "none"];
  const structures: BattleStructure[] = canonical.structures.map(
    (placement) => {
      const building = content.buildings[placement.buildingId];
      const level = placement.level ?? 1;
      const baseHealth = building.maxHealth * (1 + (level - 1) * 0.25);
      const definition =
        building.defenseId === undefined
          ? undefined
          : content.defenses[building.defenseId];
      const maxHealth = baseHealth * defenderDoctrine.defenseHealthMultiplier;
      const healthRatio =
        placement.currentHealth === undefined
          ? 1
          : Math.min(1, placement.currentHealth / baseHealth);
      return {
        id: placement.id,
        center: structureCenter(placement, content),
        ...(placement.specialization
          ? { specialization: placement.specialization }
          : {}),
        buildingId: placement.buildingId,
        ...(building.defenseId === undefined
          ? {}
          : { defenseId: building.defenseId }),
        tags: [...building.targetTags],
        maxHealth,
        health: maxHealth * healthRatio,
        position: { ...placement.position },
        ...(definition === undefined
          ? {}
          : {
              weapon: {
                ...definition,
                damage:
                  definition.damage *
                  (1 + (level - 1) * 0.15) *
                  defenderDoctrine.defenseDamageMultiplier,
                range: definition.range * (1 + (level - 1) * 0.05),
                targetPriority: [...definition.targetPriority],
                nextAttackTick: 0,
              },
            }),
      };
    },
  );
  const units: BattleUnit[] = [];
  const casualties: Record<string, number> = Object.fromEntries(
    canonical.army.map((entry) => [entry.unitId, 0]),
  );
  for (const entry of canonical.army) {
    const definition = content.units[entry.unitId];
    for (let index = 0; index < entry.count; index += 1)
      units.push(
        instantiateUnit(
          definition,
          `${entry.unitId}#${index}`,
          attackerDoctrine,
        ),
      );
  }
  for (const tower of structures) {
    const weapon = tower.weapon;
    if (!tower.specialization || !weapon) continue;
    const a = tower.specialization === "A";
    if (tower.defenseId === "arc_projector") {
      if (a) weapon.damage *= 1.4;
      else weapon.cadence = Math.max(1, Math.round(weapon.cadence * 0.6));
    }
    if (tower.defenseId === "scatter_coil") {
      if (a) weapon.splashRadius += 30;
      else weapon.damage *= 1.4;
    }
  }

  const events: OrbitscarBattleEvent[] = [
    { sequence: 0, tick: 0, type: "battle_started" },
  ];
  const pushEvent = (event: Omit<OrbitscarBattleEvent, "sequence">) =>
    events.push({ ...event, sequence: events.length });
  const damageByEntity: Record<string, number> = {};
  const deploymentUsage: OrbitscarDeploymentUsage[] = [];
  const grid = new TrafficGrid(canonical.arena);
  const bounds = new Map(structures.map((s) => [s, structureRect(s, content)]));
  const activeUnits = () => units.filter((u) => u.status === "active");
  const aliveStructures = () => structures.filter((s) => s.health > 0);
  const coreAlive = () =>
    structures.some((s) => s.tags.includes("core") && s.health > 0);
  const refreshGrid = () =>
    grid.refresh(aliveStructures().map((s) => bounds.get(s)!));
  refreshGrid();

  let randomSeed = canonical.seed,
    commanderUse = 0,
    commandIndex = 0,
    terminalTick = 0;
  let retreat = false,
    battleEnded = false,
    serial = 0;
  const commanderAbility =
    content.abilities[content.commanders[canonical.commanderId].abilityId];
  const flights: Projectile[] = [];
  const launch = (
    tick: number,
    source: Projectile["source"],
    victim: Projectile["victim"],
    power: number,
  ) => {
    const tower = "weapon" in source ? source : undefined;
    const origin = entityCenter(source),
      destination = entityCenter(victim);
    const speed =
      tower?.defenseId === "scatter_coil"
        ? 20
        : tower?.defenseId === "arc_projector"
          ? 56
          : 35;
    const impactTick =
      tick +
      2 +
      Math.ceil(Math.sqrt(distanceSquared(origin, destination)) / speed);
    const roll = nextRandom(randomSeed);
    randomSeed = roll.seed;
    const value = Math.max(1, Math.floor(power * (0.9 + roll.value * 0.2)));
    const projectileId = ++serial,
      splashRadius = tower?.weapon?.splashRadius ?? 0;
    flights.push({
      source,
      victim,
      impactTick,
      projectileId,
      splashRadius,
      value,
    });
    pushEvent({
      tick,
      type: tower ? "defense_fired" : "unit_attacked",
      entityId: source.id,
      targetId: victim.id,
      value,
      projectileId,
      origin,
      destination,
      impactTick,
      splashRadius,
    });
  };

  function impact(tick: number, flight: Projectile) {
    const { source, victim, value, projectileId, splashRadius } = flight;
    // Guidance follows a moving recipient to its live position. A destroyed
    // recipient produces a harmless dud, including for area weapons.
    const position = entityCenter(victim),
      missed = victim.health <= 0;
    pushEvent({
      tick,
      type: "projectile_impact",
      entityId: source.id,
      targetId: victim.id,
      projectileId,
      splashRadius,
      position,
      missed,
    });
    if (missed) return;
    if ("center" in victim) {
      const applied = Math.min(victim.health, value);
      victim.health -= applied;
      addDamage(damageByEntity, victim.id, applied);
      pushEvent({
        tick,
        type: victim.health > 0 ? "defense_damaged" : "defense_destroyed",
        entityId: victim.id,
        targetId: source.id,
        projectileId,
        value: applied,
        remainingHealth: victim.health,
        position,
      });
      if (victim.health === 0) refreshGrid();
      return;
    }
    if (!("weapon" in source) || !source.weapon)
      throw new Error("Invalid defense projectile");
    const weapon = source.weapon;
    for (const unit of units) {
      if (unit.status !== "active") continue;
      const secondary = unit !== victim;
      if (
        secondary &&
        (!splashRadius ||
          distanceSquared(position, unit.position) > splashRadius ** 2 ||
          (weapon.splashTargetTags.length &&
            !weapon.splashTargetTags.some((t) => unit.tags.includes(t))))
      )
        continue;
      const raw = secondary
        ? Math.max(1, Math.floor(value * weapon.splashDamageMultiplier))
        : value;
      const weak = source.defenseId && unit.counters.includes(source.defenseId);
      const protection = unit.boostedUntil > tick ? 0.55 : 1;
      const veil = source.defenseId === "snare_lattice";
      const airBonus =
        veil && source.specialization === "A" && unit.tags.includes("air")
          ? 1.8
          : 1;
      if (veil && source.specialization === "B") unit.slowedUntil = tick + 45;
      let damage = Math.max(
        1,
        Math.floor(
          raw * airBonus * (weak ? COUNTER_DAMAGE_MULTIPLIER : 1) * protection,
        ),
      );
      if (secondary && weak && weapon.splashWeaknessBonus)
        damage = Math.max(
          damage,
          Math.max(1, Math.floor(raw * protection)) + 1,
        );
      const applied = Math.min(damage, unit.health);
      unit.health -= applied;
      addDamage(damageByEntity, unit.id, applied);
      pushEvent({
        tick,
        type: unit.health > 0 ? "unit_damaged" : "unit_destroyed",
        entityId: unit.id,
        targetId: source.id,
        projectileId,
        value: applied,
        remainingHealth: unit.health,
        position: unit.position,
        ...(unit.slowedUntil > tick ? { slowedUntil: unit.slowedUntil } : {}),
      });
      if (unit.health === 0) {
        unit.status = "destroyed";
        casualties[unit.unitId]++;
        grid.release(unit);
      }
    }
  }

  function objective(unit: BattleUnit, targets: BattleStructure[]) {
    const commanded = targets.find((s) => s.id === unit.forcedTargetId);
    if (commanded) return commanded;
    // Screens clear the outer compound before the relay. Commanders can still
    // order a precision strike against the core to secure a partial victory.
    const perimeter =
      unit.unitId === "line_rigger"
        ? targets.filter((s) => !s.tags.includes("core"))
        : targets;
    return chooseStructure(unit, perimeter.length ? perimeter : targets);
  }

  for (let tick = 0; tick <= canonical.maxDurationTicks; tick++) {
    terminalTick = tick;
    while (
      commandIndex < canonical.commands.length &&
      canonical.commands[commandIndex].tick === tick
    ) {
      const command = canonical.commands[commandIndex++];
      if (command.type === "DEPLOY") {
        let capacityUsed = 0;
        for (const entry of command.payload.units) {
          const reserve = units
            .filter((u) => u.unitId === entry.unitId && u.status === "reserve")
            .slice(0, entry.count);
          for (const unit of reserve) {
            grid.deploy(unit, command.payload);
            unit.status = "active";
            unit.nextAttackTick = tick;
            capacityUsed += content.units[entry.unitId].capacity;
            pushEvent({
              tick,
              type: "deployed",
              entityId: unit.id,
              position: unit.position,
              heading: unit.heading,
            });
          }
        }
        deploymentUsage.push({
          commandId: command.commandId,
          tick,
          capacityUsed,
          units: sortedArmy(command.payload.units),
        });
      } else if (command.type === "COMMANDER_ABILITY") {
        const active = activeUnits();
        if (active.length) {
          const chosen =
            command.payload.targetStructureId ??
            chooseStructure(active[0], aliveStructures())?.id;
          for (const unit of active) {
            unit.forcedTargetId = chosen;
            if (commanderAbility.kind === "reroute")
              unit.boostedUntil = tick + commanderAbility.durationTicks;
            else unit.overchargedUntil = tick + commanderAbility.durationTicks;
          }
          commanderUse++;
          pushEvent({
            tick,
            type: "ability",
            entityId: command.payload.abilityId,
            ...(chosen ? { targetId: chosen } : {}),
          });
        }
      } else {
        retreat = true;
        for (const unit of activeUnits()) unit.status = "retreated";
        break;
      }
    }
    if (retreat || !coreAlive()) {
      battleEnded = true;
      break;
    }

    const targets = aliveStructures();
    for (const unit of activeUnits()) {
      const target = objective(unit, targets);
      if (!target) continue;
      const speed =
        unit.speed +
        (unit.boostedUntil > tick ? commanderAbility.magnitude : 0);
      const velocity = grid.drive(unit, bounds.get(target)!, speed, tick);
      if (velocity)
        pushEvent({
          tick,
          type: "unit_moved",
          entityId: unit.id,
          targetId: target.id,
          position: unit.position,
          heading: unit.heading,
          velocity,
        });
    }
    // All motion precedes impacts. Resolve ties in launch order, before any
    // fresh acquisitions. A shot stays live even if its shooter was destroyed.
    for (let i = 0; i < flights.length; ) {
      if (flights[i].impactTick === tick) impact(tick, flights.splice(i, 1)[0]);
      else i++;
    }
    if (!coreAlive()) {
      battleEnded = true;
      break;
    }
    const active = activeUnits(),
      alive = aliveStructures();
    const canDeploy =
      units.some((u) => u.status === "reserve") &&
      deploymentUsage.length < canonical.maxDeploymentCharges;
    if (
      !active.length &&
      !flights.length &&
      !canDeploy &&
      commandIndex >= canonical.commands.length
    ) {
      battleEnded = true;
      break;
    }
    if (tick === canonical.maxDurationTicks) break;
    for (const structure of alive) {
      const weapon = structure.weapon;
      if (!weapon) continue;
      const within = active.filter(
        (u) =>
          distanceSquared(structure.center, u.position) <= weapon.range ** 2,
      );
      let target = within.find((u) => u.id === weapon.lockedTargetId);
      if (!target && weapon.lockedTargetId) {
        pushEvent({
          tick,
          type: "defense_lock_lost",
          entityId: structure.id,
          targetId: weapon.lockedTargetId,
        });
        delete weapon.lockedTargetId;
      }
      if (!target) {
        target = chooseUnit(structure, within);
        if (!target) continue;
        weapon.lockedTargetId = target.id;
        pushEvent({
          tick,
          type: "defense_aimed",
          entityId: structure.id,
          targetId: target.id,
          position: target.position,
        });
      }
      if (tick < weapon.nextAttackTick) continue;
      weapon.nextAttackTick = tick + weapon.cadence;
      launch(tick, structure, target, weapon.damage);
    }
    for (const unit of active) {
      if (tick < unit.nextAttackTick || unit.next >= 0) continue;
      const target = objective(unit, alive);
      if (
        !target ||
        pointToRectDistanceSquared(unit.position, bounds.get(target)!) >
          (unit.range + HULL_RADIUS) ** 2
      )
        continue;
      unit.nextAttackTick = tick + unit.cadence;
      const boost =
        unit.overchargedUntil > tick ? 1 + commanderAbility.magnitude : 1;
      const bonus = target.tags.includes("defense")
        ? unit.bonusDamageVsDefenses
        : 1;
      launch(tick, unit, target, unit.power * bonus * boost);
    }
  }
  const durationTicks = battleEnded
    ? Math.min(canonical.maxDurationTicks, terminalTick)
    : canonical.maxDurationTicks;
  const destroyedStructureIds = structures
    .filter((structure) => structure.health <= 0)
    .map((structure) => structure.id)
    .sort(stableCompare);
  const survivingUnits: Record<string, number> = {};
  for (const entry of canonical.army)
    survivingUnits[entry.unitId] =
      entry.count - (casualties[entry.unitId] ?? 0);
  const winner: OrbitscarBattleResult["winner"] =
    retreat || coreAlive() ? "defender" : "attacker";
  const victoryTier: OrbitscarBattleResult["victoryTier"] =
    winner === "attacker"
      ? destroyedStructureIds.length === structures.length
        ? "full"
        : "partial"
      : destroyedStructureIds.length > 0
        ? "partial"
        : "defeat";
  const loot = retreat
    ? {}
    : calculateOrbitscarReward(canonical, destroyedStructureIds);
  pushEvent({
    tick: durationTicks,
    type: "battle_ended",
    value: winner === "attacker" ? 1 : 0,
  });
  const resultBase = {
    canonicalFormatVersion: CANONICAL_FORMAT_VERSION,
    rulesetVersion: canonical.rulesetVersion,
    seed: canonical.seed,
    winner,
    victoryTier,
    retreated: retreat,
    durationTicks,
    attackerCasualties: casualties,
    survivingUnits,
    destroyedStructureIds,
    loot,
    damageByEntity,
    deploymentUsage,
    commanderUse: {
      commanderId: canonical.commanderId,
      abilityId: content.commanders[canonical.commanderId].abilityId,
      count: commanderUse,
    },
    eventCount: events.length,
    events,
    baseSnapshotHash: authoritativeDigest(
      sortedStructures(canonical.structures),
    ),
    armySnapshotHash: authoritativeDigest(canonical.army),
    canonicalHash: hashOrbitscarCanonicalInput(canonical),
  };
  return { ...resultBase, outcomeHash: authoritativeDigest(resultBase) };
}

export function parseOrbitscarBattleScenario(
  value: unknown,
  content: OrbitscarContent,
): OrbitscarBattleInput {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error("battle scenario must be an object");
  const raw = value as Record<string, unknown>;
  const stringValue = (key: string): string => {
    const candidate = raw[key];
    if (typeof candidate !== "string" || candidate.trim().length === 0)
      throw new Error(`${key} must be a non-empty string`);
    return candidate;
  };
  const integerValue = (key: string, minimum: number): number => {
    const candidate = raw[key];
    if (!isInteger(candidate) || candidate < minimum)
      throw new Error(`${key} must be an integer >= ${minimum}`);
    return candidate;
  };
  const arenaValue = raw.arena;
  if (
    typeof arenaValue !== "object" ||
    arenaValue === null ||
    Array.isArray(arenaValue)
  )
    throw new Error("arena must be an object");
  const arena = arenaValue as Record<string, unknown>;
  const army = raw.army;
  const structures = raw.structures;
  const commands = raw.commands;
  if (
    !Array.isArray(army) ||
    !Array.isArray(structures) ||
    !Array.isArray(commands)
  )
    throw new Error("army, structures, and commands must be arrays");
  const rewardPreview =
    raw.rewardPreview === undefined ? {} : raw.rewardPreview;
  if (
    typeof rewardPreview !== "object" ||
    rewardPreview === null ||
    Array.isArray(rewardPreview)
  )
    throw new Error("rewardPreview must be an object");
  return {
    canonicalFormatVersion: integerValue("canonicalFormatVersion", 1),
    rulesetVersion: stringValue("rulesetVersion"),
    seed: integerValue("seed", 0),
    maxDurationTicks: integerValue("maxDurationTicks", 1),
    arena: {
      width: Number(arena.width),
      height: Number(arena.height),
      ...(arena.rocks === undefined
        ? {}
        : { rocks: arena.rocks as OrbitscarArena["rocks"] }),
    },
    ...(typeof raw.attackerDoctrineId === "string"
      ? { attackerDoctrineId: raw.attackerDoctrineId }
      : {}),
    ...(typeof raw.defenderDoctrineId === "string"
      ? { defenderDoctrineId: raw.defenderDoctrineId }
      : {}),
    deploymentCapacity: integerValue("deploymentCapacity", 0),
    maxDeploymentCharges: integerValue("maxDeploymentCharges", 0),
    commanderId: stringValue("commanderId"),
    army: army as OrbitscarArmyEntry[],
    structures: structures as OrbitscarStructurePlacement[],
    commands: commands as OrbitscarCommand[],
    rewardPreview: rewardPreview as Record<string, number>,
    content,
  };
}

export { authoritativeDigest, canonicalSerialize, fastStateHash };
