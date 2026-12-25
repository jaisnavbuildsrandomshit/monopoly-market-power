#!/bin/bash
# st.sh name size q id steps...: pictures of a standoff in the lead's build
S=/tmp/claude-0/s/224672341339/scratchpad; export NODE_PATH=$(npm root -g)
n=$1; size=$2; q=$3; id=$4; shift 4
SLOT_LIMIT=${LIMIT:-240} exec $S/tools/slot.sh node $S/rules/stand.cjs url=http://localhost:5200/ size=$size q=$q name=$n id=$id out=$S/lead/pics $EXTRA -- "$@"
