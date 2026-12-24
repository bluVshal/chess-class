import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import raw from '../data/puzzles.json';
import { useStore } from '../store.js';
import { go, useRoute } from '../router.js';
import { bandFor } from '../lib/elo.js';
import { fromUci } from '../lib/analysis.js';
import { THEMES, themeName } from '../lib/themes.js';
import Board from '../components/Board.jsx';
import Coach from '../components/Coach.jsx';
import { Icon, MoveInput, Promotion } from '../components/bits.jsx';

/** Unseen puzzles come first, the closest to your puzzle rating, then missed ones again. */
function choose(theme, rating, seen, avoid) {
  const themes = theme === 'plan' ? bandFor(useStore.getState().rating).themes : theme === 'all' ? null : [theme];
  const pool = raw.filter((p) => p.id !== avoid && (!themes || p.themes.some((t) => themes.includes(t))));
  const cost = (p) => Math.abs(p.rating - rating) + (seen[p.id] === 1 ? 5000 : seen[p.id] === 0 ? 400 : 0);
  return pool.map((p) => [cost(p) + Math.random() * 60, p]).sort((a, b) => a[0] - b[0])[0][1];
}

export default function Puzzles() {
  const { query } = useRoute();
  const game = useStore((s) => s.games.find((g) => g.id === query.game));
  const own = game?.report?.puzzles;
  if (query.game && !own?.length) return <div className="empty"><h1>No puzzles from that game</h1><a className="btn primary" href="#/puzzles">Solve other puzzles</a></div>;
  return own ? <OwnSet key={query.game} puzzles={own} id={query.game} /> : <Trainer key={query.theme ?? 'plan'} theme={THEMES[query.theme] || query.theme === 'all' ? query.theme : 'plan'} />;
}

function OwnSet({ puzzles, id }) {
  const [i, setI] = useState(0);
  if (i >= puzzles.length) return <div className="empty"><h1>That’s all of them</h1><p>You have now found the moves you missed.</p><div className="actions"><a className="btn primary" href="#/play">Play again</a><a className="btn" href={`#/review/${id}`}>Back to the review</a></div></div>;
  return <Solve key={i} puzzle={puzzles[i]} title={`From your game, ${i + 1} of ${puzzles.length}`} onNext={() => setI(i + 1)} />;
}

function Trainer({ theme }) {
  const rating = useStore((s) => s.puzzleRating), count = useStore((s) => s.puzzleCount);
  const [p, setP] = useState(() => choose(theme, rating, useStore.getState().puzzles));
  const next = () => { const s = useStore.getState(); setP(choose(theme, s.puzzleRating, s.puzzles, p.id)); };
  return <Solve key={p.id} puzzle={p} onNext={next} title="Puzzles" head={
    <><div className="versus"><b>Puzzle rating <span className="num">{rating}</span></b><span className="muted num">{count} solved or tried</span></div>
      <label className="field"><span>Theme</span><select value={theme} onChange={(e) => go(`/puzzles?theme=${e.target.value}`)}><option value="plan">Your plan</option><option value="all">Everything</option>{Object.entries(THEMES).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select></label></>} />;
}

function Solve({ puzzle, title, head, onNext }) {
  const theme = useStore((s) => s.equipped), view = useStore((s) => s.view), flat = useStore((s) => s.boardStyle) === '2d';
  const intro = puzzle.moves?.[0], solution = puzzle.solution ?? puzzle.moves.slice(1);
  const [fen, setFen] = useState(puzzle.fen), [last, setLast] = useState(null), [k, setK] = useState(intro ? -1 : 0), [state, setState] = useState('solve'), [msg, setMsg] = useState(null), [delta, setDelta] = useState(null), [arrow, setArrow] = useState([]), [promo, setPromo] = useState(null), [helped, setHelped] = useState(false);
  const timers = useRef([]);
  const later = (f, ms) => timers.current.push(setTimeout(f, ms));
  const color = useMemo(() => { const t = puzzle.fen.split(' ')[1]; return intro ? (t === 'w' ? 'b' : 'w') : t; }, [puzzle]);
  const apply = (from, uci) => { const c = new Chess(from), m = c.move(fromUci(uci)); setFen(c.fen()); setLast([m.from, m.to]); return c.fen(); };
  useEffect(() => { if (intro) later(() => { apply(puzzle.fen, intro); setK(0); }, 700); return () => timers.current.forEach(clearTimeout); }, []);
  const chess = useMemo(() => new Chess(fen), [fen]);
  const ready = k >= 0 && state === 'solve' && chess.turn() === color;
  const settle = (ok) => { if (puzzle.rating && delta == null) setDelta(useStore.getState().solve(puzzle, ok)); };
  const tag = puzzle.themes[0];

  const move = (m) => {
    if (!ready) return;
    if (m.needsChoice) { setPromo(m); return; }
    setPromo(null); setArrow([]);
    const uci = m.from + m.to + (m.promotion ?? ''), c = new Chess(fen), san = c.move(fromUci(uci)).san;
    if (uci !== solution[k] && !c.isCheckmate()) { settle(false); setHelped(true); setMsg({ text: `${san} is not it. ${puzzle.note ? 'Look again.' : THEMES[tag]?.[1] ?? 'Look again.'}` }); return; }
    const now = apply(fen, uci);
    if (c.isCheckmate() || k + 1 >= solution.length) { settle(!helped); useStore.getState().log('puzzles'); setState('done'); setMsg({ ok: true, text: `${san}. ${c.isCheckmate() ? 'Checkmate.' : 'That’s the idea.'}` }); return; }
    setMsg({ ok: true, text: `${san}. Keep going.` });
    later(() => { apply(now, solution[k + 1]); setK(k + 2); }, 650);
  };
  const hint = () => { settle(false); setHelped(true); const q = solution[k].slice(0, 2); setMsg({ text: `Use the piece on ${q}.` }); };
  const show = () => {
    settle(false); useStore.getState().log('puzzles'); setState('shown'); setArrow([]);
    let f = fen; const names = [];
    solution.slice(k).forEach((u, i) => { const c = new Chess(f); names.push(c.move(fromUci(u)).san); const g = f; later(() => apply(g, u), 500 + i * 800); f = c.fen(); });
    setMsg({ text: `The answer is ${names.join(' ')}.` });
  };
  const done = state !== 'solve';
  return (
    <div className="table">
      <div className="board-box"><Board remember fen={fen} theme={theme} view={view} flip={color === 'b'} last={last} arrows={arrow} movable={ready ? color : null} onMove={move} label={`Puzzle. ${color === 'w' ? 'White' : 'Black'} to move.`} /><Promotion move={promo} onPick={(m) => move({ ...m, needsChoice: false })} onCancel={() => setPromo(null)} /></div>
      <div className="side">
        <h1>{title}</h1>{head}
        <div className="bubble"><Coach talking={false} mood={done ? 'happy' : 'think'} /><p aria-live="polite">{msg ? <span className={msg.ok ? 'ok' : ''}>{msg.text}</span> : <>Find the best move for <b>{color === 'w' ? 'White' : 'Black'}</b>.</>}{done && puzzle.note ? ` ${puzzle.note}` : ''}</p></div>
        {delta != null && delta !== 0 && <p className={delta > 0 ? 'ok' : 'muted'}>Puzzle rating {delta > 0 ? `up ${delta}` : `down ${-delta}`}</p>}
        {done ? <><p className="muted">{puzzle.rating ? `Rated ${puzzle.rating}. ` : ''}{puzzle.themes.map(themeName).join(', ')}</p><button className="btn primary big" autoFocus onClick={onNext}>Next puzzle</button></>
          : <><MoveInput chess={chess} onMove={move} disabled={!ready} /><div className="actions"><button className="btn" disabled={!ready} onClick={hint}>Hint</button><button className="btn" disabled={!ready} onClick={show}>Show the answer</button>{!flat && <button className="btn" onClick={() => useStore.setState({ view: view === 'top' ? 'angle' : 'top', seat: null })}><Icon name="view" />{view === 'top' ? 'Angled view' : 'View from above'}</button>}</div></>}
      </div>
    </div>
  );
}
