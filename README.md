# Market Power: the game

**Play it: https://jaisnavbuildsrandomshit.github.io/monopoly-market-power/play/**

**Download for Windows 11: https://github.com/jaisnavbuildsrandomshit/monopoly-market-power/releases/tag/desktop-latest** (installer or portable .exe; the desktop app runs the heaviest graphics settings by default). The app is not code-signed, so SmartScreen may ask you to choose "More info" and "Run anyway" the first time.

A 3D property-trading board game where every rule is a microeconomics lesson: buy firms, set monopoly prices on a live demand curve, form or break cartels, bid in sealed Vickrey auctions and stay ahead of the antitrust regulator. Play against five AI rivals with different economic personalities, pass one device between friends, or play online: host a room and friends join from their own phones or computers with a five-letter code (peer-to-peer through the free PeerJS matchmaking service). It is set at a felt card table in a high-roller casino lounge at night: velvet walls, chandeliers, neon, slot machines and a bar, with two low pendant lamps throwing beams of light through cigar smoke. You play first person from your own chair, and the other players sit around the table as six original, funny characters (Jet Moonshot, Vivienne Von Carat, Big Lou Bullion, Professor Ida Sprocket, Dame Agatha Pennywhistle and Lord Percival Swank), picked by your token. They look around, babble in gibberish and react to everything: they throw the dice in their own style, rub their hands when they buy, sweat when they pay rent, stand on their chairs for a monopoly, get caged for court and drop through a trapdoor when they go bankrupt. Online, each player's character turns its head to follow where that person is really looking, and quick reactions play as gestures. On a computer your head follows the mouse like a seated first-person game (drag on a phone), scroll or pinch to lean in, and V stands you up over the table. New players can hit Quick game and the dealer explains each thing the first time it happens, while the characters trade wisecracks in speech bubbles. It is an original game; every model, texture and sound is generated in code.

- Source: `game/` (Vite, TypeScript, React Three Fiber, postprocessing, cannon-es). Build: `cd game && npm install && npm run build` (writes `play/`). Tests: `npm test`.
- Design: `docs/superpowers/specs/2026-12-18-market-power-game-design.md`. Research on game-dev repos and agent skills: `docs/research/GAME-DEV-REPOS.md`.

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
