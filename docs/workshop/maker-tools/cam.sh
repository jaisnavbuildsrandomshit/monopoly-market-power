#!/bin/bash
# cam.sh name q steps…: pictures at the table, into maker/pics  (SET=0|1|2, URL)
export NODE_PATH=$(npm root -g); S=/tmp/claude-0/s/224672341339/scratchpad; n=$1; q=$2; shift 2
SLOT_LIMIT=${LIMIT:-300} exec $S/tools/slot.sh node $S/art/scripts/cam.cjs url=${URL:-http://localhost:5251/} q=$q set=${SET:-0} ${EXTRA} out=$S/maker/pics name=$n -- "$@" 2>&1 | grep -v "GL_CLOSE\|GPU stall\|^ready"
