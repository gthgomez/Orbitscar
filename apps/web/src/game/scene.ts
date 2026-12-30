import Phaser from "phaser";
import type { OrbitscarContent } from "@orbitscar/content";
import type { ColonyState, OrbitscarBattleEvent, OrbitscarBattleResult, OrbitscarPosition } from "@orbitscar/simulation";
import { type GameMode, type ReplayState, type Zone, zonePositions, cameraCenter, cameraZoom } from "../state/game-session.js";

const ARENA = { width: 1200, height: 800 };
const GRID = 40;
// Every texture below must declare explicit width/height in its SVG file.
// Phaser rasterizes dimension-less SVGs to opaque black squares: the files
// load with HTTP 200 and textures.exists() is true, yet nothing is drawn.
// Blender-lit sprite layers (First Light 2.0 P1/P2; scripts/blender/orbitscar_models.py).
// Buildings draw base + animatable head/core layers with identical framing;
// tracking heads are framed with their pivot at canvas center. Blender models
// face down-screen at rest, so yaw rotation is atan2(dy,dx) - PI/2 (not +PI/2).
const BUILDING_BASE: Record<string, string> = {
  command_relay: "orbitscar-command-relay-base",
  matter_extractor: "orbitscar-matter-extractor",
  drop_cradle: "orbitscar-drop-cradle",
  arc_projector: "orbitscar-arc-projector-base",
  scatter_coil: "orbitscar-scatter-coil-base",
  snare_lattice: "orbitscar-snare-lattice-base",
};
const BUILDING_HEAD: Record<string, string> = {
  command_relay: "orbitscar-command-relay-core",
  arc_projector: "orbitscar-arc-projector-head",
  scatter_coil: "orbitscar-scatter-coil-head",
  snare_lattice: "orbitscar-snare-lattice-head",
};
const UNIT_TEXTURES: Record<string, string> = {
  line_rigger: "orbitscar-line-rigger",
  pulse_marksman: "orbitscar-pulse-marksman",
  salvage_hauler: "orbitscar-salvage-hauler",
  ram_walker: "orbitscar-ram-walker",
  needle_drone: "orbitscar-needle-drone",
};
const UNIT_POSE_B: Record<string, string> = {
  line_rigger: "orbitscar-line-rigger-pose-b",
  ram_walker: "orbitscar-ram-walker-pose-b",
};
const PNG_PATHS: Record<string, string> = {
  "orbitscar-command-relay-base": "/art/orbitscar/command-relay-base.png",
  "orbitscar-command-relay-core": "/art/orbitscar/command-relay-core.png",
  "orbitscar-arc-projector-base": "/art/orbitscar/arc-projector-base.png",
  "orbitscar-arc-projector-head": "/art/orbitscar/arc-projector-head.png",
  "orbitscar-scatter-coil-base": "/art/orbitscar/scatter-coil-base.png",
  "orbitscar-scatter-coil-head": "/art/orbitscar/scatter-coil-head.png",
  "orbitscar-snare-lattice-base": "/art/orbitscar/snare-lattice-base.png",
  "orbitscar-snare-lattice-head": "/art/orbitscar/snare-lattice-head.png",
  "orbitscar-matter-extractor": "/art/orbitscar/matter-extractor.png",
  "orbitscar-matter-extractor-extended": "/art/orbitscar/matter-extractor-extended.png",
  "orbitscar-drop-cradle": "/art/orbitscar/drop-cradle.png",
  "orbitscar-line-rigger": "/art/orbitscar/line-rigger.png",
  "orbitscar-line-rigger-pose-b": "/art/orbitscar/line-rigger-pose-b.png",
  "orbitscar-pulse-marksman": "/art/orbitscar/pulse-marksman.png",
  "orbitscar-salvage-hauler": "/art/orbitscar/salvage-hauler.png",
  "orbitscar-ram-walker": "/art/orbitscar/ram-walker.png",
  "orbitscar-ram-walker-pose-b": "/art/orbitscar/ram-walker-pose-b.png",
  "orbitscar-needle-drone": "/art/orbitscar/needle-drone.png",
};
const SVG_PATHS: Record<string, string> = {
  "orbitscar-deployment-marker": "/art/orbitscar/deployment-marker.svg",
  "orbitscar-backdrop-colony": "/art/orbitscar/backdrop-colony.svg",
  "orbitscar-backdrop-hostile": "/art/orbitscar/backdrop-hostile.svg",
};
// Display sizes (world px) are deliberately larger than collision/touch
// footprints: the Blender models occupy ~65% of their sprite canvas, and the
// reference machines overflow their cells. Selection/pads still use true
// footprints, so readability grows without changing gameplay geometry.
const UNIT_SIZE: Record<string, { width: number; height: number }> = {
  line_rigger: { width: 46, height: 46 },
  pulse_marksman: { width: 44, height: 44 },
  salvage_hauler: { width: 58, height: 44 },
  ram_walker: { width: 66, height: 66 },
  needle_drone: { width: 46, height: 46 },
};
export type SceneBridge = { content: OrbitscarContent; getMode: () => GameMode; getColony: () => ColonyState; getBuildMode: () => string | undefined; getSelectedBuildingId: () => string | undefined; getSelectedZone: () => Zone; getTargetStructures: () => Array<{ id: string; buildingId: string; position: OrbitscarPosition; currentHealth?: number; level?: number }>; getReplay: () => ReplayState | undefined; isReducedMotion: () => boolean; setPreview: (position?: OrbitscarPosition) => void; selectBuilding: (id?: string) => void; selectZone: (zone: Zone) => void; placeBuilding: (position: OrbitscarPosition) => void; onFrame: (now: number) => void };

type UnitView = { position: OrbitscarPosition; health: number; alive: boolean; facingId?: string; lastDamageTick: number; lastMoveTick: number; lastAttackTick: number; destroyedTick?: number };
type ShotView = { tick: number; from: OrbitscarPosition; to: OrbitscarPosition; hostile: boolean; kind: string };

export class OrbitscarScene extends Phaser.Scene {
  private world!: Phaser.GameObjects.Graphics;
  private bridge!: SceneBridge;
  private dragStart?: { x: number; y: number; scrollX: number; scrollY: number };
  private pinchDistance?: number;
  private preview?: OrbitscarPosition;
  private drawCount = 0;
  private lastCameraMode?: GameMode;
  private units = new Map<string, UnitView>();
  private structureHealth = new Map<string, number>();
  private defenseLocks = new Map<string, string>();
  private defenseFireTick = new Map<string, number>();
  private structureImpactTick = new Map<string, number>();
  private artSprites = new Map<string, Phaser.GameObjects.Image>();
  private colonyBackdrop?: Phaser.GameObjects.Image;
  private hostileBackdrop?: Phaser.GameObjects.Image;
  private seenBuildings = new Map<string, number>();
  private constructionPulses = new Map<string, number>();
  constructor(bridge: SceneBridge) { super("OrbitscarScene"); this.bridge = bridge; }
  preload(): void {
    for (const [key, path] of Object.entries(PNG_PATHS)) this.load.image(key, path);
    for (const [key, path] of Object.entries(SVG_PATHS)) this.load.svg(key, path);
  }
  create(): void {
    // Test hook (also useful for perf diagnosis): world redraw count per unit time + renderer kind.
    const hooks = globalThis as unknown as { __orbitscarDrawCount?: () => number; __orbitscarWebGL?: () => boolean };
    hooks.__orbitscarDrawCount = () => this.drawCount;
    hooks.__orbitscarWebGL = () => this.sys.game.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer;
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
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => { const point = this.worldPoint(pointer); this.preview = point; this.bridge.setPreview(point); if (this.input.pointer1.isDown && this.input.pointer2.isDown) { const distance = this.pointerDistance(); if (this.pinchDistance && distance > 0) this.cameras.main.setZoom(Phaser.Math.Clamp(this.cameras.main.zoom * (distance / this.pinchDistance), .35, 2)); this.pinchDistance = distance; return; } if (!this.dragStart || !pointer.isDown) return; this.cameras.main.scrollX = this.dragStart.scrollX - (pointer.x - this.dragStart.x) / this.cameras.main.zoom; this.cameras.main.scrollY = this.dragStart.scrollY - (pointer.y - this.dragStart.y) / this.cameras.main.zoom; });
    this.input.on("pointerup", (pointer: Phaser.Input.Pointer) => { const wasTap = this.dragStart !== undefined && Math.abs(pointer.x - this.dragStart.x) < 8 && Math.abs(pointer.y - this.dragStart.y) < 8; const point = this.worldPoint(pointer); this.dragStart = undefined; if (!this.input.pointer1.isDown || !this.input.pointer2.isDown) this.pinchDistance = undefined; if (!wasTap) return; if (this.bridge.getMode() === "colony") this.colonyClick(point); else if (this.bridge.getMode() === "deployment") this.battleClick(point); });
    this.input.on("wheel", (_pointer: Phaser.Input.Pointer, _objects: Phaser.GameObjects.GameObject[], _dx: number, dy: number) => this.cameras.main.setZoom(Phaser.Math.Clamp(this.cameras.main.zoom - dy * .001, .35, 2)));
    this.scale.on("resize", () => this.updateCameraZoom());
    this.draw();
  }
  update(): void {
    if (this.lastCameraMode !== this.bridge.getMode()) { this.lastCameraMode = this.bridge.getMode(); this.updateCameraZoom(); }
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
    const mode = this.bridge.getMode();
    this.lastCameraMode = mode;
    this.cameras.main.setZoom(cameraZoom(this.scale.width, this.scale.height, mode));
    const center = cameraCenter(this.scale.width, this.scale.height, mode);
    this.cameras.main.centerOn(center.x, center.y);
  }
  private colonyClick(point: OrbitscarPosition): void { const buildMode = this.bridge.getBuildMode(); if (buildMode) { this.bridge.placeBuilding({ x: Math.round((point.x - 20) / GRID) * GRID, y: Math.round((point.y - 20) / GRID) * GRID }); return; } const colony = this.bridge.getColony(); const hit = [...colony.buildings].reverse().find((building) => { const footprint = this.bridge.content.buildings[building.buildingId].footprint; return point.x >= building.position.x && point.x <= building.position.x + footprint[0] * GRID && point.y >= building.position.y && point.y <= building.position.y + footprint[1] * GRID; }); this.bridge.selectBuilding(hit?.id); }
  private battleClick(point: OrbitscarPosition): void { const hit = (Object.entries(zonePositions) as [Zone, OrbitscarPosition][]).find(([, position]) => Math.abs(point.x - position.x) < 80 && Math.abs(point.y - position.y) < 80); if (hit) this.bridge.selectZone(hit[0]); }
  private applyEvents(events: OrbitscarBattleEvent[], replay: ReplayState): { shots: ShotView[]; currentTick: number; ability?: { tick: number; targetId?: string } } {
    this.units.clear(); this.structureHealth.clear(); this.defenseLocks.clear(); this.defenseFireTick.clear(); this.structureImpactTick.clear();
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
        const unit = this.units.get(event.entityId) ?? { position: event.position ?? { x: 0, y: 0 }, health: this.bridge.content.units[unitId].health, alive: true, lastDamageTick: -100, lastMoveTick: -100, lastAttackTick: -100 };
        if (event.position) unit.position = { ...event.position };
        if (event.remainingHealth !== undefined) unit.health = event.remainingHealth;
        if (event.type === "unit_moved") unit.lastMoveTick = event.tick;
        if (event.type === "unit_attacked") unit.lastAttackTick = event.tick;
        if (event.type === "unit_damaged" || event.type === "unit_destroyed") unit.lastDamageTick = event.tick;
        if (event.type === "unit_destroyed") { unit.alive = false; unit.destroyedTick = event.tick; }
        if (event.targetId && (event.type === "unit_moved" || event.type === "unit_attacked")) unit.facingId = event.targetId;
        this.units.set(event.entityId, unit);
      } else if (event.entityId && event.remainingHealth !== undefined) this.structureHealth.set(event.entityId, event.remainingHealth);
      if (event.type === "defense_fired" && event.entityId && event.targetId) {
        this.defenseFireTick.set(event.entityId, event.tick);
        const from = structureCenter(event.entityId); const to = this.units.get(event.targetId)?.position;
        const structure = replay.input.structures.find((entry) => entry.id === event.entityId);
        const defenseId = structure ? this.bridge.content.buildings[structure.buildingId]?.defenseId : undefined;
        if (from && to) shots.push({ tick: event.tick, from: { ...from }, to: { ...to }, hostile: true, kind: defenseId ?? "defense" });
      }
      if ((event.type === "defense_damaged" || event.type === "defense_destroyed") && event.entityId) this.structureImpactTick.set(event.entityId, event.tick);
      if (event.type === "unit_attacked" && event.entityId && event.targetId) { const from = this.units.get(event.entityId)?.position; const to = structureCenter(event.targetId); if (from && to) shots.push({ tick: event.tick, from: { ...from }, to: { ...to }, hostile: false, kind: event.entityId.split("#")[0] }); }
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
    // Light veil over the painted backdrop (planet/ring at home, copper wrecks at
    // Cinder) so the sky and deck edge stay visible behind play instead of flattening
    // to a dark grid; gameplay contrast comes from the deck plate drawn below.
    this.world.fillStyle(homeView ? 0x0a1a21 : 0x140f0c, homeView ? .30 : .36).fillRect(0, 0, ARENA.width, ARENA.height);
    this.world.lineStyle(1, homeView ? 0x17323c : 0x2e211b, .55);
    for (let x = 0; x <= ARENA.width; x += GRID) this.world.lineBetween(x, 0, x, ARENA.height);
    for (let y = 0; y <= ARENA.height; y += GRID) this.world.lineBetween(0, y, ARENA.width, y);
    this.drawDeckDecor(homeView);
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
  /** Visible upgrade alteration: ochre corner brackets at level 2, a second pale inner set at level 3+. */
  private drawLevelTrim(x: number, y: number, w: number, h: number, level: number): void {
    if (level < 2) return;
    const bracket = (inset: number, color: number, len: number) => {
      this.world.lineStyle(3, color, .95);
      for (const [cx, cy, sx, sy] of [[x + inset, y + inset, 1, 1], [x + w - inset, y + inset, -1, 1], [x + inset, y + h - inset, 1, -1], [x + w - inset, y + h - inset, -1, -1]] as const) {
        this.world.lineBetween(cx, cy, cx + sx * len, cy).lineBetween(cx, cy, cx, cy + sy * len);
      }
    };
    bracket(4, 0xf2c879, 16);
    if (level >= 3) bracket(11, 0xf5efdd, 12);
  }
  /**
   * Layered Blender building art: static base + animatable head/core layer.
   * Relay core pulses, extractor pistons swap frames under load, defense heads
   * yaw to their lock and recoil on firing — all tick/time based, reduced-motion
   * pauses the extras without hiding the machine's identity or health.
   */
  private drawBuildingArt(buildingId: string, instanceId: string, x: number, y: number, w: number, h: number, opts: { alpha?: number; tint?: number; scale?: number; headRotation?: number; recoil?: { x: number; y: number }; level?: number } = {}): boolean {
    const baseKey = BUILDING_BASE[buildingId];
    const cx = x + w / 2, cy = y + h / 2;
    if (!baseKey || !this.textures.exists(baseKey)) return false;
    const alpha = opts.alpha ?? 1;
    const scale = opts.scale ?? 1;
    const dw = w * 1.18 * scale, dh = h * 1.18 * scale;
    const reduced = this.bridge.isReducedMotion();
    const destroyed = opts.alpha !== undefined && opts.alpha < 0.6;
    let key = baseKey;
    if (buildingId === "matter_extractor" && !destroyed && !reduced && Math.floor(this.time.now / 700) % 2 === 1) key = "orbitscar-matter-extractor-extended";
    this.drawArtSprite(`b:${instanceId}`, key, cx, cy, dw, dh, alpha, 0, opts.tint);
    const headKey = BUILDING_HEAD[buildingId];
    if (headKey && this.textures.exists(headKey)) {
      let hs = 1;
      if (buildingId === "command_relay" && !destroyed && !reduced) hs = 1 + .045 * Math.sin(this.time.now / 620);
      const hx = cx + (opts.recoil?.x ?? 0), hy = cy + (opts.recoil?.y ?? 0);
      this.drawArtSprite(`h:${instanceId}`, headKey, hx, hy, dw * hs, dh * hs, alpha, opts.headRotation ?? 0, opts.tint);
    }
    this.drawLevelTrim(x, y, w, h, opts.level ?? 1);
    return true;
  }
  /**
   * Shipyard deck dressing (First Light 2.0 P3): thick plate with seams, a lit
   * south lip, perimeter clutter away from the playable center, a recessed
   * workshop + gantry crane at home, and wreck/scorch dressing at Cinder Yard.
   * Decorative geometry only — nothing here is selectable or collidable, and it
   * sits at the arena perimeter so it never imitates a building or a rule.
   */
  private drawDeckDecor(homeView: boolean): void {
    const reduced = this.bridge.isReducedMotion();
    const now = this.time.now;
    // Deck plate + stronger major seams every 5 cells.
    this.world.fillStyle(homeView ? 0x182a33 : 0x2a1e16, .5).fillRoundedRect(36, 36, ARENA.width - 72, ARENA.height - 72, 14);
    this.world.lineStyle(3, homeView ? 0x33525e : 0x57402e, .8).strokeRoundedRect(36, 36, ARENA.width - 72, ARENA.height - 72, 14);
    this.world.lineStyle(2, homeView ? 0x2a4a54 : 0x453322, .65);
    for (let x = 196; x < ARENA.width - 36; x += 200) this.world.lineBetween(x, 36, x, ARENA.height - 36);
    for (let y = 196; y < ARENA.height - 36; y += 200) this.world.lineBetween(36, y, ARENA.width - 36, y);
    // South lip: thick edge band with girder stripes and warm work lamps.
    this.world.fillStyle(homeView ? 0x101f27 : 0x1d140e, .9).fillRect(36, ARENA.height - 64, ARENA.width - 72, 28);
    this.world.lineStyle(2, homeView ? 0x87a7b2 : 0xc98a4a, .8).lineBetween(36, ARENA.height - 64, ARENA.width - 36, ARENA.height - 64);
    this.world.fillStyle(homeView ? 0xc98a2e : 0x8a5a2e, .8);
    for (let x = 76; x < ARENA.width - 60; x += 96) this.world.fillRect(x, ARENA.height - 60, 34, 4);
    this.world.fillStyle(0xf2c879, .95);
    for (let x = 116; x < ARENA.width - 60; x += 160) this.world.fillCircle(x, ARENA.height - 52, 3);
    // Perimeter clutter: crates and tanks in the NE/NW corners, clear of play.
    const clutter = (x0: number, y0: number, flip: number) => {
      this.world.fillStyle(0x51656d, .85).fillRect(x0, y0, 30, 20).fillRect(x0 + flip * 34, y0 + 8, 22, 16);
      this.world.lineStyle(2, 0x0b1115, .8).strokeRect(x0, y0, 30, 20);
      this.world.fillStyle(0x87a7b2, .8).fillCircle(x0 + flip * 52, y0 + 14, 11);
      this.world.lineStyle(2, 0x0b1115, .8).strokeCircle(x0 + flip * 52, y0 + 14, 11);
    };
    clutter(64, 52, 1);
    clutter(ARENA.width - 150, 52, -1);
    if (homeView) {
      // Recessed workshop bay in the south lip with a gantry crane + hanging crate.
      this.world.fillStyle(0x0a171d, .92).fillRect(96, 668, 300, 72);
      this.world.lineStyle(2, 0xc98a2e, .9).strokeRect(96, 668, 300, 72);
      this.world.lineStyle(5, 0x8a6a2e, .95);
      this.world.lineBetween(150, 596, 150, 672).lineBetween(336, 596, 336, 672).lineBetween(150, 596, 336, 596);
      const sway = reduced ? 0 : Math.sin(now / 900) * 5;
      this.world.lineStyle(2, 0xd8c48a, .9).lineBetween(243, 596, 243 + sway, 636);
      this.world.fillStyle(0x87a7b2, .95).fillRect(228 + sway, 636, 30, 22);
      this.world.fillStyle(0xf2c879, .9).fillCircle(243 + sway, 640, 3);
      // Tiny maintenance crawlers patrolling the plinth edge (scale/activity cue).
      const patrol = (t: number, span: number) => { const p = (t % (span * 2)) / span; return p < 1 ? p : 2 - p; };
      const bot = (x: number, y: number) => {
        this.world.fillStyle(0xd8d2bd, 1).fillRoundedRect(x - 6, y - 4, 12, 8, 2);
        this.world.fillStyle(0xffb45f, 1).fillCircle(x, y - 1, 2);
        this.world.lineStyle(1, 0x0b1115, .9);
        for (const dx of [-4, 0, 4]) this.world.lineBetween(x + dx, y + 4, x + dx - 2, y + 7);
      };
      if (reduced) { bot(180, 112); bot(782, 210); }
      else { bot(120 + patrol(now / 55, 640) * 640, 112); bot(782, 140 + patrol(now / 47 + 300, 520) * 520); }
    } else {
      // Cinder Yard dressing: wrecked hull sections in the corners, scorch pools,
      // a dead gantry silhouette. Distinct from playable structures by shape/alpha.
      this.world.fillStyle(0x2c211b, .85);
      this.world.fillTriangle(36, ARENA.height - 36, 210, ARENA.height - 36, 120, ARENA.height - 120);
      this.world.fillTriangle(ARENA.width - 36, ARENA.height - 36, ARENA.width - 230, ARENA.height - 36, ARENA.width - 140, ARENA.height - 130);
      this.world.lineStyle(3, 0x6e4a33, .9).lineBetween(60, ARENA.height - 90, 180, ARENA.height - 60).lineBetween(ARENA.width - 190, ARENA.height - 70, ARENA.width - 60, ARENA.height - 100);
      this.world.fillStyle(0x17110d, .5).fillEllipse(360, 640, 260, 56).fillEllipse(820, 180, 300, 62).fillEllipse(640, 420, 200, 44);
      this.world.lineStyle(4, 0x4a3626, .8).lineBetween(56, 36, 56, 150).lineBetween(150, 36, 150, 120).lineBetween(56, 84, 210, 64);
    }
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
      const grow = reduced || age > 380 ? 1 : .9 + .1 * Math.min(1, age / 380);
      const drawn = this.drawBuildingArt(building.buildingId, building.id, building.position.x, building.position.y, w, h, { alpha: destroyed ? .35 : 1, tint: destroyed ? 0x777777 : undefined, scale: grow, level: building.level });
      if (!drawn) this.drawBuildingSilhouette(building.buildingId, cx, cy, w, h, 0x7396a3);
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
      if (!this.drawBuildingArt(buildMode, "placement-preview", gx, gy, gw, gh, { alpha: .55 })) this.drawBuildingSilhouette(buildMode, gx + gw / 2, gy + gh / 2, gw, gh, 0x7396a3);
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
      // at the real victim) instead of throttling whole-frame redraws, and simplifies
      // the Arc bolt to a straight beam. Each weapon keeps a distinct shape: Arc is a
      // jagged blue bolt, Scatter an amber 3-round fan, Marksmen a cyan beam.
      const reducedBattle = this.bridge.isReducedMotion();
      const hash01 = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
      for (const shot of shots) {
        const age = currentTick - shot.tick;
        if (age < 0 || age > (reducedBattle ? 3 : 6)) continue;
        const alpha = reducedBattle ? .85 : .95 - age * .13;
        const dx = shot.to.x - shot.from.x, dy = shot.to.y - shot.from.y;
        const len = Math.hypot(dx, dy) || 1;
        const px = -dy / len, py = dx / len;
        if (shot.kind === "arc_projector") {
          if (reducedBattle) {
            this.world.lineStyle(3, 0x7ee8ff, alpha).lineBetween(shot.from.x, shot.from.y, shot.to.x, shot.to.y);
          } else {
            this.world.lineStyle(2, 0x7ee8ff, alpha);
            this.world.beginPath();
            this.world.moveTo(shot.from.x, shot.from.y);
            for (let s = 1; s <= 4; s += 1) {
              const t = s / 5;
              const off = (hash01(shot.tick * 7 + s * 13) - .5) * 26;
              this.world.lineTo(shot.from.x + dx * t + px * off, shot.from.y + dy * t + py * off);
            }
            this.world.lineTo(shot.to.x, shot.to.y);
            this.world.strokePath();
            this.world.lineStyle(1, 0xeafcff, alpha).lineBetween(shot.from.x, shot.from.y, shot.to.x, shot.to.y);
          }
        } else if (shot.kind === "scatter_coil") {
          this.world.lineStyle(2, 0xffb45f, alpha).lineBetween(shot.from.x, shot.from.y, shot.to.x, shot.to.y);
          if (!reducedBattle) {
            for (const side of [-1, 1]) {
              const mx = shot.from.x + dx * .72 + px * side * 22, my = shot.from.y + dy * .72 + py * side * 22;
              this.world.lineStyle(2, 0xffb45f, alpha * .75).lineBetween(shot.from.x, shot.from.y, mx, my);
            }
          }
        } else if (shot.kind === "snare_lattice") {
          this.world.lineStyle(2, 0x8ee6d1, alpha).lineBetween(shot.from.x, shot.from.y, shot.to.x, shot.to.y);
          this.world.lineStyle(1, 0x8ee6d1, alpha * .7).lineBetween(shot.to.x - px * 9, shot.to.y - py * 9, shot.to.x + px * 9, shot.to.y + py * 9);
        } else if (shot.hostile) {
          this.world.lineStyle(2, 0xffb45f, alpha).lineBetween(shot.from.x, shot.from.y, shot.to.x, shot.to.y);
        } else if (shot.kind === "pulse_marksman") {
          this.world.lineStyle(2, 0x9be8ff, alpha).lineBetween(shot.from.x, shot.from.y, shot.to.x, shot.to.y);
          this.world.fillStyle(0xeafcff, alpha).fillCircle(shot.to.x, shot.to.y, 3);
        } else {
          // Friendly short-range fire: a stub tracer covering the first 65% of the
          // line, so a Rigger's poke never looks like a Marksman's beam.
          this.world.lineStyle(2, 0xffc98a, alpha).lineBetween(shot.from.x, shot.from.y, shot.from.x + dx * .65, shot.from.y + dy * .65);
        }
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
        const textureKey = UNIT_TEXTURES[unitId];
        // Blender sprites carry a baked cast shadow; silhouette-only units keep the ellipse.
        if (!textureKey || !this.textures.exists(textureKey)) this.world.fillStyle(0x000000, .35).fillEllipse(unit.position.x, unit.position.y + size.height * .32, size.width * .95, size.height * .3);
        let rotation = 0;
        let faceDx = 0, faceDy = 1;
        if (unit.facingId) {
          const target = structures.find((entry) => entry.id === unit.facingId);
          if (target) {
            const fp = this.bridge.content.buildings[target.buildingId].footprint;
            const tx = target.position.x + fp[0] * GRID / 2 - unit.position.x, ty = target.position.y + fp[1] * GRID / 2 - unit.position.y;
            const tl = Math.hypot(tx, ty) || 1;
            faceDx = tx / tl; faceDy = ty / tl;
            // Blender art faces down-screen at rest: yaw = atan2(dy,dx) - PI/2.
            rotation = Math.atan2(ty, tx) - Math.PI / 2;
          }
        }
        const moving = currentTick - unit.lastMoveTick <= 2;
        const bobY = !this.bridge.isReducedMotion() && moving ? Math.sin(currentTick * 1.4) * 1.6 : 0;
        const recoilAge = currentTick - unit.lastAttackTick;
        const recoil = !this.bridge.isReducedMotion() && recoilAge >= 0 && recoilAge <= 2 ? (1 - recoilAge / 3) * 2.5 : 0;
        const ux = unit.position.x - faceDx * recoil, uy = unit.position.y - faceDy * recoil + bobY;
        const poseB = UNIT_POSE_B[unitId];
        const usePoseB = poseB !== undefined && moving && Math.floor(currentTick / 5) % 2 === 1;
        const flash = !this.bridge.isReducedMotion() && currentTick - unit.lastDamageTick <= 4;
        if (textureKey && this.textures.exists(textureKey)) this.drawArtSprite(`unit:${id}`, usePoseB ? poseB : textureKey, ux, uy, size.width, size.height, 1, rotation, flash ? 0xffd9a8 : undefined);
        else this.drawUnitSilhouette(unitId, unit.position);
        // Muzzle flash at the weapon tip on the firing tick(s); impact sparks on damage.
        if (!this.bridge.isReducedMotion() && recoilAge >= 0 && recoilAge <= 1 && unit.alive) {
          const tipX = ux + faceDx * size.width * .55, tipY = uy + faceDy * size.height * .55;
          this.world.lineStyle(2, unitId === "pulse_marksman" ? 0x9be8ff : 0xffc98a, .95);
          const perpX = -faceDy, perpY = faceDx;
          for (const s of [-1, 0, 1]) this.world.lineBetween(tipX, tipY, tipX + faceDx * 9 + perpX * s * 6, tipY + faceDy * 9 + perpY * s * 6);
        }
        const damageAge = currentTick - unit.lastDamageTick;
        if (unit.alive && damageAge >= 0 && damageAge <= 3) {
          if (this.bridge.isReducedMotion()) {
            this.world.lineStyle(2, 0xffb45f, .9).strokeCircle(ux, uy, 13);
          } else {
            const fade = 1 - damageAge / 4;
            this.world.lineStyle(2, 0xffd9a8, fade);
            for (const a of [0.6, 2.2, 3.8, 5.4]) this.world.lineBetween(ux + Math.cos(a) * 6, uy + Math.sin(a) * 6, ux + Math.cos(a) * 13, uy + Math.sin(a) * 13);
          }
        }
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
    if (selected) this.drawArtSprite(`approach:${zone}`, "orbitscar-deployment-marker", position.x, position.y, 110, 110, .85);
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
    // Tracking heads yaw to their current lock (Blender art faces down-screen at
    // rest) and recoil briefly opposite the shot on the firing ticks.
    let headRotation = 0;
    let recoil: { x: number; y: number } | undefined;
    const lockedId = this.defenseLocks.get(structure.id);
    const locked = lockedId ? this.units.get(lockedId) : undefined;
    if (health > 0 && locked?.alive) {
      const dx = locked.position.x - cx, dy = locked.position.y - cy;
      const dist = Math.hypot(dx, dy) || 1;
      headRotation = Math.atan2(dy, dx) - Math.PI / 2;
      const firedAt = this.defenseFireTick.get(structure.id);
      const currentTick = this.bridge.getReplay()?.currentTick ?? 0;
      if (firedAt !== undefined && !this.bridge.isReducedMotion() && currentTick - firedAt >= 0 && currentTick - firedAt <= 2) {
        const amt = (1 - (currentTick - firedAt) / 3) * 3;
        recoil = { x: -(dx / dist) * amt, y: -(dy / dist) * amt };
      }
    }
    const drawn = this.drawBuildingArt(structure.buildingId, structure.id, structure.position.x, structure.position.y, w, h, { alpha: health > 0 ? 1 : .4, tint: health > 0 ? 0xd9c1a8 : 0x8a6a55, headRotation, recoil, level: structure.level ?? 1 });
    if (!drawn) this.drawBuildingSilhouette(structure.buildingId, cx, cy, w, h, 0x7396a3);
    // Impact spark at the struck structure (steady ring in reduced motion).
    const impactAt = this.structureImpactTick.get(structure.id);
    const replayTick = this.bridge.getReplay()?.currentTick ?? 0;
    if (health > 0 && impactAt !== undefined && replayTick - impactAt >= 0 && replayTick - impactAt <= 3) {
      if (this.bridge.isReducedMotion()) this.world.lineStyle(2, 0xffb45f, .9).strokeCircle(cx, cy, Math.min(w, h) * .3);
      else {
        const fade = 1 - (replayTick - impactAt) / 4;
        this.world.lineStyle(2, 0xffd9a8, fade);
        for (const a of [0.4, 1.9, 3.4, 4.9, 5.9]) this.world.lineBetween(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10, cx + Math.cos(a) * 20, cy + Math.sin(a) * 20);
      }
    }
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
