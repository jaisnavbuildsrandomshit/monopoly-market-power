# Market Power upgrade

Work is confined to `claude/clever-clarke-k9du8w`, starting at `7085e5a`. No deployment or merge. The presentation and desktop wrapper are outside this work.

## Economics edition

The playable rules teach buying, pricing, trading, investment and public policy. I removed wagers, including the extra rent roll. Visitors owe the posted rent. The grant event pays $100 from the bank to each active firm owner tied for last place by net worth. This gives the smallest firms a chance to reinvest.

Tests for retired rules were replaced with invoice and grant checks. The 100-seed cash conservation simulation remains. Saves keep their firms, cash and turn. A pending obsolete rent prompt becomes a debt for its original amount. Old online clients use a different room prefix so they cannot join an incompatible session.

The baseline for all new measurements is this edition, before pacing or visual changes. The previous version was not run. The first Vite build measured 2,893,000 bytes of JS (1,018,800 gzip). Local checks use the system Chromium via CHROMIUM and software WebGL. No physical GPU or phone frame rate has been measured.

## Turn pacing

Across 40 seeds per length the original director in this edition spent 7.0 minutes on Quick and 14.1 minutes on Standard. A first timing pass brought Quick to 2.8 minutes including the deal. The fast-forward test caught a winner shot under three seconds. I lengthened it to 4.95 seconds before speed scaling. The pace benchmark now includes opening deals and allows longer to compute on this two-core computer. No timing assertion was relaxed.

Ordinary transfers emit both event notifications immediately so cash, coins and notes follow play without blocking. A $200 or larger payment between players gets its own beat. Dice keep settling into the first step. Bot delays are short except for cards and trades. The displayed lengths are estimates including a thinking allowance, not human playtest results.

## Cast

The input is the repository's six original full exports at `7085e5a`. No external model or texture was imported. In tools/characters put those full GLBs in .cache/source or point SOURCE to an untouched export directory, then run `node detail.mjs`. Run `node portraits.cjs` in tools/checks with the dev server running. The pipeline keeps the bind pose, named joints, morph targets, colours and accessory anchors. It checks each compressed file by reading it back. New portraits are renders of these same models. All new art and procedural additions use existing project assets and code. Existing meshoptimizer and glTF Transform tools use the MIT licence.

The pilot was Jet. The shoulder taper now applies across sleeves and jackets on all three men. A filtered temple region reduces stubble noise. Skin gains warm cheek tint, eyes have softer lid shading and two catchlights, curls have a broader reflection, and Lou's stripes are finer. Changes to torso weight, gaze and speech use the existing rig. Reviewed six faces together, Jet in profile, and lighter standing meshes. The first reduction threw away a tiny part, which broke mesh encoding. Added a fallback without pruning. The lighter standing poses still show some angular cuffs, folds and elbows.

## Markets and rivals

In dealt games with table events, a one-use expansion from rounds 2–4 favours completing a set. Rivals can buy that firm first. Developed rents increase by 15% before the ceiling. Two distinct customers in a round earn one $35 volume bonus. Every third round a public contract pays $60 for supplying three active industries. Rivals remember a refusal through the next two rounds, raising their trade threshold by $25. The highlight reel records actual peak rent and auction savings, with pause, next and reduced motion controls. The random seed fallback moved to the store.

Added 30 checks including 24 opening layouts, tied grants checked separately, seat validation, rejected purchases, customer counts, trade memory, the ceiling and final contract settlement. Quick now measures 3.1 minutes of animation with the extra activity, Standard 5.5. This is a four-bot timing model.

## Meet the players, tricks and a second speed pass

**Character select.** Play now opens a turning 3D stage with all six people. Step one is who you are, step two is one to three rivals and the length; both start with sensible choices, so two presses begin a game. Computer rivals now go by their character's own name and play in that character's style. The stage uses the small models and swaps in the detailed one for whoever is in the light. The hall, the interface and the chosen people load while you look round.

**Tricks.** Seven one-use cards (`engine/tricks.ts`): free lunch, private jet, power cut, hostile takeover, ad campaign, tax audit, good lawyer. Two to start, one each payday, two for whoever is last, three at most, one a turn. The lawyer cancels any attack. A victim asks more in trades for two rounds and aims back. They have their own random stream, so dice and decks are unchanged for a given seed. Twelve new tests. Rooms use a new prefix again because the state changed.

**Speed.** The picture first gets softer in small steps when frames are late, and only then drops a quality level; it stops sharpening again after three swings. The first quality guess reads the graphics card's name.

Measured with `tools/checks` in software rendering: 186 draw calls and 396,000 triangles on Low, 257 and 560,000 on Medium. Quick games take 3.6 minutes of animation, 0.5 of it tricks. A full Quick game with a rematch (`play.cjs`) and an online game with a rematch (`online.cjs`) both pass. No real graphics card or phone has been measured.

`/casino/` now forwards to `/play/`, so a release no longer stores the same build twice.

**Tailoring.** The jackets of Jet, Lou and Percival were rebuilt from the Blender scripts (`outfits.py`, `pressed`). Sleeves keep the clean cut and only a trace of the simulated drape, so the lumps, the tears at the elbow and the round shoulders are gone, and the run-time shoulder taper in `detail.mjs` is no longer needed. Cuffs clear the hands. Ida keeps more triangles in her hair (113,000 in all at full detail, 32,000 lite) because fewer turned her curls into shards. All six portraits are new pictures of these models. Known and left: small creases on the chest of Jet's jacket.

## The graphic novel edition

Everything you see is new: drawing style, people, room, board and interface. The rules, prices, tricks and online protocol are the ones from the edition above, so rooms and saved games carry over.

**Drawing style.** `game/src/three/ink`. One change to three.js's own light shaders gives every surface two flat tones with a dotted border between them; metals get hard dark and white bands. On Medium and up a pass over the depth buffer draws the ink lines, with a strength per material. Low keeps the tones and dots and leaves the lines out.

**People.** Six new ones, each built and inked by `tools/characters`: Captain Zara Quill, Ruby Kwan, Brick Hollister, Dr. Vik Ohm, Odile Frost and Prince Lucien Vale. They sit in the old players' places in the code (same piece, same perk), with new lines, poses, throws, props and outfits. They are drawn rather than lit: each carries its own lamp, a coloured edge from the signs behind and pen strokes on face and clothes. All are grown adults of about 28 to 50. No likeness of a real person.

**Room.** `game/src/three/ship`: the salon of an airship over a neon city, made in code. The sky follows the market: moon and stars in a boom, rain, lightning and thunder in a slump, fireworks for a monopoly. A band of three robots plays in the corner.

**Board.** 36 sprung keys that dip when a piece lands and ripple when a firm is sold, new art for every square, buildings that grow by storey with the owner's awning, and a news ticker round the wheel that reports what just happened.

**Interface.** `styles/comic.css`, Anton and Bangers (both SIL Open Font License), sound words that slam down where things happen. Chart colours passed the palette checks on the new surface.

**Seats and screens.** Two players now sit face to face (`three/seating.ts`); before, the only rival sat at the side and a phone showed an empty chair. Tall screens frame the face across the table, the whole board and one row of buttons. If the 3D scene fails, the flat board takes over.

**Out early.** When every person at the table is bankrupt, *See who wins* plays the computers' last turns in one go and shows the result.

**Cost.** With the table quiet: 170 draws and 314,000 triangles on Low (was 191 and 405,000), 229 and 350,000 on Medium with shadows (was 257 and 560,000). The modelled hall and its baked light are gone from the download. Measured in software rendering; no real graphics card or phone has been measured.

**Checks.** 500 tests, a full Quick game with a rematch (`play.cjs`), an online game with a rematch (`online.cjs`).

**Desktop.** The game is a browser game first. Windows builds run only when started by hand; the earlier download stays as it was.

## The casino edition

The inked look is gone. The same six people play the same game, but everything you see is new again. It is lit and textured like the real world and shaped like an animated film: smooth, clean, a little larger than life. New to the rules are the signature skills, so rooms use a new prefix; saved games still load and get their skills in the next round.

**The casino.** The High Demand now fills the top floor of a tower. The card table stands on a gallery; in front of the first chair the gallery ends in a gold rail, and below lie roulette, blackjack and dice tables, rows of machines and a wall of glass with the strip behind it. The bar is on the left, more machines and the cashier are on the right, the way in is behind. `tools/bar/scene.py` builds all of it in Blender (about 2,000 objects; furniture, wood, marble and cloth are CC0 scans from Poly Haven, everything with a name on it is drawn by `prints.py`). `pano.py` path-traces what each of the four chairs sees, with lamps, neon and city light kept apart so that the game can mix them live, and `room.mjs` boils the hall down to 120,000 triangles (40,000 on Low) onto which the picture is thrown, so it moves like a room when you lean.

**Its guests.** `people.mjs` asks the game itself for 32 posed copies of our six in other clothes and hair; the scene seats them at the tables and machines. They are part of the picture and cost nothing at run time. The people at the bar and at the gallery's machines still move.

**The view.** A picture made with an image model on our own machine, enlarged and redrawn in overlapping squares (`view.py`), hangs at infinity behind the glass. On top of it, in code: cars along four avenues, light shows on both big wheels, blinking roofs, beams over the casinos, a plane now and then, rain and lightning when the market sours, and fireworks when somebody completes a set or wins.

**Nobody moves like anybody else.** Each of the six has five or six ways of sitting (`stances.ts`), things of their own to drink and to fiddle with (`things.ts`, `habits.ts`), and their own version of all 27 reactions, 168 gestures in all (`acts.ts`). Hands are written as a whole: where they are, how they are turned and what each finger does. A test makes sure that no two people share a gesture or a pose.

**People.** Bigger heads and hands, large clear eyes, one shape and one colour for each of them. The skin is painted by `skin.py` the way a portrait is (a golden forehead, a warm middle, a cool jaw), without photographs, which also brings a person's textures down to about 50 KB. Hair is sculpted lock by lock (`hair.py`) and gets its grooves and its gloss in the shader; brows and lashes are solid shapes. Cloth keeps only a hint of its scan. Every eye carries a glint from its owner's own soft light. Gestures were written for heads of natural size: each rig says how much bigger its head is, and a hand that touches the face moves out with it. All invented, all grown adults, nobody's likeness.

**Signature skills.** On top of their old advantage everybody has one big move (`engine/skills.ts`), ready from round two and then recharging:

| who | skill | what it does | recharges at a fast table | at a calm table |
|---|---|---|---|---|
| Zara | Second flight | after her move: roll again and land rent-free | 3 rounds | 4 rounds |
| Ruby | Sleight of hand | takes a trick card from a rival, or $40 | 4 rounds | 3 rounds |
| Brick | Collection day | his rents are 3x until his next turn | 4 rounds | 2 rounds |
| Vik | Prototype | a plant on any firm of his for half price, set or no set | 3 rounds | 6 rounds |
| Odile | Frozen assets | half of every rent a rival collects, until her next turn | 2 rounds | 1 round |
| Lucien | Royal levy | every rival pays him $25 | 3 rounds | 6 rounds |

A table is fast when it plays with both table events and the opening deal, which is also what speeds up its economy; every other table is calm. Money is scarcer there, and with the fast recharge times Vik's half-price plant and Lucien's levy were far too strong.

Computer rivals use theirs. Measured over 2,880 computer games per run (an even share is 25%):

| run | Zara | Ruby | Brick | Vik | Odile | Lucien |
|---|---|---|---|---|---|---|
| Quick: fast table, normal rules, 12 rounds | 23.4% | 26.6% | 26.3% | 25.8% | 25.6% | 22.2% |
| Standard: calm table, full rules, 25 rounds | 28.7% | 24.6% | 23.2% | 23.0% | 26.6% | 23.9% |

Those two are what the balance test holds between 20% and 30%. Other lengths and mixes of rules were tried over 1,200 to 1,800 games; most results stayed inside those limits, a few went as high as 32%. Dice and decks stay as they were for a given seed until somebody uses a skill. 30 tests.

**Table, board and pieces.** Leather, walnut, brass, foil and enamel instead of flat colour; modelled props; banknotes, chips and cards that are printed rather than drawn.

**Sound.** The background is a casino floor now: twenty people murmuring, machines chiming to either side, chips, a roulette ball. Made in code like every other sound.

**The lowest setting** goes without varnish, nap and shimmer on every surface (`three/plain.ts`), gives hair one layer of grooves instead of three, and works out the film look as each point is drawn instead of filtering the finished page. It and the setting above it also take the room's soft light from a few numbers and filter pictures more simply.

**Speed.** Measured with software rendering at 640x360, milliseconds a frame, lower is better:

| setting | before this work | this edition | the live comic edition |
|---|---|---|---|
| Low | 404 | 232 | 189 |
| Medium | 439 | 251 | 217 |

So both are still slower than the live page. The machine's noise is 10 to 20 percent. After these runs a small correction to Low's shadows went in; the one pair measured since (312 against 246 live) was taken while the machine was slow and settles nothing.

## The season edition

**The six people, made anew.** Same names, same characters, same gestures; every shape is new. `docs/superpowers/specs/2026-12-25-people-art-bible.md` says who they are and what they have to look like.

- *Heads* are designs first: a few dozen numbers per person describe a soft solid (`headform.py`), which is looked at as a picture before there is any mesh. The common mesh is then laid onto it (`headfit.py`), the fourteen face shapes are formulas in the design's own terms (`faceshapes.py`), eyes, lids, lashes, brows, teeth and the hollow of the mouth fit by construction (`features.py`), and the skin is painted by the same curves (`complexion.py`).
- *Hair* is made of a few large forms, hundreds of tapering locks that follow them and a tenth that stray (`locks.py`, one `groom_<name>.py` each). Every detail level gets hair made for it.
- *Clothes* are cut on the standing body with real seams, then solved as cloth while their wearer sits down, so the creases are where sitting puts them (`wear_<name>.py`, `solve.py`). All of a person's clothes lie flat on one picture with their fine folds, stitches, shade and needlework (`sew.py`, `bake.py`, `needle.py`). The cloth itself, from herringbone to lamb's wool, is woven thread by thread in `weaves.py`; the scans it replaces are gone. Everybody has shoes of their own, drawn over a last that is a soft solid like the heads (`footwear.py`).
- *In the game*: satin carries light along its threads, silver thread is metal, lamb's wool has no hard outline, stones throw the lamp back, pale hair lets light through. Everything small that shines shares one draw, so nobody needs more draws than before. `detail.mjs` holds each body to its budget: 94,500, 31,500 and 5,600 triangles.

Build: `python export.py [names]` (steps that did not change come out of a cache), then `node pack.mjs [names] && node detail.mjs [names]`; `python anchors.py` after a head has changed; `node tools/checks/portraits.cjs` for the portraits.

## The toy people

The six are toys now: bevelled blocks, each following one joint of the skeleton its person already had, so every gesture still fits. `toy.py` builds them in Blender and writes where eyes, crown, hats and glasses sit into `rigs.json` and `fit.json`; `toy.mjs` packs them. One light body (5,300 to 6,700 triangles, about 130 KB) serves all three detail levels. The sculpting scripts are kept but would overwrite the toys.

They no longer make a sound when they talk: the mouth still moves while the speech balloon shows. The lamp's light cone could give one invalid pixel, which bloom spread into a black picture on some graphics cards; it no longer does.

Build, in `tools/characters`: `python toy.py [names] && node toy.mjs [names]`.
