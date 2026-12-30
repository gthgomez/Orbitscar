/**
 * Decoded-raster validation for the Blender sprite pack (AGES-style checks):
 *  - every manifest PNG exists and matches its recorded sha256/size,
 *  - decoded pixels are neither blank/flat nor opaque-black placeholder squares
 *    (the First Light silent-failure mode: dimension-less SVGs rasterizing black),
 *  - alpha coverage is plausible for a subject sprite.
 * Run via `pnpm validate:sprites` (also part of `pnpm check`).
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { PNG } from "pngjs";

const manifest = JSON.parse(readFileSync(new URL("../apps/web/public/art/orbitscar/asset-manifest.json", import.meta.url), "utf8"));
const failures = [];
let checked = 0;
for (const asset of manifest.assets) {
  if (!asset.file.endsWith(".png")) continue;
  const path = new URL(`../apps/web/public/art/orbitscar/${asset.file}`, import.meta.url);
  let bytes;
  try { bytes = readFileSync(path); } catch { failures.push(`${asset.file}: missing`); continue; }
  const sha = createHash("sha256").update(bytes).digest("hex");
  if (asset.sha256 && sha !== asset.sha256) failures.push(`${asset.file}: sha256 mismatch`);
  if (asset.bytes !== undefined && bytes.length !== asset.bytes) failures.push(`${asset.file}: byte size ${bytes.length} != manifest ${asset.bytes}`);
  const png = PNG.sync.read(bytes);
  if (asset.dimensions && (png.width !== asset.dimensions[0] || png.height !== asset.dimensions[1])) failures.push(`${asset.file}: size ${png.width}x${png.height}`);
  const colors = new Set();
  let opaque = 0, nearBlackOpaque = 0, total = png.width * png.height;
  for (let i = 0; i < png.data.length; i += 4) {
    const [r, g, b, a] = [png.data[i], png.data[i + 1], png.data[i + 2], png.data[i + 3]];
    if (a > 200) {
      opaque += 1;
      if (r < 12 && g < 12 && b < 12) nearBlackOpaque += 1;
      if (colors.size < 100000) colors.add(`${r},${g},${b}`);
    }
  }
  const coverage = opaque / total;
  if (coverage < 0.04 || coverage > 0.92) failures.push(`${asset.file}: implausible alpha coverage ${(coverage * 100).toFixed(1)}%`);
  // The placeholder-square failure is ~100% near-black opaque. Blender sprites carry
  // a baked cast shadow, so allow up to 75% dark pixels before failing.
  if (opaque > 0 && nearBlackOpaque / opaque > 0.75) failures.push(`${asset.file}: mostly near-black opaque pixels (placeholder-square failure)`);
  if (colors.size < 24) failures.push(`${asset.file}: only ${colors.size} distinct opaque colors (flat placeholder)`);
  checked += 1;
}
if (failures.length > 0) {
  console.error(`Sprite validation FAILED (${failures.length}):\n${failures.join("\n")}`);
  process.exit(1);
}
console.log(`Sprite validation OK: ${checked} Blender sprites decoded, hashed, and non-flat.`);
