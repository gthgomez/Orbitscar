// All decoration is projected from the same coordinates and clock as the battle.
// No mutable animation state. Re-seeking a replay also rewinds shafts, tracks and traffic.
import { terrain } from "./terrain.js";
const TAU = 2 * Math.PI;
const point = (x, y) => ({ x, y }),
  shift = (p, x, y) => point(p.x + x, p.y + y);
function disc(g, x, y, w, h, fill) {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, w, h, 0, 0, TAU);
  g.fill();
}
function path(g, pts, color, width = 1, fill) {
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  if (fill) {
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  }
  if (color) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
  }
}
function halo(g, p, r, color) {
  let light = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
  light.addColorStop(0, color);
  light.addColorStop(1, color.slice(0, 7) + "00");
  disc(g, p.x, p.y, r, r, light);
}

const podX = [
  1.4 / 6.42,
  0.93 / 6.15,
  0,
  1.52 / 6.15,
  1.22 / 6.15,
  1.09 / 6.15,
];
const beltLen = [0.532, 0.514, 0, 0.496, 0.585, 0.42];
// Kept in local coordinates where the asset faces down (+Y).
function groundDrive(g, k, w, odo, t, slot, active, low) {
  const x = podX[k] * w,
    l = beltLen[k] * w * 0.5;
  for (let side of [-1, 1]) {
    const dx = side * x;
    if (active && !low) {
      // Advancing track marks. Distance, not elapsed time, sets the tread pitch.
      const stride = w * 0.092,
        phase = (odo % 6.1) / 6.1;
      for (let i = 0; i < 6; i++) {
        g.fillStyle = "rgba(42,21,15," + 0.34 * (1 - i / 6) + ")";
        g.fillRect(
          dx - w * 0.058,
          -l - (phase + i) * stride,
          w * 0.116,
          w * 0.047,
        );
      }
      for (let i = 0; i < 3; i++) {
        const f = (t * 1.94 + i * 0.333 + slot * 0.21) % 1;
        disc(
          g,
          dx + side * w * f * 0.12,
          -l - w * f * 0.42,
          w * (0.086 + 0.091 * f),
          w * (0.048 + 0.08 * f),
          "rgba(239,193,137," + 0.43 * (1 - f) + ")",
        );
      }
    }
    // Back-pressure at idle, twin exhaust flames during an advance.
    if (active && !low) {
      const h = w * (0.143 + 0.036 * Math.sin(t * 29 + side + slot));
      path(
        g,
        [
          point(dx - w * 0.046, -l),
          point(dx, -l - h),
          point(dx + w * 0.044, -l),
        ],
        null,
        0,
        "#ff92269b",
      );
      path(
        g,
        [
          point(dx - w * 0.023, -l),
          point(dx, -l - h * 0.55),
          point(dx + w * 0.024, -l),
        ],
        null,
        0,
        "#ffefd6df",
      );
    }
  }
}
function movingShoes(g, k, w, odo) {
  let margin = k === 0 ? 0.259 : 0.182,
    step = w * 0.071;
  for (let dir of [-1, 1]) {
    let dx = dir * (podX[k] + (k === 0 ? 0.061 : 0.039)) * w;
    g.fillStyle = "#c1d1d0ab";
    for (let j = -3; j < 4; j++) {
      let y = (j - (odo % 6.1) / 6.1) * step;
      if (Math.abs(y) < margin * w)
        g.fillRect(dx - w * 0.016, y, w * 0.032, w * 0.019);
    }
  }
}
function fans(g, w, t, level) {
  // Fan locations from foundry.airframe under the orthographic Blender lens.
  const unit = w / 6.15;
  for (let a of [-1, 1])
    for (let b of [-1, 1]) {
      let x = a * (1.3 + 0.185 * level) * unit,
        y = (-(b * 1.11 + 0.16) * 0.909 - 0.18) * unit;
      g.save();
      g.translate(x, y);
      g.scale(1, 0.91);
      disc(g, 0, 0, 0.41 * unit, 0.41 * unit, "#0b3047d4");
      g.rotate(t * (a * b * 16));
      g.strokeStyle = "#d2ffffd7";
      g.lineWidth = 0.087 * unit;
      for (let j = 0; j < 3; j++) {
        g.beginPath();
        g.arc(0, 0, 0.313 * unit, (j * TAU) / 3, (j * TAU) / 3 + 1.34);
        g.stroke();
      }
      disc(g, 0, 0, 0.122 * unit, 0.122 * unit, "#dfffff");
      g.restore();
    }
}
export function paintVehicle({ g, p, w, u, art, z, tick, time, yaw, id, low }) {
  const k = u.k,
    slot = u.slot ?? 0,
    t = low ? 0 : time;
  const angle = u.angle ?? yaw,
    active = u.moved != null && tick - u.moved < 4;
  const flight = k === 2,
    level = id.endsWith("m3") ? 2 : id.endsWith("m2") ? 1 : 0;
  const altitude = flight
    ? z * (16 + (!low ? 2.9 * Math.sin(4 * t + slot) : 0))
    : 0;
  const odo = u.odo ?? 0;
  const age = tick - (u.recoil ?? -12);
  const recoil = low || age < 0 ? 0 : Math.max(0, 1 - age / 7) ** 2;
  g.save();
  disc(
    g,
    p.x + w * 0.058,
    p.y + w * 0.052,
    w * (flight ? 0.29 : 0.357),
    w * 0.179,
    flight ? "#23121c5f" : "#30181e63",
  );
  g.translate(p.x, p.y - altitude);
  g.save();
  g.rotate(angle);
  if (!flight) {
    groundDrive(g, k, w, odo, t, slot, active, low);
    disc(g, 0, 0, w * 0.31, w * 0.35, "#160e1682");
  }
  const gun = art[id + "gun"],
    hull = gun ? art[id + "hull"] : art[id];
  g.drawImage(hull, -w / 2, -w / 2, w, w);
  if (!flight && active && !low && w >= 34) movingShoes(g, k, w, odo);
  if (flight && !low && w >= 22) fans(g, w, t, level);
  if (k === 5 && !low) {
    const r = (level === 2 ? 0.38 : level === 1 ? 0.28 : 0.192) * w;
    g.lineWidth = 0.022 * w;
    g.strokeStyle = "#f6c9fff2";
    for (let j = 0; j < 3; j++) {
      let a = t * 1.9 + (j * TAU) / 3;
      g.beginPath();
      g.arc(0, -w * 0.062, r, a, a + 0.69);
      g.stroke();
    }
    halo(g, point(0, -w * 0.09), w * 0.18, "#d983ffbe");
  }
  if (k === 4 && !low) {
    const x = Math.sin(5 * t + slot) * 0.095 * w;
    halo(g, point(x, -w * 0.164), w * 0.117, "#ffc652bf");
    disc(g, x, -w * 0.164, w * 0.022, w * 0.015, "#fff1b6");
  }
  g.restore();
  if (gun) {
    g.rotate(yaw);
    // Gun traverses independently from the steering hull. A Ram absorbs more kick.
    g.drawImage(
      gun,
      -w / 2,
      -w * (0.5 + recoil * (k === 3 ? 0.075 : 0.056)),
      w,
      w,
    );
  }
  g.restore();
}

// Industrial perimeter. Position along each lane uses a constant world speed
// through all eight segments, even at the short bevels.
const ring = [
  [177, 68],
  [1047, 68],
  [1080, 101],
  [1080, 707],
  [1047, 740],
  [177, 740],
  [144, 707],
  [144, 101],
  [177, 68],
];
const distances = ring
  .slice(1)
  .map(([x, y], i) => Math.hypot(x - ring[i][0], y - ring[i][1]));
const circuit = distances.reduce((a, b) => a + b, 0);
function drive(t, direction, offset) {
  let dist = (((t * direction * 42 + offset) % circuit) + circuit) % circuit;
  let i = 0;
  while (i < distances.length - 1 && dist >= distances[i])
    dist -= distances[i++];
  let [x, y] = ring[i],
    dx = (ring[i + 1][0] - x) / distances[i],
    dy = (ring[i + 1][1] - y) / distances[i];
  return [
    x + dx * dist - dy * direction * 6,
    y + dy * dist + dx * direction * 6,
    dx * direction,
    dy * direction,
  ];
}

const districts = [
  [192, 4, "rig", 125],
  [291, 5, "cantina", 117],
  [377, 4, "cantina", 110],
  [474, 5, "substation", 101],
  [645, 6, "comms", 120],
  [753, 10, "hab", 99],
  [844, 7, "cantina", 113],
  [948, 7, "rig", 136],
  [1038, 8, "substation", 93],
  [1144, 85, "substation", 112],
  [1140, 183, "substation", 115],
  [1140, 266, "comms", 106],
  [1144, 491, "rig", 124],
  [1147, 586, "hab", 104],
  [1142, 680, "cantina", 114],
  [1093, 789, "cantina", 103],
  [980, 799, "cantina", 110],
  [890, 797, "cantina", 116],
  [799, 797, "comms", 106],
  [716, 797, "hab", 88],
  [525, 796, "rig", 132],
  [419, 796, "substation", 106],
  [326, 796, "substation", 106],
  [205, 793, "rig", 113],
  [206, 195, "hab", 87],
  [213, 283, "cantina", 85],
  [213, 540, "substation", 94],
  [235, 653, "cantina", 103],
  [318, 676, "hab", 90],
  [658, 112, "rig", 96],
  [973, 561, "substation", 90],
  [907, 669, "rig", 104],
  [544, 242, "hab", 83],
  [690, 401, "cantina", 88],
  [775, 427, "substation", 81],
  [1010, 237, "comms", 93],
].sort((a, b) => a[0] + a[1] - b[0] - b[1]);

function civilLoop(g, pt, z, t, stamp, low, mode, rects) {
  const pts = ring.map(([x, y]) => pt(x, y));
  g.save();
  g.lineJoin = "round";
  for (let [c, width] of [
    ["#5a331cb8", 33],
    ["#d6ae76", 29],
    ["#4f4240", 25],
    ["#796558", 20],
  ])
    path(g, pts, c, width * z);
  g.setLineDash([9 * z, 13 * z]);
  path(g, pts, "#ead3a68a", 1.7 * z);
  g.setLineDash([]);
  for (let i of [0, 2, 4, 6]) {
    let a = pts[i],
      b = pts[i + 1];
    for (let h = 0; h <= 1; h += 0.25) {
      let p = point(a.x + (b.x - a.x) * h, a.y + (b.y - a.y) * h);
      disc(g, p.x, p.y, 3.4 * z, 2.3 * z, "#ffdea0");
    }
  }
  if (mode === "home" && !low)
    for (let j = 0; j < 9; j++) {
      const [x, y, dx, dy] = drive(
        t,
        j % 3 === 0 ? -1 : 1,
        (j * circuit) / 9 + Math.cos(j) * 47,
      );
      if (
        rects.some(
          ([l, a, r, b]) =>
            x >= l - 21 && x <= r + 21 && y >= a - 21 && y <= b + 21,
        )
      )
        continue;
      const p = pt(x, y),
        q = pt(x + dx * 19, y + dy * 19);
      disc(g, p.x + 2 * z, p.y + 2 * z, 12 * z, 6 * z, "#2b1f2b77");
      stamp(
        j % 3 ? "unit4" : "unit0",
        p,
        37,
        Math.atan2(q.y - p.y, q.x - p.x) - Math.PI / 2,
      );
      disc(g, q.x, q.y, 2 * z, 1.4 * z, "#fff7ca");
    }
  g.restore();
}
function smoke(g, p, z, t, seed, hot) {
  for (let i = 0; i < 5; i++) {
    let f = (t * (hot ? 0.33 : 0.41) + seed * 0.021 + i / 5) % 1;
    let x = p.x + z * ((hot ? 40 : 27) * f + 6 * Math.sin(seed + f * 7) * f),
      y = p.y - z * (hot ? 75 : 44) * f;
    let rad = z * (4 + f * (hot ? 15 : 8));
    disc(
      g,
      x,
      y,
      rad,
      rad * 0.81,
      "rgba(" + (hot ? "48,29,39," : "255,249,220,") + 0.33 * (1 - f) + ")",
    );
  }
}
function civilianSites(g, pt, z, t, stamp, low, mode, rects, visible) {
  for (let [x, y, name, w] of districts) {
    if (
      rects.some(
        ([l, a, r, b]) => x > l - 41 && x < r + 41 && y > a - 41 && y < b + 41,
      )
    )
      continue;
    const p = pt(x, y);
    if (!visible(p, 140)) continue;
    const road =
      x > 1080 ? pt(1080, y) : y < 68 ? pt(x, 68) : y > 740 ? pt(x, 740) : null;
    if (road) {
      path(g, [p, road], "#4628308a", 12 * z);
      path(g, [p, road], "#cca072ac", 8 * z);
      path(g, [p, road], "#786255de", 5 * z);
    }
    let q = shift(p, 0, -w * z * 0.16);
    disc(
      g,
      p.x + 5 * z,
      p.y + 3 * z,
      w * z * 0.341,
      w * z * 0.168,
      "#391e2480",
    );
    stamp(name, q, w);
    if (!low) {
      if (name === "substation")
        smoke(g, shift(q, -0.068 * w * z, -0.195 * w * z), z, t, x, false);
      if (name === "rig" || name === "comms") {
        let k = (Math.sin(t * 3.6 + x) + 1) * 0.5;
        if (k > 0.45)
          halo(
            g,
            shift(
              q,
              (name === "rig" ? 0.237 : 0.07) * w * z,
              (name === "rig" ? -0.046 : -0.178) * w * z,
            ),
            11 * z,
            name === "rig" ? "#ff9728ec" : "#7cf6ffde",
          );
      }
      if (name === "cantina" && Math.sin(x + t * 1.9) > 0.11)
        halo(
          g,
          shift(q, -0.117 * w * z, -0.003 * w * z),
          w * 0.118 * z,
          "#ffd38384",
        );
    }
  }
  if (mode === "home" && !low)
    for (let j = 0; j < 2; j++) {
      let a = t * 0.126 + j * 3.15,
        p = pt(601 + 497 * Math.cos(a), 402 + 361 * Math.sin(a));
      if (!visible(p, 100)) continue;
      let q = pt(
        601 + 497 * Math.cos(a + 0.06),
        402 + 361 * Math.sin(a + 0.06),
      );
      disc(g, p.x, p.y, 13 * z, 6 * z, "#301f2761");
      stamp(
        "unit2",
        shift(p, 0, -z * (72 + 6 * Math.sin(4 * a))),
        49,
        Math.atan2(q.y - p.y, q.x - p.x) - Math.PI / 2,
      );
    }
}

function foundation(g, r, pt, z, home) {
  const [l, a, x, b] = r,
    cut = Math.min(15, (x - l) * 0.19, (b - a) * 0.19);
  const corners = (d) =>
    [
      [l + d + cut, a + d],
      [x - d - cut, a + d],
      [x - d, a + d + cut],
      [x - d, b - d - cut],
      [x - d - cut, b - d],
      [l + d + cut, b - d],
      [l + d, b - d - cut],
      [l + d, a + d + cut],
    ].map(([u, v]) => pt(u, v));
  const deck = corners(1);
  path(
    g,
    deck.map((p) => shift(p, 4 * z, 7 * z)),
    null,
    0,
    "#29142381",
  );
  path(
    g,
    deck.map((p) => shift(p, 0, 4 * z)),
    "#2b1a1d",
    2 * z,
    "#392c33",
  );
  path(
    g,
    deck,
    home ? "#e5b46d" : "#ad8476",
    1.7 * z,
    home ? "#766054" : "#624950",
  );
  const ring = corners(Math.min(6, cut * 0.65));
  path(g, ring, home ? "#ac8b66" : "#8d6866", 2 * z, "#39333a");
  for (let i = 1; i < 8; i += 2) {
    path(g, [deck[i], deck[(i + 1) % 8]], home ? "#ffce72" : "#eb8254", 3 * z);
  }
}

// All craters, wheel ruts and survey paint lie flat. Only simulation blocks
// receive tall rock models. Salvage props stand beyond the deployment floor.
const basins = [
  [110, 250, 46],
  [311, 63, 24],
  [439, 119, 42],
  [770, 75, 42],
  [1030, 233, 61],
  [1083, 657, 53],
  [911, 695, 25],
  [306, 663, 44],
  [94, 630, 46],
  [72, 473, 19],
  [594, 586, 30],
  [535, 347, 21],
  [966, 471, 24],
];
function cinder(g, pt, z, t, stamp, low, visible) {
  for (const [x, y, r] of basins) {
    let p = pt(x, y);
    if (!visible(p, 120)) continue;
    // Wind-scoured, eroded impact rims.
    const quant = low ? 13 : 26;
    const ring = (scale, vertical, seed) =>
      Array.from({ length: quant }, (_, j) => {
        let a = (TAU * j) / quant,
          dr =
            r *
            scale *
            z *
            (1 +
              Math.sin(x + j * 153.47) * 0.14 +
              Math.cos(y + j * 3.1 + seed) * 0.11);
        return point(
          p.x + dr * Math.cos(a),
          p.y + dr * 0.57 * Math.sin(a) + vertical * z,
        );
      });
    path(g, ring(1.08, 3, 1), null, 0, "#f0a67926");
    path(g, ring(1, 0, 1), null, 0, "#47283b42");
    path(g, ring(0.76, -1, 3), null, 0, "#3d22354e");
    for (let j = 0; j < (low ? 3 : 14); j++) {
      let a = j * 2.89 + x,
        dist = z * r * (0.87 + Math.abs(Math.cos(x + j)) * 0.77),
        sx = p.x + Math.cos(a) * dist,
        sy = p.y + Math.sin(a) * dist * 0.55;
      disc(g, sx, sy, z * (1 + (j % 5)), z * (1 + (j % 3)), "#562e33b3");
      if (j % 2 === 0)
        disc(g, sx, sy - z, z * (1 + (j % 3)), 1.4 * z, "#ffa963a8");
    }
  }
  for (let route of [
    [
      [20, 367],
      [119, 367],
      [188, 436],
      [188, 615],
      [360, 787],
    ],
    [
      [375, 0],
      [518, 102],
      [621, 102],
      [765, 242],
      [1060, 242],
      [1190, 369],
    ],
    [
      [1195, 528],
      [864, 528],
      [763, 630],
      [763, 800],
    ],
  ]) {
    const pts = route.map(([x, y]) => pt(x, y));
    g.save();
    g.lineJoin = "round";
    path(g, pts, "#55312d33", 19 * z);
    path(g, pts, "#ffc88726", 6 * z);
    g.setLineDash([3 * z, 9 * z]);
    path(g, pts, "#421f332f", 15 * z);
    g.restore();
  }
  for (let [x, y, name, w] of [
    [-54, 229, "rig", 151],
    [-53, 588, "comms", 126],
    [282, -58, "substation", 135],
    [913, -50, "rig", 168],
    [1248, 155, "comms", 148],
    [1246, 553, "rig", 123],
    [955, 856, "substation", 143],
    [161, 853, "rig", 149],
  ]) {
    let p = pt(x, y);
    if (!visible(p, 180)) continue;
    let q = x < 0 || x > 1200 ? pt(x, y + 117) : pt(x + 117, y);
    path(g, [p, q], "#37243468", 13 * z);
    path(g, [p, q], "#c0896270", 6 * z);
    path(g, [p, q], "#5c3938af", 3 * z);
    for (let i = 0; i < 2; i++) {
      let size = 39 + i * 12,
        o = x < 0 || x > 1200 ? pt(x, y + 74 + i * 34) : pt(x + 74 + i * 34, y);
      stamp("scar" + i, o, size);
    }
    g.save();
    g.globalAlpha = 0.66;
    disc(g, p.x, p.y, w * 0.41 * z, w * 0.19 * z, "#350f249e");
    stamp(name, shift(p, 0, -0.15 * w * z), w);
    g.restore();
    if (!low) {
      let vent = shift(p, w * z * 0.09, -w * z * 0.29);
      halo(g, vent, (16 + 4 * Math.sin(t * 8 + x)) * z, "#ff6219c3");
      smoke(g, vent, z, t, x + 88, true);
    }
  }
}

function ridge(g, pt, z, t, stamp, low, visible, target, home) {
  const { blocks, gates } = terrain(target, home);
  // Every forbidden cell has an exact ground-plane boundary. Rock height
  // projects upwards, preserving the actual width and direction of each gap.
  for (let b of blocks) {
    const { left: l, top: a, right: r, bottom: d } = b;
    let p = pt((l + r) / 2, (a + d) / 2);
    if (!visible(p, 75)) continue;
    path(
      g,
      [pt(l, a), pt(r, a), pt(r, d), pt(l, d)],
      null,
      0,
      home ? "#67352953" : "#54253a42",
    );
    disc(g, p.x + 5 * z, p.y + 1.5 * z, z * 28, z * 15, "#2f17236e");
  }
  for (const b of [...blocks].sort((a, b) => a.left + a.top - b.left - b.top)) {
    let p = pt((b.left + b.right) / 2, (b.top + b.bottom) / 2);
    if (!visible(p, 75)) continue;
    const seed = b.left / 40 + b.top / 8;
    const i = Math.floor(Math.abs(Math.cos(seed * 19.31)) * 30) % 3;
    const size = 78 + 13 * Math.sin(seed * 4.4);
    stamp("scar" + i, shift(p, 0, -size * z * 0.105), size, 0, seed % 2 === 0);
    if (!home && i === 2 && !low)
      halo(
        g,
        shift(p, 4 * z, -6 * z),
        z * (9 + 4 * Math.sin(seed + t * 3)),
        "#ff6029ac",
      );
  }
  for (const [x, y] of gates) {
    let p = pt(x, y);
    if (!visible(p, 114)) continue;
    let horizontal = blocks.some(
      (r) => y === r.top + 20 && Math.abs(r.left + 20 - x) <= 100,
    );
    const radius = home ? 76 : 56;
    for (const dir of [-1, 1]) {
      let edge = pt(
        x + (horizontal ? dir * radius : 0),
        y + (horizontal ? 0 : dir * radius),
      );
      let end = shift(edge, 0, -30 * z);
      disc(g, edge.x, edge.y, z * 8, z * 4, "#2c1f25a8");
      path(g, [edge, end], "#282936", 5 * z);
      path(g, [shift(edge, 0, -20 * z), end], "#e1b273", 5 * z);
      halo(g, end, (low ? 12 : 15 + 4 * Math.sin(t * 4)) * z, "#ffc24bd6");
      disc(g, end.x, end.y, 3.5 * z, 3.8 * z, "#fff4b4");
      const v = horizontal ? [0, dir] : [dir, 0];
      const n = horizontal ? [dir, 0] : [0, dir];
      // Entry chevrons remain passable and point through the actual navigation gap.
      for (let j = 0; j < 2; j++) {
        const u = 24 + j * 13;
        const paint = (a, b) =>
          pt(x + v[0] * a + n[0] * b, y + v[1] * a + n[1] * b);
        path(
          g,
          [paint(u + 7, 9), paint(u, 0), paint(u + 7, -9)],
          "#ffcc829a",
          2.8 * z,
        );
      }
    }
  }
}

export function paintDistrict({
  g,
  art,
  home,
  list,
  t,
  screen,
  z,
  W,
  H,
  plan,
  rect,
  target,
  low,
  mode,
}) {
  const pt = screen,
    visible = (p, d) =>
      p.x >= -d * z && p.x <= W + d * z && p.y >= -d * z && p.y <= H + d * z;
  function stamp(id, p, w, angle = 0, flip = false) {
    if (!visible(p, w)) return;
    g.save();
    g.translate(p.x, p.y);
    if (angle) g.rotate(angle);
    if (flip) g.scale(-1, 1);
    const size = w * z;
    g.drawImage(art[id], -size / 2, -size / 2, size, size);
    g.restore();
  }
  g.save();
  g.lineJoin = "round";
  let rects = list.map((o) => rect(o));
  if (home) {
    civilLoop(g, pt, z, t, stamp, low || plan, mode, rects);
    if (!plan) civilianSites(g, pt, z, t, stamp, low, mode, rects, visible);
  } else cinder(g, pt, z, t, stamp, low, visible);
  ridge(g, pt, z, t, stamp, low, visible, target, home);
  for (let r of rects) {
    if (visible(pt((r[0] + r[2]) / 2, (r[1] + r[3]) / 2), 180))
      foundation(g, r, pt, z, home);
  }
  if (!low)
    for (let j = 0; j < 38; j++) {
      const x = ((j * 313 + t * (37 + (j % 9))) % 1530) - 155,
        y = Math.sin(j * 14) * 521 + 400;
      let p = pt(x, y);
      if (!visible(p, 64)) continue;
      const fade = (Math.sin(t * 1.8 + j * 13) + 1) * 0.5;
      g.globalAlpha = fade * 0.64;
      disc(
        g,
        p.x,
        p.y - z * (35 + Math.sin(t * 2 + j) * 8),
        (home ? 13 : 2) * z,
        1.3 * z,
        home ? "#ffdbaf80" : "#ffba79",
      );
    }
  g.restore();
}
