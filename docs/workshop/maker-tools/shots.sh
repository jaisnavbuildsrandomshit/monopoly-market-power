#!/bin/bash
# shots.sh name seat q [mood] : one person at the table (SET=0|1|2): front, three-quarter, side, close, and as seen from the chair → pics/<name>.png
S=/tmp/claude-0/s/224672341339/scratchpad; M=$S/maker; k=$2; F=${4:-neutral}
$M/tools/cam.sh $1 $3 dev idle wait:600 stance:0 mood:$F wait:500 facing:$k,62,0,0,26 wait:900 facing:$k,62,0,0,24 wait:200 pic:front:560x640 facing:$k,62,38,2,24 wait:300 pic:q:560x640 facing:$k,62,88,0,24 wait:300 pic:side:560x640 facing:$k,40,-8,0,15,1 wait:300 pic:close:640x640 seat wait:600 pic:seat:1280x720 | grep -v "^pic"
$S/b3d/env/bin/python - $M/pics/$1 <<'P'
import sys
from PIL import Image
n=sys.argv[1]
ims=[Image.open(f'{n}-{k}.png').convert('RGB') for k in ('front','q','side','close')]
w=sum(i.width for i in ims); o=Image.new('RGB',(w,640)); x=0
for i in ims: o.paste(i,(x,0)); x+=i.width
o=o.resize((1856,int(640*1856/w))); o.save(f'{n}.png')
P
