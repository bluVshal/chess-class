import { useLayoutEffect, useMemo, useRef } from 'react';
import { gsap } from 'gsap';
import { useBoardState } from '../lib/board-state.js';
import { SILHOUETTE } from '../three/shapes.js';
import { PIECE_COLORS } from '../three/pieces.js';
import { backdropImage, BOARDS, squaresImage } from '../three/textures.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const HEIGHT = { p: 0.775, r: 0.84, n: 0.98, b: 1.09, q: 1.235, k: 1.38 };
const TINT = { last: ['#f2c230', 0.5], select: ['#f2c230', 0.75], check: ['#e0301e', 0.7], mark: ['#e0301e', 0.45], good: ['#2fa865', 0.6], bad: ['#e0301e', 0.55] };
const ARROW = { green: '#1d9a55', red: '#d43a2a', gold: '#f0a81c' };

/** Square to screen column and row after `n` quarter turns clockwise. */
export function toXY(sq, n) {
  let x = sq.charCodeAt(0) - 97, y = 8 - +sq[1];
  for (let i = 0; i < n; i++) [x, y] = [7 - y, x];
  return [x, y];
}
export function toSquare(x, y, n) {
  if (x < 0 || x > 7 || y < 0 || y > 7) return null;
  for (let i = 0; i < n; i++) [x, y] = [y, 7 - x];
  return 'abcdefgh'[x] + (8 - y);
}

/** A checkers-style counter with a chess symbol on it. */
function Counter({ piece, colors, turn, register }) {
  const ref = useRef(), first = useRef(true);
  const { square, dying, type, color, id } = piece, [x, y] = toXY(square, turn);
  useLayoutEffect(() => {
    const g = ref.current, still = reduced();
    register(id, g);
    if (first.current) {
      first.current = false; gsap.set(g, { x: x + 0.5, y: y + 0.5 });
      if (!still) gsap.from(g, { opacity: 0, duration: 0.25 });
    } else if (dying) gsap.to(g, { opacity: 0, duration: still ? 0 : 0.18, delay: still ? 0 : 0.14 });
    else gsap.to(g, { x: x + 0.5, y: y + 0.5, duration: still ? 0 : 0.28, ease: 'power2.inOut', overwrite: true, opacity: 1 });
  }, [x, y, dying]);
  useLayoutEffect(() => () => { gsap.killTweensOf(ref.current); register(id, null); }, []);
  const { disc, rim, symbol } = colors[color], s = (type === 'p' ? 0.47 : 0.56) / HEIGHT[type];
  return (
    <g ref={ref} className="counter">
      <circle cy=".06" r=".43" fill="#000" opacity=".28" /><circle cy=".035" r=".42" fill={rim} />
      <circle r=".42" fill={disc} stroke={rim} strokeWidth=".02" /><circle r=".35" fill="none" stroke={rim} strokeWidth=".028" />
      <path d={SILHOUETTE[type]} transform={`translate(0 ${(HEIGHT[type] * s) / 2}) scale(${s})`} fill={symbol} />
    </g>
  );
}

function Arrow({ from, to, color = 'gold', turn }) {
  const [a, b] = toXY(from, turn), [c, d] = toXY(to, turn), L = Math.hypot(c - a, d - b) - 0.1;
  return <path transform={`translate(${a + 0.5} ${b + 0.5}) rotate(${(Math.atan2(d - b, c - a) * 180) / Math.PI})`} d={`M.3-.08H${L - 0.36}V-.23L${L} 0L${L - 0.36}.23V.08H.3z`} fill={ARROW[color]} opacity=".9" />;
}

/** Same props as Board3D, plus `turn`: quarter turns clockwise. */
export default function Board2D({ fen, theme, turn, last, arrows = [], mark = [], tints = {}, movable, onMove, label }) {
  const { pieces, from, setFrom, moves, check, attempt, press } = useBoardState({ fen, movable, onMove });
  const svg = useRef(), drag = useRef(null), groups = useRef(new Map());
  const b = BOARDS[theme.board], colors = PIECE_COLORS[theme.pieces];
  const point = (e) => new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current.getScreenCTM().inverse());
  const squareAt = (p) => toSquare(Math.floor(p.x), Math.floor(p.y), turn);

  const down = (e) => {
    if (e.button !== 0 || drag.current) return;
    const sq = squareAt(point(e)), again = from === sq;
    if (press(sq) !== 'grab') return;
    const p = pieces.find((x) => x.square === sq && !x.dying);
    drag.current = { id: e.pointerId, sq, g: groups.current.get(p.id), again, moved: false, x: e.clientX, y: e.clientY };
    svg.current.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6)) return;
    d.moved = true; const p = point(e);
    gsap.killTweensOf(d.g); gsap.set(d.g, { x: p.x, y: p.y, opacity: 1 });
  };
  const up = (e) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.moved) { if (d.again) setFrom(null); return; }
    const to = e.type === 'pointerup' ? squareAt(point(e)) : null;
    if (to && to !== d.sq && attempt(d.sq, to)) return;
    const [x, y] = toXY(d.sq, turn); gsap.to(d.g, { x: x + 0.5, y: y + 0.5, duration: 0.18 });
  };

  const tint = (sq, kind, key) => { const [x, y] = toXY(sq, turn); return <rect key={key} x={x} y={y} width="1" height="1" fill={TINT[kind][0]} opacity={TINT[kind][1]} />; };
  const edge = useMemo(() => Array.from({ length: 8 }, (_, i) => { const low = toSquare(i, 7, turn), side = toSquare(0, i, turn), odd = turn % 2; return [low[odd ? 1 : 0], side[odd ? 0 : 1]]; }), [turn]);
  const top = [from, last?.[1]]; // the moving piece is drawn over the others
  const order = [...pieces].sort((p, q) => (q.dying ? 1 : 0) - (p.dying ? 1 : 0) || top.includes(p.square) - top.includes(q.square) || p.id - q.id);
  return (
    <div className="board2d" role="img" aria-label={label} data-fen={fen} data-turn={turn} style={{ backgroundImage: `url(${backdropImage(theme.backdrop)})` }}>
      <svg ref={svg} viewBox="-.62 -.62 9.24 9.24" style={{ touchAction: movable === undefined ? 'auto' : 'none' }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <rect x="-.5" y="-.5" width="9" height="9" rx=".1" fill={Array.isArray(b.edge) ? b.edge[0] : b.edge} />
        <image href={squaresImage(theme.board)} width="8" height="8" transform={`rotate(${turn * 90} 4 4)`} />
        {edge.map(([low, side], i) => <g key={i} className="coord" fill={b.text}><text x={i + 0.5} y="8.36">{low}</text><text x="-.25" y={i + 0.6}>{side}</text></g>)}
        {last?.map((q) => tint(q, 'last', `l${q}`))}{mark.map((q) => tint(q, 'mark', `m${q}`))}{Object.entries(tints).map(([q, k]) => tint(q, k, `t${q}`))}
        {check && tint(check, 'check', 'check')}{from && tint(from, 'select', 'from')}
        {order.map((p) => <Counter key={p.id} piece={p} colors={colors} turn={turn} register={(id, g) => (g ? groups.current.set(id, g) : groups.current.delete(id))} />)}
        <g pointerEvents="none">{moves.map((m) => { const [x, y] = toXY(m.to, turn); return m.captured ? <circle key={m.to} cx={x + 0.5} cy={y + 0.5} r=".45" fill="none" stroke="#d43a2a" strokeWidth=".07" /> : <circle key={m.to} cx={x + 0.5} cy={y + 0.5} r=".14" fill="#d43a2a" opacity=".85" />; })}
          {arrows.map(([a, c, k]) => <Arrow key={`${a}${c}${k ?? ''}`} from={a} to={c} color={k} turn={turn} />)}</g>
      </svg>
    </div>
  );
}
