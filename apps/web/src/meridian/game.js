import { paintVehicle, paintDistrict } from "./presentation.js";
import { makeSound } from "./sound.js";
import sockets from "./tower-sockets.json";
import {
  chassis,
  guns,
  frame,
  mark,
  revised,
  vehicleStats,
  defenseStats,
  refit,
  priceFor,
} from "./progression.js";
import { terrain } from "./terrain.js";
import {
  resolveOrbitscarBattle as resolve,
  appendOrbitscarCommand as append,
  validateOrbitscarInput as validate,
} from "@orbitscar/simulation/meridian";
import { parseOrbitscarContent } from "@orbitscar/content";
import raw from "@orbitscar/content/data/orbitscar-v0/balance.json" with { type: "json" };
import "./style.css";
const audio = makeSound();
let intel = false,
  order = null,
  outro = 0;

// Vite fingerprints the sprite files in production. Keep URL imports out of classic.
const images = import.meta.glob("./art/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
});
// Keep dormant poses encoded until the first draw. Decoding the entire library
// on every navigation gave even a fresh colony a battle-sized working set.
function loadArt() {
  let loaded = 0;
  const entries = Object.entries(images);
  return Promise.all(
    entries.map(
      ([path, url]) =>
        new Promise((resolve, reject) => {
          const id = path.substring(
            path.lastIndexOf("/") + 1,
            path.lastIndexOf("."),
          );
          const image = new Image();
          image.onload = () => {
            image.onload = image.onerror = null;
            art[id] = image;
            loaded++;
            if (loaded % 12 === 0)
              $("#alert").textContent =
                "Loading Kestrel Basin… " +
                Math.floor((100 * loaded) / entries.length) +
                "%";
            resolve();
          };
          image.onerror = () =>
            reject(new Error("Missing Meridian artwork " + id));
          image.src = url;
        }),
    ),
  );
}
const C = parseOrbitscarContent(raw),
  B = Object.keys(C.buildings),
  U = chassis,
  res = ["alloy", "volatile", "signal"],
  keys = Object.keys(C.encounters);
const names = [
    "Command Spire",
    "Flux Wells",
    "Drop Foundry",
    "Storm Lance",
    "Barrage Nest",
    "Veil Array",
  ],
  jobs = [
    "Colony core • unlocks research",
    "Produces supplies every 15s",
    "Increases garrison capacity",
    "Precision fire • range 260",
    "Cluster fire • range 190",
    "Air defense • range 220",
  ];
const unitNames = ["Rigger", "Marksman", "Needle", "Ram", "Hauler", "Aegis"],
  clamp = (x, l, h) => Math.max(l, Math.min(h, x)),
  sum = (a) => a.reduce((x, y) => x + y, 0);
const $ = (q) => document.querySelector(q),
  canvas = $("canvas"),
  g = canvas.getContext("2d"),
  art = {},
  storeKey = "orbitscar.meridian.v1";
const base = (i, x, y, l = 1, id = "p" + x + "_" + y) => ({
  id,
  buildingId: B[i],
  position: { x, y },
  level: l,
});
const initial = () => ({
  marks: Array(6).fill(1),
  cash: [760, 365, 185],
  army: [6, 0, 0, 0, 0, 0],
  commander: "mara_voss",
  doctrine: "none",
  won: [],
  seq: 0,
  last: null,
  active: null,
  stamp: Date.now(),
  low: matchMedia("(prefers-reduced-motion: reduce)").matches,
  buildings: [
    [0, 520, 320],
    [1, 320, 240],
    [1, 440, 120],
    [1, 240, 360],
    [2, 760, 320],
    [2, 680, 160],
    [2, 840, 440],
    [3, 400, 400],
    [3, 600, 560],
    [3, 520, 80],
    [3, 920, 280],
    [3, 240, 200],
    [4, 400, 560],
    [4, 720, 480],
    [4, 640, 280],
    [4, 320, 480],
    [4, 800, 240],
    [4, 520, 480],
    [4, 840, 160],
    [5, 480, 640],
    [5, 760, 600],
    [5, 160, 320],
    [5, 1000, 440],
  ].map((a) => base(...a)),
});
let S = initial(),
  local = true;
try {
  const saved = JSON.parse(localStorage.getItem(storeKey));
  if (saved !== null) {
    if (
      !["buildings", "marks", "won", "cash", "army"].every((k) =>
        Array.isArray(saved[k]),
      ) ||
      saved.marks.length !== 6 ||
      saved.cash.length !== 3 ||
      saved.army.length !== 6 ||
      !saved.buildings.every(
        (b) =>
          B.includes(b?.buildingId) &&
          Number.isFinite(b.position?.x) &&
          Number.isFinite(b.position?.y),
      )
    ) {
      throw new Error("Unrecognized Meridian save");
    }
    S = saved;
  }
} catch {
  local = false;
}
const persist = () => {
  if (!local) return;
  try {
    localStorage.setItem(storeKey, JSON.stringify(S));
  } catch {
    local = false;
  }
};
let locks = {};
let mode = "home",
  target = 0,
  sel = null,
  plan = null,
  ghost = null,
  point = null,
  wave = U.map((u, i) => (i ? 0 : 6)),
  input,
  result,
  tick = 0,
  speed = 1,
  paused = false,
  replaying = false,
  defending = false,
  ended = false,
  manual = false,
  toastTimer,
  painted = [],
  focus = null,
  W,
  H,
  dpr,
  z,
  px,
  py,
  frameTime = 0,
  particles = [],
  lastTick = -1,
  view = {},
  damage = {},
  lastUI = -1;
const center = (o) => {
  let [a, b] = C.buildings[o.buildingId].footprint;
  return { x: o.position.x + a * 20, y: o.position.y + b * 20 };
};
const structures = () =>
  mode === "home"
    ? S.buildings
    : mode === "scout"
      ? C.encounters[keys[target]].structures
      : input.structures;
const count = (i) =>
  S.buildings
    .filter((b) => b.buildingId === B[i])
    .reduce((a, b) => a + b.level, 0);
const income = () => [
  4 + count(1) * 3,
  2 + count(1),
  1 + Math.floor(count(1) / 2),
];
function accrue() {
  let n = Math.min(80, Math.floor((Date.now() - S.stamp) / 15000));
  if (n <= 0) return;
  S.stamp = Date.now();
  S.cash = S.cash.map((v, i) => v + income()[i] * n);
  persist();
  header();
  if ($(".arm")) {
    let keep = document.activeElement?.dataset?.a,
      scroll = $(".arm").scrollTop;
    armory(model, site);
    $(".arm").scrollTop = scroll;
    if (keep)
      document
        .querySelector('.arm [data-a="' + keep + '"]')
        ?.focus({ preventScroll: true });
  }
}
const cost = (b) => res.map((k) => b.cost[k] || 0),
  price = (c) => c.join(" / ");
function buy(c) {
  if (c.some((a, i) => a > S.cash[i])) {
    notify("Insufficient supplies • wells produce every 15s");
    return false;
  }
  S.cash = S.cash.map((v, i) => v - c[i]);
  return true;
}
const load = (a) => sum(a.map((v, i) => C.units[U[i]].capacity * v));
const toArmy = (a) =>
  a.map((count, i) => ({ unitId: U[i], count })).filter((a) => a.count);
function remain() {
  let a = S.army.slice();
  if (mode === "battle")
    for (let cmd of input.commands)
      if (cmd.type === "DEPLOY")
        for (let u of cmd.payload.units) a[U.indexOf(u.unitId)] -= u.count;
  return a;
}
function fill() {
  let a = remain(),
    cap = 10;
  wave = a.map((n, i) => {
    let q = C.units[U[i]].capacity,
      m = Math.min(n, Math.floor(cap / q));
    cap -= q * m;
    return m;
  });
}
function notify(t) {
  $("#alert").textContent = t;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("#alert").textContent = ""), 2700);
}
function btn(a, t, c = "", dis = false) {
  return (
    '<button data-a="' +
    a +
    '" class="' +
    c +
    '" ' +
    (dis ? "disabled" : "") +
    ">" +
    t +
    "</button>"
  );
}
const icon = (k) => '<img data-icon="' + k + '" alt="">';
const bind = () =>
  document
    .querySelectorAll("[data-icon]:not([src])")
    .forEach((el) => (el.src = art[el.dataset.icon].src));
const place = () =>
  mode === "home" || defending
    ? "Kestrel Basin"
    : C.encounters[keys[target]].name.replace(" Relay", "");
function header() {
  const brand =
    '<svg viewBox="0 0 50 50"><path fill="#ffcc77" d="M25 1 47 13 47 37 25 49 3 37 3 13Z"/><path fill="#1b3042" d="M25 5 44 15 44 35 25 45 6 35 6 15Z"/><path fill="#ffcc77" d="M25 9 39 33 25 27 11 33Z"/><path fill="#83eddf" d="M16 35 25 31 34 35 25 41Z"/></svg><div><strong>ORBITSCAR</strong><small>' +
    place() +
    "</small></div>";
  const emblem =
    mode === "home"
      ? '<a href="/" title="Return to classic colony" aria-label="Return to classic colony">' +
        brand +
        "</a>"
      : brand;
  $("header").innerHTML =
    '<div class="brand glass">' +
    emblem +
    "</div>" +
    S.cash
      .map(
        (v, i) =>
          '<div class="chip" title="' +
          res[i] +
          '"><i style="--c:' +
          ["#a6c9ff", "#76e885", "#d58aff"][i] +
          '"></i><div><small>' +
          res[i] +
          "</small><strong>" +
          v +
          "</strong></div></div>",
      )
      .join("");
}
function modal(title, body) {
  $("#alert").textContent = "";
  $("#dialog").innerHTML =
    "<section>" +
    btn("close", "×", "close") +
    "<small>OrbitScar &nbsp; / &nbsp; " +
    place() +
    "</small><h2>" +
    title +
    "</h2>" +
    body +
    "</section>";
  bind();
}
const row = (k, t, d, acts) =>
  '<div class="row">' +
  (k ? icon(k) : "") +
  "<div>" +
  t +
  "<small>" +
  d +
  "</small></div>" +
  acts +
  "</div>";
function buildMenu() {
  modal(
    "Expand settlement",
    "<p>Cost in alloy / volatile / signal. Tap a site to preview the footprint.</p>" +
      B.map((k, i) =>
        !i
          ? ""
          : row(
              k + "0",
              names[i],
              jobs[i] + "<br>" + price(cost(C.buildings[k])),
              btn("build:" + i, "Build", "ice"),
            ),
      ).join(""),
  );
}
function trainingCost(i) {
  return cost(C.units[U[i]]).map((n) =>
    S.doctrine === "logistics"
      ? Math.ceil(n * C.doctrines.logistics.trainingCostMultiplier)
      : n,
  );
}
const garrison = () => Math.min(100, 12 + count(2) * 6);
function train() {
  modal(
    "Garrison · " + load(S.army) + " / " + garrison(),
    "<p>Each wave carries 10 capacity. Tap + to train. Upgrades apply to the whole class.</p>" +
      btn("vehicles", "Fleet upgrades") +
      U.map((k, i) =>
        row(
          frame(i, fleetTier(i)),
          unitNames[i] + " " + mark(fleetTier(i)) + " × " + S.army[i],
          C.units[k].capacity + " space • " + price(trainingCost(i)),
          btn(
            "train:" + i,
            "+",
            "ice",
            load(S.army) + C.units[k].capacity > garrison(),
          ),
        ),
      ).join(""),
  );
}
function roster() {
  let a = remain();
  modal(
    "Wave · " + load(wave) + " / 10",
    U.map((k, i) =>
      row(
        frame(i, fleetTier(i)),
        unitNames[i] + " " + mark(fleetTier(i)) + " × " + wave[i],
        a[i] + " available • " + C.units[k].capacity + " space",
        btn("minus:" + i, "−", "", !wave[i]) +
          btn(
            "plus:" + i,
            "+",
            "",
            wave[i] >= a[i] || load(wave) + C.units[k].capacity > 10,
          ),
      ),
    ).join("") +
      '<div class="tools">' +
      btn("fill", "Fill") +
      btn("clear", "Clear") +
      btn("close", "Ready", "hot") +
      "</div>",
  );
}
function sectors() {
  modal(
    "Frontier · " + S.won.length + " / " + keys.length,
    "<p>Secure bases in sequence. Each captured site opens the next route.</p>" +
      keys
        .map((k, i) =>
          row(
            null,
            String(i + 1).padStart(2, "0") + "  ·  " + C.encounters[k].name,
            C.encounters[k].structures.length +
              " structures • " +
              (S.won.includes(i)
                ? "secured"
                : i <= S.won.length
                  ? "open"
                  : "locked"),
            btn("map:" + i, "Scout", "ice", i > S.won.length),
          ),
        )
        .join(""),
  );
}
function tech() {
  modal(
    "Command",
    row(
      "command_relay1",
      "Research • " + S.doctrine,
      "Upgrade the spire for doctrine access",
      "",
    ) +
      ["power", "logistics", "breach", "defense"]
        .map((k) =>
          row(
            null,
            k.toUpperCase(),
            C.doctrines[k].description + " · " + price(cost(C.doctrines[k])),
            btn("tech:" + k, "Adopt", "", count(0) < 2 || S.doctrine === k),
          ),
        )
        .join("") +
      '<p>Adopting a doctrine replaces the current one.</p><div class="tools">' +
      ["mara_voss", "ion_kade"]
        .map((k, i) =>
          btn(
            "chief:" + k,
            i ? "Ion · Overcharge" : "Mara · Reroute",
            k === S.commander ? "ice" : "",
          ),
        )
        .join("") +
      btn("motion", S.low ? "Follow camera" : "Fixed camera") +
      "</div>",
  );
}
let spec = "A",
  model = 0,
  site = null,
  flash = null;
const catalog = [
  "Storm Lance",
  "Barrage Nest",
  "Veil Array",
  "Line Rigger",
  "Pulse Marksman",
  "Needle Drone",
  "Ram Walker",
  "Salvage Hauler",
  "Aegis Carrier",
];
const design = [
  [
    "Precision · 260 base range",
    "Twin rails",
    "Side capacitors",
    "Cooling wings",
    "Accelerator",
    "Crown rail",
  ],
  [
    "Blast · 90 splash radius",
    "Single pod",
    "Twin pods",
    "Heavy salvo banks",
    "Split casemates",
    "Siege battery",
  ],
  [
    "Air control · splashes nearby aircraft",
    "Split crown",
    "Wing antennas",
    "Induction halo",
    "Radar dish",
    "Skyscreen",
  ],
  [
    "Close range · hunts defenses",
    "Turret crawler",
    "Reactive guards",
    "Siege plating",
  ],
  [
    "Ranged fire · twin rails",
    "Light chassis",
    "Braced rails",
    "Counterweights",
  ],
  ["Flight · clears ridges", "Ducted rotors", "Wing spars", "Twin tail"],
  ["Heavy assault · high power", "Steel blade", "Blade tips", "Siege tusks"],
  [
    "Cargo armor · durable ground unit",
    "Twin crates",
    "Third crate",
    "Side panniers",
  ],
  [
    "Front line · heavy armor",
    "Core coil",
    "Projector ring",
    "Outer field ring",
  ],
];
const modelArt = (i, l) => (i < 3 ? guns[i] + (l - 1) : frame(i - 3, l));
const val = (n) => +n.toFixed(3);
const fleetTier = (i) =>
  mode === "battle" ? input.marks?.[i] || 1 : S.marks[i];
function armory(i, o) {
  $("#alert").textContent = "";
  if (model !== i || (o && site !== o)) spec = "A";
  model = i;
  const tower = i < 3,
    sites = S.buildings.filter((x) => x.buildingId === guns[i]);
  site = tower
    ? sites.includes(o)
      ? o
      : sites.find((x) => x.id === S.lastFit?.[guns[i]]) ||
        sites.find((x) => x.level < 5) ||
        sites[0]
    : null;
  const lvl = tower ? site?.level || 0 : S.marks[i - 3];
  const id = tower ? guns[i] : U[i - 3],
    p = lvl > 0 && lvl < (tower ? 5 : 3) ? priceFor(C, id, lvl) : null;
  const paths = [
    ["Pierce · +40% damage", "Rapid · 14-tick cycle"],
    ["Cluster · 120 radius", "Incendiary · +40% damage"],
    ["Flak · +80% vs air", "EMP · slow 40% for 1.5s"],
  ];
  const branch = site?.specialization || spec;
  let choice = !tower
    ? ""
    : lvl >= 4
      ? '<div class="choices"><b>' +
        paths[i][branch === "A" ? 0 : 1] +
        "</b> · Fitted at IV</div>"
      : '<div class="choices"><span>Mark IV path</span>' +
        ["A", "B"]
          .map((v, j) =>
            btn("branch:" + v, paths[i][j], branch === v ? "ice" : ""),
          )
          .join("") +
        "</div>";
  let row3 = (tower ? [1, 2, 3, 4, 5] : [1, 2, 3])
    .map((l) => {
      let d = tower
        ? defenseStats(C, id, l, S.doctrine)
        : vehicleStats(C, i - 3, l);
      if (
        tower &&
        l >= 4 &&
        ((i === 0 && branch === "A") || (i === 1 && branch === "B"))
      )
        d.damage *= 1.4;
      let stat = tower
        ? [
            ["Hull", d.health],
            ["Power", d.damage],
            ["Range", d.range],
          ]
        : [
            ["Hull", d.health],
            ["Power", d.power * C.doctrines[S.doctrine].unitDamageMultiplier],
            ["Range", d.range],
          ];
      return (
        '<article class="' +
        (l === lvl ? "equipped" : l === lvl + 1 ? "next" : "") +
        '"><div class="tier"><em>' +
        mark(l) +
        "</em><small>" +
        (l === lvl
          ? "Active"
          : l < lvl
            ? "Prior"
            : l === lvl + 1
              ? "Next"
              : "Future") +
        "</small></div>" +
        icon(modelArt(i, l)) +
        "<strong>" +
        design[i][l] +
        "</strong>" +
        stat
          .map(
            ([k, v]) =>
              '<div class="measure"><span>' +
              k +
              "</span><b>" +
              val(v) +
              "</b></div>",
          )
          .join("") +
        "</article>"
      );
    })
    .join("");
  let stock = p
    ? '<div class="bill">' +
      p
        .map(
          (v, j) =>
            '<span class="' +
            (S.cash[j] < v ? "short" : "") +
            '">' +
            res[j] +
            " <strong>" +
            v +
            "</strong> / " +
            S.cash[j] +
            "</span>",
        )
        .join("") +
      "</div>"
    : "";
  let act = p
    ? btn(
        "fit",
        p.some((n, j) => n > S.cash[j])
          ? "Need supplies"
          : "Fit Mark " + mark(lvl + 1),
        "hot",
        p.some((n, j) => n > S.cash[j]),
      )
    : btn("close", lvl ? "Done · Max tier" : "Back");
  let which = tower
    ? site
      ? '<div class="where">' +
        btn("previous", "‹", "", sites.length < 2) +
        "<span>Tower " +
        (sites.indexOf(site) + 1) +
        " / " +
        sites.length +
        " &nbsp; · &nbsp; " +
        site.position.x +
        ", " +
        site.position.y +
        "</span>" +
        btn("next", "›", "", sites.length < 2) +
        btn("locate", "Locate") +
        "</div>"
      : "Build this defense first."
    : "All current and future " + catalog[i] + " units";
  let strip = catalog
    .map(
      (v, k) =>
        '<button aria-label="' +
        v +
        '" title="' +
        v +
        '" data-a="inspect:' +
        k +
        '" class="' +
        (i === k ? "active" : "") +
        '">' +
        icon(modelArt(k, k < 3 ? 1 : S.marks[k - 3])) +
        "</button>",
    )
    .join("");
  $("#dialog").innerHTML =
    '<section class="arm' +
    (tower ? " wide" : "") +
    '">' +
    btn("close", "×", "close") +
    "<small>Kestrel Basin &nbsp; / &nbsp; Armory</small><h2>" +
    catalog[i] +
    "</h2><nav>" +
    strip +
    "</nav><p>" +
    design[i][0] +
    '</p><div class="marks">' +
    row3 +
    "</div>" +
    choice +
    '<div class="affects">' +
    which +
    "</div>" +
    stock +
    '<div class="commit">' +
    btn("command", "Command") +
    act +
    '</div><small class="fine">Power before rolls and target bonuses. Costs show required / held.</small></section>';
  bind();
  const next = $(".arm .next") || $(".arm .equipped");
  if (next) {
    const wrap = $(".marks");
    wrap.scrollLeft = next.offsetLeft - next.offsetWidth - 6;
  }
}
function locate(o) {
  close();
  plan = ghost = null;
  sel = o;
  let a = center(o),
    p = proj(a.x, a.y);
  z = Math.max(z, W < 630 ? 1.18 : 1.48);
  manual = true;
  px = W / 2 - p.x * z;
  py = H * 0.46 - p.y * z;
  ui();
}
function accept() {
  const old = site;
  if (!refit(C, S, model >= 3 ? model - 3 : null, old, spec))
    return notify("No change • check your supplies");
  if (old) {
    S.lastFit ??= {};
    S.lastFit[old.buildingId] = old.id;
  }
  persist();
  ui();
  if (old) {
    locate(old);
    flash = { id: old.id, start: performance.now() };
  } else armory(model);
  notify(
    catalog[model] +
      "  ·  Mark " +
      mark(old ? old.level : S.marks[model - 3]) +
      " fitted",
  );
}

function clock() {
  if (mode !== "battle" || !$("#timer")) return;
  const active = Object.values(view).filter((u) => u.hp > 0).length;
  const fallen = Object.values(damage).filter((n) => n === 0).length;
  const primary = structures().find((s) => s.buildingId === B[0]);
  const text = defending
    ? "Hold the Spire"
    : primary && damage[primary.id] === 0
      ? "Spire down"
      : fallen === structures().length - 1
        ? "Destroy the Spire"
        : "Clear the defenses";
  $("#timer").textContent =
    (tick / 30).toFixed(1) +
    " s  ·  " +
    active +
    " active  ·  " +
    fallen +
    "/" +
    structures().length +
    " down";
  $("#goal").textContent = outro ? "Battle resolved" : text;
}
function ui() {
  header();
  let bar = "",
    dock = "",
    tips = "",
    status = "";
  if (mode === "home") {
    bar =
      btn("buildmenu", "Build") +
      btn("trainmenu", "Train " + load(S.army)) +
      btn("armory", "Armory") +
      btn("raid", "Defend") +
      btn("records", "Log") +
      btn("sectors", "Scout  ➜", "hot");
    tips =
      "<small>Frontier  /  " +
      S.won.length +
      " secured</small>" +
      (plan
        ? "Tap open ground, then confirm."
        : sel
          ? "Select Move to reposition."
          : S.seq
            ? "Expand your colony or scout the next sector."
            : "Scout Cinder Yard or refit a tower in the Armory.");
    status =
      (local ? "LOCAL COLONY" : "SESSION ONLY") +
      "   •   +" +
      income().join(" / ") +
      "  PER 15s";
    if (plan)
      dock =
        "<b>" +
        names[plan.i] +
        "</b>" +
        btn("cancel", "Cancel") +
        btn(
          "place",
          plan.old ? "Move here" : "Place",
          "hot",
          !ghost || !allowed(ghost),
        );
    else if (sel) {
      let i = B.indexOf(sel.buildingId);
      dock =
        icon(sel.buildingId + (sel.level - 1)) +
        "<div>" +
        names[i] +
        " · " +
        sel.level +
        "<small>" +
        (i >= 3
          ? "Range " + val(defenseStats(C, sel.buildingId, sel.level).range)
          : jobs[i]) +
        "</small></div>" +
        btn("move", "Move") +
        (i >= 3
          ? btn("upgrade", sel.level < 5 ? "Upgrade" : "Inspect", "hot")
          : sel.level === 1
            ? btn(
                "upgrade",
                "Upgrade " + price(cost(C.buildings[sel.buildingId])),
                "hot",
              )
            : "") +
        (sel.currentHealth !== undefined
          ? btn("repair", "Repair 20", "ice")
          : "") +
        btn("cancel", "×");
    }
  } else if (mode === "scout") {
    tips =
      "<small>Survey • " +
      C.encounters[keys[target]].codename +
      "</small>Choose a landing zone. North leads to the pass. Drones cross ridges.";
    bar =
      btn("home", "Home") +
      btn("roster", "Wave " + load(wave) + "/10") +
      btn("north", "North gate") +
      btn("go", "Launch", "hot", !point || !load(wave));
    if (sel)
      dock =
        names[B.indexOf(sel.buildingId)] +
        " · " +
        (C.defenses[sel.buildingId]?.range || "No weapon");
    else if (point) dock = landingInfo();
    status =
      "THREE WAVES    /    " + S.commander.replace("_", " ").toUpperCase();
  } else {
    let n = input.commands.filter((c) => c.type === "DEPLOY").length;
    tips =
      "<small>" +
      (defending
        ? "Colony raid"
        : replaying
          ? "Replay"
          : "Breach in progress") +
      '</small><b id="goal"></b><span id="timer"></span>';
    bar = btn("pause", paused ? "Resume" : "Pause") + btn("speed", speed + "×");
    if (!replaying && !defending) {
      bar +=
        btn("roster", "Wave " + load(wave), "", n === 3 || !load(remain())) +
        btn("drop", "Deploy", "hot", n === 3 || !point || !load(wave)) +
        btn(
          "ability",
          S.commander === "mara_voss" ? "Reroute" : "Overcharge",
          "ice",
          input.commands.some((c) => c.type === "COMMANDER_ABILITY"),
        ) +
        btn("retreat", "Retreat");
      if (point) dock = landingInfo();
      if (order)
        dock =
          "<b>" +
          names[B.indexOf(order.buildingId)] +
          "</b><span>Priority target</span>" +
          btn(
            "ability",
            S.commander === "mara_voss" ? "Reroute squad" : "Overcharge",
            "ice",
          ) +
          btn("unmark", "×");
      status =
        load(remain()) && n < 3
          ? "WAVE TO PAUSE AND PLACE REINFORCEMENTS"
          : input.commands.some((c) => c.type === "COMMANDER_ABILITY")
            ? "COMMAND USED"
            : "TAP A STRUCTURE TO DIRECT YOUR COMMANDER";
    } else if (replaying) bar += btn("home", "Home");
    if (paused || replaying)
      bar +=
        btn("intel", intel ? "Hits on" : "Show hits", intel ? "ice" : "") +
        (paused ? btn("step", "Step") : "");
  }
  $("footer").innerHTML = bar;
  $("#dock").innerHTML = dock;
  $("#tips").innerHTML = tips;
  $("#status").textContent = status;
  bind();
  clock();
}
function landingInfo() {
  let danger = structures().filter(
    (o) =>
      C.defenses[o.buildingId] &&
      Math.hypot(center(o).x - point.x, center(o).y - point.y) <=
        defenseStats(C, o.buildingId, o.level || 1).range,
  ).length;
  return (
    "<b>" +
    zone(point).toUpperCase() +
    " · " +
    point.x +
    ", " +
    point.y +
    "</b> " +
    danger +
    " covering beacon"
  );
}
function close() {
  $("#dialog").innerHTML = "";
}
function reset() {
  order = null;
  plan = sel = point = ghost = null;
  close();
  fit();
  ui();
}
function home() {
  mode = "home";
  defending = replaying = ended = false;
  result = null;
  reset();
}
function allowed(o) {
  let r = rect(o);
  return (
    r[0] >= 0 &&
    r[1] >= 0 &&
    r[2] <= 1200 &&
    r[3] <= 800 &&
    !terrain(0, true).blocks.some(
      (a) => r[0] < a.right && a.left < r[2] && r[1] < a.bottom && a.top < r[3],
    ) &&
    S.buildings.every((b) => {
      if (b === plan.old) return true;
      let a = rect(b);
      return r[0] >= a[2] || r[2] <= a[0] || r[1] >= a[3] || r[3] <= a[1];
    })
  );
}
function rect(o) {
  let [w, h] = C.buildings[o.buildingId].footprint,
    { x, y } = o.position;
  return [x, y, x + w * 40, y + h * 40];
}
function zone(p) {
  return p.y < 800 / 3
    ? "north"
    : p.y >= 1600 / 3
      ? "south"
      : p.x < 400
        ? "west"
        : p.x >= 800
          ? "east"
          : "";
}
function getInput(raid = false) {
  let army = raid ? [5, 2, 3, 0, 0, 0] : S.army;
  return {
    canonicalFormatVersion: 2,
    rulesetVersion: C.rulesetVersion,
    seed: (3598235017 + S.seq) >>> 0,
    maxDurationTicks: 2400,
    arena: { width: 1200, height: 800, rocks: terrain(target, raid).blocks },
    deploymentCapacity: 10,
    maxDeploymentCharges: 3,
    commanderId: raid ? "mara_voss" : S.commander,
    attackerDoctrineId: raid ? "none" : S.doctrine,
    defenderDoctrineId: raid ? S.doctrine : "none",
    army: toArmy(army),
    structures: structuredClone(
      raid ? S.buildings : C.encounters[keys[target]].structures,
    ),
    commands: [],
    rewardPreview: raid ? {} : C.encounters[keys[target]].rewardPreview,
    marks: raid ? null : S.marks.slice(),
    content: raid ? C : revised(C, S.marks),
  };
}
function deploy(p, a) {
  return {
    type: "DEPLOY",
    payload: { position: { ...p }, zone: zone(p), units: toArmy(a) },
  };
}
function legal(p) {
  if (
    !p ||
    !zone(p) ||
    p.x < 0 ||
    p.y < 0 ||
    p.x > 1200 ||
    p.y > 800 ||
    !load(wave)
  )
    return false;
  let b = mode === "scout" ? getInput() : input,
    n = b.commands.length + 1;
  return validate({
    ...b,
    commands: [
      ...b.commands,
      {
        ...deploy(p, wave),
        commandId: "wave-" + n,
        sequence: n,
        tick:
          mode === "scout"
            ? 0
            : Math.max(Math.floor(tick) + 1, b.commands.at(-1).tick + 1),
      },
    ],
  }).ok;
}
function launch(raid) {
  if (!raid && !legal(point))
    return notify("Choose a legal drop point for this wave");
  let b = getInput(raid),
    p = point;
  const gates = raid
    ? [
        { x: 30, y: 400 },
        { x: 420, y: 90 },
        { x: 1150, y: 400 },
        { x: 420, y: 710 },
      ]
    : [p];
  for (const gate of gates) {
    b.commands = [
      {
        ...deploy(gate, raid ? [5, 2, 3, 0, 0, 0] : wave),
        commandId: "wave-1",
        sequence: 1,
        tick: 0,
      },
    ];
    if (!validate(b).ok) continue;
    try {
      play(b, raid, false);
      return;
    } catch (err) {
      if (!String(err.message).includes("no free deployment cell")) throw err;
    }
  }
  notify(
    raid
      ? "No open raid gate"
      : "Not enough open ground · try another approach",
  );
}
function saveBattle() {
  if (replaying) return;
  let { content, ...b } = input;
  S.active = { b, raid: defending, target };
  persist();
}
function play(b, raid, review) {
  intel = false;
  outro = 0;
  result = resolve(b);
  input = b;
  mode = "battle";
  tick = 0;
  lastTick = -1;
  speed = 1;
  paused = false;
  ended = false;
  defending = raid;
  replaying = review;
  view = {};
  locks = {};
  damage = {};
  particles = [];
  fill();
  saveBattle();
  reset();
}
function issue(c) {
  let n = input.commands.length + 1,
    t = Math.max(Math.floor(tick) + 1, input.commands.at(-1).tick + 1);
  try {
    let b = append(
      input,
      { ...c, commandId: "action-" + n, sequence: n, tick: t },
      Math.floor(tick),
      result.durationTicks,
    );
    let r = resolve(b);
    if (c.type === "COMMANDER_ABILITY" && !r.commanderUse.count) {
      notify("Deploy more troops to use your command");
      return;
    }
    input = b;
    result = r;
    if (c.type === "DEPLOY") {
      paused = false;
      manual = false;
      focus = null;
    }
    point = null;
    fill();
    saveBattle();
    ui();
  } catch {
    notify("Command refused • check position, capacity or timing");
  }
}
function finish() {
  if (ended) return;
  ended = true;
  if (!replaying) {
    S.last = S.active;
    S.active = null;
    S.seq++;
    if (defending) {
      for (let o of S.buildings)
        if (damage[o.id] != null)
          o.currentHealth = Math.max(
            1,
            damage[o.id] /
              C.doctrines[input.defenderDoctrineId].defenseHealthMultiplier,
          );
    } else {
      S.army = S.army.map((a, i) =>
        Math.max(0, a - (result.attackerCasualties[U[i]] || 0)),
      );
      S.cash = S.cash.map((a, i) => a + (result.loot[res[i]] || 0));
      if (result.victoryTier === "full" && !S.won.includes(target))
        S.won.push(target);
    }
    persist();
  }
  header();
  report(result, defending, true);
}
function report(r, raid, end = false) {
  let fallen = sum(Object.values(r.attackerCasualties)),
    title = raid
      ? r.winner === "attacker"
        ? "Base breached"
        : "Base held"
      : r.retreated
        ? "Retreat"
        : r.victoryTier === "full"
          ? "Relay captured"
          : r.victoryTier === "partial"
            ? "Partial success"
            : "Assault repelled";
  const impacts = r.events.filter(
      (e) => e.type === "projectile_impact" && !e.missed,
    ),
    soldiers = r.events.filter(
      (e) => e.type === "unit_damaged" || e.type === "unit_destroyed",
    );
  let clusters = impacts.filter(
    (h) =>
      h.splashRadius &&
      soldiers.filter((e) => e.projectileId === h.projectileId).length > 1,
  );
  const first = r.events.find(
    (e) => e.type === "projectile_impact" && !e.missed,
  );
  const facts =
    "<small>Combat log</small><p>" +
    impacts.length +
    " impacts · " +
    clusters.length +
    " blasts hit multiple units" +
    (first
      ? "<br>First impact at " + (first.tick / 30).toFixed(2) + " s"
      : "") +
    "</p>";
  modal(
    title,
    facts +
      "<p>" +
      r.destroyedStructureIds.length +
      (r.destroyedStructureIds.length === 1 ? " structure" : " structures") +
      " destroyed · " +
      fallen +
      (fallen === 1 ? " attacker loss" : " attacker losses") +
      " · " +
      (r.durationTicks / 30).toFixed(1) +
      " s<br>" +
      (raid
        ? "Select damaged structures at home to repair them."
        : "Recovered " +
          res.map((k) => (r.loot[k] || 0) + " " + k).join(" · ")) +
      '</p><div class="tools">' +
      btn("home", "Colony", "hot") +
      btn("replay", "Replay") +
      (clusters.length ? btn("analyze", "Inspect blast", "ice") : "") +
      (!raid ? btn("retry", "Scout again") : "") +
      "</div>",
  );
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-a]");
  if (!el) return;
  let [a, key] = el.dataset.a.split(":"),
    i = Number(key);
  try {
    switch (a) {
      case "close":
        if (ended && mode === "battle") home();
        else close();
        return;
      case "home":
        home();
        return;
      case "buildmenu":
        buildMenu();
        return;
      case "trainmenu":
        train();
        return;
      case "command":
        tech();
        return;
      case "train":
        if (
          load(S.army) + C.units[U[i]].capacity <= garrison() &&
          buy(trainingCost(i))
        )
          S.army[i]++;
        train();
        break;
      case "chief":
        S.commander = key;
        tech();
        break;
      case "tech":
        if (buy(cost(C.doctrines[key]))) S.doctrine = key;
        tech();
        break;
      case "build":
        plan = { i };
        ghost = sel = null;
        close();
        break;
      case "move":
        plan = { i: B.indexOf(sel.buildingId), old: sel };
        sel = null;
        break;
      case "cancel":
        plan = sel = ghost = null;
        break;
      case "place":
        if (!ghost || !allowed(ghost)) return;
        if (plan.old) {
          plan.old.position = ghost.position;
          sel = plan.old;
        } else {
          if (!buy(cost(C.buildings[B[plan.i]]))) return;
          ghost.id = "site-" + Date.now();
          S.buildings.push(ghost);
          sel = ghost;
        }
        ghost = plan = null;
        break;
      case "vehicles":
        armory(3);
        return;
      case "armory":
        armory(
          sel && guns.includes(sel.buildingId)
            ? guns.indexOf(sel.buildingId)
            : 0,
          sel,
        );
        return;
      case "inspect":
        armory(i);
        return;
      case "branch":
        spec = key;
        armory(model, site);
        return;
      case "sound": {
        const on = audio.toggle();
        el.setAttribute("aria-pressed", on);
        el.setAttribute("aria-label", on ? "Mute sound" : "Enable sound");
        notify(on ? "Battle sounds enabled" : "Muted");
        return;
      }
      case "intel":
        intel = !intel;
        break;
      case "step":
        if (paused && !ended) {
          let i = Math.floor(tick) + 1;
          if (i <= result.durationTicks) {
            runTick(i);
            tick = i;
            follow(33);
            if (i >= result.durationTicks) finish();
          }
        }
        return;
      case "fit":
        accept();
        return;
      case "locate":
        locate(site);
        return;
      case "previous":
      case "next": {
        const group = S.buildings.filter((o) => o.buildingId === guns[model]);
        armory(
          model,
          group[
            (group.indexOf(site) + (a === "next" ? 1 : -1) + group.length) %
              group.length
          ],
        );
        return;
      }
      case "upgrade":
        if (guns.includes(sel.buildingId)) {
          armory(guns.indexOf(sel.buildingId), sel);
          return;
        }
        if (buy(cost(C.buildings[sel.buildingId]))) {
          sel.level = 2;
          delete sel.currentHealth;
        }
        break;
      case "repair":
        if (buy([20, 0, 0])) delete sel.currentHealth;
        break;
      case "sectors":
        sectors();
        return;
      case "raid":
        launch(true);
        return;
      case "records":
        if (S.last) {
          target = S.last.target;
          report(
            resolve({ ...S.last.b, content: revised(C, S.last.b.marks) }),
            S.last.raid,
          );
        } else notify("No battles recorded yet");
        return;
      case "analyze": {
        target = S.last.target;
        play(
          { ...S.last.b, content: revised(C, S.last.b.marks) },
          S.last.raid,
          true,
        );
        const victimCounts = new Map();
        for (const e of result.events)
          if (e.type === "unit_damaged" || e.type === "unit_destroyed")
            victimCounts.set(
              e.projectileId,
              (victimCounts.get(e.projectileId) || 0) + 1,
            );
        const hit = result.events.find(
          (e) =>
            e.type === "projectile_impact" &&
            e.splashRadius > 0 &&
            victimCounts.get(e.projectileId) > 1,
        );
        if (hit) {
          paused = true;
          intel = true;
          for (let i = 0; i <= hit.tick; i++) {
            tick = i;
            runTick(i);
            follow(33);
          }
          const p = proj(hit.position.x, hit.position.y);
          z = Math.min(
            2.45,
            W / (hit.splashRadius * 2.9),
            H / (hit.splashRadius * 2.25),
          );
          px = W / 2 - z * p.x;
          py = H * 0.49 - z * p.y;
          ui();
          notify(
            victimCounts.get(hit.projectileId) +
              " units struck · step through or resume",
          );
        }
        return;
      }
      case "replay":
        target = S.last.target;
        play(
          { ...S.last.b, content: revised(C, S.last.b.marks) },
          S.last.raid,
          true,
        );
        return;
      case "map":
      case "retry":
        target = a === "retry" ? S.last.target : i;
        mode = "scout";
        ended = defending = replaying = false;
        result = null;
        fill();
        reset();
        return;
      case "roster":
        if (mode === "battle") {
          fit();
          manual = true;
          paused = true;
          ui();
        }
        roster();
        return;
      case "fill":
        fill();
        roster();
        break;
      case "clear":
        wave.fill(0);
        roster();
        break;
      case "plus":
      case "minus":
        wave[i] += a === "plus" ? 1 : -1;
        roster();
        break;
      case "north":
        sel = null;
        point = { x: 420, y: 90 };
        if (!legal(point)) {
          point = null;
          notify("North gate blocked or wave empty");
        }
        break;
      case "go":
        launch(false);
        return;
      case "drop":
        if (legal(point)) issue(deploy(point, wave));
        else notify("Change the landing site or wave");
        return;
      case "unmark":
        order = null;
        ui();
        return;
      case "ability": {
        const id = order?.id;
        order = null;
        issue({
          type: "COMMANDER_ABILITY",
          payload: {
            abilityId: C.commanders[input.commanderId].abilityId,
            ...(id ? { targetStructureId: id } : {}),
          },
        });
        if (input.commands.some((c) => c.type === "COMMANDER_ABILITY"))
          notify(
            S.commander === "mara_voss"
              ? "Reroute · 6s protection and speed"
              : "Overcharge · 6s power boost",
          );
        return;
      }
      case "retreat":
        issue({ type: "RETREAT", payload: {} });
        paused = false;
        break;
      case "pause":
        paused = !paused;
        break;
      case "speed":
        speed = speed === 1 ? 2 : speed === 2 ? 4 : speed === 4 ? 0.5 : 1;
        break;
      case "in":
      case "out":
        zoom(a === "in" ? 1.23 : 1 / 1.23, W / 2, H / 2);
        return;
      case "center":
        fit();
        return;
      case "motion":
        S.low = !S.low;
        fit();
        close();
        break;
    }
    persist();
    ui();
  } catch (err) {
    notify(err.message);
    console.error(err);
  }
});
const proj = (x, y) => ({ x: 0.84 * (x - y - 200), y: 0.51 * (x + y - 1000) });
const screen = (x, y) => {
  let v = proj(x, y);
  return { x: px + z * v.x, y: py + z * v.y };
};
function ground(x, y) {
  let a = (x - px) / z / 0.84 + 200,
    b = (y - py) / z / 0.51 + 1000;
  return { x: Math.round((a + b) / 2), y: Math.round((b - a) / 2) };
}
function fit() {
  manual = false;
  focus = null;
  let phone = W < 630;
  z = phone
    ? Math.max(0.46, W / 1060)
    : Math.max(W / 2180, Math.min(W / 1760, H / 1100));
  if (mode === "scout") z *= phone ? 1 : 1.05;
  px = W / 2;
  py = H / 2 + (phone ? -4 : 11);
}
function resize() {
  W = innerWidth;
  H = innerHeight;
  dpr = Math.min(devicePixelRatio, 2);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  fit();
}
function zoom(f, x, y) {
  let q = clamp(z * f, Math.max(0.25, Math.min(W / 2120, H / 1410)), 3);
  manual = true;
  px = x + ((px - x) * q) / z;
  py = y + ((py - y) * q) / z;
  z = q;
  limits();
}
function limits() {
  px = clamp(px, Math.min(W / 2, W - 1000 * z), Math.max(W / 2, 1000 * z));
  py = clamp(py, Math.min(H / 2, H - 660 * z), Math.max(H / 2, 660 * z));
}
function tap(x, y) {
  const p = ground(x, y);
  if (plan) {
    let [w, h] = C.buildings[B[plan.i]].footprint;
    ghost = base(
      plan.i,
      Math.round((p.x - w * 20) / 40) * 40,
      Math.round((p.y - h * 20) / 40) * 40,
      plan.old?.level || 1,
    );
    if (!allowed(ghost)) notify("Blocked site • choose open ground");
    ui();
    return;
  }
  let hit = painted
    .slice()
    .reverse()
    .find(
      (o) =>
        Math.abs(x - o.x) < o.w * 0.36 &&
        y > o.y - o.w * 0.64 &&
        y < o.y + o.w * 0.21,
    );
  if (mode === "home") {
    sel = hit?.o;
    ui();
    return;
  }
  if (mode === "scout" && hit) {
    sel = hit.o;
    point = null;
    ui();
    return;
  }
  if (mode === "battle" && (ended || defending || replaying || outro)) return;
  if (
    mode === "battle" &&
    hit &&
    !input.commands.some((c) => c.type === "COMMANDER_ABILITY")
  ) {
    order = hit.o;
    point = null;
    ui();
    return;
  }
  order = null;
  sel = null;
  point = null;
  if (
    terrain(target).blocks.some(
      (r) => p.x >= r.left && p.x < r.right && p.y >= r.top && p.y < r.bottom,
    ) &&
    wave.some((n, i) => n && i !== 2)
  ) {
    notify("Rock ridge • choose a gap or send drones");
    ui();
    return;
  }
  if (!load(wave)) notify("Select troops in Wave first");
  else if (legal(p)) point = p;
  else notify("Choose the outer third of the field, clear of structures");
  ui();
}
let tracks = new Map(),
  moved = false,
  dist = () => {
    let [a, b] = [...tracks.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  moved = tracks.size > 0;
  tracks.set(e.pointerId, { x: e.clientX, y: e.clientY });
};
canvas.onpointermove = (e) => {
  let a = tracks.get(e.pointerId);
  if (!a) return;
  let dx = e.clientX - a.x,
    dy = e.clientY - a.y;
  if (!moved && Math.hypot(dx, dy) < 5) return;
  manual = moved = true;
  let d = tracks.size === 2 ? dist() : 0;
  a.x = e.clientX;
  a.y = e.clientY;
  if (d) zoom(dist() / d, W / 2, H / 2);
  else {
    px += dx;
    py += dy;
    limits();
  }
};
canvas.onpointerup = (e) => {
  if (!moved && tracks.size === 1) tap(e.clientX, e.clientY);
  tracks.delete(e.pointerId);
};
canvas.onpointercancel = (e) => tracks.delete(e.pointerId);
canvas.onwheel = (e) => {
  e.preventDefault();
  zoom(Math.exp(-e.deltaY * 0.0013), e.clientX, e.clientY);
};
addEventListener("resize", resize);
function runTick(t) {
  while (
    lastTick + 1 < result.events.length &&
    result.events[lastTick + 1].tick <= t
  ) {
    let e = result.events[++lastTick],
      id = e.entityId;
    if (e.type === "defense_aimed" || e.type === "defense_fired")
      locks[id] = { lock: e.targetId };
    if (e.type === "defense_lock_lost") delete locks[id];
    if (e.type !== "projectile_impact" && id?.includes("#")) {
      let u = (view[id] ??= {
        id,
        k: U.indexOf(id.split("#")[0]),
        hp: input.content.units[id.split("#")[0]].health,
        slot: Object.keys(view).length,
      });
      if (e.type === "unit_attacked") u.recoil = e.tick;
      if (e.heading != null) {
        if (u.pos)
          u.odo =
            (u.odo || 0) +
            Math.hypot(e.position.x - u.pos.x, e.position.y - u.pos.y);
        const from = { x: 0, y: 0 },
          dx = Math.cos(e.heading),
          dy = Math.sin(e.heading),
          to = { x: 0.84 * (dx - dy), y: 0.51 * (dx + dy) };
        u.heading = Math.atan2(to.y - from.y, to.x - from.x) - Math.PI / 2;
        u.velocity = e.velocity;
      }
      if (e.position) {
        u.pos = e.position;
        u.x = e.position.x;
        u.y = e.position.y;
      }
      if (e.remainingHealth != null) u.hp = e.remainingHealth;
      if (e.type === "unit_moved" || e.type === "unit_attacked")
        u.face = e.targetId;
      if (e.type === "unit_moved" && (e.velocity.x || e.velocity.y))
        u.moved = e.tick;
      if (e.slowedUntil) u.slowedUntil = e.slowedUntil;
    } else if (e.remainingHealth != null) damage[id] = e.remainingHealth;
    if (
      [
        "defense_fired",
        "unit_attacked",
        "unit_destroyed",
        "defense_destroyed",
        "ability",
        "projectile_impact",
        "unit_damaged",
        "defense_damaged",
      ].includes(e.type)
    ) {
      let tower = input.structures.find((o) => o.id === id),
        k = tower ? guns.indexOf(tower.buildingId) : -1;
      let kind = {
        defense_fired: ["rail", "salvo", "arc"][k],
        unit_attacked: "shot",
        projectile_impact: e.missed ? null : "hit",
        defense_destroyed: "collapse",
        unit_destroyed: "kill",
        ability: "ability",
      }[e.type];
      if (kind && !paused) {
        let where = e.origin || e.position;
        audio.emit(kind, where ? (screen(where.x, where.y).x * 2) / W - 1 : 0);
      }
      particles.push(e);
    }
  }
  for (let u of Object.values(view))
    if (u.hp > 0 && u.heading != null) {
      let delta = u.heading - (u.angle ?? u.heading);
      u.angle =
        (u.angle ?? u.heading) +
        clamp(Math.atan2(Math.sin(delta), Math.cos(delta)), -0.23, 0.23);
    }
  particles = particles.filter((e) =>
    e.impactTick != null
      ? t < e.impactTick
      : t - e.tick <
        (e.type.endsWith("destroyed")
          ? 86
          : e.type === "ability"
            ? 35
            : e.type === "projectile_impact"
              ? 18
              : 9),
  );
}
function follow(dt) {
  if (manual || S.low) return;
  let us = Object.values(view).filter((u) => u.hp > 0);
  if (!us.length) return;
  const ps = us
    .concat(
      input.structures
        .filter((o) => us.some((u) => u.face === o.id))
        .map(center),
    )
    .map((p) => proj(p.x, p.y));
  let xs = ps.map((p) => p.x),
    ys = ps.map((p) => p.y),
    l = Math.min(...xs),
    r = Math.max(...xs),
    a = Math.min(...ys),
    b = Math.max(...ys);
  let q = Math.min(
    W < 630 ? 1.64 : 2.55,
    W / (r - l + (W < 630 ? 198 : 380)),
    Math.max(220, H - 150) / (b - a + 260),
  );
  let goal = { x: (r + l) / 2, y: (a + b) / 2 - 28, z: q };
  if (!focus) focus = goal;
  let f = 1 - Math.exp(-dt / 360);
  for (let i of ["x", "y", "z"])
    if (Math.abs(focus[i] - goal[i]) > (i === "z" ? 0.03 : 12))
      focus[i] += (goal[i] - focus[i]) * f;
  z = focus.z;
  px = W / 2 - focus.x * z;
  py = H / 2 - focus.y * z - (W < 630 ? 15 : 0);
  limits();
}
function ellipse(x, y, w, h, color, stroke) {
  g.beginPath();
  g.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
  if (color) {
    g.fillStyle = color;
    g.fill();
  }
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = 1.6;
    g.stroke();
  }
}
function path(pts, stroke, width, fill) {
  g.beginPath();
  for (let p of pts) g.lineTo(p.x, p.y);
  if (fill) {
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  }
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = width;
    g.stroke();
  }
}
function patch(x, y, X, Y, c, s) {
  path([screen(x, y), screen(X, y), screen(X, Y), screen(x, Y)], s, 1, c);
}
function aura(p, r, color) {
  let v = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
  v.addColorStop(0, color);
  v.addColorStop(1, "transparent");
  ellipse(p.x, p.y, r, r, v);
}
function label(p, t, c = "#fff1c3") {
  g.font = "bold 12px Arial";
  g.textAlign = "center";
  g.lineWidth = 3;
  g.strokeStyle = "#14202e";
  g.strokeText(t, p.x, p.y);
  g.fillStyle = c;
  g.fillText(t, p.x, p.y);
}
function pos(o) {
  let p = center(o);
  return screen(p.x, p.y);
}
const sizes = [226, 149, 158, 153, 132, 141];
function turretAim(o) {
  const v = mode === "battle" ? locks[o.id] : null;
  const targetUnit = v && view[v.lock],
    p = pos(o);
  if (!targetUnit) return 0;
  const b = screen(targetUnit.x, targetUnit.y);
  return (
    (9 +
      Math.round((Math.atan2(b.x - p.x, (b.y - p.y) / 0.59) * 4) / Math.PI)) %
    8
  );
}
const vehSizes = [51, 49, 47, 57, 50, 52];
function muzzle(e, a, b, site) {
  const u = view[e.entityId],
    theta = Math.atan2(b.y - a.y, b.x - a.x);
  if (!site) {
    const w = vehSizes[u.k] * z;
    return {
      x: a.x + Math.cos(theta) * w * 0.32,
      y: a.y + Math.sin(theta) * w * 0.32 - (u.k === 2 ? 19 : 3) * z,
    };
  }
  const i = guns.indexOf(site.buildingId),
    w = sizes[i + 3] * z;
  const heading =
    (9 +
      Math.round((Math.atan2(b.x - a.x, (b.y - a.y) / 0.59) * 4) / Math.PI)) %
    8;
  const key =
    site.buildingId + ((site.level || 1) - 1) + (heading ? "d" + heading : "");
  const s = sockets[key],
    exit = s?.discharge?.[e.projectileId % s?.discharge?.length] ||
      s?.muzzle || [0.5, 0.4];
  return { x: a.x + (exit[0] - 0.5) * w, y: a.y + (exit[1] - 0.68) * w };
}
function shot(e, site, age, col, type) {
  if (!e.origin || tick >= e.impactTick) return;
  const start = screen(e.origin.x, e.origin.y),
    dest = screen(e.destination.x, e.destination.y),
    a = muzzle(e, start, dest, site);
  const targetUnit = view[e.targetId];
  const b = targetUnit ? screen(targetUnit.x, targetUnit.y) : dest;
  if (!targetUnit) b.y -= z * 24;
  if (targetUnit?.k === 2) b.y -= 19 * z;
  let f = clamp(age / Math.max(1, e.impactTick - e.tick), 0, 1);
  const h = type === 1 ? z * 42 : 0,
    point = (t) => ({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t - 4 * h * t * (1 - t),
    });
  const tip = point(f),
    tail = point(
      Math.max(0, f - (site?.buildingId === "arc_projector" ? 0.45 : 0.23)),
    );
  let pts = [tail];
  if (type === 2 && !S.low)
    for (let i = 1; i < 5; i++)
      pts.push({
        x: tail.x + ((tip.x - tail.x) * i) / 5 + Math.sin(e.tick + i) * z * 4,
        y: tail.y + ((tip.y - tail.y) * i) / 5 + Math.cos(e.tick + i) * z * 4,
      });
  pts.push(tip);
  if (age < 3 && !S.low) aura(a, (site ? 21 : 12) * z * (1 - age / 3), col);
  path(pts, col, Math.max(1.5, (type === 0 ? 4 : 2.2) * z));
  path(pts, "#fffbea", Math.max(1, z * 0.94));
  if (site) aura(tip, z * (type === 1 ? 10 : 6), col);
  ellipse(
    tip.x,
    tip.y,
    Math.max(1, z * (site ? 2.6 : 1.4)),
    Math.max(1, z * (site ? 2.6 : 1.4)),
    "#fffacd",
  );
}
function hitEffect(e, age, col) {
  let p = screen(e.position.x, e.position.y),
    r = e.splashRadius || 0;
  if (e.missed) {
    if (intel) label(p, "MISS", "#f0b7a8");
    return;
  }
  if (r > 0) {
    g.globalAlpha = Math.max(0, 1 - age / 18);
    ellipse(
      p.x,
      p.y,
      r * Math.SQRT2 * 0.84 * z,
      r * Math.SQRT2 * 0.51 * z,
      col + "23",
      col,
    );
    if (intel)
      label({ x: p.x, y: p.y + r * 0.721 * z + 14 }, "BLAST  " + r, col);
    g.globalAlpha = 1;
  }
  if (!view[e.targetId]) p.y -= 24 * z;
  if (view[e.targetId]?.k === 2) p.y -= 19 * z;
  if (age < 8) {
    const f = age / 8;
    g.globalAlpha = 1 - f;
    aura(p, (r ? 36 : 18) * z * (0.6 + f), col);
    if (!S.low)
      for (let j = 0; j < 5; j++) {
        let a = j * 1.26 + e.projectileId * 0.46,
          x = Math.cos(a) * z * (9 + j * 3),
          y = Math.sin(a) * z * 11 - 9 * z;
        path(
          [
            { x: p.x + x * f * 0.36, y: p.y + y * f * 0.36 },
            { x: p.x + x * f, y: p.y + y * f },
          ],
          "#fffda7",
          1.5,
        );
      }
    g.globalAlpha = 1;
  }
}
function markLight(x, y, w, l) {
  if (l <= 1) return;
  let width = Math.max(4, Math.min(w * 0.048, 7)),
    a = l >= 4 ? "#ffa67f" : l === 3 ? "#ffcb55" : "#95fff1";
  for (let j = 0; j < l; j++) {
    let dx = x + (j - (l - 1) / 2) * (width + 1);
    path(
      [
        { x: dx - width * 0.5, y: y + 2 },
        { x: dx + width * 0.5, y: y + 2 },
        { x: dx + width * 0.82, y: y - 2 },
        { x: dx - width * 0.18, y: y - 2 },
      ],
      "#101e2b",
      1,
      a,
    );
  }
}

function building(o, time) {
  let p = pos(o),
    i = B.indexOf(o.buildingId),
    w = sizes[i] * z,
    lv = o.level || 1,
    dead = mode === "battle" && damage[o.id] === 0;
  let x = p.x,
    y = p.y;
  ellipse(x + 4 * z, y + 3 * z, w * 0.309, w * 0.156, "#28162042");
  if (dead) {
    const death = particles.find(
      (e) => e.type === "defense_destroyed" && e.entityId === o.id,
    );
    const f =
      death && !S.low
        ? clamp((tick - death.tick + outro * 0.03) / 18, 0, 1)
        : 1;
    wreck(p, w, time);
    const bits = ["wreck3", "wreck2", "wreck0", "wreck1", "wreck2", "wreck3"];
    g.globalAlpha = 0.88;
    sprite(bits[i], x, y - 3 * z, (w * 0.63) / z);
    g.globalAlpha = 1;
    if (!S.low && death)
      for (let j = 0; j < 3; j++) {
        let a = j * 2.1 + i * 7,
          delta = Math.min(
            1,
            (tick - death.tick + outro * 0.03) / (21 + j * 4),
          );
        let vx = w * 0.39 * Math.cos(a) * delta,
          vy = w * (0.21 * Math.sin(a) * delta - 1.28 * delta * (1 - delta));
        g.globalAlpha = Math.min(1, Math.max(0, (86 - tick + death.tick) / 20));
        sprite(
          "wreck" + ((j + i) % 4),
          x + vx,
          y + vy,
          (w * 0.24) / z,
          a + delta * 5.5,
        );
        g.globalAlpha = 1;
      }
    if (f < 1) {
      g.save();
      g.translate(x, y);
      g.rotate(-0.31 * f);
      g.globalAlpha = 1 - f * f;
      g.scale(1, 1 - 0.79 * f);
      g.drawImage(art[o.buildingId + (lv - 1)], -w / 2, -w * 0.68, w, w);
      g.restore();
    }
    return;
  }
  if (o === sel || o === ghost)
    patch(
      ...rect(o),
      o === ghost && !allowed(o) ? "#ff62467a" : "#70f6e575",
      "#cafef5",
    );
  if (o === ghost) g.globalAlpha = 0.68;
  const heading = i >= 3 ? turretAim(o) : 0;
  const key = o.buildingId + (lv - 1) + (heading ? "d" + heading : "");
  g.drawImage(art[key], x - w / 2, y - w * (i >= 3 ? 0.68 : 0.665), w, w);
  if (i >= 3) {
    markLight(x, y + w * 0.095, w, lv);
    if (o.specialization)
      label(
        { x: x + w * 0.21, y: y + w * 0.12 },
        o.specialization,
        o.specialization === "A" ? "#ffcc61" : "#98ebfe",
      );
    if (mode === "home" && flash?.id === o.id) {
      let f = (time - flash.start / 1000) / 1.1;
      if (f > 0 && f < 1) {
        g.globalAlpha = 1 - f;
        ellipse(x, y - w * 0.38 * f, w * 0.32, w * 0.18, null, "#95fff1");
        aura({ x, y: y - w * 0.26 }, w * 0.47, "#ffdb77aa");
        g.globalAlpha = 1;
      }
    }
  }
  g.globalAlpha = 1;
  painted.push({ o, x, y, w });
  if (i === 5) {
    // A rising scan ring identifies the anti-air field at overview zoom.
    const lift = (time * 0.52 + o.position.x / 320) % 1,
      cy = y - w * (0.31 + 0.034 * (lv - 1));
    aura(
      { x, y: cy },
      w * (0.1 + 0.028 * Math.sin(time * 2 + o.position.x)),
      "#da8aff99",
    );
    for (let k = 0; k < 2; k++) {
      let phase = (lift + k * 0.5) % 1,
        r = w * (0.135 + 0.09 * phase);
      g.globalAlpha = 0.88 * (1 - phase * 0.73);
      ellipse(x, cy - phase * w * 0.115, r, r * 0.28, null, "#ffcfff");
    }
    g.globalAlpha = 1;
  }
  if (!i)
    aura(
      { x, y: y - w * 0.42 },
      w * (0.097 + 0.022 * Math.sin(time * 3 + x)),
      "#3efaffbc",
    );
  if (i === 1) {
    let f = (time * 0.28 + x * 0.01) % 1;
    for (let j = 0; j < 4; j++)
      ellipse(
        x + Math.sin(j + x) * w * 0.15,
        y - w * (0.35 + ((f + j * 0.18) % 1) * 0.22),
        w * 0.013,
        w * 0.013,
        "#b5fbaeaa",
      );
  }
  let hp = mode === "battle" ? damage[o.id] : o.currentHealth,
    m =
      C.buildings[o.buildingId].maxHealth *
      (1 + (lv - 1) * 0.25) *
      (mode === "battle"
        ? C.doctrines[input.defenderDoctrineId].defenseHealthMultiplier
        : 1);
  if (hp != null && hp < m * 0.5 && !S.low)
    for (let j = 0; j < 4; j++) {
      let f = (time * 0.8 + j * 0.25) % 1;
      ellipse(
        x + w * (0.05 + f * 0.12),
        y - w * (0.24 + f * 0.5),
        w * (0.04 + 0.04 * f),
        w * (0.05 + 0.04 * f),
        "rgba(52,32,32," + 0.55 * (1 - f) + ")",
      );
    }
  if (hp != null && hp < m)
    health(x, y - w * (i >= 3 ? 0.575 : 0.54), hp / m, w * 0.47, "#ffad59");
  if (o === sel || o === ghost)
    label({ x, y: y - w * 0.58 }, names[i] + "  " + lv);
}
function health(x, y, f, w, c) {
  g.fillStyle = "#0a1927";
  g.fillRect(x - w / 2 - 1, y - 1, w + 2, 5);
  g.fillStyle = c;
  g.fillRect(x - w / 2, y, clamp(f, 0, 1) * w, 3);
}
function drawUnit(u, time) {
  let p = screen(u.x, u.y),
    w = vehSizes[u.k] * z,
    to = input.structures.find((b) => b.id === u.face),
    v = to ? pos(to) : { x: p.x, y: p.y + 1 },
    a = Math.atan2(v.y - p.y, v.x - p.x);
  paintVehicle({
    g,
    p,
    w,
    u,
    art,
    z,
    tick,
    time,
    yaw: a - Math.PI / 2,
    id: frame(u.k, fleetTier(u.k)),
    low: S.low,
  });
  if (u.slowedUntil > tick)
    ellipse(p.x, p.y, w * 0.39, w * 0.2, "#cd98ff44", "#cf98ff");
  markLight(p.x, p.y + w * 0.43, w, fleetTier(u.k));
  if (u.hp < input.content.units[U[u.k]].health)
    health(
      p.x,
      p.y - w * 0.45,
      u.hp / input.content.units[U[u.k]].health,
      Math.max(12, w * 0.41),
      defending ? "#ff7554" : "#80f5ca",
    );
}
function effect(e) {
  const site = input.structures.find((o) => o.id === e.entityId);
  const age = tick - e.tick + outro * 0.03,
    type = site ? guns.indexOf(site.buildingId) : -1;
  const col = ["#82fff6", "#ffad40", "#de96ff"][type] || "#ffdd96";
  if (outro && e.impactTick != null) return;
  if (e.type === "projectile_impact") {
    hitEffect(e, age, col);
    return;
  }
  if (e.type === "ability") {
    let o = input.structures.find((v) => v.id === e.targetId);
    if (o) {
      let p = pos(o);
      ellipse(p.x, p.y, 70 * z, 41 * z, "#67fff820", "#a8fff9");
      label(
        { x: p.x, y: p.y - 66 * z },
        input.commanderId === "mara_voss" ? "REROUTE" : "OVERCHARGE",
        "#98fff3",
      );
    }
    return;
  }
  if (e.type.endsWith("destroyed") || e.type.endsWith("damaged")) {
    let p = site ? pos(site) : screen(e.position.x, e.position.y);
    if (e.type.endsWith("destroyed")) {
      if (!S.low) blast(p, age, e.type === "unit_destroyed" ? 46 : 87);
      else if (age < 12) ellipse(p.x, p.y, 18 * z, 10 * z, null, "#ffb779");
      if (!site && age < 75) {
        g.globalAlpha = 0.85 * (1 - age / 75);
        sprite("scrap", p.x, p.y, 34);
        g.globalAlpha = 1;
      }
    } else if (intel) {
      ellipse(p.x, p.y, 15 * z, 9 * z, "#ff892322", "#ffc06c");
      label(
        { x: p.x, y: p.y - (site ? 47 : 24) * z - age },
        "−" + e.value,
        "#ffdf9a",
      );
    }
    return;
  }
  shot(e, site, age, col, type);
}
function sprite(id, x, y, width, a = 0) {
  let w = width * z;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.drawImage(art[id], -w / 2, -w / 2, w, w);
  g.restore();
}
function wreck(p, w, t) {
  ellipse(p.x, p.y, w * 0.37, w * 0.2, "#201826c0");
  sprite("scrap", p.x, p.y - w * 0.06, (w * 0.94) / z);
  aura(
    { x: p.x, y: p.y - w * 0.09 },
    w * (0.16 + 0.04 * Math.cos(t * 11)),
    "#ff6b08c0",
  );
  for (let j = 0; j < 10; j++) {
    let d = (t * 0.52 + j * 0.1) % 1;
    g.globalAlpha = (1 - d) * 0.41;
    ellipse(
      p.x + w * (0.14 * d + 0.07 * Math.sin(j * 45 + d)),
      p.y - w * (0.14 + 0.62 * d),
      w * (0.04 + d * 0.1),
      w * (0.045 + d * 0.11),
      "#322634",
    );
  }
  g.globalAlpha = 1;
}
function blast(p, age, size) {
  let r = size * z,
    d = age / 30;
  if (age < 10) {
    const f = age / 10;
    g.globalAlpha = (1 - f) * 0.77;
    g.save();
    g.translate(p.x, p.y - r * 0.17);
    g.scale(1, 0.095);
    aura({ x: 0, y: 0 }, r * (0.7 + f * 0.88), "#fffac7");
    g.restore();
  }
  if (age > 5 && age < 70)
    for (let j = 0; j < 6; j++) {
      const f = (age - 5) / 65;
      g.globalAlpha = (1 - f) * 0.76;
      const u = j * 7.5 + 1,
        x = p.x + r * (0.48 * f + 0.24 * Math.sin(u)),
        y = p.y - r * (0.23 + f * (0.7 + j * 0.09) + Math.cos(u) * 0.13);
      aura({ x, y }, r * (0.26 + 0.19 * f), "#373039e2");
    }
  g.globalAlpha = 1;
  if (d < 0.68) {
    let f = d / 0.68;
    g.globalAlpha = 1 - f;
    ellipse(p.x, p.y, r * 1.19 * f, r * 0.62 * f, null, "#ffe1a1");
    aura({ x: p.x, y: p.y - r * 0.22 }, r * (0.73 + f * 0.37), "#fff6b1");
  }
  for (let j = 0; j < 22; j++) {
    let f = d / (0.55 + (j % 7) * 0.12);
    if (f >= 1) continue;
    let a = 2.4 * j,
      x = p.x + r * Math.cos(a) * f * (0.58 + (j % 4) * 0.26),
      y = p.y + r * (Math.sin(a) * f * 0.62 - (1.4 + (j % 3)) * f * (1 - f));
    g.globalAlpha = 1 - f * f;
    g.save();
    g.translate(x, y);
    g.rotate(a + d * 6);
    g.fillStyle = ["#ffa01d", "#211b29", "#ffedab"][j % 3];
    g.fillRect(-r * 0.05, -r * 0.02, r * 0.1, r * 0.05);
    g.restore();
  }
  for (let j = 0; j < 9; j++) {
    let f = (d - j * 0.038) / 0.61;
    if (f < 0 || f >= 1) continue;
    g.globalAlpha = 1 - f;
    let a = {
      x: p.x + Math.sin(j * 9) * r * 0.34,
      y: p.y - r * (0.12 + f * 0.56 + Math.cos(j * 3) * 0.16),
    };
    const fire = g.createRadialGradient(
      a.x,
      a.y,
      0,
      a.x,
      a.y,
      r * (0.18 + 0.17 * f),
    );
    fire.addColorStop(0, "#fffbd7");
    fire.addColorStop(0.22, "#ffdf79");
    fire.addColorStop(0.44, "#ff8a25ee");
    fire.addColorStop(0.67, "#fb4314ad");
    fire.addColorStop(1, "#d4260000");
    ellipse(a.x, a.y, r * 0.37, r * 0.37, fire);
    if (f > 0.2)
      for (let n = 0; n < 4; n++) {
        const u = (n + 1) * 5.2 + j,
          v = r * (0.08 + f * 0.17),
          x = a.x + v * Math.cos(u),
          y = a.y + v * Math.sin(u);
        aura({ x, y }, v * 0.77, "#632e29a1");
      }
  }
  g.globalAlpha = 1;
}
function draw(ms) {
  let time = S.low ? 0 : mode === "battle" ? tick / 30 : ms / 1000,
    homeMap = mode === "home" || defending;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = homeMap ? "#622f1a" : "#2b1920";
  g.fillRect(0, 0, W, H);
  let bg = art[homeMap ? "Kestrel" : "Cinder"];
  const l = px - z * 1095,
    u = py - z * 730,
    ww = 2190 * z,
    hh = 1460 * z;
  // Extend the existing rim to fill tall and ultrawide views.
  if (u > 0) {
    g.save();
    g.translate(0, u + 1);
    g.scale(1, -1);
    g.drawImage(bg, l, 0, ww, hh);
    g.restore();
  }
  if (u + hh < H) {
    g.save();
    g.translate(0, u + 2 * hh - 1);
    g.scale(1, -1);
    g.drawImage(bg, l, 0, ww, hh);
    g.restore();
  }
  if (l > 0) g.drawImage(bg, 0, 0, 5, bg.height, 0, u, l + 1, hh);
  if (l + ww < W)
    g.drawImage(
      bg,
      bg.width - 5,
      0,
      5,
      bg.height,
      l + ww - 1,
      u,
      W - l - ww + 1,
      hh,
    );
  g.drawImage(bg, l, u, ww, hh);
  let list = structures();
  // Mechanical service lanes link extractors, batteries and the core.
  let core = list.find((o) => o.buildingId === B[0]);
  for (let o of list)
    if (o !== core) {
      let v = center(o),
        near =
          list
            .filter(
              (q) =>
                q !== o &&
                Math.hypot(
                  center(q).x - center(core).x,
                  center(q).y - center(core).y,
                ) < Math.hypot(v.x - center(core).x, v.y - center(core).y),
            )
            .sort(
              (a, b) =>
                Math.hypot(center(a).x - v.x, center(a).y - v.y) -
                Math.hypot(center(b).x - v.x, center(b).y - v.y),
            )[0] || core;
      let a = pos(o),
        b = pos(near),
        c = screen(v.x, center(near).y);
      path([a, c, b], "#261c2388", 10 * z);
      path([a, c, b], "#a89371cd", 6 * z);
      path([a, c, b], "#54493ed9", 2 * z);
      if (homeMap) {
        let d = (time * 0.12 + v.x / 152) % 1,
          p = d < 0.5 ? a : c,
          q = d < 0.5 ? c : b;
        d = (d * 2) % 1;
        let x = p.x + (q.x - p.x) * d,
          y = p.y + (q.y - p.y) * d;
        ellipse(x, y, 5 * z, 3 * z, "#213048");
        ellipse(x, y - 2 * z, 3 * z, 2 * z, "#ffdf90");
      }
    }
  paintDistrict({
    g,
    art,
    home: homeMap,
    list,
    t: time,
    screen,
    z,
    px,
    py,
    W,
    H,
    plan,
    rect,
    pos,
    target,
    low: S.low,
    mode,
  });
  if (plan) {
    for (let x = 0; x <= 1200; x += 40)
      path([screen(x, 0), screen(x, 800)], "#d6ffe967", 1);
    for (let y = 0; y <= 800; y += 40)
      path([screen(0, y), screen(1200, y)], "#d6ffe967", 1);
  }
  if (
    mode === "scout" ||
    (mode === "battle" && !defending && (point || (manual && paused)))
  ) {
    let q = "#40efbf14",
      s = "#98ebde8f";
    patch(0, 0, 1200, 800 / 3, q, s);
    patch(0, 1600 / 3, 1200, 800, q, s);
    patch(0, 800 / 3, 400, 1600 / 3, q, s);
    patch(800, 800 / 3, 1200, 1600 / 3, q, s);
    for (let [a, b, n] of [
      [420, 90, "N"],
      [40, 380, "W"],
      [1100, 360, "E"],
      [420, 710, "S"],
    ]) {
      let p = screen(a, b);
      ellipse(p.x, p.y, 14, 14, "#122536cc", "#90f3df");
      label({ ...p, y: p.y + 4 }, n);
    }
  }
  for (let o of list) {
    let def = C.defenses[o.buildingId],
      a = pos(o);
    if (
      def &&
      (mode === "scout" ||
        o === sel ||
        (mode === "battle" && intel && damage[o.id] !== 0))
    ) {
      let r = def.range * (1 + ((o.level || 1) - 1) * 0.05);
      ellipse(
        a.x,
        a.y,
        r * 1.188 * z,
        r * 0.721 * z,
        o === sel ? "#ffd26835" : "#fa915514",
        o === sel ? "#fff399" : "#ffaf888a",
      );
    }
  }
  if (mode === "scout")
    for (const [x, y] of terrain(target).gates) {
      let p = screen(x, y);
      label(p, "PASS", "#ffdb89");
    }
  if (mode === "battle" && order && damage[order.id] !== 0) {
    const p = pos(order);
    ellipse(p.x, p.y, 66 * z, 38 * z, "#73ffff22", "#9cfffa");
    label({ x: p.x, y: p.y - 85 * z }, "FOCUS", "#a9ffff");
  }
  if (ghost) list = list.concat(ghost);
  painted = [];
  let queue = list.map((o) => ({
    y: pos(o).y,
    paint: () => building(o, time),
  }));
  if (mode === "battle")
    for (let u of Object.values(view))
      if (u.hp > 0)
        queue.push({
          y: screen(u.x, u.y).y + 38 * z,
          paint: () => drawUnit(u, time),
        });
  queue.sort((a, b) => a.y - b.y).forEach((i) => i.paint());
  if (point) {
    let a = screen(point.x, point.y);
    ellipse(a.x, a.y, 28, 16, "#1fe6c844", "#9affdc");
    label({ x: a.x, y: a.y - 23 }, "DROP  •  " + load(wave));
  }
  if (mode === "battle") for (let e of particles) effect(e);
}
function loop(ms) {
  let dt = Math.min(150, ms - frameTime);
  frameTime = ms;
  if (mode === "battle" && !ended) {
    if (order && damage[order.id] === 0) {
      order = null;
      ui();
    }
    if (outro) {
      outro += dt;
      if (outro > 1150) finish();
    } else if (!paused) {
      let next = Math.min(result.durationTicks, tick + dt * 0.03 * speed);
      if (lastTick < 0) runTick(0);
      for (let n = Math.floor(tick) + 1; n <= next; n++) runTick(n);
      tick = next;
      follow(dt);
      if (tick >= result.durationTicks) {
        if (
          !S.low &&
          !result.retreated &&
          particles.some(
            (e) => e.type.endsWith("destroyed") && tick - e.tick < 10,
          )
        ) {
          outro = 1;
          order = null;
          $("footer").innerHTML = "";
          $("#dock").innerHTML = "";
        } else finish();
      }
    }
    clock();
  }
  draw(ms);
  requestAnimationFrame(loop);
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (ended) home();
    else {
      close();
      order = point = ghost = plan = sel = null;
      ui();
    }
  }
});
loadArt()
  .then(() => {
    $("#alert").textContent = "";
    resize();
    if (S.active) {
      target = S.active.target;
      play(
        { ...S.active.b, content: revised(C, S.active.b.marks) },
        S.active.raid,
        false,
      );
    } else home();
    setInterval(accrue, 1000);
    requestAnimationFrame(loop);
  })
  .catch((error) => {
    console.error("Meridian startup failed", error);
    $("#alert").textContent = "";
    $("#dialog").innerHTML =
      '<section><h2>Could not open Meridian</h2><p>Check the connection and retry. Saved progress has been preserved.</p><a href="/meridian/">Reload Meridian</a> · <a href="/">Return to classic</a></section>';
  });
