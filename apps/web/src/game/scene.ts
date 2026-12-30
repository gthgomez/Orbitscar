import Phaser from "phaser";
import type { OrbitscarContent } from "@orbitscar/content";
import type { ColonyState, OrbitscarBattleEvent, OrbitscarBattleResult, OrbitscarPosition } from "@orbitscar/simulation";
import { type GameMode, type ReplayState, type Zone, zonePositions, cameraCenter } from "../state/game-session.js";

const ARENA = { width: 1200, height: 800 };
const GRID = 40;
// Every texture below must declare explicit width/height in its SVG file.
// Phaser rasterizes dimension-less SVGs to opaque black squares: the files
// load with HTTP 200 and textures.exists() is true, yet nothing is drawn.
const ART_TEXTURES: Record<string, string> = {
  command_relay: "orbitscar-command-relay",
  matter_extractor: "orbitscar-matter-extractor",
  drop_cradle: "orbitscar-drop-cradle",
  arc_projector: "orbitscar-arc-projector",
  scatter_coil: "orbitscar-scatter-coil",
  snare_lattice: "orbitscar-snare-lattice",
  line_rigger: "orbitscar-line-rigger",
  pulse_marksman: "orbitscar-pulse-marksman",
  salvage_hauler: "orbitscar-salvage-hauler",
  ram_walker: "orbitscar-ram-walker",
  needle_drone: "orbitscar-needle-drone",
  deployment_marker: "orbitscar-deployment-marker",
};
const ART_PATHS: Record<string, string> = {
  "orbitscar-command-relay": "/art/orbitscar/command-relay.svg",
  "orbitscar-matter-extractor": "/art/orbitscar/matter-extractor.svg",
  "orbitscar-drop-cradle": "/art/orbitscar/drop-cradle.svg",
  "orbitscar-arc-projector": "/art/orbitscar/arc-projector.svg",
  "orbitscar-scatter-coil": "/art/orbitscar/scatter-coil.svg",
  "orbitscar-snare-lattice": "/art/orbitscar/snare-lattice.svg",
  "orbitscar-line-rigger": "/art/orbitscar/line-rigger.svg",
  "orbitscar-pulse-marksman": "/art/orbitscar/pulse-marksman.svg",
  "orbitscar-salvage-hauler": "/art/orbitscar/salvage-hauler.svg",
  "orbitscar-ram-walker": "/art/orbitscar/ram-walker.svg",
  "orbitscar-needle-drone": "/art/orbitscar/needle-drone.svg",
  "orbitscar-deployment-marker": "/art/orbitscar/deployment-marker.svg",
  "orbitscar-backdrop-colony": "/art/orbitscar/backdrop-colony.svg",
  "orbitscar-backdrop-hostile": "/art/orbitscar/backdrop-hostile.svg",
};
const UNIT_SIZE: Record<string, { width: number; height: number }> = {
  line_rigger: { width: 36, height: 36 },
  pulse_marksman: { width: 36, height: 36 },
  salvage_hauler: { width: 48, height: 36 },
  ram_walker: { width: 56, height: 56 },
  needle_drone: { width: 38, height: 38 },
};
export type SceneBridge = { content: OrbitscarContent; getMode: () => GameMode; getColony: () => ColonyState; getBuildMode: () => string | undefined; getSelectedBuildingId: () => string | undefined; getSelectedZone: () => Zone; getTargetStructures: () => Array<{ id: string; buildingId: string; position: OrbitscarPosition; currentHealth?: number; level?: number }>; getReplay: () => ReplayState | undefined; isReducedMotion: () => boolean; setPreview: (position?: OrbitscarPosition) => void; selectBuilding: (id?: string) => void; selectZone: (zone: Zone) => void; placeBuilding: (position: OrbitscarPosition) => void; onFrame: (now: number) => void };

type UnitView = { position: OrbitscarPosition; health: number; alive: boolean; facingId?: string; lastDamageTick: number; destroyedTick?: number };
type ShotView = { tick: number; from: OrbitscarPosition; to: OrbitscarPosition; hostile: boolean };

export class OrbitscarScene extends Phaser.Scene {
  private world!: Phaser.GameObjects.Graphics;
  private bridge!: SceneBridge;
  private dragStart?: { x: number; y: number; scrollX: number; scrollY: number };
  private pinchDistance?: number;
  private preview?: OrbitscarPosition;
  private drawCount = 0;
  private units = new Map<string, UnitView>();
  private structureHealth = new Map<string, number>();
  private defenseLocks = new Map<string, string>();
  private artSprites = new Map<string, Phaser.GameObjects.Image>();
  private colonyBackdrop?: Phaser.GameObjects.Image;
  private hostileBackdrop?: Phaser.GameObjects.Image;
  private seenBuildings = new Map<string, number>();
  private constructionPulses = new Map<string, number>();
  constructor(bridge: SceneBridge) { super("OrbitscarScene"); this.bridge = bridge; }
  preload(): void { for (const [key, path] of Object.entries(ART_PATHS)) this.load.svg(key, path); }
  create(): void {
    // Test hook (also useful for perf diagnosis): world redraw count per unit time.
    (globalThis as unknown as { __orbitscarDrawCount?: () => number }).__orbitscarDrawCount = () => this.drawCount;
    this.world = this.add.graphics();
    this.world.setDepth(0);
    if (this.textures.exists("orbitscar-backdrop-colony")) { this.colonyBackdrop = this.add.image(ARENA.width / 2, ARENA.height / 2, "orbitscar-backdrop-colony").setDisplaySize(ARENA.width, ARENA.height).setDepth(-5).setAlpha(.9); }
    if (this.textures.exists("orbitscar-backdrop-hostile")) { this.hostileBackdrop = this.add.image(ARENA.width / 2, ARENA.height / 2, "orbitscar-backdrop-hostile").setDisplaySize(ARENA.width, ARENA.height).setDepth(-5).setAlpha(.9); }
    // No camera bounds: at fit-zoom the view is larger than the arena and Phaser's
    // bounds clamp would override centerOn(), silently cancelling the panel-aware
    // offset in updateCameraZoom. Panning into the margin is harmless (game bg).
    this.updateCameraZoom();
    this.input.addPointer(2);
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => { if (this.input.pointer1.isDown && this.input.pointer2.isDown) { this.pinchDistance = this.pointerDistance(); this.dragStart = undefined; return; } const point = this.worldPoint(pointer); this.preview = point; this.bridge.setPreview(point); this.dragStart = { x: pointer.x, y: pointer.y, scrollX: this.cameras.main.scrollX, scrollY: this.cameras.main.scrollY }; });
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => { const point = this.worldPoint(pointer); this.preview = point; this.bridge.setPreview(point); if (this.input.pointer1.isDown && this.input.pointer2.isDown) { const distance = this.pointerDistance(); if (this.pinchDistance && distance > 0) this.cameras.main.setZoom(Phaser.Math.Clamp(this.cameras.main.zoom * (distance / this.pinchDistance), .55, 2)); this.pinchDistance = distance; return; } if (!this.dragStart || !pointer.isDown) return; this.cameras.main.scrollX = this.dragStart.scrollX - (pointer.x - this.dragStart.x) / this.cameras.main.zoom; this.cameras.main.scrollY = this.dragStart.scrollY - (pointer.y - this.dragStart.y) / this.cameras.main.zoom; });
    this.input.on("pointerup", (pointer: Phaser.Input.Pointer) => { const wasTap = this.dragStart !== undefined && Math.abs(pointer.x - this.dragStart.x) < 8 && Math.abs(pointer.y - this.dragStart.y) < 8; const point = this.worldPoint(pointer); this.dragStart = undefined; if (!this.input.pointer1.isDown || !this.input.pointer2.isDown) this.pinchDistance = undefined; if (!wasTap) return; if (this.bridge.getMode() === "colony") this.colonyClick(point); else if (this.bridge.getMode() === "deployment") this.battleClick(point); });
    this.input.on("wheel", (_pointer: Phaser.Input.Pointer, _objects: Phaser.GameObjects.GameObject[], _dx: number, dy: number) => this.cameras.main.setZoom(Phaser.Math.Clamp(this.cameras.main.zoom - dy * .001, .55, 2)));
    this.scale.on("resize", () => this.updateCameraZoom());
    this.draw();
  }
  update(): void {
    this.bridge.onFrame(performance.now());
    // Redraw every frame in both effects modes. Reduced motion cuts decoration
    // (tracer length, pulses, flashes — see drawBattle/drawColony), never the
    // update rate: throttling battle redraws to 400ms hid shots that live for
    // ~200ms of replay time and made movement/jumps unreadable.
    this.drawCount += 1;
    this.draw();
  }
  private worldPoint(pointer: Phaser.Input.Pointer): OrbitscarPosition { const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y); return { x: point.x, y: point.y }; }
  private pointerDistance(): number { return Phaser.Math.Distance.Between(this.input.pointer1.x, this.input.pointer1.y, this.input.pointer2.x, this.input.pointer2.y); }
  private updateCameraZoom(): void {
    if (!this.cameras.main) return;
    this.cameras.main.setZoom(Phaser.Math.Clamp(Math.min(this.scale.width / ARENA.width, this.scale.height / ARENA.height), .55, 1.5));
    const center = cameraCenter(this.scale.width);
    this.cameras.main.centerOn(center.x, center.y);
  }
  private colonyClick(point: OrbitscarPosition): void { const buildMode = this.bridge.getBuildMode(); if (buildMode) { this.bridge.placeBuilding({ x: Math.round((point.x - 20) / GRID) * GRID, y: Math.round((point.y - 20) / GRID) * GRID }); return; } const colony = this.bridge.getColony(); const hit = [...colony.buildings].reverse().find((building) => { const footprint = this.bridge.content.buildings[building.buildingId].footprint; return point.x >= building.position.x && point.x <= building.position.x + footprint[0] * GRID && point.y >= building.position.y && point.y <= building.position.y + footprint[1] * GRID; }); this.bridge.selectBuilding(hit?.id); }
  private battleClick(point: OrbitscarPosition): void { const hit = (Object.entries(zonePositions) as [Zone, OrbitscarPosition][]).find(([, position]) => Math.abs(point.x - position.x) < 80 && Math.abs(point.y - position.y) < 80); if (hit) this.bridge.selectZone(hit[0]); }
  private applyEvents(events: OrbitscarBattleEvent[], replay: ReplayState): { shots: ShotView[]; currentTick: number; ability?: { tick: number; targetId?: string } } {
    this.units.clear(); this.structureHealth.clear(); this.defenseLocks.clear();
    const shots: ShotView[] = [];
    let currentTick = 0;
    let ability: { tick: number; targetId?: string } | undefined;
    for (const structure of replay.input.structures) this.structureHealth.set(structure.id, structure.currentHealth ?? this.bridge.content.buildings[structure.buildingId].maxHealth * (1 + ((structure.level ?? 1) - 1) * .25));
    const centers = new Map<string, OrbitscarPosition>();
    for (const structure of replay.input.structures) { const fp = this.bridge.content.buildings[structure.buildingId].footprint; centers.set(structure.id, { x: structure.position.x + fp[0] * GRID / 2, y: structure.position.y + fp[1] * GRID / 2 }); }
    const structureCenter = (id: string): OrbitscarPosition | undefined => centers.get(id);
    for (const event of events) {
      currentTick = Math.max(currentTick, event.tick);
      if (event.type === "defense_aimed" && event.entityId && event.targetId) this.defenseLocks.set(event.entityId, event.targetId);
      if ((event.type === "defense_lock_lost" || event.type === "defense_destroyed") && event.entityId) this.defenseLocks.delete(event.entityId);
      if (event.type === "unit_destroyed" && event.entityId) for (const [defenseId, targetId] of this.defenseLocks) if (targetId === event.entityId) this.defenseLocks.delete(defenseId);
      if (event.type === "ability") ability = { tick: event.tick, targetId: event.targetId };
      if (event.entityId?.includes("#")) {
        const unitId = event.entityId.split("#")[0];
        const unit = this.units.get(event.entityId) ?? { position: event.position ?? { x: 0, y: 0 }, health: this.bridge.content.units[unitId].health, alive: true, lastDamageTick: -100 };
        if (event.position) unit.position = { ...event.position };
        if (event.remainingHealth !== undefined) unit.health = event.remainingHealth;
        if (event.type === "unit_damaged" || event.type === "unit_destroyed") unit.lastDamageTick = event.tick;
        if (event.type === "unit_destroyed") { unit.alive = false; unit.destroyedTick = event.tick; }
        if (event.targetId && (event.type === "unit_moved" || event.type === "unit_attacked")) unit.facingId = event.targetId;
        this.units.set(event.entityId, unit);
      } else if (event.entityId && event.remainingHealth !== undefined) this.structureHealth.set(event.entityId, event.remainingHealth);
      if (event.type === "defense_fired" && event.entityId && event.targetId) { const from = structureCenter(event.entityId); const to = this.units.get(event.targetId)?.position; if (from && to) shots.push({ tick: event.tick, from: { ...from }, to: { ...to }, hostile: true }); }
      if (event.type === "unit_attacked" && event.entityId && event.targetId) { const from = this.units.get(event.entityId)?.position; const to = structureCenter(event.targetId); if (from && to) shots.push({ tick: event.tick, from: { ...from }, to: { ...to }, hostile: false }); }
    }
    return { shots, currentTick, ability };
  }
  private draw(): void {
    if (!this.world) return;
    for (const sprite of this.artSprites.values()) sprite.setVisible(false);
    const replay = this.bridge.getReplay();
    const homeView = this.bridge.getMode() === "colony" || replay?.kind === "defense";
    this.colonyBackdrop?.setVisible(homeView);
    this.hostileBackdrop?.setVisible(!homeView);
    this.world.clear();
    this.world.fillStyle(homeView ? 0x0a1a21 : 0x140f0c, .55).fillRect(0, 0, ARENA.width, ARENA.height);
    this.world.lineStyle(1, homeView ? 0x17323c : 0x2e211b, .8);
    for (let x = 0; x <= ARENA.width; x += GRID) this.world.lineBetween(x, 0, x, ARENA.height);
    for (let y = 0; y <= ARENA.height; y += GRID) this.world.lineBetween(0, y, ARENA.width, y);
    if (this.bridge.getMode() === "colony") this.drawColony(); else this.drawBattle();
  }
  private drawArtSprite(instanceId: string, textureKey: string, x: number, y: number, width: number, height: number, alpha = 1, rotation = 0, tint?: number): void {
    if (!this.textures.exists(textureKey)) return;
    let sprite = this.artSprites.get(instanceId);
    if (!sprite) {
      sprite = this.add.image(x, y, textureKey);
      sprite.setDepth(1);
      this.artSprites.set(instanceId, sprite);
    }
    sprite.setTexture(textureKey).setPosition(x, y).setDisplaySize(width, height).setAlpha(alpha).setRotation(rotation).setVisible(true);
    if (tint === undefined) sprite.clearTint(); else sprite.setTint(tint);
  }
  /** Dark machined pad plate exactly under a footprint rect, with corner bolts. Replaces the old flat color squares. */
  private drawPad(x: number, y: number, w: number, h: number, hostile: boolean): void {
    this.world.fillStyle(0x1b2b33, 1).fillRoundedRect(x - 3, y - 3, w + 6, h + 6, 5);
    this.world.lineStyle(2, hostile ? 0x6e4a3a : 0x42616c, 1).strokeRoundedRect(x - 3, y - 3, w + 6, h + 6, 5);
    this.world.fillStyle(hostile ? 0x8a5a3c : 0x87a7b2, 1);
    for (const [cx, cy] of [[x + 3, y + 3], [x + w - 3, y + 3], [x + 3, y + h - 3], [x + w - 3, y + h - 3]] as const) this.world.fillCircle(cx, cy, 2.5);
  }
  private drawLevelPips(x: number, y: number, level: number): void {
    for (let i = 0; i < Math.min(level - 1, 4); i += 1) { this.world.fillStyle(0xf2c879, 1).fillTriangle(x + 6 + i * 11, y - 4, x + 13 + i * 11, y - 4, x + 9 + i * 11, y - 11); }
  }
  private drawColony(): void {
    this.world.fillStyle(0x18363d, .5).fillRoundedRect(90, 100, 700, 600, 18);
    this.world.lineStyle(2, 0x2e5b61, .8).strokeRoundedRect(90, 100, 700, 600, 18);
    const colony = this.bridge.getColony();
    const now = this.time.now;
    const reduced = this.bridge.isReducedMotion();
    const relay = colony.buildings.find((building) => building.buildingId === "command_relay");
    for (const building of colony.buildings) {
      if (!this.seenBuildings.has(building.id)) {
        this.seenBuildings.set(building.id, now);
        if (!reduced && relay && building.id !== relay.id) this.constructionPulses.set(building.id, now);
      }
    }
    for (const building of colony.buildings) {
      const definition = this.bridge.content.buildings[building.buildingId];
      const w = definition.footprint[0] * GRID;
      const h = definition.footprint[1] * GRID;
      const cx = building.position.x + w / 2;
      const cy = building.position.y + h / 2;
      const selected = this.bridge.getSelectedBuildingId() === building.id;
      const destroyed = building.health <= 0;
      const age = now - (this.seenBuildings.get(building.id) ?? now);
      this.drawPad(building.position.x, building.position.y, w, h, false);
      const textureKey = ART_TEXTURES[building.buildingId];
      const grow = reduced || age > 380 ? 1 : .9 + .1 * Math.min(1, age / 380);
      if (textureKey) this.drawArtSprite(`building:${building.id}`, textureKey, cx, cy, w * .92 * grow, h * .92 * grow, destroyed ? .35 : 1, 0, destroyed ? 0x777777 : undefined);
      else this.drawBuildingSilhouette(building.buildingId, cx, cy, w, h, 0x7396a3);
      if (selected) { this.world.lineStyle(3, 0xffffff, 1).strokeRect(building.position.x - 5, building.position.y - 5, w + 10, h + 10); }
      if (building.level > 1) this.drawLevelPips(building.position.x, building.position.y, building.level);
      const maxHealth = definition.maxHealth * (1 + (building.level - 1) * .25);
      this.world.fillStyle(0x071017, .8).fillRect(building.position.x, building.position.y + h + 3, w, 6);
      this.world.fillStyle(destroyed ? 0xe07878 : 0x8ee6d1, 1).fillRect(building.position.x, building.position.y + h + 3, w * Math.max(0, Math.min(1, building.health / maxHealth)), 6);
      if (!destroyed && building.health < maxHealth * .6) {
        this.world.lineStyle(2, 0x0b1115, .9);
        this.world.lineBetween(building.position.x + w * .2, building.position.y + h * .3, building.position.x + w * .45, building.position.y + h * .55);
        this.world.lineBetween(building.position.x + w * .45, building.position.y + h * .55, building.position.x + w * .38, building.position.y + h * .75);
      }
      if (destroyed) { this.world.lineStyle(4, 0xff8a7a, .9).lineBetween(cx - w * .3, cy - h * .3, cx + w * .3, cy + h * .3).lineBetween(cx + w * .3, cy - h * .3, cx - w * .3, cy + h * .3); }
      // Working motion: extractor drill cycles, cradle doors breathe.
      if (!destroyed && !reduced) {
        if (building.buildingId === "matter_extractor") {
          for (let i = 0; i < 3; i += 1) { const a = now / 600 + (i * Math.PI * 2) / 3; this.world.fillStyle(0xf2c879, 1).fillCircle(cx + Math.cos(a) * 11, cy + Math.sin(a) * 11, 3); }
        } else if (building.buildingId === "drop_cradle") {
          const off = (Math.sin(now / 900) + 1) * 2;
          this.world.fillStyle(0x87a7b2, .9).fillRect(building.position.x + 14, cy - 5 - off, 4, 10).fillRect(building.position.x + w - 18, cy - 5 - off, 4, 10);
        }
      }
    }
    // Signature moment: a power pulse travels from the relay to a newly placed module and its coils unfold (grow-in above).
    if (!reduced && relay) {
      const relayFp = this.bridge.content.buildings.command_relay.footprint;
      const rx = relay.position.x + relayFp[0] * GRID / 2;
      const ry = relay.position.y + relayFp[1] * GRID / 2;
      for (const [buildingId, startedAt] of this.constructionPulses) {
        const elapsed = now - startedAt;
        if (elapsed > 950) { this.constructionPulses.delete(buildingId); continue; }
        const target = colony.buildings.find((entry) => entry.id === buildingId);
        if (!target) { this.constructionPulses.delete(buildingId); continue; }
        const tFp = this.bridge.content.buildings[target.buildingId].footprint;
        const tx = target.position.x + tFp[0] * GRID / 2;
        const ty = target.position.y + tFp[1] * GRID / 2;
        const progress = Math.min(1, elapsed / 950);
        this.world.lineStyle(2, 0x8ee6d1, .85).lineBetween(rx, ry, tx, ty);
        this.world.fillStyle(0x8ee6d1, 1).fillCircle(rx + (tx - rx) * progress, ry + (ty - ry) * progress, 5);
        this.world.lineStyle(1, 0x8ee6d1, .5).strokeCircle(tx, ty, 12 + progress * 26);
      }
    }
    const selected = colony.buildings.find((building) => building.id === this.bridge.getSelectedBuildingId());
    const selectedDefinition = selected && this.bridge.content.buildings[selected.buildingId];
    const selectedDefense = selectedDefinition?.defenseId && this.bridge.content.defenses[selectedDefinition.defenseId];
    if (selected && selectedDefinition && selectedDefense) {
      // The resolver measures weapon range from the structure position (its northwest firing mount); draw the ring from the same point.
      const level = 1 + (selected.level - 1) * .05;
      this.world.lineStyle(2, 0xffb5a8, .55).strokeCircle(selected.position.x, selected.position.y, selectedDefense.range * level);
    }
    const buildMode = this.bridge.getBuildMode();
    if (buildMode && this.preview) {
      const definition = this.bridge.content.buildings[buildMode];
      const gx = Math.round((this.preview.x - 20) / GRID) * GRID;
      const gy = Math.round((this.preview.y - 20) / GRID) * GRID;
      const gw = definition.footprint[0] * GRID;
      const gh = definition.footprint[1] * GRID;
      const overlaps = colony.buildings.some((building) => { const fp = this.bridge.content.buildings[building.buildingId].footprint; return gx < building.position.x + fp[0] * GRID && gx + gw > building.position.x && gy < building.position.y + fp[1] * GRID && gy + gh > building.position.y; });
      const outOfBounds = gx < 0 || gy < 0 || gx + gw > ARENA.width || gy + gh > ARENA.height;
      const invalid = overlaps || outOfBounds;
      this.world.fillStyle(invalid ? 0xe07878 : 0x8ee6d1, .22).fillRect(gx, gy, gw, gh);
      this.world.lineStyle(2, invalid ? 0xff8a7a : 0x8ee6d1, .95).strokeRect(gx, gy, gw, gh);
      const textureKey = ART_TEXTURES[buildMode];
      if (textureKey) this.drawArtSprite("placement-preview", textureKey, gx + gw / 2, gy + gh / 2, gw * .92, gh * .92, .55);
      const defense = definition.defenseId && this.bridge.content.defenses[definition.defenseId];
      if (defense) {
        this.world.lineStyle(2, 0xffb5a8, .75).strokeCircle(gx, gy, defense.range);
        if (relay) {
          const relayFp = this.bridge.content.buildings.command_relay.footprint;
          this.world.lineStyle(2, 0x8ee6d1, .8).lineBetween(gx, gy, relay.position.x + relayFp[0] * GRID / 2, relay.position.y + relayFp[1] * GRID / 2);
        }
      }
      if (invalid) this.world.lineStyle(3, 0xff8a7a, .95).lineBetween(gx + 8, gy + 8, gx + gw - 8, gy + gh - 8).lineBetween(gx + gw - 8, gy + 8, gx + 8, gy + gh - 8);
    }
  }
  private drawBattle(): void {
    const mode = this.bridge.getMode();
    for (const [zone, position] of Object.entries(zonePositions) as [Zone, OrbitscarPosition][]) this.drawZone(zone, position);
    const replay = this.bridge.getReplay();
    const applied = replay ? this.applyEvents(replay.result.events.slice(0, replay.eventIndex), replay) : undefined;
    const structures = replay?.input.structures ?? this.bridge.getTargetStructures();
    for (const structure of structures) this.drawStructure(structure, mode === "deployment");
    if (replay && applied) {
      const { shots, currentTick, ability } = applied;
      // Tracers for shots fired in the last few replay ticks — synchronized to the replay clock, not wall time.
      // Reduced motion shortens the tracer's life (still drawn every frame, still aimed
      // at the real victim) instead of throttling whole-frame redraws.
      const reducedBattle = this.bridge.isReducedMotion();
      for (const shot of shots) {
        const age = currentTick - shot.tick;
        if (age < 0 || age > (reducedBattle ? 3 : 6)) continue;
        const alpha = reducedBattle ? .8 : .95 - age * .14;
        this.world.lineStyle(2, shot.hostile ? 0xffb45f : 0x9be8ff, alpha).lineBetween(shot.from.x, shot.from.y, shot.to.x, shot.to.y);
      }
      for (const [id, unit] of this.units) {
        const unitId = id.split("#")[0];
        if (!unit.alive) {
          if (unit.destroyedTick !== undefined && currentTick - unit.destroyedTick <= 45) {
            const fade = 1 - (currentTick - unit.destroyedTick) / 45;
            this.world.fillStyle(0x0b1115, .55 * fade).fillEllipse(unit.position.x, unit.position.y + 4, 30, 12);
            this.world.lineStyle(3, 0x35454b, .9 * fade).lineBetween(unit.position.x - 9, unit.position.y - 9, unit.position.x + 9, unit.position.y + 9).lineBetween(unit.position.x + 9, unit.position.y - 9, unit.position.x - 9, unit.position.y + 9);
          }
          continue;
        }
        const size = UNIT_SIZE[unitId] ?? { width: 30, height: 30 };
        this.world.fillStyle(0x000000, .35).fillEllipse(unit.position.x, unit.position.y + size.height * .32, size.width * .95, size.height * .3);
        let rotation = 0;
        if (unit.facingId) { const target = structures.find((entry) => entry.id === unit.facingId); if (target) { const fp = this.bridge.content.buildings[target.buildingId].footprint; rotation = Math.atan2(target.position.y + fp[1] * GRID / 2 - unit.position.y, target.position.x + fp[0] * GRID / 2 - unit.position.x) + Math.PI / 2; } }
        const textureKey = ART_TEXTURES[unitId];
        const flash = !this.bridge.isReducedMotion() && currentTick - unit.lastDamageTick <= 4;
        if (textureKey) this.drawArtSprite(`unit:${id}`, textureKey, unit.position.x, unit.position.y, size.width, size.height, 1, rotation, flash ? 0xffd9a8 : undefined);
        else this.drawUnitSilhouette(unitId, unit.position);
        const maxHealth = this.bridge.content.units[unitId].health;
        this.world.fillStyle(0x071017, .8).fillRect(unit.position.x - 13, unit.position.y - size.height / 2 - 9, 26, 4);
        this.world.fillStyle(flash ? 0xffb45f : 0x8ee6d1, 1).fillRect(unit.position.x - 13, unit.position.y - size.height / 2 - 9, 26 * Math.max(0, Math.min(1, unit.health / maxHealth)), 4);
      }
      for (const [defenseId, targetId] of this.defenseLocks) {
        const structure = structures.find((entry) => entry.id === defenseId);
        const target = this.units.get(targetId);
        if (!structure || !target?.alive) continue;
        // Same charge pattern as the colony pulse: amber warning brackets around the marked unit, dashed line from the firing mount.
        this.world.lineStyle(2, 0xffb45f, .85).lineBetween(structure.position.x, structure.position.y, target.position.x, target.position.y);
        const r = 16;
        this.world.lineStyle(3, 0xffb45f, .95);
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) this.world.lineBetween(target.position.x + sx * r, target.position.y + sy * r - sy * 6, target.position.x + sx * r, target.position.y + sy * r).lineBetween(target.position.x + sx * r, target.position.y + sy * r, target.position.x + sx * r - sx * 6, target.position.y + sy * r);
        this.world.fillStyle(0xffb45f, .95).fillTriangle(target.position.x, target.position.y - r - 8, target.position.x - 5, target.position.y - r - 15, target.position.x + 5, target.position.y - r - 15);
      }
      if (ability && currentTick - ability.tick <= 40 && ability.targetId) {
        const target = structures.find((entry) => entry.id === ability.targetId);
        if (target) {
          const fp = this.bridge.content.buildings[target.buildingId].footprint;
          const age = currentTick - ability.tick;
          this.world.lineStyle(3, 0x8ee6d1, Math.max(0, .9 - age / 40)).strokeCircle(target.position.x + fp[0] * GRID / 2, target.position.y + fp[1] * GRID / 2, 16 + age * 4);
        }
      }
    }
  }
  private drawBuildingSilhouette(buildingId: string, x: number, y: number, width: number, height: number, color: number): void {
    const halfW = width * .34;
    const halfH = height * .34;
    this.world.fillStyle(color, .95);
    this.world.lineStyle(2, 0x0b1115, .95);
    if (buildingId === "scatter_coil") {
      this.world.fillCircle(x, y, Math.min(width, height) * .22);
      this.world.strokeCircle(x, y, Math.min(width, height) * .38);
      this.world.lineBetween(x - halfW, y, x + halfW, y);
      this.world.lineBetween(x, y - halfH, x, y + halfH);
    } else if (buildingId === "snare_lattice") {
      this.world.fillTriangle(x, y - halfH, x + halfW, y, x, y + halfH);
      this.world.fillTriangle(x, y - halfH, x - halfW, y, x, y + halfH);
      this.world.lineStyle(2, 0x8ee6d1, .9).lineBetween(x - halfW * .6, y, x + halfW * .6, y);
    } else if (buildingId === "drop_cradle") {
      this.world.strokeRect(x - halfW, y - halfH * .65, halfW * 2, halfH * 1.3);
      this.world.fillRect(x - halfW * .62, y - halfH * .35, halfW * 1.24, halfH * .7);
      this.world.lineStyle(3, 0xf2c879, .9).lineBetween(x - halfW * .8, y + halfH, x + halfW * .8, y + halfH);
    } else this.world.fillRoundedRect(x - halfW, y - halfH, halfW * 2, halfH * 2, 5);
  }
  private drawUnitSilhouette(unitId: string, position: OrbitscarPosition): void {
    const { x, y } = position;
    const palette: Record<string, number> = { pulse_marksman: 0x9bb7ff, breach_medic: 0x8ee6d1, signal_saboteur: 0xc491d3, ram_walker: 0xf2c879, skirmish_walker: 0x76c9e9, shield_carrier: 0x89a9ca, salvage_hauler: 0xe4a966, relay_drone: 0x86edbf };
    const color = palette[unitId] ?? 0x9bb7ff;
    this.world.fillStyle(color, 1);
    this.world.lineStyle(2, 0x071017, 1);
    if (unitId === "pulse_marksman") {
      this.world.fillRoundedRect(x - 5, y - 8, 10, 16, 3);
      this.world.lineStyle(3, 0xd7e0ff, 1).lineBetween(x + 3, y - 5, x + 12, y - 8);
    } else if (unitId === "breach_medic") {
      this.world.fillRoundedRect(x - 8, y - 7, 16, 14, 3);
      this.world.fillStyle(0x0b1c24, 1).fillRect(x - 2, y - 5, 4, 10).fillRect(x - 5, y - 2, 10, 4);
    } else if (unitId === "signal_saboteur") {
      this.world.fillTriangle(x, y - 10, x + 9, y + 7, x - 9, y + 7);
      this.world.lineStyle(2, 0xe7ceff, 1).lineBetween(x, y - 9, x + 5, y - 15);
    } else if (unitId === "ram_walker") {
      this.world.fillTriangle(x + 10, y, x - 6, y - 8, x - 6, y + 8);
      this.world.lineStyle(2, 0x3b2b15, 1).lineBetween(x - 5, y - 6, x - 10, y - 11).lineBetween(x - 5, y + 6, x - 10, y + 11);
    } else if (unitId === "skirmish_walker") {
      this.world.fillTriangle(x + 10, y, x - 8, y - 7, x - 5, y + 7);
      this.world.lineStyle(2, 0x071017, 1).lineBetween(x - 5, y - 6, x - 11, y - 10).lineBetween(x - 5, y + 6, x - 11, y + 10);
    } else if (unitId === "shield_carrier") {
      this.world.fillCircle(x, y, 6);
      this.world.lineStyle(3, 0xa9d2ff, .9).strokeCircle(x, y, 11);
    } else if (unitId === "salvage_hauler") {
      this.world.fillRoundedRect(x - 10, y - 6, 20, 12, 3);
      this.world.fillStyle(0xf2c879, 1).fillRect(x - 3, y - 11, 9, 5);
    } else if (unitId === "relay_drone") {
      this.world.strokeCircle(x, y, 9);
      this.world.fillCircle(x, y, 3);
      this.world.lineBetween(x - 12, y, x + 12, y);
    } else this.world.fillCircle(x, y, 8);
  }
  private drawZone(zone: Zone, position: OrbitscarPosition): void {
    const mode = this.bridge.getMode();
    const selected = zone === (mode === "deployment" || mode === "battle" ? this.bridge.getSelectedZone() : this.bridge.getReplay()?.input.commands.find((command) => command.type === "DEPLOY")?.payload.zone);
    this.world.fillStyle(selected ? 0x1d796e : 0x16414a, selected ? .35 : .18).fillRect(position.x - 70, position.y - 70, 140, 140);
    this.world.lineStyle(2, selected ? 0x8ee6d1 : 0x32606b, .8).strokeRect(position.x - 70, position.y - 70, 140, 140);
    if (selected) this.drawArtSprite(`approach:${zone}`, ART_TEXTURES.deployment_marker, position.x, position.y, 110, 110, .85);
  }
  // Structure position is the top-left corner of its footprint rect (the resolver's
  // structureRect), and weapon range is measured from that same corner. Draw both
  // the footprint and the range ring from the same origin so the visible footprint
  // agrees with touch, collision and acquisition.
  private drawStructure(structure: { id: string; buildingId: string; position: OrbitscarPosition; currentHealth?: number; level?: number }, deployment = false): void {
    const building = this.bridge.content.buildings[structure.buildingId];
    const maxHealth = building.maxHealth * (1 + ((structure.level ?? 1) - 1) * .25);
    const health = this.structureHealth.get(structure.id) ?? structure.currentHealth ?? maxHealth;
    const defense = building.defenseId ? this.bridge.content.defenses[building.defenseId] : undefined;
    const effectiveRange = defense ? defense.range * (1 + ((structure.level ?? 1) - 1) * .05) : 0;
    const w = building.footprint[0] * GRID;
    const h = building.footprint[1] * GRID;
    const cx = structure.position.x + w / 2;
    const cy = structure.position.y + h / 2;
    if (health > 0 && defense) {
      this.world.lineStyle(1, 0xe07878, deployment ? .5 : .22).strokeCircle(structure.position.x, structure.position.y, effectiveRange);
      if (defense.splashRadius) this.world.lineStyle(1, 0xffb45f, deployment ? .35 : .14).strokeCircle(structure.position.x, structure.position.y, defense.splashRadius);
    }
    this.drawPad(structure.position.x, structure.position.y, w, h, true);
    const textureKey = ART_TEXTURES[structure.buildingId];
    let rotation = 0;
    if (structure.buildingId === "arc_projector" && health > 0) {
      const lockedId = this.defenseLocks.get(structure.id);
      const locked = lockedId ? this.units.get(lockedId) : undefined;
      if (locked?.alive) rotation = Math.atan2(locked.position.y - cy, locked.position.x - cx) + Math.PI / 2;
    }
    if (textureKey) this.drawArtSprite(`structure:${structure.id}`, textureKey, cx, cy, w * .92, h * .92, health > 0 ? 1 : .4, rotation, health > 0 ? undefined : 0x8a6a55);
    else this.drawBuildingSilhouette(structure.buildingId, cx, cy, w, h, 0x7396a3);
    if ((structure.level ?? 1) > 1) this.drawLevelPips(structure.position.x, structure.position.y, structure.level ?? 1);
    if (health <= 0) {
      this.world.fillStyle(0x17110d, .55).fillEllipse(cx, cy, w * .9, h * .55);
      this.world.lineStyle(3, 0xff8a7a, .9).lineBetween(cx - w * .3, cy - h * .3, cx + w * .3, cy + h * .3).lineBetween(cx + w * .3, cy - h * .3, cx - w * .3, cy + h * .3);
    }
    this.world.fillStyle(0x071017, .8).fillRect(structure.position.x, structure.position.y + h + 3, w, 6);
    this.world.fillStyle(health > 0 ? 0x8ee6d1 : 0xe07878, 1).fillRect(structure.position.x, structure.position.y + h + 3, w * Math.max(0, Math.min(1, health / maxHealth)), 6);
  }
}

export { ARENA };
