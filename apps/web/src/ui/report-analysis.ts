import type { OrbitscarContent, OrbitscarEncounterDefinition } from "@orbitscar/content";
import type { OrbitscarBattleResult } from "@orbitscar/simulation";

export type BattleReportAnalysis = {
  recordedFacts: string[];
  /** Tactical suggestions derived from the recorded facts above. Always presented separately from observed facts in the UI. */
  suggestions: string[];
  /** Tick of the decisive exchange for replay: core destruction on a win, otherwise the last recorded loss/structure kill. */
  decisiveTick: number;
  decisiveLabel: string;
};

type ReportKind = "attack" | "defense";

function friendlyName(id: string): string {
  return id.replace(/#\d+$/, "").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function entityName(id: string, target: OrbitscarEncounterDefinition, content: OrbitscarContent): string {
  const structure = target.structures.find((entry) => entry.id === id);
  return friendlyName(structure?.buildingId ?? id);
}

function topByAmount(entries: Map<string, number> | undefined): [string, number] | undefined {
  return entries ? [...entries].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] : undefined;
}

/**
 * Decisive exchange for replay, derived only from recorded events: the core kill on a
 * win, else the final unit loss (wipe), else the final structure kill. This is later
 * than first contact in most full-budget fights, so replaying only from first contact
 * can miss the exchange that actually decided the sortie.
 */
function decisiveExchange(result: OrbitscarBattleResult, target: OrbitscarEncounterDefinition, content: OrbitscarContent): { decisiveTick: number; decisiveLabel: string } {
  const coreIds = new Set(target.structures.filter((structure) => content.buildings[structure.buildingId]?.targetTags.includes("core")).map((structure) => structure.id));
  const coreKill = result.events.find((event) => event.type === "defense_destroyed" && event.entityId !== undefined && coreIds.has(event.entityId));
  if (result.winner === "attacker" && coreKill) return { decisiveTick: coreKill.tick, decisiveLabel: "command core destroyed" };
  const unitLosses = result.events.filter((event) => event.type === "unit_destroyed");
  if (unitLosses.length > 0 && result.winner !== "attacker") return { decisiveTick: unitLosses[unitLosses.length - 1].tick, decisiveLabel: "final unit lost" };
  const structureKills = result.events.filter((event) => event.type === "defense_destroyed");
  if (structureKills.length > 0) return { decisiveTick: structureKills[structureKills.length - 1].tick, decisiveLabel: "final structure destroyed" };
  if (unitLosses.length > 0) return { decisiveTick: unitLosses[unitLosses.length - 1].tick, decisiveLabel: "final unit lost" };
  return { decisiveTick: 0, decisiveLabel: "battle start" };
}

export function analyzeBattleReport(
  result: OrbitscarBattleResult,
  kind: ReportKind,
  target: OrbitscarEncounterDefinition,
  content: OrbitscarContent,
): BattleReportAnalysis {
  const facts: string[] = [];
  const structureIds = new Set(target.structures.map((structure) => structure.id));
  const defenseIds = new Set(target.structures.filter((structure) => content.buildings[structure.buildingId].defenseId !== undefined).map((structure) => structure.id));
  const attackerDamageByStructure = new Map<string, Map<string, number>>();
  const defenseDamage = new Map<string, number>();
  const defenseKills = new Map<string, number>();
  const structureDamageByUnit = new Map<string, number>();
  const deployedEvents = result.events.filter((event) => event.type === "deployed" && event.entityId);

  for (const event of result.events) {
    if ((event.type === "unit_damaged" || event.type === "unit_destroyed") && event.targetId && defenseIds.has(event.targetId)) {
      defenseDamage.set(event.targetId, (defenseDamage.get(event.targetId) ?? 0) + (event.value ?? 0));
    }
    if (event.type === "unit_attacked" && event.entityId && event.targetId && structureIds.has(event.targetId)) {
      const unitId = event.entityId.replace(/#\d+$/, "");
      structureDamageByUnit.set(unitId, (structureDamageByUnit.get(unitId) ?? 0) + (event.value ?? 0));
      const byUnit = attackerDamageByStructure.get(event.targetId) ?? new Map<string, number>();
      byUnit.set(unitId, (byUnit.get(unitId) ?? 0) + (event.value ?? 0));
      attackerDamageByStructure.set(event.targetId, byUnit);
    }
    if (event.type === "unit_destroyed" && event.targetId && structureIds.has(event.targetId)) {
      defenseKills.set(event.targetId, (defenseKills.get(event.targetId) ?? 0) + 1);
    }
  }

  if (kind === "attack") {
    const topDefense = topByAmount(defenseDamage);
    if (topDefense) {
      const kills = defenseKills.get(topDefense[0]) ?? 0;
      facts.push(`${entityName(topDefense[0], target, content)} dealt ${topDefense[1]} recorded damage and destroyed ${kills} unit${kills === 1 ? "" : "s"}.`);
    } else facts.push("No defense fire was recorded.");

    const topUnit = topByAmount(structureDamageByUnit);
    if (topUnit) facts.push(`${friendlyName(topUnit[0])} dealt ${topUnit[1]} recorded structure damage.`);
    else facts.push("No attacker damage to structures was recorded.");

    const waves = result.deploymentUsage;
    let deployedIndex = 0;
    for (let index = 0; index < waves.length; index += 1) {
      const wave = waves[index];
      const deployedCount = wave.units.reduce((sum, entry) => sum + entry.count, 0);
      const waveEntities = deployedEvents.slice(deployedIndex, deployedIndex + deployedCount);
      deployedIndex += deployedCount;
      let damage = 0;
      for (const deployed of waveEntities) {
        if (!deployed.entityId) continue;
        damage += result.events.filter((event) => event.type === "unit_attacked" && event.entityId === deployed.entityId && event.targetId && structureIds.has(event.targetId)).reduce((sum, event) => sum + (event.value ?? 0), 0);
      }
      const waveLabel = index === 0 ? "Opening wave" : `Reinforcement ${index}`;
      facts.push(`${waveLabel} dealt ${damage} recorded damage and used ${wave.capacityUsed} capacity.`);
    }

    const ability = result.events.find((event) => event.type === "ability");
    if (ability) facts.push(`${friendlyName(ability.entityId ?? result.commanderUse.abilityId)} was activated at tick ${ability.tick}${ability.targetId ? `, focused on ${entityName(ability.targetId, target, content)}` : ""}.`);
    else facts.push("No commander ability activation was recorded.");

    const firstContact = result.events.find((event) => event.type === "defense_fired");
    if (firstContact?.entityId) facts.push(`${entityName(firstContact.entityId, target, content)} opened fire at tick ${firstContact.tick}.`);
    let acquisition: typeof result.events[number] | undefined;
    let firstShot: typeof result.events[number] | undefined;
    for (const event of result.events) {
      if (event.type === "defense_aimed" && event.entityId && event.targetId) { acquisition = event; continue; }
      if (!acquisition || event.entityId !== acquisition.entityId || event.targetId !== acquisition.targetId) continue;
      if (event.type === "defense_lock_lost") acquisition = undefined;
      if (event.type === "defense_fired") { firstShot = event; break; }
    }
    if (acquisition?.entityId && acquisition.targetId && firstShot) {
      // The resolver fires on the acquisition tick whenever the weapon cadence is ready
      // (always true for a weapon's first-ever lock), so a first lock has no reaction
      // window. A longer aim-to-shot gap only occurs on a re-lock while cadence is pending.
      const gap = firstShot.tick - acquisition.tick;
      if (gap <= 0) {
        facts.push(`${entityName(acquisition.entityId, target, content)} acquired ${friendlyName(acquisition.targetId)} at tick ${acquisition.tick} and fired the same tick — that first hit allows no reaction before it lands; later shots are spaced by weapon cadence.`);
      } else {
        const reinforcement = result.events.find((event) => event.type === "deployed" && event.tick > acquisition.tick && event.tick <= firstShot.tick);
        facts.push(`${entityName(acquisition.entityId, target, content)} acquired ${friendlyName(acquisition.targetId)} at tick ${acquisition.tick} and first hit at tick ${firstShot.tick} (${gap} ticks later, while its cadence was pending)${reinforcement ? `; a reinforcement arrived during that interval at tick ${reinforcement.tick}` : ""}.`);
      }
    }
    if (result.retreated) facts.push("The force retreated; surviving units remain available for another sortie.");
    else {
      const casualties = Object.values(result.attackerCasualties).reduce((sum, count) => sum + count, 0);
      const deployed = result.deploymentUsage.reduce((sum, usage) => sum + usage.units.reduce((unitTotal, entry) => unitTotal + entry.count, 0), 0);
      const returned = Math.max(0, deployed - casualties);
      const reserves = Math.max(0, Object.values(result.survivingUnits).reduce((sum, count) => sum + count, 0) - returned);
      facts.push(`${casualties} attacker casualties were recorded; ${returned} deployed units returned and ${reserves} remained in reserve.`);
    }

    const suggestions: string[] = [];
    const openingCapacity = result.deploymentUsage[0]?.capacityUsed ?? 0;
    if (!ability && !result.retreated) suggestions.push("Your commander charge went unused. Its window lasts 180 ticks, so activating it as first contact begins covers many follow-up shots — but the first hit on acquisition is instant and cannot be dodged, so approach and composition matter more than reflex timing.");
    if (topDefense) {
      const structure = target.structures.find((entry) => entry.id === topDefense[0]);
      const defenseId = structure ? content.buildings[structure.buildingId].defenseId : undefined;
      if (defenseId === "scatter_coil") suggestions.push("The Scatter Coil's splash damages nearby units. Try an approach where your squad meets one weapon at a time, and commit reinforcements on a different lane instead of clustering.");
      else if (defenseId === "arc_projector") suggestions.push("The Arc Projector engages from 260 range and fires the tick it locks. A closer spawn (inside its ring), a screen in front of your Marksmen, or a commander charge activated at first contact to cover follow-up shots all cut the exposure shown in the facts above.");
      else if (defenseId === "snare_lattice") suggestions.push("The Snare Lattice targets air units. A ground-only force avoids its fire entirely on this relay.");
      else suggestions.push(`Most damage came from ${entityName(topDefense[0], target, content)}. Scout its range ring on the deployment screen and pick the approach that enters the fewest rings.`);
    }
    if (!result.retreated && result.winner !== "attacker" && openingCapacity > 0 && openingCapacity < 10) suggestions.push(`Your opening wave used ${openingCapacity}/10 capacity. Bringing a fuller force is the simplest change to test next — compare casualties and salvage, not just the win.`);
    if (result.retreated) suggestions.push("Withdrawal keeps every survivor and forfeits salvage. Re-entering with the scouted least-exposed approach is the natural next test.");
    if (result.winner === "attacker" && Object.keys(result.loot).length === 0) suggestions.push("The core fell but no salvage was paid: salvage comes only from destroyed resource structures. Destroying the extractor pays the pool shown on the target screen.");
    return { recordedFacts: facts, suggestions, ...decisiveExchange(result, target, content) };
  }

  const topDefense = topByAmount(defenseDamage);
  const kills = topDefense ? defenseKills.get(topDefense[0]) ?? 0 : 0;
  if (topDefense) facts.push(`${entityName(topDefense[0], target, content)} dealt ${topDefense[1]} recorded damage and destroyed ${kills} raider${kills === 1 ? "" : "s"}.`);
  else facts.push("No colony defense fire was recorded.");

  const mostDamagedStructure = topByAmount(new Map(Object.entries(result.damageByEntity).filter(([id]) => structureIds.has(id))));
  const topAttacker = mostDamagedStructure ? topByAmount(attackerDamageByStructure.get(mostDamagedStructure[0])) : undefined;
  if (mostDamagedStructure) facts.push(`${entityName(mostDamagedStructure[0], target, content)} took ${mostDamagedStructure[1]} recorded damage${topAttacker ? ` from ${friendlyName(topAttacker[0])}` : ""}.`);
  else facts.push("No colony structure took recorded damage.");
  facts.push(`${Object.values(result.attackerCasualties).reduce((sum, count) => sum + count, 0)} raider casualties were recorded.`);
  const suggestions: string[] = [];
  if (mostDamagedStructure) suggestions.push(`Repair ${entityName(mostDamagedStructure[0], target, content)} before the next raid — the damage above is already applied to your colony buildings.`);
  if (topDefense) suggestions.push(`${entityName(topDefense[0], target, content)} carried the defense. Another defense module covering a different approach lane is the natural upgrade to test.`);
  return { recordedFacts: facts, suggestions, ...decisiveExchange(result, target, content) };
}
