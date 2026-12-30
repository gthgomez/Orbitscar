import type { OrbitscarArmyEntry, OrbitscarBattleInput, OrbitscarBattleResult, OrbitscarPosition } from "@orbitscar/simulation";

export const MAX_DEPLOYMENT_CHARGES = 3;
export type GameMode = "colony" | "targets" | "army" | "deployment" | "battle" | "report";
export type Zone = "west" | "north" | "south" | "east";
export type Wave = { zone: Zone; units: OrbitscarArmyEntry[] };
export type ReplayState = { kind?: "attack" | "defense"; input: OrbitscarBattleInput; result: OrbitscarBattleResult; attemptId: string; startedAt: number; eventIndex: number; done: boolean; currentTick?: number; archived?: boolean };
export type AttackPlan = { selectedArmy: Record<string, number>; waveDraft: Record<string, number>; selectedZone: Zone; waves: Wave[]; abilityArmed: boolean };
export type GameSession = { mode: GameMode; plan: AttackPlan; replay?: ReplayState };

export const zonePositions: Record<Zone, OrbitscarPosition> = {
  west: { x: 120, y: 400 },
  north: { x: 420, y: 90 },
  south: { x: 420, y: 710 },
  east: { x: 1080, y: 400 },
};

/**
 * Panel-aware camera framing (First Light 2.0 P5). The DOM panel overlays the
 * canvas (left column on wide screens, shallow bottom tray on narrow ones), so
 * the fit zoom and center are computed for the *visible* canvas region beside
 * the panel instead of the full viewport — the whole arena stays reachable
 * without hiding the relay, placement preview, or western approach behind the
 * panel. Pure and shared with the browser tests so their world-to-screen taps
 * stay matched to the live camera.
 *
 * Panel widths mirror style.css: content 450px (+ margins) in colony modes,
 * content.wide 540px (+ margins) in battle/report modes on wide screens.
 */
export function panelWidthForMode(width: number, mode: GameMode): number {
  if (width < 760) return 0;
  return (mode === "battle" || mode === "report" ? 540 : 450) + 42;
}

export function cameraZoom(width: number, height: number, mode: GameMode = "colony"): number {
  if (width < 760) {
    // Phone: keep the old readability floor (fit-width would shrink units to
    // unreadable tokens); the arena pans horizontally, relay stays centered.
    return Math.max(0.55, Math.min(1.5, Math.min(width / 1200, height / 800)));
  }
  const visibleWidth = Math.max(320, width - panelWidthForMode(width, mode));
  return Math.min(1.5, Math.max(0.35, Math.min(visibleWidth / 1200, height / 800)));
}

export function cameraCenter(width: number, height: number = 800, mode: GameMode = "colony"): OrbitscarPosition {
  const zoom = cameraZoom(width, height, mode);
  if (width >= 760) {
    // Center the arena in the visible region right of the panel.
    return { x: 600 - (panelWidthForMode(width, mode) / 2) / zoom, y: 400 };
  }
  // Phone: center the arena in the band between the slim top strip (~96px)
  // and the shallow bottom tray (~36% of height), computed from the live
  // camera projection rather than a fixed pixel guess.
  const topStrip = 96;
  const trayBottom = height * 0.38 + 24;
  const bandCenter = (topStrip + (height - trayBottom)) / 2;
  return { x: 600, y: 400 - (bandCenter - height / 2) / zoom };
}

export type ApproachStructure = { id: string; buildingId: string; position: OrbitscarPosition; level?: number };
export type ApproachExposure = {
  zone: Zone;
  /** Structures whose weapon ring contains the zone spawn point (range measured from the structure position, exactly as the resolver acquires targets). */
  spawnInRanges: string[];
  /** Nearest weapon structure to the spawn point, if any. */
  nearestDefenseId?: string;
  distanceToNearest?: number;
  /** Approximate straight-line distance spent inside other weapons' rings on the way to the nearest weapon site. An estimate of geometry only — actual routes follow target priority and obstacle routing. */
  exposurePx: number;
};

export function approachExposures(
  structures: readonly ApproachStructure[],
  defenses: Readonly<Record<string, { range: number } | undefined>>,
  buildings: Readonly<Record<string, { defenseId?: string } | undefined>>,
): ApproachExposure[] {
  const weapons = structures.flatMap((structure) => {
    const defenseId = buildings[structure.buildingId]?.defenseId;
    const range = defenseId === undefined ? undefined : defenses[defenseId]?.range;
    if (defenseId === undefined || range === undefined) return [];
    return [{ id: structure.id, x: structure.position.x, y: structure.position.y, range: range * (1 + ((structure.level ?? 1) - 1) * 0.05) }];
  });
  return (Object.keys(zonePositions) as Zone[]).map((zone) => {
    const spawn = zonePositions[zone];
    const spawnInRanges = weapons.filter((weapon) => Math.hypot(weapon.x - spawn.x, weapon.y - spawn.y) <= weapon.range).map((weapon) => weapon.id);
    if (weapons.length === 0) return { zone, spawnInRanges, exposurePx: 0 };
    const nearest = weapons.map((weapon) => ({ ...weapon, distance: Math.hypot(weapon.x - spawn.x, weapon.y - spawn.y) })).sort((a, b) => a.distance - b.distance || a.id.localeCompare(b.id))[0];
    const others = weapons.filter((weapon) => weapon.id !== nearest.id);
    const samples = 200;
    let inside = 0;
    for (let i = 0; i <= samples; i += 1) {
      const t = i / samples;
      const x = spawn.x + (nearest.x - spawn.x) * t;
      const y = spawn.y + (nearest.y - spawn.y) * t;
      if (others.some((weapon) => Math.hypot(weapon.x - x, weapon.y - y) <= weapon.range)) inside += 1;
    }
    return { zone, spawnInRanges, nearestDefenseId: nearest.id, distanceToNearest: Math.round(nearest.distance), exposurePx: Math.round((inside / (samples + 1)) * nearest.distance) };
  });
}

/** Least-exposed approach by straight-line scout geometry: least time inside other rings, then closest weapon, then a spawn outside every ring. */
export function recommendedZone(
  structures: readonly ApproachStructure[],
  defenses: Readonly<Record<string, { range: number } | undefined>>,
  buildings: Readonly<Record<string, { defenseId?: string } | undefined>>,
): Zone {
  const ranked = approachExposures(structures, defenses, buildings).sort((a, b) =>
    a.exposurePx - b.exposurePx ||
    (a.distanceToNearest ?? Number.POSITIVE_INFINITY) - (b.distanceToNearest ?? Number.POSITIVE_INFINITY) ||
    a.spawnInRanges.length - b.spawnInRanges.length ||
    a.zone.localeCompare(b.zone));
  return ranked[0]?.zone ?? "west";
}

export function createGameSession(): GameSession {
  return { mode: "colony", plan: { selectedArmy: {}, waveDraft: {}, selectedZone: "west", waves: [], abilityArmed: false } };
}

export function clearAttackPlan(session: GameSession): GameSession {
  return { ...session, mode: "colony", replay: undefined, plan: { selectedArmy: {}, waveDraft: {}, selectedZone: "west", waves: [], abilityArmed: false } };
}

export function beginArmyComposition(session: GameSession): GameSession {
  return { ...clearAttackPlan(session), mode: "army" };
}

export function beginDeployment(session: GameSession): GameSession {
  return { ...session, mode: "deployment", replay: undefined, plan: { ...session.plan, waveDraft: { ...session.plan.selectedArmy }, selectedZone: "west", waves: [], abilityArmed: false } };
}

export function restartPlan(session: GameSession): GameSession {
  return { ...session, mode: "deployment", replay: undefined, plan: { ...session.plan, waveDraft: { ...session.plan.selectedArmy }, selectedZone: "west", waves: [], abilityArmed: false } };
}

export function cancelDeployment(session: GameSession): GameSession {
  return { ...clearAttackPlan(session), mode: "targets" };
}

export function attackAgain(session: GameSession): GameSession {
  return beginArmyComposition(session);
}

export function startBattle(session: GameSession, replay: ReplayState): GameSession {
  return { ...session, mode: "battle", replay };
}

export function showReport(session: GameSession): GameSession {
  return session.replay?.done ? { ...session, mode: "report" } : session;
}

export function hasPendingSettlement(session: GameSession): boolean {
  return session.replay !== undefined && !session.replay.archived;
}

export function countStaged(waves: readonly Wave[], unitId: string): number {
  return waves.reduce((total, wave) => total + (wave.units.find((entry) => entry.unitId === unitId)?.count ?? 0), 0);
}

export function canStageWave(session: GameSession): boolean {
  return session.plan.waves.length < MAX_DEPLOYMENT_CHARGES;
}
