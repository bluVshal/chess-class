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
| The boards | `app/components/Board.jsx` picks 3D (`app/three/Board3D.jsx`) or 2D (`app/components/Board2D.jsx`) |
| Light and dark colours | The two lists at the top of `app/styles.css` |
| Puzzles | `app/data/puzzles.json`, rebuilt with `scripts/build-puzzles.mjs` |

## Profiles and saved data

The sign-in (`app/lib/auth.js`) is a sample. Profiles and progress are stored in the browser's `localStorage`; there is no server.
It separates learners who share a computer, but anyone who can open the browser's developer tools can read or change the data.
Use Account > Download a backup to keep a copy. For real accounts, replace `register` and `signIn` with calls to a server.

## Licences

- Stockfish is GPL-3.0. It runs as a separate worker and its licence is copied next to it. Read the GPL's terms before you distribute the app.
- Puzzles come from the [Lichess database](https://database.lichess.org/) (CC0).
- GSAP uses its own free "standard" licence.
