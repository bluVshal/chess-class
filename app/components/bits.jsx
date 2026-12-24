import { useEffect, useRef, useState } from 'react';
import { SILHOUETTE } from '../three/shapes.js';
import { backdropCanvas, boardCanvas } from '../three/textures.js';

const P = {
  turnLeft: 'M4 12a8 8 0 1 0 2.700-6L4 8.500M4 3.500v5h5', turnRight: 'M20 12a8 8 0 1 1-2.700-6L20 8.500M20 3.500v5h-5', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19', moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.500 10.500z',
  account: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21q0-6 8-6t8 6',
  lessons: 'M3 5h18v14H3zM10 9v6l5-3z', play: 'M4 4h16v16H4zM4 12h16M12 4v16', puzzles: 'M9 4h6v4a2 2 0 1 0 0 4h5v8H4v-8h3a2 2 0 1 0 2-4z', progress: 'M4 19h16M5 15l4-4 4 2 6-7',
  locker: 'M5 3h14v18H5zM9 7h6M9 10h6M15 14v3', search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L21 21', pause: 'M8 5v14M16 5v14', go: 'M7 4l13 8-13 8z', sound: 'M4 9v6h4l5 4V5L8 9zM16 9q2 3 0 6M18.500 6.500q4 5.500 0 11',
  mute: 'M4 9v6h4l5 4V5L8 9zM17 10l4 4M21 10l-4 4', full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3', prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', check: 'M5 12l5 5 9-10', flip: 'M7 4v14M3 8l4-4 4 4M17 20V6M13 16l4 4 4-4', view: 'M3 8l9-4 9 4-9 4zM3 8v8l9 4 9-4V8M12 12v8',
};
export function Icon({ name }) {
  if (name === 'knight') return <svg className="icon" viewBox="-.5 -1.080 1 1.160" aria-hidden="true"><path d={SILHOUETTE.n} fill="currentColor" /></svg>;
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" fill={name === 'go' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"><path d={P[name]} /></svg>;
}

const xy = (sq) => [sq.charCodeAt(0) - 97, 8 - +sq[1]];
/** Flat SVG board, used for thumbnails and small previews. */
export function MiniBoard({ fen, last, arrows = [], mark = [], flip = false }) {
  const pieces = [];
  fen.split(' ')[0].split('/').forEach((row, y) => { let x = 0; for (const c of row) { if (c > '0' && c < '9') x += +c; else pieces.push({ c, x: x++, y }); } });
  const f = (x, y) => (flip ? [7 - x, 7 - y] : [x, y]);
  return (
    <svg className="mini" viewBox="0 0 8 8" aria-hidden="true">
      <rect width="8" height="8" fill="#efe8d2" />
      <path fill="#347552" d={Array.from({ length: 32 }, (_, i) => { const y = i >> 2, x = (i % 4) * 2 + ((y + 1) % 2); return `M${x} ${y}h1v1h-1z`; }).join('')} />
      {last?.map((q) => { const [x, y] = f(...xy(q)); return <rect key={q} x={x} y={y} width="1" height="1" fill="#f2c230" opacity=".6" />; })}
      {mark.map((q) => { const [x, y] = f(...xy(q)); return <rect key={q} x={x} y={y} width="1" height="1" fill="#d43a2a" opacity=".45" />; })}
      {pieces.map(({ c, x, y }) => { const [a, b] = f(x, y); const w = c < 'a'; return <path key={`${x}${y}`} transform={`translate(${a + 0.5} ${b + 0.93}) scale(${c.toLowerCase() === 'p' ? 0.76 : 0.66})`} d={SILHOUETTE[c.toLowerCase()]} fill={w ? '#fffaf0' : '#1c1c1b'} stroke={w ? '#1c1c1b' : '#efe8d2'} strokeWidth=".04" strokeLinejoin="round" paintOrder="stroke" />; })}
      {arrows.map(([a, b]) => { const [x1, y1] = f(...xy(a)), [x2, y2] = f(...xy(b)); const L = Math.hypot(x2 - x1, y2 - y1); return <path key={a + b} transform={`translate(${x1 + 0.5} ${y1 + 0.5}) rotate(${(Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI})`} d={`M.3-.09H${L - 0.45}V-.27L${L - 0.05} 0L${L - 0.45}.27V.09H.3z`} fill="#f0a81c" opacity=".95" />; })}
    </svg>
  );
}

/** Small picture of a locker item. */
export function Swatch({ kind, id }) {
  const ref = useRef();
  useEffect(() => {
    if (kind === 'pieces') return;
    const c = ref.current, ctx = c.getContext('2d');
    if (kind === 'board') ctx.drawImage(boardCanvas(id, false, 0.3), 0, 390, 246, 246, 0, 0, 240, 240); else ctx.drawImage(backdropCanvas(id), id === 'orbit' ? 700 : 300, id === 'orbit' ? 260 : 0, 700, 700, 0, 0, 240, 240);
  }, [kind, id]);
  if (kind === 'pieces') {
    const [w, b] = { plastic: ['#efe5c9', '#23211f'], boxwood: ['#e2b877', '#4a2c20'], modern: ['#ffffff', '#2b4a5e'], stone: ['#dedbd2', '#54605c'], metal: ['#d9ab52', '#59636e'], crystal: ['#cfeaf4', '#7a3563'] }[id];
    return <svg className="swatch" viewBox="0 0 2.400 1.600" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="2.400" height="1.600" fill="#b9c7bd" />{[['k', 0.72, w], ['n', 1.62, b]].map(([t, x, c]) => <path key={t} transform={`translate(${x} 1.500) scale(${t === 'n' ? 1.150 : 1})`} d={SILHOUETTE[t]} fill={c} />)}</svg>;
  }
  return <canvas className="swatch" ref={ref} width="240" height="240" aria-hidden="true" />;
}

/** Type a move in standard notation: the keyboard route to everything the board does. */
export function MoveInput({ chess, onMove, disabled }) {
  const [v, setV] = useState(''), [bad, setBad] = useState('');
  const submit = (e) => {
    e.preventDefault();
    const text = v.trim();
    if (!text) return;
    const norm = (s) => s.replace(/[+#x=]/g, '').replace(/0/g, 'O').toLowerCase();
    const all = chess.moves({ verbose: true });
    const m = all.find((x) => x.san.replace(/[+#]/g, '') === text.replace(/[+#]/g, '')) ?? all.find((x) => norm(x.san) === norm(text) || x.lan === text.toLowerCase());
    if (!m) { setBad(`${text} is not a legal move here`); return; }
    setV(''); setBad(''); onMove({ from: m.from, to: m.to, promotion: m.promotion });
  };
  return <form className="move-input" onSubmit={submit}><input aria-label="Type a move, for example Nf3" placeholder="Type a move, e.g. Nf3" value={v} disabled={disabled} onChange={(e) => { setV(e.target.value); setBad(''); }} autoComplete="off" spellCheck="false" /><button className="btn small" disabled={disabled}>Move</button>{bad && <small role="alert" className="error">{bad}</small>}</form>;
}

/** Asks which piece to promote to. `move` is the pending move, or null. */
export function Promotion({ move, onPick, onCancel }) {
  if (!move) return null;
  return <div className="promo" role="dialog" aria-label="Choose a piece"><b>Promote to</b>{[['q', 'Queen'], ['r', 'Rook'], ['b', 'Bishop'], ['n', 'Knight']].map(([t, n], i) => <button key={t} autoFocus={!i} className="btn" onClick={() => onPick({ ...move, promotion: t })}>{n}</button>)}<button className="link" onClick={onCancel}>Cancel</button></div>;
}
