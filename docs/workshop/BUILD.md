# How builders work (read after BRIEF.md)

You are the only builder of the next edition, "the season edition". The binding designs are in your working copy under `docs/superpowers/specs/`: `2026-12-25-season-edition-design.md` (the game) and
`2026-12-25-people-art-bible.md` (the people). You work through packages one after the other; the lead reviews each one and merges it into `claude/season`.

## Your working copy
- Path: `/tmp/claude-0/s/224672341339/scratchpad/wt/<your-id>`, branch `season/<your-id>`. Work ONLY there. Never edit
  `/home/user/monopoly-market-power` or another builder's copy. `node_modules` is a link to a shared folder: never install into it.
- Commit early and often on your branch, in small steps, each with everything green. Your session can be cut off at any moment (usage limits,
  restarts): never leave more than about 20 minutes of work uncommitted, and keep `$S/<your-id>/NOTES.md` up to date with what is done, what is next and what you learned. Message: one plain sentence saying what is
  better now, a blank line, then exactly these two lines:
  `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_016Ukz6w1iQubHeYcppsCQ5H`
- Do not commit `play/` (the lead builds it), nor scratch files or pictures. Never push.
- To see your work: `cd game && node_modules/.bin/vite build --outDir $S/<your-id>/site --emptyOutDir --logLevel warn`, then serve that folder
  once on your own port in the background: `node_modules/.bin/vite preview --outDir $S/<your-id>/site --port <port> --strictPort`
  (after a new build just reload). Take pictures with `look.cjs url=http://localhost:<port>/` through the queue.

## Order in the code
- New styles go into your own new CSS file, imported by your component, using the variables in `styles/noir.css`
  (`--ground --panel --panel-solid --panel-2 --line --ink --ink-2 --ink-3 --brass --brass-2 --on-brass --mint --coral --radius --display --ui`).
- Pure rules belong in `engine/` or in small pure modules with tests; no React, three or DOM there.

## Quality bar
- Think first: read the code you build on and copy its habits: short files, plain names, comments that say why, no `any`, no dead code.
- Test first for behaviour (vitest, node environment). Pictures for looks: look at every picture you take, at 1280x720, 390x844 and 844x390,
  and fix what is wrong before you go on. Nothing may overlap, be cut off, or be under 44 px where a thumb must hit it.
- Speed: no allocations in `useFrame`, no layout reads per frame, no blur filters over the canvas, dispose what you create, share geometries and materials.
- Words on screen: short, plain English, warm and a little witty, no jargon without a plain explanation. Use typographic apostrophes (’) as the code does.
- `prefers-reduced-motion` / `settings.reduceMotion` is respected; everything works with keyboard, mouse and touch; screen readers hear what matters.
- Old saves and old profiles in localStorage must still load.
- When done: type check clean, your tests and the related existing suites green (split into short parallel runs), self-review of the whole diff
  (`git diff claude/season...HEAD`) with fresh eyes, everything committed.

## Your final report (max 350 words, for the lead)
What works now, files changed (shared files listed separately), tests added, numbers measured, what you left out or are unsure about, and the picture
paths that show it best. If something in your task turned out to be wrong or impossible, say so plainly.
