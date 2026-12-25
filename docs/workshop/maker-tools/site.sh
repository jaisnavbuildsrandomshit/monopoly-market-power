#!/bin/bash
# site.sh [nocheck]: type check, then build the lab site into maker/site and serve it on 5251 if nobody does yet.
S=/tmp/claude-0/s/224672341339/scratchpad; cd $S/wt/maker/game
[ "$1" = nocheck ] || node_modules/.bin/tsc --noEmit -p . || exit 1
node_modules/.bin/vite build --config $S/maker/tools/lab.config.mjs --configLoader runner --logLevel error || exit 1
if ! curl -s -o /dev/null http://localhost:5251/; then
  (setsid nohup node_modules/.bin/vite preview --outDir $S/maker/site --port 5251 --strictPort > $S/maker/server.log 2>&1 & echo $! > $S/maker/server.pid)
  sleep 1.5
fi
echo built
