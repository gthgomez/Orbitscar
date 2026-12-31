// Optional art tool. Install Sharp in an external tool directory.
const fs = require("node:fs/promises");
const path = require("node:path");
const sharp = require("sharp");
sharp.concurrency(1);

async function pack() {
  const target = path.join(__dirname, "runtime");
  await fs.mkdir(target, { recursive: true });
  for (const folder of ["assets", "rotating"]) {
    const source = path.join(__dirname, folder);
    const pose = folder === "rotating";
    for (const file of await fs.readdir(source)) {
      if (!file.endsWith(".png") || file.endsWith(".inprogress.png")) continue;
      const width = pose ? 160 : file.startsWith("unit") ? 236 : 300;
      await sharp(path.join(source, file))
        .resize(width)
        .webp({ quality: pose ? 89 : 94, alphaQuality: 96 })
        .toFile(path.join(target, file.replace(/\.png$/, ".webp")));
    }
  }
}

pack().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
