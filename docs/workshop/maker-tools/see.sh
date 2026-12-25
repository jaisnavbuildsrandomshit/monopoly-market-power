#!/bin/bash
# see.sh out "who=…&…" [more]: build the lab site without type check and take people pictures → pics/<out>.png
S=/tmp/claude-0/s/224672341339/scratchpad; M=$S/maker
[ -n "$NOBUILD" ] || $M/tools/site.sh nocheck >/dev/null
a=(); while [ $# -gt 1 ]; do a+=("$M/pics/$1.png" "$2"); shift 2; done
$M/tools/people.sh "${a[@]}" 2>&1 | grep -v "GPU stall\|0 errors.*PCFSoft\|^$"
