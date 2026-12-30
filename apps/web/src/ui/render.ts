import type { OrbitscarContent, OrbitscarEncounterDefinition, OrbitscarResourceBundle } from "@orbitscar/content";
import { calculateOrbitscarReward, colonyRaidIntensity, commandTierOf, getSectorNodeState, MAX_STRUCTURE_LEVEL, SECTOR_NODES, type ColonyState, type OrbitscarBattleEvent } from "@orbitscar/simulation";
import { approachExposures, hasPendingSettlement, MAX_DEPLOYMENT_CHARGES, recommendedZone, type GameSession } from "../state/game-session.js";
import { analyzeBattleReport } from "./report-analysis.js";
import type { AuthoritySector, AuthoritySnapshot } from "../authority/api-client.js";

export type RenderContext = { root: HTMLElement; content: OrbitscarContent; colony: ColonyState; selectedTarget: OrbitscarEncounterDefinition; selectedBuildingId?: string; buildMode?: string; notice: string; session: GameSession; selectedCommanderTargetId?: string; authority?: { profileId?: string; version?: number; panelOpen: boolean; busy: boolean; sector?: AuthoritySector; rivalSnapshot?: AuthoritySnapshot } };

function escapeHtml(value: string): string { return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;"); }
function displayName(id: string): string { return escapeHtml(id.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase())); }
function bundleText(bundle: OrbitscarResourceBundle): string { return Object.entries(bundle).map(([id, value]) => `${displayName(id)} ${value}`).join(" · "); }
function button(label: string, action: string, className = "", disabled = false): string { return `<button type="button" class="${escapeHtml(className)}" data-action="${escapeHtml(action)}"${disabled ? " disabled" : ""}>${escapeHtml(label)}</button>`; }
function capacityOf(entries: Record<string, number>, content: OrbitscarContent): number { return Object.entries(entries).reduce((total, [unitId, count]) => total + count * (content.units[unitId]?.capacity ?? 0), 0); }
function stagedCount(session: GameSession, unitId: string): number { return session.plan.waves.reduce((total, wave) => total + (wave.units.find((entry) => entry.unitId === unitId)?.count ?? 0), 0); }
function resourceStrip(colony: ColonyState): string {
  const resources = `<div class="resource-strip colony-resources">${Object.entries(colony.resources).map(([id, value]) => `<div class="resource"><strong>${Math.floor(value)}</strong><span>${displayName(id)}</span></div>`).join("")}</div>`;
  return colony.buildings.some((building) => building.buildingId === "matter_extractor" && building.health > 0)
    ? resources
    : `${resources}<p class="notice">Emergency salvage is active: 6 alloy, 2 volatile, and 1 signal per minute until an extractor is restored.</p>`;
}
function buildingRole(content: OrbitscarContent, buildingId: string): string { const building = content.buildings[buildingId]; if (building.targetTags.includes("core")) return "command core"; if (building.defenseId) return `defense · ${displayName(building.defenseId)}`; if (building.targetTags.includes("resource")) return "resource target"; return building.targetTags.join(" · "); }

const BUILDING_PLAIN: Record<string, string> = {
  command_relay: "Your command core. Its level sets your Command Tier; capturing an enemy relay secures its lane.",
  matter_extractor: "Produces alloy, volatile and signal over time while intact. Damaged extractors can be repaired.",
  drop_cradle: "Utility bay: a deployment and reinforcement anchor on a battlefield.",
  arc_projector: "Long-range defense (260). Hits single targets hard; measured in the resolver from its northwest firing mount.",
  scatter_coil: "Close-range splash defense (190). Punishes clustered ground squads.",
  snare_lattice: "Air defense (220). Ground squads largely ignore it; drones must respect it.",
};
function buildingPlain(buildingId: string): string { return BUILDING_PLAIN[buildingId] ?? "Colony module."; }

const UNIT_PLAIN: Record<string, string> = {
  line_rigger: "Cheap short-range screen. Soaks fire in front of the force; Scatter Coil splash exploits clusters of riggers.",
  pulse_marksman: "Fragile ranged shooter (150). Stays behind screens and outshoots short-range units, but Arc Projector fire hurts it badly.",
  salvage_hauler: "Attacks resource structures first to strip salvage. Needs an escort — alone it will not break a relay core.",
};
function unitPlain(content: OrbitscarContent, unitId: string): string {
  const curated = UNIT_PLAIN[unitId];
  if (curated) return curated;
  const unit = content.units[unitId];
  if (!unit) return "";
  const trait = unit.range >= 100 ? `Ranged (${unit.range})` : unit.health >= 60 ? `Tough (${unit.health} hull)` : `Short-range (${unit.range})`;
  return `${trait} ${displayName(unit.role)} · capacity ${unit.capacity} · hull ${unit.health}. Targets ${unit.targetPriority.map((priority) => ("tag" in priority ? priority.tag : priority.selector)).slice(0, 2).join(", ")}.`;
}
function commanderPortrait(commanderId: string): string { return commanderId === "ion_kade" ? "/art/orbitscar/commander-ion-kade.svg" : "/art/orbitscar/commander-mara-voss.svg"; }
function commanderName(id: string): string { return id === "ion_kade" ? "Ion Kade" : "Mara Voss"; }

function renderLaunchSequence(context: RenderContext): string {
  const { colony, content } = context;
  const reserveCapacity = Object.entries(colony.reserves).reduce((sum, [unitId, count]) => sum + count * (content.units[unitId]?.capacity ?? 0), 0);
  const trained = Object.values(colony.reserves).reduce((sum, count) => sum + count, 0);
  type Step = { id: string; title: string; note: string; actions?: Array<{ label: string; action: string }> };
  const steps: Step[] = [
    { id: "first-defense", title: "Install a defense", note: "Tap Place Arc Projector, then tap a deck cell whose range ring covers the approach to your relay.", actions: [{ label: "Place Arc Projector", action: "build:arc_projector" }] },
    { id: "starter-force", title: "Train a starter force", note: `Your reserves can field ${reserveCapacity}/10 capacity. Matched trials at Cinder Yard (8 fixed seeds): 3 Riggers from WEST lost 8/8, from NORTH won 2/8, while 3 Pulse Marksmen from WEST won 8/8 — approach and mix matter more than raw count. For a first breach, field a screen plus ranged units covering most of the 10-capacity budget, then scout before you commit.`, actions: [{ label: "Train Line Rigger", action: "train:line_rigger" }, { label: "Train Pulse Marksman", action: "train:pulse_marksman" }] },
    { id: "first-scout", title: "Scout a relay", note: "Spend 5 signal to reveal a target's exact layout, weapon ranges and exposed resources. Read the first-shot warning on the scout card: weapons fire the same tick they lock a target in range, so there is no wind-up to dodge — plan approach and mix before deploying.", actions: [{ label: "Choose a target", action: "targets" }] },
    { id: "first-sortie", title: "Complete your first sortie", note: "The deployment screen flags the least-exposed approach (a straight-line estimate). Deploy, then activate your commander charge as first contact begins: its 180-tick window covers follow-up shots, while the first hit on acquisition is instant. Settle the report to keep survivors and salvage.", actions: [{ label: "Plan a sortie", action: "targets" }] },
    { id: "command-tier-2", title: "Upgrade Command Tier", note: "Upgrade the Command Relay to open the next force, defenses, target, and doctrine choice.", actions: [{ label: "Upgrade Command Relay", action: "upgrade:command-relay-1" }] },
    { id: "first-doctrine", title: "Choose a doctrine", note: "Commit to one permanent Power, Logistics, Breach, or Defense specialization." },
  ];
  const nextIndex = steps.findIndex((step) => !colony.completedObjectives.includes(step.id));
  const next = steps[nextIndex];
  const reserveProgress = next?.id === "starter-force" ? ` · ${trained} trained · ${reserveCapacity}/10 capacity mustered` : "";
  return `<section class="card"><h2>First sortie sequence</h2>${next ? `<p class="meta">Objective ${nextIndex + 1} of ${steps.length}${reserveProgress}</p><p><strong>${escapeHtml(next.title)}</strong> · ${escapeHtml(next.note)}</p><div class="actions">${(next.actions ?? []).map((entry) => button(entry.label, entry.action, "primary")).join("")}</div>` : `<p>Your first sequence is complete. Use your reports and unlocked sector targets to plan the next breach.</p>`}</section>`;
}

function renderLastSortie(context: RenderContext): string {
  const { colony } = context;
  const report = colony.reports.find((entry) => entry.kind === "attack");
  if (!report) return "";
  const result = report.result;
  // Legacy migrated reports may carry partial result records; render what exists.
  const casualties = Object.values(result.attackerCasualties ?? {}).reduce((sum, count) => sum + count, 0);
  const deployed = (result.deploymentUsage ?? []).reduce((sum, usage) => sum + usage.units.reduce((inner, unit) => inner + unit.count, 0), 0);
  const survivors = Math.max(0, deployed - casualties);
  const opening = report.input?.commands.find((command) => command.type === "DEPLOY");
  const planText = opening?.type === "DEPLOY" ? `${opening.payload.zone.toUpperCase()} · ${opening.payload.units.map((entry) => `${displayName(entry.unitId)} ×${entry.count}`).join(", ")}` : "no recorded opening wave";
  const outcome = result.retreated ? "Force withdrawn" : result.winner === "attacker" ? "Relay secured" : result.victoryTier === "partial" ? "Partial breach" : "Defense held";
  const commanderUsed = (result.commanderUse?.count ?? 0) > 0;
  return `<section class="card last-sortie"><h2>Last sortie</h2><div class="row"><strong>${escapeHtml(outcome)}</strong><span class="pill">${escapeHtml(result.victoryTier)}</span></div><p class="meta">Plan: ${escapeHtml(planText)} · commander ${commanderUsed ? "used" : "not used"} · ${casualties} lost · ${survivors} returned to reserves · salvage ${Object.keys(result.loot).length ? escapeHtml(bundleText(result.loot)) : "none"}</p><p class="meta">Settled once from the recorded report. Change the approach, force or commander timing, then launch again — the same relay is still scouted.</p><div class="actions">${button("Plan a changed sortie", "targets", "primary")} ${button("Watch replay", `replay-report:${report.attemptId}`)}</div></section>`;
}

function renderRecovery(context: RenderContext): string {
  const { colony, content } = context;
  const totalReserves = Object.values(colony.reserves).reduce((sum, count) => sum + count, 0);
  if (totalReserves > 0 || colony.reports.length === 0) return "";
  const affordable = Object.values(content.units).filter((unit) => (unit.requiredTier ?? 1) <= commandTierOf(colony) && Object.entries(unit.cost).every(([id, amount]) => (colony.resources[id] ?? 0) >= amount));
  const buttons = affordable.slice(0, 3).map((unit) => button(`Train ${displayName(unit.id)} · ${bundleText(unit.cost)}`, `train:${unit.id}`, "primary")).join("");
  return `<section class="card recovery-card"><h2>Rebuild your force</h2><p>No units are in reserve after the last report. Survivors return automatically; lost units must be retrained. Cheapest replacements:</p><div class="actions">${buttons || `<span class="meta">Not enough resources to retrain yet — collect stored production in Colony operations.</span>`}</div><p class="meta">You do not need to reset your save. Retraining is instant when you can afford it.</p></section>`;
}

function renderColony(context: RenderContext): string {
  const { content, colony, notice, buildMode, selectedBuildingId } = context;
  const selected = selectedBuildingId === undefined ? undefined : colony.buildings.find((building) => building.id === selectedBuildingId);
  const commandTier = commandTierOf(colony);
  const raidIntensity = colonyRaidIntensity(colony);
  const untilIncrease = raidIntensity === 3 ? undefined : 3 - colony.defensiveEngagements % 3;
  const raidStatus = untilIncrease === undefined ? "Hostile forces have reached their maximum 10-capacity wave." : `${untilIncrease} defensive engagement${untilIncrease === 1 ? "" : "s"} until the next increase.`;
  const operationsOpen = colony.completedObjectives.includes("first-sortie") || context.root.querySelector?.<HTMLDetailsElement>("details.colony-operations")?.open === true;
  const placing = buildMode ? content.buildings[buildMode] : undefined;
  const placementBar = placing ? `<section class="placement-bar" aria-label="Placement"><div><strong>Placing ${displayName(buildMode!)}</strong><span class="meta">${escapeHtml(bundleText(placing.cost))}${placing.defenseId ? ` · ${content.defenses[placing.defenseId].range} range from its NW mount` : ""}</span><span class="meta">Move to aim · tap deck or Place once · Esc cancels.</span></div><div class="actions-row">${button("Cancel", "cancel-placement")}${button("Place", "confirm-placement", "primary")}</div></section>` : "";
  return `<h1>Home colony</h1><p class="eyebrow">Landing plinth // persistent local authority</p>${resourceStrip(colony)}${placementBar}<div class="row"><span class="muted">Command Tier</span><strong>${commandTier} / 3 · upgrade relay to unlock more</strong></div><div class="row"><span class="muted">Reserves</span><strong>${Object.values(colony.reserves).reduce((total, count) => total + count, 0)} units</strong></div>${renderLaunchSequence(context)}${renderLastSortie(context)}${renderRecovery(context)}<details class="colony-operations"${operationsOpen ? " open" : ""}><summary>Colony operations · production, defense, research, construction, training, and reports</summary><section class="card"><h2>Colony defense</h2><p>Raid intensity ${raidIntensity}/3 · ${escapeHtml(raidStatus)}</p><p class="meta">Hostile waves grow every three recorded defensive engagements. Repair damaged modules before the next pressure band.</p></section><h2>Doctrine research</h2>${commandTier < 2 ? `<div class="card">Doctrine research unlocks at Command Tier 2. Upgrade your Command Relay after building your first force.</div>` : `<p class="meta">Commit once to a permanent colony specialization. Benefits apply to the same battle rules used for attacks and raids.</p><div class="card-grid">${Object.values(content.doctrines).filter((doctrine) => doctrine.theme !== "none").map((doctrine) => { const chosen = colony.doctrineId === doctrine.id; const committed = colony.doctrineId !== "none"; return `<div class="card ${chosen ? "selected" : ""}"><h3>${displayName(doctrine.id)}</h3><p>${escapeHtml(doctrine.description)}</p><div class="meta">${bundleText(doctrine.cost)}</div>${button(chosen ? "Researched" : "Research doctrine", `research:${doctrine.id}`, chosen ? "selected" : "", committed)}</div>`; }).join("")}</div>`}<h2>Command seat</h2><div class="card-grid">${Object.entries(content.commanders).map(([id, commander]) => { const ability = content.abilities[commander.abilityId]; const selected = colony.commanderId === id; const description = ability.kind === "reroute" ? "Emergency Reroute · focus a structure, move faster, and reduce incoming fire for a short window." : "Weapon Overcharge · focus a structure and increase your force's damage for a short window."; return `<div class="card ${selected ? "selected" : ""}"><div class="row"><img class="portrait" src="${commanderPortrait(id)}" alt="" width="44" height="44"><h3>${commanderName(id)}</h3></div><div class="meta">${escapeHtml(description)} · ${commander.charges} charge per sortie</div>${button(selected ? "Assigned" : "Assign commander", `commander:${id}`, selected ? "selected" : "", selected)}</div>`; }).join("")}</div><div class="actions">${button("Collect stored production", "collect")} ${button("Save colony", "save", "primary")} ${button("Choose target", "targets", "primary")} ${button("Simulate incoming raid", "simulate-raid", "warn")}</div><div class="notice" role="status" aria-live="polite">${escapeHtml(notice)}</div><h2>Construction</h2><p>Select a module, then tap an open plinth cell to place it. Select an installed module to inspect and upgrade it.</p><div class="card-grid">${Object.values(content.buildings).filter((building) => building.requiredTier <= commandTier && !(building.id === "command_relay" && colony.buildings.some((installed) => installed.buildingId === "command_relay")) && !(building.id === "matter_extractor" && colony.buildings.filter((installed) => installed.buildingId === "matter_extractor").length >= commandTier)).map((building) => `<div class="card ${buildMode === building.id ? "selected" : ""}"><h3>${displayName(building.id)}</h3><div class="meta">${building.footprint.join("×")} grid · ${building.maxHealth} integrity · ${buildingRole(content, building.id)}</div><p class="meta">${escapeHtml(buildingPlain(building.id))}</p><p>${bundleText(building.cost)}</p>${button(buildMode === building.id ? "Placement armed" : "Place module", `build:${building.id}`, buildMode === building.id ? "selected" : "")}</div>`).join("")}</div><h2>Recent battle reports</h2><div class="stack">${colony.reports.slice(0, 8).map((report) => `<div class="row"><span>${report.kind === "defense" ? "Defense" : "Attack"} · ${escapeHtml(report.createdAt.slice(0, 16).replace("T", " "))} · ${escapeHtml(report.result.victoryTier)}</span>${button("Watch replay", `replay-report:${report.attemptId}`)}</div>`).join("") || `<div class="empty">Reports will appear after your first raid or attack.</div>`}</div><h2>Installed modules</h2><div class="stack">${colony.buildings.map((building) => { const definition = content.buildings[building.buildingId]; const maxHealth = definition.maxHealth * (1 + (building.level - 1) * .25); return `<div class="card ${selectedBuildingId === building.id ? "selected" : ""}"><div class="row"><button type="button" class="building-select" data-action="select-building:${escapeHtml(building.id)}" aria-pressed="${selectedBuildingId === building.id}"><h3>${displayName(building.buildingId)}</h3><span class="meta">${escapeHtml(building.id)} · level ${building.level} · ${Math.round(building.health)} integrity</span></button>${button("Repair", `repair:${building.id}`, "", building.health >= maxHealth)} ${button("Upgrade", `upgrade:${building.id}`, "", building.level >= MAX_STRUCTURE_LEVEL || (building.buildingId === "command_relay" && (building.level < commandTier || commandTier >= 3)))}</div><div class="meter"><i style="width:${Math.min(100, building.health / maxHealth * 100)}%"></i></div></div>`; }).join("")}</div>${selected ? `<div class="notice">Selected ${displayName(selected.buildingId)}. ${escapeHtml(buildingPlain(selected.buildingId))}${content.buildings[selected.buildingId].defenseId ? " Its range ring is drawn from its northwest firing mount, where the resolver measures acquisition." : ""} Upgrade cost scales with level.</div>` : ""}<h2>Training bay</h2><div class="card-grid">${Object.values(content.units).filter((unit) => unit.requiredTier <= commandTier).map((unit) => `<div class="card"><h3>${displayName(unit.id)}</h3><div class="meta">${displayName(unit.role)} · capacity ${unit.capacity} · range ${unit.range} · hull ${unit.health} · ${colony.reserves[unit.id] ?? 0} owned</div><p class="meta">${escapeHtml(unitPlain(content, unit.id))}</p><p>Train cost: ${bundleText(unit.cost)}</p>${button("Train 1", `train:${unit.id}`)}</div>`).join("")}</div><p class="footer-help">Drag to pan · wheel or two-finger pinch to zoom · save persists a local snapshot.</p></details>`;
}

function renderAuthorityPanel(context: RenderContext): string {
  const authority = context.authority;
  if (!authority?.panelOpen) return "";
  const active = authority.profileId ? `<p class="meta">Connected profile <strong>${escapeHtml(authority.profileId)}</strong> · server version ${authority.version ?? "…"}.</p>${button("Return to solo save", "authority-local", "warn", authority.busy)}` : `<p class="meta">Your server profile becomes the only source for colony resources, upgrades, training, scouting, and battle settlement. Solo saves stay local.</p>`;
  return `<section class="card authority-panel" aria-labelledby="authority-title"><h2 id="authority-title">Local authority profile</h2><p>For same-machine closed-alpha play. Start <code>pnpm --filter @orbitscar/server dev</code> in another terminal first.</p><label for="authority-profile-id">Profile ID</label><input id="authority-profile-id" name="authority-profile-id" maxlength="32" pattern="[a-z0-9][a-z0-9-]{1,31}" value="${escapeHtml(authority.profileId ?? "")}" autocomplete="off" ${authority.busy ? "disabled" : ""}><div class="actions">${button("Load profile", "authority-load", "primary", authority.busy)} ${button("Create profile", "authority-create", "", authority.busy)}</div>${active}<div class="notice" role="status" aria-live="polite">${escapeHtml(context.notice)}</div></section>`;
}

function authorityNodeProfile(nodes: Array<{ id: string; rivalProfileId?: string }>, nodeId: string): string | undefined { return nodes.find((node) => node.id === nodeId)?.rivalProfileId; }

function renderTargets(context: RenderContext): string {
  const { content, selectedTarget, colony } = context;
  const commandTier = commandTierOf(colony);
  const targets = Object.values(content.encounters);
  const sectorPoints: Record<string, [number, number]> = { "home-relay": [55, 180], "cinder-yard": [190, 100], "glass-spine": [190, 260], "quiet-orbit": [340, 55], "drift-lode": [340, 245], "glasswake-gate": [480, 135], "ember-switch": [490, 285], "salt-spool": [630, 65], "shard-cairn": [660, 225], "morrow-gate": [810, 85], "vesper-vault": [835, 245], "hollow-meridian": [990, 165], "rival-drift": [410, 350], "rival-ember": [725, 350], "rival-meridian": [970, 350] };
  const sectorSvg = `<div class="sector-map-scroll"><svg class="sector-map" viewBox="0 0 1050 410" role="img" aria-label="Relay sector map showing connected frontier, secured, and rival nodes"><g class="sector-lanes">${SECTOR_NODES.flatMap((node) => node.neighbors.filter((neighbor) => node.id < neighbor).map((neighbor) => { const from = sectorPoints[node.id]; const to = sectorPoints[neighbor]; return from && to ? `<line x1="${from[0]}" y1="${from[1]}" x2="${to[0]}" y2="${to[1]}" />` : ""; })).join("")}</g>${SECTOR_NODES.map((node) => { const point = sectorPoints[node.id]; if (!point) return ""; const status = getSectorNodeState(colony, node.id, content); const shortName = node.kind === "home" ? "HOME" : node.name.toUpperCase().replace("RIVAL: ", "RIVAL "); return `<g class="sector-node ${escapeHtml(status)}" transform="translate(${point[0]} ${point[1]})"><title>${escapeHtml(node.name)} · ${escapeHtml(status)}</title><circle r="19" /><text y="34">${escapeHtml(shortName)}</text></g>`; }).join("")}</svg></div>`;
  const cards = targets.map((target) => {
    const scouted = colony.scoutedTargets.includes(target.id);
    const sectorStatus = getSectorNodeState(colony, target.id, content);
    const accessible = sectorStatus === "frontier" || sectorStatus === "secured";
    const defenses = target.structures.filter((structure) => content.buildings[structure.buildingId].defenseId);
    const resources = target.structures.filter((structure) => content.buildings[structure.buildingId].targetTags.includes("resource"));
    const defenseIds = new Set(defenses.map((structure) => content.buildings[structure.buildingId].defenseId).filter((id): id is string => id !== undefined));
    const knownWeaknesses = Object.values(content.units).filter((unit) => (unit.requiredTier ?? 1) <= commandTierOf(colony)).flatMap((unit) => {
      const matching = unit.counters.filter((defenseId) => defenseIds.has(defenseId));
      return matching.length ? [`${displayName(unit.id)} → ${matching.map(displayName).join(", ")}`] : [];
    });
    const intel = scouted ? `<div class="scout-map" aria-label="${escapeHtml(target.name)} layout">${target.structures.map((structure) => `<span class="scout-node ${content.buildings[structure.buildingId].defenseId ? "defense" : "target"}" style="left:${Math.min(94, structure.position.x / 12)}%;top:${Math.min(90, structure.position.y / 8)}%" title="${escapeHtml(structure.id)} — ${escapeHtml(buildingRole(content, structure.buildingId))}">${escapeHtml(structure.id)}</span>`).join("")}</div><p class="meta">Fire lanes: ${defenses.map((structure) => `${escapeHtml(structure.id)} (${content.defenses[content.buildings[structure.buildingId].defenseId!].range} range)`).join(" · ") || "none"}. First-shot warning: a weapon fires the same tick it acquires a target in range — crossing a ring means taking an immediate hit, with follow-up shots every 18–24 ticks. There is no wind-up to dodge; choose approach and mix now, and save the commander window (180 ticks) for follow-up shots after contact.</p><p class="meta">Exposed resources: ${resources.map((structure) => escapeHtml(structure.id)).join(", ") || "none"}</p><p class="meta">Known unit vulnerabilities: ${knownWeaknesses.join(" · ") || "none among currently unlocked units"}</p><p class="reward">${sectorStatus === "secured" ? "Relay salvage claimed · repeat attacks yield no salvage." : `Salvage pool from this relay's resource structures: ${bundleText(target.rewardPreview)} (destroying the core alone pays no salvage)`}</p>` : `<div class="scout-map unknown" role="img" aria-label="Unscouted target layout">Signal shadow · exact layout unknown</div><p class="meta">Scout cost: 5 signal. The broad target description is unverified.</p>`;
    return `<div class="card ${target.id === selectedTarget.id ? "selected" : ""}"><div class="row"><h3>${escapeHtml(target.name)}</h3><span class="pill">${escapeHtml(sectorStatus)} · ${escapeHtml(target.difficulty)} · Command Tier ${target.requiredTier}</span></div><div class="meta">${escapeHtml(target.codename)} · ${scouted ? `${target.structures.length} structures identified` : "structure count unknown"}</div><p>${escapeHtml(target.description)}</p>${intel}${button(scouted ? "Intel available" : "Scout target · 5 SIG", `scout:${target.id}`, scouted ? "selected" : "", !accessible || scouted)}</div>`;
  }).join("");
  const rivalNodes = context.authority?.sector?.nodes.filter((node) => node.kind === "rival") ?? [];
  const rivalCards = rivalNodes.map((node) => `<div class="card ${context.authority?.rivalSnapshot?.profileId === node.rivalProfileId ? "selected" : ""}"><div class="row"><h3>${escapeHtml(node.name)}</h3><span class="pill">${escapeHtml(node.status)}</span></div><p>Local defender profile: <strong>${escapeHtml(node.rivalProfileId ?? "unassigned")}</strong> · its installed modules and damage define the attack snapshot.</p>${button("Inspect rival snapshot", `rival:${node.id}`, "", node.status !== "rival-frontier" || !context.authority?.profileId || context.authority.busy)}</div>`).join("");
  const selectedStatus = getSectorNodeState(colony, selectedTarget.id, content);
  const isRival = context.authority?.rivalSnapshot !== undefined && context.authority.rivalSnapshot.profileId === authorityNodeProfile(rivalNodes, selectedTarget.id);
  const canAttack = isRival ? selectedStatus === "rival-frontier" : colony.scoutedTargets.includes(selectedTarget.id) && (selectedStatus === "frontier" || selectedStatus === "secured");
  const rivalPreview = isRival ? `<div class="card selected"><h3>${escapeHtml(selectedTarget.name)}</h3><p>Snapshot ${escapeHtml(context.authority!.rivalSnapshot!.snapshotId)} · ${selectedTarget.structures.length} installed modules · ${selectedTarget.requiredTier} tier</p><div class="scout-map" aria-label="${escapeHtml(selectedTarget.name)} layout">${selectedTarget.structures.map((structure) => `<span class="scout-node ${content.buildings[structure.buildingId].defenseId ? "defense" : "target"}" style="left:${Math.min(94, structure.position.x / 12)}%;top:${Math.min(90, structure.position.y / 8)}%" title="${escapeHtml(structure.id)} — ${escapeHtml(buildingRole(content, structure.buildingId))}">${escapeHtml(structure.id)}</span>`).join("")}</div><p class="meta">Defensive lanes: ${selectedTarget.structures.filter((structure) => content.buildings[structure.buildingId].defenseId).map((structure) => `${escapeHtml(structure.id)} (${content.defenses[content.buildings[structure.buildingId].defenseId!].range} range)`).join(" · ") || "none"}</p></div>` : "";
  const securedCount = colony.sector.securedNodeIds.length + colony.sector.securedRivalNodeIds.length;
  return `<h1>Relay sector</h1><p>Connected relay lanes open new campaign fronts. Capture the command core to secure a node and extend the supply line; secondary structures improve salvage. Territory grants no passive power.</p><div class="row"><span class="muted">Network control</span><strong>${securedCount} / ${Object.keys(content.encounters).length} PvE relays · ${colony.sector.securedRivalNodeIds.length} rival relays secured</strong></div>${sectorSvg}<p class="meta">Rival profiles use versioned local-authority snapshots. Inspect the connected outpost, choose a capacity-limited force, then submit your replay command stream for authoritative settlement.</p>${rivalPreview}<div class="card-grid">${cards}${rivalCards}</div><div class="actions">${button("Compose attacking force", "army", "primary", !canAttack)} ${button("Back to colony", "colony")}</div>`;
}

function renderArmy(context: RenderContext): string {
  const { content, selectedTarget, session, notice } = context;
  const capacity = capacityOf(session.plan.selectedArmy, content);
  const scouted = context.colony.scoutedTargets.includes(selectedTarget.id) || context.authority?.rivalSnapshot !== undefined;
  const scoutedWeapons = scouted ? selectedTarget.structures.flatMap((structure) => { const defenseId = content.buildings[structure.buildingId].defenseId; return defenseId === undefined ? [] : [{ id: structure.id, defenseId, range: content.defenses[defenseId].range * (1 + ((structure.level ?? 1) - 1) * .05) }]; }) : [];
  const knownDefenses = new Set(scoutedWeapons.map((weapon) => weapon.defenseId));
  const weaponSummary = scoutedWeapons.length ? `<p class="meta">Scouted weapons: ${scoutedWeapons.map((weapon) => `${escapeHtml(weapon.id)} (${displayName(weapon.defenseId)}, ${Math.round(weapon.range)} range)`).join(" · ")}</p>` : scouted ? `<p class="meta">Scouted: no weapon structures on this relay.</p>` : "";
  const selectedRiggers = session.plan.selectedArmy["line_rigger"] ?? 0;
  const selectedMarksmen = session.plan.selectedArmy["pulse_marksman"] ?? 0;
  const hasScatter = scoutedWeapons.some((weapon) => weapon.defenseId === "scatter_coil");
  const hasArc = scoutedWeapons.some((weapon) => weapon.defenseId === "arc_projector");
  const scoutedAdviceLines: string[] = [];
  if (hasArc && selectedMarksmen === 0 && capacity > 0) scoutedAdviceLines.push("Arc Projector (260) outranges Line Riggers (34) — riggers cross its ring taking fire before they can reply. Add Pulse Marksmen (150) behind a screen, or choose an approach that spawns inside its ring (see deployment exposure).");
  if (hasScatter && selectedRiggers > 0) scoutedAdviceLines.push("Scatter Coil splash (90) punishes clustered Riggers, which take bonus damage from it. Keep a screen, but let Marksmen do the ranged work instead of feeding riggers into splash.");
  if (hasArc && selectedMarksmen > 0 && selectedRiggers === 0) scoutedAdviceLines.push("Marksmen are fragile and Arc fire hurts them badly — keep a Line Rigger screen in front of them.");
  if (capacity > 0 && capacity <= 4) scoutedAdviceLines.push("Small force: there is no margin for a bad lane. Pick the approach from the deployment exposure screen and keep your commander charge for the first-contact window.");
  if (selectedMarksmen === 0 && selectedRiggers === capacity && capacity >= 8 && hasArc && hasScatter) scoutedAdviceLines.push("A full budget of Riggers alone is still fragile where Arc and Scatter overlap — at Glass Spine, 10 Riggers from WEST lost 8/8 in trials while a mixed force with a commander charge won 8/8. Bodies alone are not a plan.");
  const measuredNote = selectedTarget.id === "cinder-yard"
    ? "Measured at Cinder Yard (8 fixed seeds, no commander): 3 Riggers WEST 0/8 · NORTH 2/8 · 3 Marksmen WEST 8/8 · 2 Riggers + 2 Marksmen WEST 8/8 · NORTH 0/8 · 4 Riggers NORTH 8/8. Same capacity can flip completely with approach and mix — copy a measured approach+mix, not just a unit count. Full-budget mixed forces won 8/8 at Cinder from NORTH/SOUTH in the same trials."
    : "No matched-trial claim is made for this target/roster — the ranges and counters above are geometry to plan around, not a prediction of the result.";
  const smallForceWarning = scouted && scoutedWeapons.length >= 2 && capacity > 0
    ? `<div class="report-suggestion"><strong>Scouted weapons — read before you commit (${scoutedWeapons.length} weapons, ${capacity}/10 capacity):</strong> weapons lock the nearest eligible unit in range from their northwest mount and fire that same tick; your units engage their nearest priority structure (defenses first for Riggers and Marksmen). ${scoutedAdviceLines.map(escapeHtml).join(" ")} ${escapeHtml(measuredNote)}</div>`
    : "";
  const cards = Object.values(content.units).filter((unit) => unit.requiredTier <= commandTierOf(context.colony)).map((unit) => {
    const count = session.plan.selectedArmy[unit.id] ?? 0;
    const weaknesses = unit.counters.filter((defenseId) => knownDefenses.has(defenseId));
    const weakness = weaknesses.length > 0 ? `<div class="meta unit-weakness">Vulnerable to ${weaknesses.map(displayName).join(", ")}</div>` : "";
    return `<div class="card"><div class="row"><div><h3>${displayName(unit.id)}</h3><div class="meta">${displayName(unit.role)} · ${context.colony.reserves[unit.id] ?? 0} reserve · ${unit.capacity} capacity each · range ${unit.range} · hull ${unit.health}</div><p class="meta">${escapeHtml(unitPlain(content, unit.id))}</p>${weakness}<div class="meta">Replacement cost: ${bundleText(unit.cost)}</div></div><div class="quantity">${button("−", `army:-:${unit.id}`)}<output aria-label="${displayName(unit.id)} selected">${count}</output>${button("+", `army:+:${unit.id}`, "", count >= (context.colony.reserves[unit.id] ?? 0) || capacity + unit.capacity > 10)}</div></div></div>`;
  }).join("");
  return `<h1>Compose breach force</h1><p>Choose from persistent reserves. Every unit consumes deployment capacity; the resolver remains authoritative. Units you do not deploy stay in reserve.</p><div class="row"><span class="muted">Target</span><strong>${escapeHtml(selectedTarget.name)}</strong></div>${weaponSummary}<div class="row"><span class="muted">Capacity</span><strong>${capacity} / 10</strong></div><div class="meter"><i style="width:${Math.min(100, capacity * 10)}%"></i></div>${smallForceWarning}<div class="stack" style="margin-top:12px">${cards}</div><div class="actions">${button("Back to targets", "targets")} ${button("Begin deployment", "begin-deployment", "primary", capacity === 0)}</div><div class="notice" role="status">${escapeHtml(notice)}</div>`;
}

function renderDeployment(context: RenderContext): string {
  const { content, selectedTarget, session } = context;
  const nextCapacity = capacityOf(session.plan.waveDraft, content);
  const hasUnits = Object.values(session.plan.waveDraft).some((count) => count > 0);
  const canDeploy = hasUnits && session.plan.waves.length === 0 && nextCapacity <= 10;
  const exposures = approachExposures(selectedTarget.structures, content.defenses, content.buildings);
  const suggested = recommendedZone(selectedTarget.structures, content.defenses, content.buildings);
  const exposureRows = exposures.map((exposure) => {
    const detail = exposure.nearestDefenseId === undefined
      ? "no scouted weapons"
      : `${exposure.spawnInRanges.length ? `spawns inside ${exposure.spawnInRanges.map(displayName).join(", ")} range · ` : "spawns outside all weapon rings · "}nearest weapon ${displayName(exposure.nearestDefenseId)} at ${exposure.distanceToNearest} · straight approach spends ~${exposure.exposurePx}px inside other rings`;
    return `<div class="row zone-exposure ${session.plan.selectedZone === exposure.zone ? "selected" : ""}"><span><strong>${exposure.zone.toUpperCase()}</strong>${exposure.zone === suggested ? ` <span class="pill">suggested</span>` : ""} <span class="meta">${escapeHtml(detail)}</span></span>${button("Choose", `zone:${exposure.zone}`, session.plan.selectedZone === exposure.zone ? "selected" : "")}</div>`;
  }).join("");
  return `<h1>Choose the breach</h1><p>Choose one opening wave and approach. You can commit up to two reinforcements after seeing how the defenses respond. Range rings are measured from each weapon's firing mount (its northwest corner); weapons fire the same tick they lock a target in range. Your squads cannot be steered after launch — they route around alive structures toward their nearest priority target, so the exposure below is a straight-line starting hint, not the route they will actually walk.</p><div class="card"><div class="row"><strong>${escapeHtml(selectedTarget.name)}</strong><span class="pill">${session.plan.waves.length ? "Opening force ready" : "No force committed"}</span></div><p class="meta">Opening wave: ${Object.values(session.plan.waveDraft).reduce((total, count) => total + count, 0)} units · ${nextCapacity} / 10 capacity</p></div><h2>Deployment point</h2><div class="zone-grid">${(["west", "north", "south", "east"] as const).map((zone) => button(`${zone.toUpperCase()}${zone === suggested ? " ◆" : ""}`, `zone:${zone}`, session.plan.selectedZone === zone ? "selected" : "")).join("")}</div><div class="stack exposure-list"><p class="meta">Scouted approach exposure — straight-line geometry from spawn to the nearest weapon only. Real squads route around structures to their nearest priority target, so actual ring time differs (at Cinder Yard the EAST straight line avoids other rings, yet real squads still crossed both weapon rings). Treat the suggested approach as a hint and watch first contact:</p>${exposureRows}</div><h2>Opening force</h2><div class="stack">${Object.values(content.units).filter((unit) => (session.plan.waveDraft[unit.id] ?? 0) > 0).map((unit) => `<div class="row"><span>${displayName(unit.id)} <span class="meta">(${unit.capacity} cap · ${stagedCount(session, unit.id)} committed)</span></span><div class="quantity">${button("−", `wave:-:${unit.id}`, "", session.plan.waves.length > 0)}<output>${session.plan.waveDraft[unit.id] ?? 0}</output>${button("+", `wave:+:${unit.id}`, "", session.plan.waves.length > 0 || (session.plan.waveDraft[unit.id] ?? 0) >= (session.plan.selectedArmy[unit.id] ?? 0) - stagedCount(session, unit.id) || nextCapacity + unit.capacity > 10)}</div></div>`).join("") || `<div class="empty">Select reserves before deployment.</div>`}</div>${session.plan.waves.length > 0 ? `<div class="card staged-waves"><strong>Opening wave</strong><p class="meta">${session.plan.waves[0].zone.toUpperCase()} · ${session.plan.waves[0].units.map((entry) => `${displayName(entry.unitId)} ×${entry.count}`).join(", ")}</p></div>` : ""}<div class="actions">${button("Commit opening wave", "deploy-wave", "primary", !canDeploy)} ${button("Start battle", "resolve-battle", "primary", session.plan.waves.length === 0)} ${button("Cancel", "cancel-deployment")}</div>`;
}

function describeBattleEvent(event: OrbitscarBattleEvent): string {
  const subject = event.entityId ? displayName(event.entityId.replace(/#[0-9]+$/, "")) : "Unit";
  const target = event.targetId ? displayName(event.targetId.replace(/#[0-9]+$/, "")) : "target";
  switch (event.type) {
    case "battle_started": return "Sortie began.";
    case "deployed": return `${subject} deployed.`;
    case "unit_moved": return `${subject} advanced.`;
    case "unit_attacked": return `${subject} fired on ${target}.`;
    case "unit_damaged": return `${subject} took fire.`;
    case "unit_destroyed": return `${subject} was lost.`;
    case "defense_aimed": return `${subject} acquired ${target}.`;
    case "defense_lock_lost": return `${subject} lost its target lock.`;
    case "defense_fired": return `${subject} fired.`;
    case "defense_damaged": return `${subject} was damaged.`;
    case "defense_destroyed": return `${subject} was disabled.`;
    case "ability": return "Commander ability activated.";
    case "battle_ended": return "Battle concluded.";
  }
}

function renderBattle(context: RenderContext): string {
  const replay = context.session.replay;
  if (replay === undefined) return "<h1>Deployment unavailable</h1>";
  const progress = Math.min(100, replay.result.durationTicks === 0 ? 100 : Math.max(0, replay.result.events[Math.max(0, replay.eventIndex - 1)]?.tick ?? 0) / replay.result.durationTicks * 100);
  const latest = replay.result.events[Math.max(0, replay.eventIndex - 1)];
  const reserveCount = Object.values(context.session.plan.waveDraft).reduce((sum, count) => sum + count, 0);
  const reinforcementCapacity = capacityOf(context.session.plan.waveDraft, context.content);
  const chargesUsed = replay.result.deploymentUsage.length;
  const commander = context.content.commanders[replay.input.commanderId];
  const observedEvents = replay.result.events.slice(0, replay.eventIndex);
  const confirmedCasualties = observedEvents.filter((event) => event.type === "unit_destroyed").length;
  const destroyedStructureIds = [...new Set(observedEvents.filter((event) => event.type === "defense_destroyed" && event.entityId).map((event) => event.entityId!))];
  const defenseIds = new Set(replay.input.structures.filter((structure) => context.content.buildings[structure.buildingId]?.defenseId !== undefined).map((structure) => structure.id));
  const disabledDefenses = destroyedStructureIds.filter((id) => defenseIds.has(id)).length;
  const salvagePotential = calculateOrbitscarReward(replay.input, destroyedStructureIds);
  const salvageReadout = replay.result.retreated ? "Salvage on withdrawal: none" : `Salvage potential: ${Object.keys(salvagePotential).length > 0 ? bundleText(salvagePotential) : "none identified yet"}`;
  const tacticalReadout = replay.kind === "defense" ? "" : `<div class="card battle-readout" aria-label="Battle progress readout"><strong>Confirmed casualties: ${confirmedCasualties}</strong><span>Defenses disabled: ${disabledDefenses}</span><span>${salvageReadout}</span></div>`;
  const commanderAvailable = replay.result.commanderUse.count < commander.charges;
  const targets = replay.input.structures.filter((structure) => context.content.buildings[structure.buildingId]?.defenseId !== undefined);
  const liveLocks = new Map<string, string>();
  for (const event of replay.result.events.slice(0, replay.eventIndex)) {
    if (event.type === "defense_aimed" && event.entityId && event.targetId) liveLocks.set(event.entityId, event.targetId);
    if ((event.type === "defense_fired" || event.type === "defense_lock_lost" || event.type === "defense_destroyed") && event.entityId) liveLocks.delete(event.entityId);
    if (event.type === "unit_destroyed" && event.entityId) for (const [id, targetId] of liveLocks) if (targetId === event.entityId) liveLocks.delete(id);
  }
  const telegraphs = [...liveLocks].map(([id, targetId]) => `${displayName(id.replace(/#[0-9]+$/, ""))} has locked ${displayName(targetId.replace(/#[0-9]+$/, ""))} — its next shot lands within its cadence.`);
  return `<h1>${replay.kind === "defense" ? "Colony defense" : "Autonomous breach"}</h1><p>${escapeHtml(context.selectedTarget.name)} · commands are accepted as the battle develops and recorded in the replay.</p><div class="meter"><i style="width:${progress}%"></i></div><p class="meta" role="status" aria-live="polite">${latest ? `Tick ${latest.tick}: ${describeBattleEvent(latest)}` : "Awaiting first deployment…"} · reinforcement charges ${chargesUsed}/${replay.input.maxDeploymentCharges}</p>${tacticalReadout}${telegraphs.length ? `<p class="notice telegraph" role="status" aria-live="assertive">${telegraphs.map(escapeHtml).join(" ")} Units cannot be steered now — your live options are the commander charge, a reinforcement on another lane, or retreat.</p>` : ""}<div class="event-log" aria-live="off">${replay.result.events.slice(Math.max(0, replay.eventIndex - 9), replay.eventIndex).map((event) => `${event.tick.toString().padStart(4, "0")}  ${describeBattleEvent(event)}`).join("<br>") || "Awaiting event stream…"}</div>${replay.kind !== "defense" && !replay.archived && !replay.done ? `<div class="card commander-card"><div class="row"><img class="portrait" src="${commanderPortrait(replay.input.commanderId)}" alt="" width="44" height="44"><div><strong>${commanderName(replay.input.commanderId)}</strong><div class="meta">${displayName(commander.abilityId)} · ${replay.result.commanderUse.count}/${commander.charges} charges used · ${context.content.abilities[commander.abilityId].kind === "reroute" ? "your force moves faster and takes reduced fire" : "your force deals increased damage"}</div></div></div></div><section class="card live-orders"><h2>Reserve force · ${reserveCount} units · ${reinforcementCapacity}/10 capacity</h2><div class="zone-grid">${(["west", "north", "south", "east"] as const).map((zone) => button(zone.toUpperCase(), `zone:${zone}`, context.session.plan.selectedZone === zone ? "selected" : "")).join("")}</div><div class="stack">${Object.values(context.content.units).filter((unit) => (context.session.plan.waveDraft[unit.id] ?? 0) > 0).map((unit) => `<div class="row"><span>${displayName(unit.id)} · ${unit.capacity} capacity</span><div class="quantity">${button("−", `wave:-:${unit.id}`, "", (context.session.plan.waveDraft[unit.id] ?? 0) <= 0)}<output>${context.session.plan.waveDraft[unit.id] ?? 0}</output>${button("+", `wave:+:${unit.id}`, "", reinforcementCapacity + unit.capacity > 10 || (context.session.plan.waveDraft[unit.id] ?? 0) >= (context.session.plan.selectedArmy[unit.id] ?? 0) - stagedCount(context.session, unit.id))}</div></div>`).join("") || `<div class="empty">No reserve units remain.</div>`}</div>${targets.length ? `<h3>${context.content.abilities[commander.abilityId].kind === "reroute" ? "Reroute focus" : "Overcharge focus"} — attacks first</h3><div class="zone-grid">${targets.map((target) => button(displayName(target.id), `commander-target:${target.id}`, context.selectedCommanderTargetId === target.id ? "selected" : "")).join("")}</div>` : ""}<div class="actions">${button("Commit reinforcement", "live-reinforce", "primary", reserveCount === 0 || reinforcementCapacity > 10 || chargesUsed >= replay.input.maxDeploymentCharges)} ${button(`Activate ${displayName(commander.abilityId)}`, "commander-ability", "warn", !commanderAvailable)}</div></section>` : ""}<div class="actions">${button(replay.done ? "Open battle report" : "Battle in progress", "report", "primary", !replay.done)} ${replay.kind === "defense" || replay.archived ? "" : button("Retreat", "retreat", "warn", replay.done)}</div>`;
}

function renderReport(context: RenderContext): string {
  const result = context.session.replay?.result;
  if (!result) return `<h1>No report</h1>${button("Return home", "colony", "primary")}`;
  const analysis = analyzeBattleReport(result, context.session.replay?.kind === "defense" ? "defense" : "attack", context.selectedTarget, context.content);
  const totalDeployed = result.deploymentUsage.reduce((sum, usage) => sum + usage.units.reduce((inner, unit) => inner + unit.count, 0), 0);
  const casualties = Object.values(result.attackerCasualties).reduce((sum, count) => sum + count, 0);
  const archived = context.session.replay?.archived ?? false;
  return `<h1>${context.session.replay?.kind === "defense" ? "Defense report" : "Battle report"}</h1><p class="eyebrow">${escapeHtml(context.selectedTarget.codename)} · attempt ${escapeHtml(context.session.replay?.attemptId ?? "unknown")}</p><div class="card ${result.winner === (context.session.replay?.kind === "defense" ? "defender" : "attacker") ? "selected" : ""}"><div class="row"><h3>${result.retreated ? "Force withdrawn" : context.session.replay?.kind === "defense" ? result.winner === "defender" ? "Raid repelled" : "Colony breached" : result.winner === "attacker" ? "Relay secured" : result.victoryTier === "partial" ? "Partial breach" : "Defense held"}</h3><span class="pill">${escapeHtml(result.victoryTier)}</span></div><p>${result.retreated ? "The force withdrew and keeps its surviving units; this attempt generated no salvage." : context.session.replay?.kind === "defense" ? result.winner === "defender" ? "Your installed defenses stopped the raid. The recorded damage and casualties are shown below." : "Raiders reached the colony. The recorded structural damage is shown below; repair modules to restore them." : result.winner === "attacker" ? "Your route reached the command core. Destroying secondary structures improves salvage, even after the relay changes hands." : "The relay held, but the event stream is preserved for the next plan."}</p></div><div class="resource-strip"><div class="resource"><strong>${totalDeployed}</strong><span>deployed</span></div><div class="resource"><strong>${casualties}</strong><span>casualties</span></div><div class="resource"><strong>${result.destroyedStructureIds.length}</strong><span>structures down</span></div></div>${context.session.replay?.input ? `<p class="meta">Commander: ${displayName(context.session.replay.input.commanderId)} · Doctrine: ${displayName(context.session.replay.kind === "defense" ? context.session.replay.input.defenderDoctrineId ?? "none" : context.session.replay.input.attackerDoctrineId ?? "none")}</p>` : ""}<h2>Salvage</h2><p>${Object.keys(result.loot).length === 0 ? "No salvage recovered." : bundleText(result.loot)}</p><h2>Tactical readout — recorded facts</h2><ul class="report-facts">${analysis.recordedFacts.map((fact) => `<li>${escapeHtml(fact)}</li>`).join("")}</ul>${analysis.suggestions.length ? `<div class="report-suggestion"><strong>What to try next (suggestions, from the facts above):</strong><ul class="report-facts">${analysis.suggestions.map((suggestion) => `<li>${escapeHtml(suggestion)}</li>`).join("")}</ul></div>` : ""}<p class="meta">Duration ${result.durationTicks} ticks · ${result.eventCount} events · replay ${escapeHtml(result.canonicalHash.slice(0, 12))}…</p><div class="actions">${button("Watch replay from start", "replay-current")} ${button("Watch from first contact", "replay-first-contact")} ${button(`Watch decisive exchange (tick ${analysis.decisiveTick})`, "replay-decisive")} ${button(context.session.replay?.kind === "defense" ? "Apply defense report" : archived ? "Return to colony" : "Return to colony and apply result", "return-home", "primary")} ${archived ? context.session.replay?.kind === "defense" ? button("Plan an attack", "targets") : button("Attack again", "attack-again") : ""}</div><div class="notice">${archived ? "This report was already settled. Replay it without changing colony state." : "Settle this report before planning another attack. Its result is saved once by attempt ID."}</div>`;
}

function renderPrimaryNavigation(mode: GameSession["mode"], session: GameSession, colony: ColonyState): string {
  if (mode === "battle") return `<span class="pill">SORTIE IN PROGRESS</span>`;
  if (mode === "report" && hasPendingSettlement(session)) return `<span class="pill">REPORT READY TO SETTLE</span>`;
  const targetsUnlocked = colony.completedObjectives.includes("starter-force");
  const armyUnlocked = colony.scoutedTargets.length > 0;
  return (["colony", "targets", "army"] as const).map((item) => {
    const locked = item === "targets" ? !targetsUnlocked : item === "army" ? !armyUnlocked : false;
    return `<button type="button" class="${mode === item ? "active" : ""}" data-action="${item}"${locked ? " disabled" : ""}>${displayName(item)}</button>`;
  }).join("");
}

export function renderApp(context: RenderContext): void {
  const { content, colony, session } = context;
  const activeMode = session.mode;
  const body = activeMode === "colony" ? renderColony(context) : activeMode === "targets" ? renderTargets(context) : activeMode === "army" ? renderArmy(context) : activeMode === "deployment" ? renderDeployment(context) : activeMode === "battle" ? renderBattle(context) : renderReport(context);
  const shellClass = colony.settings.reducedMotion ? "shell low-effects" : "shell";
  // Battle re-renders replace the panel DOM several times a second; without scroll
  // restoration the player can never scroll down to the orders/commander controls.
  const previousContent = context.root.querySelector?.("section.content") as HTMLElement | null;
  const previousScrollTop = previousContent?.dataset?.screen === activeMode && typeof previousContent.scrollTop === "number" ? previousContent.scrollTop : 0;
  context.root.innerHTML = `<div class="${shellClass}" data-authority-busy="${context.authority?.busy ?? false}"><header class="topbar"><div class="brand">ORBITSCAR</div><div class="eyebrow">orbital frontier command</div><nav class="nav" aria-label="Primary">${renderPrimaryNavigation(activeMode, session, colony)}</nav><button type="button" class="readability-toggle" data-action="authority-panel" aria-expanded="${context.authority?.panelOpen ?? false}">${context.authority?.profileId ? `Authority · ${escapeHtml(context.authority.profileId)}` : "Local profiles"}</button><button type="button" class="readability-toggle" data-action="toggle-readability" aria-pressed="${colony.settings.reducedMotion}" title="Low effects: calmer tactical updates; target identity, damage, deployment markers, destroyed states, battle progress, and report meaning are preserved.">${colony.settings.reducedMotion ? "Low effects on" : "Low effects off"}</button><button type="button" class="readability-toggle" data-action="toggle-audio" aria-pressed="${colony.settings.muted}" title="Toggle synthesized interface and battle sounds.">${colony.settings.muted ? "Sound off" : "Sound on"}</button><div class="metrics">ALLOY ${Math.floor(colony.resources.alloy ?? 0)} · VOL ${Math.floor(colony.resources.volatile ?? 0)} · SIG ${Math.floor(colony.resources.signal ?? 0)}</div></header>${renderAuthorityPanel(context)}<section class="content ${activeMode === "battle" || activeMode === "report" ? "wide" : ""}" data-screen="${activeMode}">${body}</section></div>`;
  const nextContent = context.root.querySelector?.("section.content") as HTMLElement | null;
  if (nextContent && previousScrollTop > 0) nextContent.scrollTop = previousScrollTop;
  if (context.authority?.busy) context.root.querySelectorAll<HTMLButtonElement>("button[data-action]").forEach((control) => { control.disabled = true; });
}
