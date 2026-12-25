# maker: notes (package M1, the six people)
Branch season/maker, port 5251. Started 17:35 UTC, 25 Dec 2026.

## How to run things
- `maker/tools/rebuild.sh ruby brick [--draft|--flat] [--repaint]`: parts, bake, pack, detail levels → game/src/assets/characters.
- `maker/tools/site.sh`: type check + lab build (free camera, people.html) → maker/site, served on 5251.
- `maker/tools/cam.sh name q steps…`: pictures at the table (header of art/scripts/cam.cjs). `maker/tools/people.sh out.png "who=..&…"`: the viewer.
- `maker/tools/commit.sh "sentence"`: commit with the two lines.
- Old look of all six: `$S/art/pics`, `$S/heads/old`, `$S/bodies/old`.

## Ten points worth keeping from the skill texts found online
1. Cause before form: skull, facial mass, planes first; if a region is touched twice the mistake is upstream (proportion), not in the detail.
2. Judge blurred, small and upside down, under several lights; one weakest link at a time, fix, render again; the picture beats the metric.
3. The upper lid is one simple clean line with a small gap to its fold; the eye sits high and protected in its socket; socket hardly bigger than the lids or it turns into bags.
4. The corner of the mouth is a soft mound, never a pinched dot; muzzle is a round cylinder; upper lip a little ahead of the lower one.
5. Stylise by one consistent exaggeration and let the neighbours follow; rest zones beside rich zones, never detail everywhere.
6. Hair: few large forms → layered locks → finer locks with OTHER seeds and widths → about 10 % strays; vary length per lock (trimmed tips); locks start at the hairline; no thick even cap.
7. Break the outline with fine locks only after the coverage is right; check edge-on gaps from the side; root to tip colour, lighter tips.
8. Folds have causes: they start at a tension point, end in another fold or an edge, are deeper near the tension, never evenly spaced and never with loose ends.
9. Micro detail belongs into roughness, not into relief; scale and contrast of a relief are checked at the distance it is seen from; soft light eats sharpness, so form goes deeper and noise away.
10. Bakes are judged in pixels and under raking light; every hard edge a seam; normals of the low mesh from the calm form.
(sources: scenario-labs zbrush-character-creature, blender-sculpting, blender-hair, uv-baking, texturing-shading; el4cteo blender-clothing, hair-grooming; arjun988 stylized-style)

## How the people are made now (tools/characters)
- `cast.py` numbers per person + WAYS (colourways) → `headform.py` (head as a field) → `headfit.py` (mesh laid on it, face shapes from `faceshapes.py`) → `features.py` (eyes, lashes, brows, teeth) → `complexion.py`/`skin.py` (painted skin).
- Hair: `locks.py` (Tress, Envelope, Sheet) + `groom_<name>.py`; made anew for lite and mini (`GRADES`).
- Clothes: `wear_<name>.py` (+ `wear_common.py`: `coat`, `panelled` = clean seams, `glove` incl. open fingers, `trousers`, `wrist`, `throat`), pieces from `trims.py`, cut on the standing body and solved with `solve.py` while it sits down; `sew.py` lays all panels on one sheet; `bake.py` draws normals, shade and (4th channel) metal thread; `needle.py` = needlework (crystal, fern, circuit, braid, burn, lace), recorded on a garment as `g.work = [(function, args)]`.
- Weaves: `python weaves.py [names] --look=pic.png` → `game/src/assets/weave`.
- `export.py names [--draft] [--repaint] [--no-join]`, caches in `.cache/stage`, `.cache/solve`. After `--no-join`: `python -c "import sys; sys.argv=['x']; import export as E; E.join_rigs()"`. Then `node pack.mjs names && node detail.mjs names`. Colours alone: change cast.WAYS and run join_rigs.
- `detail.mjs` keeps every body inside its budget by itself (94,500 / 31,500 / 5,600).
- Look: `maker/tools/see.sh out "who=zara&yaw=0,-60,75&zoom=2.4&w=460&h=600&cols=3&cy=47&back=%23554a4a&stance=0&table=0&lamp=1.2"` (head: `aim=head`), table: `SET=1 maker/tools/shots.sh name seat high`, faces: `maker/tools/faces.sh name high`.
- Counts: `node maker/tools/draws.mjs files…`; old files in `maker/oldglb`.

## PAUSED by the owner at 23:22 UTC, 25 Dec 2026
Everything is committed (35cd81a, "New faces in the game") and pushed to origin/season/maker. Nothing runs any more. Do not go on before the owner says so.
Round two of the faces is in the game. The lead looked at `pics/mouth.png`, `out2.png`, `h-all.png`, `s-all.png`:
- Good now: Ruby, Brick, Vik (friendly, silver streak), Zara's lips, Lucien at forty, Odile's lips; belts, laps and knees.
- Still to do: Vik's jacket (dark holes where the lining shows through at the lapel, pockets with torn edges, brown patches between shirt and collar, pink ends under the belt);
  Lucien's elbows (dark jagged creases); Brick's armhole at the front; Zara's crest seen from the side (thin teeth at the ends of the locks, a dark gap underneath, the seam where it starts);
  Odile's first row of hair (short white pegs at the hairline); the small gap that is still open in Vik's and Odile's lips close up.
- The agent was taking the "dyed tips" out of the hair shader when it was stopped (nobody uses them any more); nothing of that is in the working copy.
- First step when it goes on: `git merge claude/season` (new interface, standoffs, camera), then the points above, then the list below.

## State (22:50)
- All six: heads, hair, clothes, shoes, materials, wardrobe names, thumbnails, tests, readme, log: done and committed (255d7e0). Exports, join_rigs, pack, detail, anchors all ran.
- The lead's review: `$S/plan/M1-review-1.md` (mouths at rest, Lucien's face, Vik's hair and expression, Zara's brows and crest, Odile's hairline, Ruby's fringe, outlines and laps). At most two rounds per person.
- After that: `dead.py` leftovers (rigged.gb into blend.py, unused imports in cloth, headfit, outfits, wear_brick, wear_ruby), portraits, title picture, shared-link picture, speed on Low and Medium old against new, new sheets, all tests, report.
- Tools: `tools/ward.cjs out.png [turn px]` wardrobe of all six; `tools/shoes.sh names`; `try_head.py who out "yaw,pitch;…" zoom cy` (hair on the bare head in 20 s; SKIP=hair).
- Sheets: `maker/sheets/{ruby,brick,zara,odile,vik,lucien}.png`, `six-at-60px.png` (of 20:20, to be made anew).
- Numbers: full 90,500 to 94,500 triangles, at most 2.0 MB with pictures; lite about 31,500, at most 0.75 MB; mini about 5,600, at most 0.17 MB. Draws per person 13/13/14/15/12/13 (ruby brick zara vik odile lucien), before 13/13/15/16/13/16.

## Open faults
- Lucien: the parting ends in a square notch of skin at the hairline. Ruby: tiny teeth under the fringe.
- A few tiny turned faces stay in the corners of mouths.
- The far crowd in the path-traced hall pictures still shows the old bodies (belongs to the hall, M2).

## Log
- 17:40 merged season/heads and season/bodies (cast.py: face numbers from heads, hands from bodies; export.py: fine_skin + clothes sheet). Rebuilding ruby, brick.
- 18:30-20:30 Zara, Odile, Vik, Lucien; clothes solved as cloth; one draw for everything small that shines; own weaves; old scans deleted; `tests/people.test.ts`.
