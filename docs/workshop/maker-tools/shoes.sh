#!/bin/bash
# shoes.sh names…: trial pictures of the shoes, two directions → pics/shoe-all.png
S=/tmp/claude-0/s/224672341339/scratchpad; cd $S/wt/maker/tools/characters
for w in "$@"; do timeout 280 $S/b3d/env/bin/python $S/maker/try_shoes.py $w $S/maker/pics/shoe-$w.png ${YAW:--40,50} $LV 2>&1 | grep "parts\|{\|lite\|mini\|Error\|line" | tr '\n' ' '; echo $w; done
$S/b3d/env/bin/python - "$@" <<'P'
import sys; from PIL import Image
S='/tmp/claude-0/s/224672341339/scratchpad/maker/pics/shoe-'
im=[Image.open(S+w+'.png') for w in sys.argv[1:]]; w,h=im[0].size; c=1 if len(im)<3 else 2
o=Image.new('RGB',(w*c,h*((len(im)+c-1)//c)))
for i,x in enumerate(im): o.paste(x,((i%c)*w,(i//c)*h))
if o.width>2000: o=o.resize((o.width//2,o.height//2))
o.save(S+'all.png')
P
