#!/bin/bash
# mkwt.sh <id> : a working copy for one builder, on branch season/<id>, from the newest claude/season
S=/tmp/claude-0/s/224672341339/scratchpad
cd /home/user/monopoly-market-power || exit 1
git worktree add -q -b "season/$1" "$S/wt/$1" claude/season && ln -s /home/user/monopoly-market-power/game/node_modules "$S/wt/$1/game/node_modules" && mkdir -p "$S/$1" && echo "$S/wt/$1 on season/$1 at $(git -C "$S/wt/$1" log --oneline -1)"
