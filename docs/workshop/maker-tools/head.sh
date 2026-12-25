#!/bin/bash
# head.sh "names" views [--paint …]: heads from the workshop (sheet.py), all names at once → pics/s-all.png, one row each
S=/tmp/claude-0/s/224672341339/scratchpad; cd $S/wt/maker/tools/characters; v=$2; n=$1; shift 2; p=()
for w in $n; do timeout 400 $S/b3d/env/bin/python sheet.py $w $S/maker/pics/s-$w.png $v --size=${SIZE:-520} "$@" > $S/maker/sheet-$w.log 2>&1 & p+=($!); done; wait "${p[@]}"
grep -h "Error" $(for w in $n; do echo $S/maker/sheet-$w.log; done)
$S/b3d/env/bin/python - $n <<'P'
import sys; from PIL import Image
S='/tmp/claude-0/s/224672341339/scratchpad/maker/pics/s-'
im=[Image.open(S+w+'.png').convert('RGB') for w in sys.argv[1:]]; o=Image.new('RGB',(max(x.width for x in im),sum(x.height for x in im))); y=0
for x in im: o.paste(x,(0,y)); y+=x.height
o.save(S+'all.png'); print(o.size)
P
