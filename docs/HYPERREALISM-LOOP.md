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

## Next, in priority order

1. **Surfaces under the gaze.** Card-stock grain and roughness breakup on the board tiles, a lacquer
   clearcoat with micro-scratches on the board frame, wood grain (normal and roughness) on the table,
   and felt nap on the board's centre.
2. **Seats.** Brass name plaques at each player's place with engraved names, and chair backs at the
   opponents' seats so the table feels occupied in first person.
3. **Light.** Low sun shafts through the skyline, a warmer key with a cooler fill, and contact
   shadows under tokens, cards and cash stacks.
4. **Tokens and dice.** Micro-bevels, roughness variation (fingerprints) on metal, engraved pips.
5. **Money.** Paper fibre, edge wear, and stacks with slight disorder.
6. **Camera.** Eye adaptation when looking at the bright sky, and lens dirt on bloom (ultra only).
7. **Sky.** Layered clouds with a sunset rim light, plus stars and a moon at blue hour.
8. **Performance.** Measure each pass on low and medium; phones should hold 30+ fps.
