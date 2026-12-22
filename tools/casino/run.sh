#!/bin/sh
# Whole pipeline: textures (if missing) -> scene + lightmap UVs -> bake A and B -> denoise and write lightmaps -> export -> compress into the game.
# usage: sh run.sh [res] [samplesA] [samplesB] [texel_cm]    e.g. sh run.sh 2048 64 32 2
set -e
RES=${1:-1024}
SA=${2:-16}
SB=${3:-16}
TEXEL=${4:-4}
HERE=$(cd "$(dirname "$0")" && pwd)
WORK=${WORK:-$HERE/.cache/work}
ASSETS="$HERE/../../game/src/assets/casino"
# Python needs bpy, numpy, scipy and pillow; set VENV to an environment that has them.
if [ -n "$VENV" ]; then . "$VENV/bin/activate"; fi
cd "$HERE"
[ -d "$WORK/tex" ] || nice -n 10 python build.py textures --work "$WORK"
nice -n 10 python build.py scene --work "$WORK" --res "$RES" --texel "$TEXEL"
nice -n 10 python build.py bake --work "$WORK" --pass_ A --res "$RES" --samples "$SA"
nice -n 10 python build.py bake --work "$WORK" --pass_ B --res "$RES" --samples "$SB"
nice -n 10 python build.py finish --work "$WORK" --res "$RES"
nice -n 10 python build.py export --work "$WORK"
cd "$WORK"
npx --yes gltfpack@1.3.0 -i hall_raw.glb -o "$ASSETS/hall.glb" -cc -kn -km -kv -vp 16 -vtf -vn 10
npx --yes gltfpack@1.3.0 -i table_raw.glb -o "$ASSETS/table.glb" -cc -kn -km -kv -vp 16 -vtf -vn 10
ls -la "$ASSETS"
