# Flush Frenzy: A Fraction Adventure

An HTML5 cartoon puzzle game about fractions. A fish is flushed down a toilet and travels through buried water tanks. In each tank the player adds or drains an exact fraction of water to open the gate. The game has a tutorial, 8 levels and an ocean ending.

## Run locally

Needs Node.js 18 or later.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # fraction maths and level validation (19 tests)
```

Useful URL parameters for testing:
- `?dev=1` shows a bar of screen jumps (Loading, Menu, Intro, Tutorial, L1–L8, Ending). Press the backquote key (`` ` ``) to hide or show it.
- `?scene=play&k=3` jumps to level 3 (`k=0` is the tutorial).
- `scene=intro|menu|loading` opens that scene.
- `mute` turns sound off.
- `fresh` ignores saved progress.

## Build

```bash
npm run build      # outputs dist/ (static files, about 4 MB)
npm run preview    # serves dist/ at http://localhost:4173
```

`dist/` is fully static and uses relative paths (`base: './'`), so it works from any folder or sub-path.

## Deploy to Vercel

You can deploy with the CLI:

```bash
npx vercel deploy dist --prod
```

Or import the project at vercel.com/new and use these settings:
- Framework preset: **Vite**
- Build command: `npm run build`
- Output directory: `dist`

Any other static host works too: Netlify, GitHub Pages, S3, or any plain web server.

## Before a public or commercial release

The voice-over in `public/assets/vo/` is **scratch VO** made with the macOS `say` voices (`tools/make_vo.py`). Apple licenses those voices for personal, non-commercial use only. Replace these files with recorded or properly licensed voice-over before a commercial release. Keep the same file IDs so no code changes are needed.

## Project layout

- `src/scenes/`: loading, menu, intro, play (tutorial and levels), ending.
- `src/components/`:
  - `tank.js`: the buried tank and its maths overlays;
  - `pipes.js`: pipe runs;
  - `world.js`: the underground layout.
- `src/levels/levels.js`: level data, checked by `tests/`.
- `src/core/plates.js`: paints each UI plate (buttons, panels, bubbles) as one canvas at its exact screen size, so the plates show no seam lines.
- `tools/build_assets.py`: turns the painted source art in `art-source/` into `public/assets/` and `src/core/manifest.js`.
