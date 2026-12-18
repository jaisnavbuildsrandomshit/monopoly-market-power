# Hyperrealism loop

A running log for the "make it hyper realistic" loop. Each pass picks the top open item, ships it to
the live page, and records what changed here so the next pass knows where to start.

Ground rules for every pass:

- Realism, not cartoon. Physically plausible materials and light; no outlines, no candy colours.
- Keep it fast. Expensive effects go on the high and ultra tiers only; phones stay on low or medium.
- Verify each pass: `npm test`, `npx tsc --noEmit`, `npm run build`, then desktop and phone screenshots.
- Ship each pass: commit, push the branch and `master` (GitHub Pages), refresh the Claude artifact.

## Done

- **Pass 0: first person.** Cartoon look removed and the realistic build restored. The camera is a
  seated first-person rig like an FPV chess game:
  - Your eye sits at your side of the table and the head turns to the dice, tokens, tiles and decks.
  - Drag to look, scroll or pinch to lean, R to look back at the board, V to stand over the table.
  - In hot seat the camera walks round the table to the next human's chair.
  - Dice are thrown from the roller's side.
- **Pass 1: skyline and lens.**
  - Window grid anti-aliased; it fades to an average glow at distance, so the city stops sparkling.
  - Each tower has its own cladding tint and storey bands, and the glass reflects the sunset.
  - Red aviation lights blink on the tallest roofs; the fantasy sparkles over the table are gone.
  - Depth of field on high and ultra focuses where you look: the board stays sharp and the city
    turns to soft window bokeh.
- **Pass 2: surfaces under the gaze.** A generator for micro-surface maps (`game/src/three/surfaces.ts`):
  - The printed tiles get a linen-finish emboss, paper smudges and orange peel in their coat.
  - The emerald lacquer gets handling smudges, polishing swirls in its clear coat and orange peel.
  - The table's grain is used as a bump under a peeled, swirled finish.
  - Brass, gold bars and coins get soft handling wear instead of perfectly even gloss.
  - The Public Fund jar is real-looking glass, bright only at its edges (Fresnel), with a brass knob.
    Its lid no longer spins and its label is printed foil instead of glowing.
  - Dice pips are gold leaf instead of glowing.

- **Pass 3: an occupied table.** Every player's place (`game/src/three/Seats.tsx`) has:
  - A folded tent card with their name and title, printed on both sides in their colour, so
    opponents' names read from across the table.
  - A porcelain coffee cup on a gold-rimmed saucer. Your own cup sits blurred in the foreground.
  - Chairs were left out on purpose: at this table's miniature scale they would tower over the board
    and hide the skyline.

## Next, in priority order

1. **Light.** Low sun shafts through the skyline, a warmer key with a cooler fill, and contact
   shadows under tokens, cards and cash stacks.
2. **Tokens and dice.** Micro-bevels, roughness variation (fingerprints) on metal, engraved pips.
3. **Money.** Paper fibre, edge wear, and stacks with slight disorder.
4. **Camera.** Eye adaptation when looking at the bright sky, and lens dirt on bloom (ultra only).
5. **Sky.** Layered clouds with a sunset rim light, plus stars and a moon at blue hour.
6. **Performance.** Measure each pass on low and medium; phones should hold 30+ fps.
