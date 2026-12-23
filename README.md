# Hobbs on Chess

A chess channel, sandbox and coach in the browser. React, Three.js (react-three-fiber) and GSAP.

    npm install
    npm run dev       # http://localhost:5173
    npm test          # rating, review and lesson checks (uses Stockfish, about 40 s)
    npm run build && npm run preview
    npm run test:e2e  # browser checks in Chrome, while preview is running

## Where things are

| To change | Edit |
| --- | --- |
| Lessons ("videos") | `app/data/lessons.js`: text, moves, arrows and questions. `npm test` checks every answer with Stockfish |
| Rating bands, plans, K factors | `app/lib/elo.js` |
| Unlockable items and their ratings | `app/lib/unlocks.js`, looks in `app/three/textures.js` and `app/three/pieces.js` |
| What the coach says after a game | `app/lib/analysis.js` |
| Bot strength | `app/lib/engine.js` (`pickWeakMove`) and `app/pages/Play.jsx` |
| Puzzles | `app/data/puzzles.json`, rebuilt with `scripts/build-puzzles.mjs` |

Progress is stored in the browser (`localStorage`), so it belongs to one browser on one device.

## Licences

- Stockfish is GPL-3.0. It runs as a separate worker and its licence is copied next to it. Read the GPL's terms before you distribute the app.
- Puzzles come from the [Lichess database](https://database.lichess.org/) (CC0).
- GSAP uses its own free "standard" licence.
