// What the 2D and 3D boards share: piece identity between positions, selection and legal moves.
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';

let uid = 0;
/** Carries piece identity from one position to the next so pieces glide instead of teleporting. */
export function syncPieces(prev, fen) {
  const want = [];
  fen.split(' ')[0].split('/').forEach((row, i) => { let f = 0; for (const c of row) { if (c > '0' && c < '9') f += +c; else want.push({ type: c.toLowerCase(), color: c < 'a' ? 'w' : 'b', square: 'abcdefgh'[f++] + (8 - i) }); } });
  const pool = prev.filter((p) => !p.dying);
  const claim = (test) => { const i = pool.findIndex(test); return i < 0 ? null : pool.splice(i, 1)[0]; };
  const same = (w) => (p) => p.type === w.type && p.color === w.color;
  const out = want.map((w) => ({ w, old: claim((p) => same(w)(p) && p.square === w.square) }));
  for (const o of out) o.old ??= claim(same(o.w));
  return [...out.map(({ w, old }) => ({ ...w, id: old?.id ?? ++uid })), ...pool.map((p) => ({ ...p, dying: true }))];
}

export function useBoardState({ fen, movable, onMove }) {
  const [pieces, setPieces] = useState(() => syncPieces([], fen));
  const [from, setFrom] = useState(null);
  const shown = useRef(fen);
  const chess = useMemo(() => { const c = new Chess(); c.load(fen, { skipValidation: true }); return c; }, [fen]);
  useLayoutEffect(() => { setFrom(null); if (shown.current !== fen) { shown.current = fen; setPieces((p) => syncPieces(p, fen)); } }, [fen]);

  const mine = (sq) => movable && sq && chess.turn() === movable && chess.get(sq)?.color === movable;
  const moves = useMemo(() => (from && mine(from) ? [...new Map(chess.moves({ square: from, verbose: true }).map((m) => [m.to, m])).values()] : []), [from, chess, movable]);
  const check = useMemo(() => (chess.inCheck() ? chess.findPiece({ type: 'k', color: chess.turn() })[0] : null), [chess]);
  const attempt = (a, to) => {
    const options = chess.moves({ square: a, verbose: true }).filter((m) => m.to === to);
    if (!options.length) return false;
    setFrom(null);
    onMove?.({ from: a, to, promotion: options[0].promotion ? 'q' : undefined, needsChoice: !!options[0].promotion });
    return true;
  };
  /** A press on a square. Returns 'grab' when it lands on a piece the player may move. */
  const press = (sq) => {
    if (!movable) return null;
    if (from && from !== sq && !mine(sq)) { if (!attempt(from, sq)) setFrom(null); return null; }
    if (mine(sq)) { setFrom(sq); return 'grab'; }
    setFrom(null);
    return null;
  };
  return { pieces, from, setFrom, moves, check, attempt, press };
}
