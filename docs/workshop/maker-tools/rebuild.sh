#!/bin/bash
# rebuild.sh names... [--draft] [--repaint] [--flat] [--head]   parts, bake, pack, detail levels
S=/tmp/claude-0/s/224672341339/scratchpad; cd $S/wt/maker/tools/characters
N=(); F=(); for a in "$@"; do [[ $a == --* ]] && F+=("$a") || N+=("$a"); done
{ $S/b3d/env/bin/python export.py "${N[@]}" "${F[@]}" 2>&1 | grep "paint\|Error\|error\|File \|Trace\|rror:"; test ${PIPESTATUS[0]} = 0; } && node pack.mjs "${N[@]}" 2>&1 | cut -c1-200 | head -20 && node detail.mjs "${N[@]}" 2>&1 | cut -c1-200 | head -30
