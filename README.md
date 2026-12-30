# Market Power: the game

**Play it in your browser: https://jaisnavbuildsrandomshit.github.io/monopoly-market-power/play/**

Nothing to install. It runs on computers, tablets and phones.

A 3D property-trading board game where every rule is a microeconomics lesson, filmed like real life: buy firms, set monopoly prices on a live demand curve, form or break cartels, bid in sealed Vickrey auctions and stay ahead of the antitrust regulator. Play against one to three AI rivals (there are five economic personalities to choose from), pass one device between friends, or play online: host a room and friends join from their own phones or computers with a five-letter code (peer-to-peer through the free PeerJS matchmaking service).

You sit in your own chair at the high rollers' table of **the High Demand**, a casino on the top floor of a tower, on a gallery over the gaming floor. In front of you are roulette, blackjack and rows of machines, and behind them a wall of glass with the whole strip below. Six original characters play here, up to three of them across the table from you and the rest at the bar: Captain Zara Quill, stunt pilot; Ruby Kwan, jewel thief (retired); Brick Hollister, bullion baron; Dr. Vik Ohm, inventor; Odile Frost, countess of compound interest; and Prince Lucien Vale, who used to have a country.

- **It looks like a film**: crystal chandeliers, gold, red carpet, a crowd at the tables. The hall is path traced, and its light falls on everybody at the table. Skin has pores, eyes are wet, hair lies in locks, and clothes are cut from patterns, sewn and draped, down to the stitches.
- **The city is alive**: cars run along the avenues, the big wheels play with their lights, beams sweep the sky. A clear night in a boom, rain and lightning in a slump, fireworks when somebody completes a set or wins.
- **The board** is lacquer, gold foil and brass on walnut. Firms are an architect's model that grows floor by floor, with lit windows and your colour glowing along the edge. A news ticker runs round the **Market Wheel**, a real roulette wheel in the middle.
- **The opening deal**: everybody starts with two firms on the house. The cards fly across the table and land on the board, so there is rent to pay from the very first roll.
- **Every round the wheel spins** and changes the rules for everybody: double rents in one industry, a sale, a price freeze, cash for all, half-price building, a grant for whoever is last, a windfall tax on the richest or double wages.
- **Meet the players first**: pick who you are and who you face from all six on a turning stage.
- **Six characters, six ways to play**: each has an advantage and a **signature skill** that recharges. Zara flies twice, Ruby lifts a card, Brick triples his rents, Vik builds anywhere at half price, Odile takes half of a rival's rents, Lucien taxes the whole table.
- **Everybody has tricks up their sleeve**: a power cut for a rival's firm, a hostile takeover, a tax audit, a private jet that picks your roll, a free lunch, an ad campaign, and a good lawyer who stops the next trick aimed at you. Rivals remember who did it. Run away with the lead and the table puts a **bounty** on you.
- **The last round is a finale**: every rent is doubled, the light turns red, the music speeds up, and one landing can still turn the game.
- **Throw the dice yourself** (hold to shake, flick to throw), and send emotes and pranks: roses, tomatoes, paper planes, champagne corks.
- **The dressing room**: outfits, hair and skin colours, hats, eyewear, neckwear, animal heads, auras, skins for your piece on the board and for your dice. Everything is earned by playing; nothing is for sale.
- **Nobody moves like anybody else**: each of the six has their own ways of sitting, their own drink and something to fiddle with (sunglasses, a ruby, a gold coin, a pencil, a pocket watch, a chess king), and their own version of every reaction, more than 160 gestures in all. They throw the dice in their own style, get caged for court and drop through a trapdoor when they go bankrupt. Online, a character's head follows where that player is really looking.

On a computer your head follows the mouse like a seated first-person game (drag on a phone), scroll or pinch to lean in, and V stands you up over the table. New players can hit Quick game and the dealer explains each thing the first time it happens. The picture adapts to your device: from a plain mode for old phones to film light on a good graphics card.

It is an original game with its own casino, people and rules. None of the people is a real person.

**Made with**
- People: our own Blender scripts. The mesh underneath is the public-domain (CC0) [MakeHuman](http://www.makehumancommunity.org/) body; the heads, faces, hair, clothes, cloth and skin are ours, worked out in code.
- The casino: built, lit and path traced by our own scripts, with furniture, wood, marble and upholstery scanned by [Poly Haven](https://polyhaven.com/) (CC0). The guests on the gaming floor are our own six in other clothes, posed by the game.
- The city outside: a picture made with an image model on our own machine, brought to life in code.
- Board, buildings, pieces, notes, cards and every sound: made in code.
- Lettering: Barlow, Barlow Condensed, and on the signs Limelight, Oswald, Playfair Display SC and Yellowtail (all SIL Open Font License).

**For developers**
- Source: `game/` (Vite, TypeScript, React Three Fiber, postprocessing, cannon-es). Build: `cd game && npm install && npm run build` (writes `play/`). Tests: `npm test`.
- The casino at run time: `game/src/three/bar`. Its scene and renders: `tools/bar`. People: `tools/characters`. Both write into `game/src/assets` and are only needed if you want to change them.
- What changed and what was measured: `docs/UPGRADE-LOG.md`. Design: `docs/superpowers/specs/2026-12-18-market-power-game-design.md`. Research on game-dev repos and agent skills: `docs/research/GAME-DEV-REPOS.md`.

---

# Monopoly: Market Power, Pricing and Welfare

A 3D interactive presentation exploring monopolies, barriers to entry, pricing power, and public policy. The story unfolds on a Monopoly board itself, where the camera is positioned *inside* the world, and six speakers move their tokens around as they discuss each topic.

## How to open the deck

**Option 1: Direct file open**
- Navigate to the project folder
- Double-click `index.html`

**Option 2: Local server** (recommended if graphics are slow)
```bash
py -3 -m http.server 8811
```
Then open `http://127.0.0.1:8811/` in your browser.

## Controls

- **→ Space PgDn** — next slide
- **← PgUp** — previous slide
- **1–9, 0** — jump to slide
- **O** — overview grid
- **N** — speaker notes
- **H** — hide interface
- **B** — blackout
- **F** — fullscreen
- **Click** on the board — next slide
- **Right-click** — previous slide
- **?** — show this help

## Files and what they do

| File | Purpose |
|------|---------|
| `index.html` | Entry point; loads all scripts and styles |
| `css/deck.css` | Styling for the HUD and panels |
| `js/engine.js` | Renderer, lighting, animation framework, and Canvas texture utilities |
| `js/world.js` | The Monopoly board geometry, tiles, and world constants |
| `js/story.js` | 16 slides (beats) with camera positions, speaker names, and notes |
| `js/app.js` | Main app: slide navigation, keyboard controls, notes display |
| `js/pieces.js` | The six game tokens (top hat, thimble, boot, etc.) and their movement |
| `js/branding.js` | Monopoly artwork: wordmark, card decks, money, jail, Free Parking |
| `js/lights.js` | Lighting moods (dawn, day, spotlight, gold, night, finale) and transitions |
| `js/caption.js` | In-world floating text panels (kicker, title, body) |
| `lib/three.min.js` | Three.js r160 (vendor) |
| `docs/BUILD-SPEC.md` | Architecture and build notes |
| `docs/SOURCES.md` | Source citations for claims made in the presentation |

## Technical notes

- **No build step.** This runs in the browser as-is, with no bundler or npm.
- **Offline capable.** All assets are procedurally generated (Canvas 2D textures, Three.js geometry). No network required.
- **GitHub Pages ready.** Runs at ~60 fps on integrated graphics at 1920×1080.
- **Keyboard shortcuts** are listed in the app (press **?** in the deck).

## Accessibility

This deck respects `prefers-reduced-motion`. If you have that setting enabled, long animations will be skipped and the presentation will jump to the final state.

## Disclosure

This is a **student project** created for educational purposes. It uses a Monopoly-style visual look to make the presentation recognisable and engaging. This project is **not affiliated with, endorsed by, or created by Hasbro Inc.**

## Sources

See `docs/SOURCES.md` for a detailed ledger of claims, citations, and verification status.
