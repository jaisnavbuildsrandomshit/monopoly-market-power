#!/bin/bash
# gest.sh out clip@t clip@t …: every person in these gestures (what@t → what_who) → pics/<out>.png
S=/tmp/claude-0/s/224672341339/scratchpad; o=$1; shift
c=$($S/b3d/env/bin/python - "$@" <<'P'
import json,sys,urllib.parse
out=[]
for a in sys.argv[1:]:
    n,t=a.split('@')
    for w in ('zara','ruby','brick','vik','odile','lucien'): out.append(dict(who=w,clip=f'{n}_{w}',at=float(t),yaw=0))
print(urllib.parse.quote(json.dumps(out)))
P
)
$S/maker/tools/see.sh $o "cast=$c&w=300&h=330&cols=6&zoom=1.2&cy=50&table=0&chair=0&back=%23554a4a&lamp=1.1"
