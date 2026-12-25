# heads: notes (package C1, from the collar up)
Started 11:55 UTC, 25 Dec. Branch season/heads, port 5231.
## The method (works very well)
1. `headform.py`: a head = signed distance field from a few soft masses + lids and lips as curves (FORMS[name], numbers in dm on the neutral base's axes). `preview.py name out.png clay,paint` sphere-traces it in 40 s (no mesh).
2. `headfit.py`: draws the base mesh (hm08) onto it. Lid and lip loops are pinned to the curves, RBF warp + projection + evening out, limit surface lies on the design (residual 0.0002). `shapes()` gives morph control offsets.
3. `faceshapes.py`: the 14 shapes as formulas over design space; the same formulas move lashes, brows, teeth.
4. `features.py`: eyes, lashes, brows (hairs), teeth, tongue in design space; `Body.to_game()` takes them to the seated body (`cast.py`: `form='ruby'` switches a person over; the others still use the old way).
5. `lens.py`: Cycles photographer. My test scripts: `heads/dbg/clay.py`, `faces.py`, `heads/two.sh n`.
Old pictures: `heads/old/old-close.png`, `art/pics/c-ruby.png c-brick.png`. Bodies' UV islands 'earL/earR' are really the eye sockets.
## Next
skin painting (complexion.py), painted sheet, hair (ruby bob, brick beard), eye/skin/hair shaders, export + pack + in game, hats (cover), motion.ts pairs, fit.json, lite/mini.
