#!/usr/bin/env bash
# Isolate Blender jobs so each one starts with an empty scene.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p assets masters rotating runtime
export OPENBLAS_NUM_THREADS=1 MALLOC_ARENA_MAX=2
render() {
  blender -b -t 2 --factory-startup --python-exit-code 1 -P "$1" -- "${@:2}"
}
case "${1:-}" in
  rigger)
    for level in 0 1 2; do render industrial.py rig "$level"; done
    ;;
  fleet)
    for vehicle in 1 2 3 4 5; do ONLY=$vehicle render foundry.py fleet; done
    ;;
  towers)
    for tower in 0 1 2; do
      for mark in 0 1 2; do ONLY=$tower$mark render foundry.py towers; done
      for mark in 3 4; do render spire/build.py "$tower" "$mark"; done
    done
    python3 spire/manifest.py
    ;;
  district)
    render forge.py buildings
    render works.py
    render district.py
    ;;
  library)
    render spire/library.py
    render spire/wrecks.py
    ;;
  *)
    echo "Choose rigger, fleet, towers, district or library." >&2
    exit 2
    ;;
esac
