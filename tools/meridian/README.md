# Meridian art sources

The game loads checked-in WebP images. These optional AGES and Blender generators support editing and re-rendering the models. The files in `ages_blender` contain the studio, mesh, material, render and save routines used by the project. Models use metres with Z up and the front facing negative Y.

Run from this directory with Blender 4.3.2, Python 3 and Bash. Use a working copy for experiments. Regeneration replaces local masters and the six projected socket manifests for Marks IV and V. Save manual edits elsewhere first.

| Command | Output |
| --- | --- |
| `bash generate.sh rigger` | Three Line Rigger marks with split hull and weapon layers |
| `bash generate.sh fleet` | Three marks for each of the other five vehicle families |
| `bash generate.sh towers` | Five marks of each defense, eight headings per mark and socket data |
| `bash generate.sh district` | Spire, wells, foundry, settlement props and ridge formations |
| `bash generate.sh library` | Industrial.blend with 120 collection assets and 20 material assets, plus four wreck renders |

Run only the families you are changing. The industrial library includes variants of 41 base designs. See [the inventory](spire/inventory.csv) for names, variants and generator functions. The two painted terrain backdrops are supplied as runtime images and excluded from these model recipes.

## Export and review

1. Inspect the generated `masters` files or `spire/Industrial.blend`. Check the silhouette at normal play size. A tower's traverse animation spans 96 frames with eight headings sampled every 12 frames starting at frame 1.
2. Run `python3 spire/manifest.py` to rebuild `tower-sockets.json`. Marks I–III use the geometry recipe. Marks IV–V use exported Blender projections. Each of the 120 entries gives the ground, rotation axis, muzzle and individual firing origins. Image Y increases downwards.
3. Run `node pack.cjs` with Sharp available to Node. For an isolated tool install, use `npm install --prefix /tmp/meridian-art sharp` and `NODE_PATH=/tmp/meridian-art/node_modules node pack.cjs`. The packer reads the generated PNGs and stages compressed copies under `runtime`.
4. Compare the changed renders in game. Copy the reviewed WebP files into `../../apps/web/src/meridian/art/` and the updated socket manifest into `../../apps/web/src/meridian/`. Check launcher barrels against projectile origins and inspect the Crown rail tips for clipping. Run the checks in [the play guide](../../docs/meridian/README.md).

For one new Storm Lance IV master, create the output directories and use the following command.

```sh
mkdir -p assets masters rotating
blender -b -t 2 --factory-startup --python-exit-code 1 -P spire/build.py -- 0 3
```
