# Self-prompt: the cartoon overhaul of Market Power

Written by Claude for itself before starting, at the user's request ("prompt yourself on how to improve everything").
The user wants: the game to look a lot better, be simpler, feel like a classic cartoon board game, and have an
insane background. Use as many of the researched repos and skills as possible.

## Non-negotiable

- **Original art only.** Classic print-cartoon *style* is fair game (ink outlines, flat colour, rubber-hose bounce);
  Monopoly's characters, logo, board, cards, tokens and trade dress are not. No top-hatted mascot, no Chance or
  Community Chest, no green houses or red hotels.
- Keep the rules engine pure and green (`cd game && npm test`). Keep `play/` buildable and relative.
- Phones first: 390×844 must look and play great, 30+ fps on the default phone tier.
- Commit and push after each phase so nothing is lost.

## Art direction: "Sky-island cartoon"

A giant toy board sits on a **floating grassy island** high in a cartoon sky. Everything is cel-shaded with
3-step toon ramps and outlined in warm dark ink (#2a1a14). Colours are saturated and friendly; shadows are
lavender, not black. Motion is bouncy: squash and stretch, overshoot, wobble.

| Layer | What |
|---|---|
| Sky | Gradient dome with a slowly turning **sunburst** of rays around a big cartoon sun |
| Far | Puffy outlined cloud banks drifting, a ring of distant floating islands |
| Mid | Small islands with toon towns and trees; **hot-air balloons** bobbing; a **blimp** towing a banner; flocks of birds |
| Near | The main island: grass top, layered rock underside, **waterfalls** pouring off the edges, trees and bushes, little houses |
| Hero | The board: cream card stock, chunky raised tiles, bold group colours, thick ink outlines |

## Visual systems to build (and the repo or skill each comes from)

1. **Toon material kit** (`three` MeshToonMaterial + generated gradient ramps): one helper `toon(color, steps)`.
   *threejs-game-skills: aaa-graphics-builder; gamedev-skills: game-visuals.*
2. **Ink outlines**: inverted-hull shells for meshes and instanced meshes (BackSide, scaled along normals).
   *drei `Outlines` idea; scottstts: procedural-geometry.*
3. **Cartoon sky shader** with sunburst rays and a sun disc that blooms. *scottstts: procedural-vfx, bloom.*
4. **Instanced puffy clouds, trees, birds, balloons** with toon shading and hull outlines. *three InstancedMesh; game-feel.*
5. **Waterfalls**: scrolling-stripe shader on open cylinders with foam splashes. *procedural-materials.*
6. **Tokens with personality**: toon versions of the six tokens with cartoon eyes that blink and look at the dice.
7. **Bulgy toon buildings** that pop up with a boing.
8. **Dice**: white rounded dice, black pips, outlined; same physics replay.
9. **Post**: keep bloom (sun, sparkles), SMAA, gentle vignette; drop film grain and AO (they fight the cartoon look).
   *postprocessing, react-postprocessing.*

## Simpler

- **Simple rules mode (default):** no regulatory heat or antitrust raids, no cartel choices (split industries just
  compete). Monopoly pricing, auctions, cards, plants and the codex stay. Advanced mode keeps everything.
- **Cleaner UI:** cartoon cards with thick outlines and chunky shadows, big friendly buttons, fewer words, insight
  pop-ups only for new concepts in simple mode. *anthropic skills: frontend-design, ux-copy.*

## Sound

Cartoon voices in the existing synth: boing on token hops, slide whistle on long moves, bonk on rent, kazoo-ish
fanfare on a monopoly, cheerful marimba music. *gamedev-skills: audio-design.*

## Phases (commit after each)

1. Toon kit + outlines + board, tokens, buildings, dice restyle.
2. Sky island world: sky, clouds, islands, waterfalls, balloons, blimp, birds, trees.
3. Simple rules mode (engine flag with tests) + cartoon UI restyle + fewer pop-ups.
4. Cartoon sound pass.
5. Verify (tests, build, desktop and phone screenshots, bot play-through), publish to GitHub Pages, update the artifact.

## Definition of done

Screenshots at 1440×900 and 390×844 show a bright, outlined cartoon world with motion everywhere; tests pass;
`play/` rebuilt; `master` updated.
