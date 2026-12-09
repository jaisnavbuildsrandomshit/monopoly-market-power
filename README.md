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
