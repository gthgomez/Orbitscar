// The client stores marks, never edited balance data. Rebuild a battle's stats
// from the saved roster revision so a later purchase cannot change a replay.
export const chassis = [
  "line_rigger",
  "pulse_marksman",
  "needle_drone",
  "ram_walker",
  "salvage_hauler",
  "shield_carrier",
];
export const guns = ["arc_projector", "scatter_coil", "snare_lattice"];
export const mark = (n) => ["I", "II", "III", "IV", "V"][n - 1];
export const frame = (i, l) => "unit" + i + (l > 1 ? "m" + l : "");
export function vehicleStats(c, i, l) {
  const d = c.units[chassis[i]],
    n = l - 1;
  return {
    ...d,
    health: Math.round(d.health * (1 + n * 0.2)),
    power: d.power + n * (i === 3 ? 1.5 : i === 5 ? 0.5 : 0.75),
  };
}
export function revised(c, levels) {
  if (!levels || levels.every((l) => l === 1)) return c;
  let units = { ...c.units };
  for (let [i, id] of chassis.entries())
    units[id] = vehicleStats(c, i, levels[i]);
  return { ...c, units };
}
export function defenseStats(c, id, l, doctrine = "none") {
  const v = c.defenses[id],
    a = c.doctrines[doctrine],
    n = l - 1;
  return {
    health:
      c.buildings[id].maxHealth * (1 + n * 0.25) * a.defenseHealthMultiplier,
    range: v.range * (1 + n * 0.05),
    damage: v.damage * (1 + n * 0.15) * a.defenseDamageMultiplier,
  };
}
export function priceFor(c, id, level) {
  const i = chassis.indexOf(id),
    b = c.buildings[id];
  if (level < 1 || level > (b ? 4 : 2) || !Number.isInteger(level))
    throw Error("Already fully upgraded");
  const fee = b
    ? [b.cost.alloy, b.cost.volatile, b.cost.signal]
    : [65 + 10 * c.units[chassis[i]].capacity, 28 + 2 * i, 14 + 2 * i];
  return fee.map((v) => Math.ceil(v * [1, 1.5, 2, 2.5][level - 1]));
}
export function refit(c, s, unit, site, spec) {
  const veh = unit != null;
  if (
    veh
      ? !chassis[unit]
      : !site || !s.buildings.includes(site) || !guns.includes(site.buildingId)
  )
    return false;
  const l = veh ? s.marks[unit] : site.level;
  if (!Number.isInteger(l) || l < 1 || l >= (veh ? 3 : 5)) return false;
  if (!veh && l === 3 && !["A", "B"].includes(spec)) return false;
  const p = priceFor(c, veh ? chassis[unit] : site.buildingId, l);
  if (p.some((n, i) => s.cash[i] < n)) return false;
  s.cash = s.cash.map((n, i) => n - p[i]);
  if (veh) s.marks[unit]++;
  else {
    if (l === 3) site.specialization = spec;
    site.level++;
    delete site.currentHealth;
  }
  return true;
}
