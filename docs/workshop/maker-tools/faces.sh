#!/bin/bash
# faces.sh name q [mood]: every face at the table (sets 0 and 2) from in front and a little aside → pics/<name>.png
S=/tmp/claude-0/s/224672341339/scratchpad; M=$S/maker; F=${3:-neutral}
one() { local st="dev idle wait:500 stance:0 mood:$F wait:700"; for k in 1 2 3; do st="$st facing:$k,58,14,1,25 wait:500 facing:$k,58,14,1,25 wait:150 pic:$k:460x540"; done; SET=$1 $M/tools/cam.sh $2 $3 $st | grep -v "^pic\|MIME\|^ERRORS"; }
one 0 $1-a $2 & one 2 $1-b $2 & wait
$S/b3d/env/bin/python - $M/pics/$1 <<'P'
import sys
from PIL import Image
n=sys.argv[1]; o=Image.new('RGB',(1380,1080))
for r,s in enumerate('ab'):
    for k in (1,2,3): o.paste(Image.open(f'{n}-{s}-{k}.png').convert('RGB'),((k-1)*460,r*540))
o.save(f'{n}.png')
P
