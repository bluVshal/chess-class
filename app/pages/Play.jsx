import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { useStore } from '../store.js';
import { go } from '../router.js';
import { sharedEngine, pickWeakMove } from '../lib/engine.js';
import { classify, fromUci, PIECE, winPct } from '../lib/analysis.js';
import { expected, ratingChange, suggestedOpponent } from '../lib/elo.js';
import Board from '../components/Board.jsx';
import Coach from '../components/Coach.jsx';
import { Icon, MoveInput, Promotion } from '../components/bits.jsx';

async function botMove(fen, elo) {
  const legal = new Chess(fen).moves({ verbose: true }).map((m) => m.lan);
  if (elo >= 1320) return (await sharedEngine().search(fen, { elo, movetime: 400 })).best;
  const { lines, best } = await sharedEngine().search(fen, { multipv: Math.min(12, legal.length), depth: 6 });
  return lines.length ? pickWeakMove(lines, legal, elo, winPct) : best;
}

function Setup() {
  const { rating, ratedGames, games } = useStore();
  const suggest = suggestedOpponent(rating);
  const [elo, setElo] = useState(suggest), [side, setSide] = useState('random'), [rated, setRated] = useState(true);
  const start = () => useStore.setState({ current: { elo, rated, color: side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : side, sans: [] } });
  const sign = (n) => (n > 0 ? `+${n}` : String(n));
  return (
    <div className="setup">
      <div>
        <h1>Play a game</h1>
        <p className="lede">I’ll go through it with you afterwards and show you what to work on.</p>
        <label className="field"><span>Opponent strength <b className="num">{elo}</b></span><input type="range" min="300" max="2400" step="50" value={elo} onChange={(e) => setElo(+e.target.value)} />
          <small className="muted">{elo === suggest ? 'Recommended for you: slightly stronger, so you have to stretch.' : `Your expected score is ${Math.round(expected(rating, elo) * 100)}%.`} {elo !== suggest && <button className="link" onClick={() => setElo(suggest)}>Use {suggest}</button>}</small></label>
        <fieldset className="field"><legend>Your side</legend><div className="seg">{[['w', 'White'], ['random', 'Random'], ['b', 'Black']].map(([v, n]) => <button key={v} aria-pressed={side === v} onClick={() => setSide(v)}>{n}</button>)}</div></fieldset>
        <fieldset className="field"><legend>Type of game</legend><div className="seg">{[[true, 'Rated'], [false, 'Practice']].map(([v, n]) => <button key={n} aria-pressed={rated === v} onClick={() => setRated(v)}>{n}</button>)}</div>
          <small className="muted">{rated ? `Win ${sign(ratingChange(rating, elo, 1, ratedGames))}, draw ${sign(ratingChange(rating, elo, 0.5, ratedGames))}, loss ${ratingChange(rating, elo, 0, ratedGames)}. No hints or take-backs.` : 'Hints and take-backs, and I’ll warn you after a bad move. Your rating stays put.'}</small></fieldset>
        <button className="btn primary big" onClick={start}>Start game</button>
      </div>
      <div className="recent"><h2>Recent games</h2>
        {games.length ? <ul>{games.slice(0, 8).map((g) => <li key={g.id}><a href={`#/review/${g.id}`}><b>{{ win: 'Won', loss: 'Lost', draw: 'Drew' }[g.result]}</b> against {g.elo} <span className="muted">{g.reason}</span><span className="num">{g.rated ? sign(g.delta) : 'Practice'}</span></a></li>)}</ul> : <p className="muted">Your finished games and their reviews will be kept here.</p>}
      </div>
    </div>
  );
}

export default function Play() {
  const current = useStore((s) => s.current);
  return current ? <Game /> : <Setup />;
}

function outcome(chess, color) {
  if (chess.isCheckmate()) return [chess.turn() === color ? 'loss' : 'win', 'by checkmate'];
  if (chess.isStalemate()) return ['draw', 'by stalemate'];
  if (chess.isInsufficientMaterial()) return ['draw', 'not enough pieces'];
  if (chess.isThreefoldRepetition()) return ['draw', 'by repetition'];
  if (chess.isDraw()) return ['draw', 'by the fifty-move rule'];
  return null;
}

function Game() {
  const game = useStore((s) => s.current), theme = useStore((s) => s.equipped), view = useStore((s) => s.view), flat = useStore((s) => s.boardStyle) === '2d';
  const { color, elo, rated, sans } = game;
  const [note, setNote] = useState(null), [arrow, setArrow] = useState([]), [promo, setPromo] = useState(null), [flip, setFlip] = useState(color === 'b'), [over, setOver] = useState(null), [failed, setFailed] = useState(null), [retry, setRetry] = useState(0), [confirm, setConfirm] = useState(false);
  const log = useRef();
  const chess = useMemo(() => { const c = new Chess(); sans.forEach((s) => c.move(s)); return c; }, [sans]);
  const fen = chess.fen(), last = chess.history({ verbose: true }).at(-1), mine = chess.turn() === color;

  const push = (m) => { const c = new Chess(); sans.forEach((s) => c.move(s)); const san = c.move(m).san; useStore.setState({ current: { ...game, sans: [...sans, san] } }); return san; };

  useEffect(() => {
    const end = outcome(chess, color);
    if (end) { setOver(end); const t = setTimeout(() => { const id = useStore.getState().finish(...end); if (id) go(`/review/${id}`); }, 1800); return () => clearTimeout(t); }
    if (mine) return;
    let live = true;
    const t0 = performance.now();
    botMove(fen, elo).then((uci) => setTimeout(() => { if (live) push(fromUci(uci)); }, Math.max(0, 650 - (performance.now() - t0))))
      .catch((e) => live && setFailed(e.message));
    return () => { live = false; };
  }, [fen, retry]);
  useEffect(() => { log.current?.scrollTo(0, 9e9); }, [sans]);

  // Practice only: a quiet check on your last move, so a slip gets caught while you can still undo it.
  const watchMove = async (before, move) => {
    const engine = sharedEngine(), c = new Chess(before), san = c.move(move).san;
    if (c.isGameOver()) return;
    try {
      const [a, b] = await Promise.all([engine.search(before, { nodes: 60000 }), engine.search(c.fen(), { nodes: 60000 })]);
      const drop = winPct(a.lines[0]) - (100 - winPct(b.lines[0]));
      const g = classify(drop);
      if (g === 'blunder' || g === 'mistake') {
        const reply = new Chess(c.fen()).move(fromUci(b.lines[0].move));
        setNote({ text: `Careful. After ${san}, look at ${reply.san}${reply.captured ? `, which takes your ${PIECE[reply.captured]}` : ''}. Take it back if you like.`, warn: true });
      } else setNote(null);
    } catch { /* the bot effect reports engine problems */ }
  };
  const move = (m) => {
    if (!mine || over) return;
    if (m.needsChoice) { setPromo(m); return; }
    const mv = { from: m.from, to: m.to, promotion: m.promotion };
    setPromo(null); setArrow([]); setNote(null);
    if (!rated) watchMove(fen, mv);
    push(mv);
  };
  const hint = async () => {
    setNote({ text: 'Let me look…' });
    try { const { best } = await sharedEngine().search(fen, { depth: 12 }); const m = new Chess(fen).move(fromUci(best)); setArrow([[m.from, m.to, 'green']]); setNote({ text: `I like ${m.san}. Can you see what it does?` }); } catch (e) { setFailed(e.message); }
  };
  const undo = () => { useStore.setState({ current: { ...game, sans: sans.slice(0, mine ? -2 : -1) } }); setNote(null); setArrow([]); };
  const resign = () => { if (sans.length < 2) { useStore.setState({ current: null }); return; } if (!confirm) { setConfirm(true); return; } const id = useStore.getState().finish('loss', 'by resignation'); go(`/review/${id}`); };

  const text = over ? `${{ win: 'You won', loss: 'You lost', draw: 'A draw' }[over[0]]} ${over[1]}. Let’s go through it.`
    : note?.text ?? (sans.length < 2 && mine ? 'Good luck. Centre first, then get your pieces out. ' + (flat ? '' : 'Drag the board if you’d like to sit somewhere else.') : mine ? (chess.inCheck() ? 'You are in check.' : 'Your move.') : 'Thinking…');
  const rows = []; for (let i = 0; i < sans.length; i += 2) rows.push(sans.slice(i, i + 2));
  return (
    <div className="table">
      <div className="board-box"><Board remember fen={fen} theme={theme} view={view} flip={flip} last={last && [last.from, last.to]} arrows={arrow} movable={mine && !over ? color : null} onMove={move} label={`Your game. ${last ? `Last move ${last.san}.` : ''} ${mine ? 'Your move.' : ''}`} /><Promotion move={promo} onPick={(m) => move({ ...m, needsChoice: false })} onCancel={() => setPromo(null)} /></div>
      <div className="side">
        <div className="versus"><b>{rated ? 'Rated' : 'Practice'} game against <span className="num">{elo}</span></b><span className="muted">You have {color === 'w' ? 'White' : 'Black'}</span></div>
        <div className={`bubble ${note?.warn ? 'warn' : ''}`}><Coach talking={!!note && !over} mood={mine ? 'calm' : 'think'} /><p aria-live="polite">{text}</p></div>
        {failed && <div className="note error" role="alert">The chess engine stopped: {failed} <button className="btn small" onClick={() => { setFailed(null); setRetry((r) => r + 1); }}>Try again</button></div>}
        <ol className="moves num" ref={log} aria-label="Moves">{rows.map((r, i) => <li key={i}><span>{i + 1}.</span><b>{r[0]}</b><b>{r[1]}</b></li>)}</ol>
        <MoveInput chess={chess} onMove={move} disabled={!mine || !!over} />
        <div className="actions">
          {!rated && <><button className="btn" onClick={hint} disabled={!mine || !!over}>Hint</button><button className="btn" onClick={undo} disabled={!mine || sans.length < 2 || !!over}>Take back</button></>}
          {!flat && <button className="btn" onClick={() => useStore.setState({ view: view === 'top' ? 'angle' : 'top', seat: null })}><Icon name="view" />{view === 'top' ? 'Angled view' : 'View from above'}</button>}
          <button className="btn" onClick={() => setFlip(!flip)}><Icon name="flip" />Flip</button>
          <button className={confirm ? 'btn danger' : 'btn'} onClick={resign} onBlur={() => setConfirm(false)} disabled={!!over}>{sans.length < 2 ? 'Cancel game' : confirm ? 'Yes, resign' : 'Resign'}</button>
        </div>
      </div>
    </div>
  );
}
