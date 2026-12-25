#!/bin/bash
# portrait3.sh name set q: the three people opposite: front, three-quarter, and the view from the chair → pics/<name>-<k>-{front,q}.png, <name>-seat.png  (URL=…)
S=/tmp/claude-0/s/224672341339/scratchpad; M=$S/maker; st="dev idle wait:700 stance:0 mood:neutral wait:900 seat wait:500 pic:seat:1600x900"
for k in 1 2 3; do st="$st facing:$k,62,0,0,25 wait:700 facing:$k,62,0,0,25 wait:200 pic:$k-front:520x640 facing:$k,62,38,2,25 wait:300 pic:$k-q:520x640"; done
SET=$2 $M/tools/cam.sh $1 $3 $st | grep -v "^pic\|MIME\|^ERRORS"
