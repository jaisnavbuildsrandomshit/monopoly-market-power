#!/bin/bash
export NODE_PATH=$(npm root -g); S=/tmp/claude-0/s/224672341339/scratchpad
SLOT_LIMIT=${LIMIT:-200} exec $S/tools/slot.sh node $S/maker/tools/people.cjs "$@"
