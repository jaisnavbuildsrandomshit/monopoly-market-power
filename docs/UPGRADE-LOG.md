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
