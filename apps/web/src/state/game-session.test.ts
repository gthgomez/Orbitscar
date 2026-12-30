import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parseOrbitscarContent } from "@orbitscar/content";
import { attackAgain, approachExposures, beginArmyComposition, beginDeployment, cameraCenter, canStageWave, clearAttackPlan, createGameSession, hasPendingSettlement, MAX_DEPLOYMENT_CHARGES, recommendedZone, restartPlan, showReport, startBattle, type ReplayState } from "./game-session.js";

const content = parseOrbitscarContent(JSON.parse(readFileSync(new URL("../../../../packages/content/data/orbitscar-v0/balance.json", import.meta.url), "utf8")));

describe("playable client session transitions", () => {
  it("clears replay state for attack again, restart, cancel, and a new deployment", () => {
    const replay = { input: {} as ReplayState["input"], result: {} as ReplayState["result"], attemptId: "a", startedAt: 0, eventIndex: 0, done: true } satisfies ReplayState;
    const session = startBattle(beginDeployment(beginArmyComposition(createGameSession())), replay);
    expect(showReport(session).mode).toBe("report");
    expect(attackAgain(session)).toMatchObject({ mode: "army", replay: undefined, plan: { waves: [] } });
    expect(restartPlan(session)).toMatchObject({ mode: "deployment", replay: undefined, plan: { waves: [] } });
    expect(clearAttackPlan(session)).toMatchObject({ mode: "colony", replay: undefined, plan: { waves: [] } });
  });

  it("exposes exactly three deployment charges", () => {
    const session = createGameSession();
    const threeWaveSession = { ...session, plan: { ...session.plan, waves: [{ zone: "west" as const, units: [] }, { zone: "north" as const, units: [] }, { zone: "south" as const, units: [] }] } };
    expect(MAX_DEPLOYMENT_CHARGES).toBe(3);
    expect(canStageWave(session)).toBe(true);
    expect(canStageWave(threeWaveSession)).toBe(false);
  });

  it("recommends the north approach for Cinder Yard from scouted weapon geometry", () => {
    const target = content.encounters["cinder-yard"];
    const exposures = approachExposures(target.structures, content.defenses, content.buildings);
    const byZone = Object.fromEntries(exposures.map((entry) => [entry.zone, entry]));
    // North spawn sits inside the Arc Projector ring but reaches it before entering Scatter Coil range on a straight approach;
    // west crosses the Arc ring for ~200px to reach the Scatter Coil. Matched sim trials agree: north is the only approach
    // where a 3-rigger squad ever won, and a full-capacity north force took zero casualties.
    expect(byZone.north.spawnInRanges).toContain("arc");
    expect(byZone.north.exposurePx).toBeLessThan(byZone.west.exposurePx);
    expect(recommendedZone(target.structures, content.defenses, content.buildings)).toBe("north");
  });

  it("treats undefended targets as zero-exposure and offsets the camera away from the command panel", () => {
    const target = content.encounters["drift-lode"];
    expect(approachExposures(target.structures, content.defenses, content.buildings).every((entry) => entry.exposurePx === 0 && entry.nearestDefenseId === undefined)).toBe(true);
    expect(cameraCenter(1280).x).toBeLessThan(600);
    expect(cameraCenter(390).y).toBeGreaterThan(400);
  });

  it("keeps profile switching locked until an unarchived battle report is settled", () => {
    const replay = { kind: "attack", input: {} as ReplayState["input"], result: {} as ReplayState["result"], attemptId: "authority-attack", startedAt: 0, eventIndex: 0, done: true } satisfies ReplayState;
    const report = showReport(startBattle(createGameSession(), replay));
    expect(report.mode).toBe("report");
    expect(hasPendingSettlement(report)).toBe(true);
    expect(hasPendingSettlement({ ...report, replay: { ...replay, archived: true } })).toBe(false);
    expect(hasPendingSettlement({ ...report, replay: { ...replay, kind: "defense" } })).toBe(true);
  });
});
