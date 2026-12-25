#!/bin/bash
# Runs one command that draws 3D as soon as one of three places is free, so that helpers do not choke the machine.
#   slot.sh node look.cjs ...      (SLOT_LIMIT=seconds, default 150)
D=/tmp/claude-0/s/224672341339/scratchpad/locks
while :; do
  for i in 1 2 3; do
    exec 9>"$D/render$i"
    if flock -n 9; then
      timeout -k 5 "${SLOT_LIMIT:-150}" "$@" 9>&-
      exit $?
    fi
  done
  sleep 0.7
done
