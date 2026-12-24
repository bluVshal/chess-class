import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { Chess } from 'chess.js';
import { useStore } from '../store.js';
import { useRoute } from '../router.js';
import { Engine, workerTransport } from '../lib/engine.js';
import { analyseGame, headline } from '../lib/analysis.js';
import { lessonById } from '../data/lessons.js';
import { themeName } from '../lib/themes.js';
import Board3D from '../three/Board3D.jsx';
import Coach from '../components/Coach.jsx';
import { Icon } from '../components/bits.jsx';
import { WinGraph } from '../components/charts.jsx';

function useReport(game) {
  const [progress, setProgress] = useState(0), [error, setError] = useState(null), [tries, setTries] = useState(0);
  useEffect(() => {
    if (!game || game.report) return;
    let live = true;
    const pool = Array.from({ length: Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) >> 1)) }, () => new Engine(workerTransport));
    let n = 0;
    analyseGame({ sans: game.sans, color: game.color, evaluate: (fen, multipv) => pool[n++ % pool.length].search(fen, { multipv, nodes: 90000 }), onProgress: (p) => live && setProgress(p) })
      .then((r) => live && useStore.getState().saveReport(game.id, r)).catch((e) => live && setError(e.message)).finally(() => pool.forEach((e) => e.close()));
    return () => { live = false; pool.forEach((e) => e.close()); };
  }, [game?.id, tries]);
  return { progress, error, retry: () => { setError(null); setTries((t) => t + 1); } };
}

function Count({ from, to }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const o = { v: from }, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t = gsap.to(o, { v: to, duration: still ? 0 : 1.3, ease: 'power2.out', onUpdate: () => { ref.current.textContent = Math.round(o.v); } });
    return () => t.kill();
  }, [from, to]);
  return <b className="num rating-big" ref={ref}>{from}</b>;
}

export default function Review() {
  const { id } = useRoute();
  const game = useStore((s) => s.games.find((g) => g.id === id));
  if (!game) return <div className="empty"><h1>That game is no longer saved</h1><p>I keep your last 20 games.</p><a className="btn primary" href="#/play">Play a game</a></div>;
  return <GameReview key={id} game={game} />;
}

function GameReview({ game }) {
  const theme = useStore((s) => s.equipped), { progress, error, retry } = useReport(game);
  const { sans, color, report } = game;
  const [ply, setPly] = useState(sans.length), [focus, setFocus] = useState(null);
  const line = useMemo(() => { const c = new Chess(), out = [{ fen: c.fen() }]; for (const s of sans) { const m = c.move(s); out.push({ fen: c.fen(), last: [m.from, m.to], san: s }); } return out; }, [sans]);
  const jump = (p) => { setFocus(null); setPly(Math.max(0, Math.min(sans.length, p))); };
  useEffect(() => { const k = (e) => { if (/INPUT|SELECT/.test(e.target.tagName)) return; if (e.key === 'ArrowLeft') jump(ply - 1); if (e.key === 'ArrowRight') jump(ply + 1); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [ply]);
  // A moment shows the position before the slip: your move in red, the better one in green.
  const at = focus ? line[focus.ply] : line[ply];
  const arrows = focus ? [[focus.from, focus.to, 'red'], [focus.best.slice(0, 2), focus.best.slice(2, 4), 'green']] : [];
  const no = (p) => `${Math.floor(p / 2) + 1}${p % 2 ? '…' : '.'}`;
  const title = `${{ win: 'You won', loss: 'You lost', draw: 'You drew' }[game.result]} ${game.reason}`;
  return (
    <div className="review">
      <div className="review-board">
        <div className="board-box"><Board3D remember fen={at.fen} theme={theme} view="angle" flip={color === 'b'} last={at.last} arrows={arrows} label={`Review board. ${focus ? focus.text : at.san ?? 'Start position'}`} /></div>
        <div className="stepper"><button className="icon-btn" aria-label="Previous move" onClick={() => jump((focus ? focus.ply : ply) - 1)}><Icon name="prev" /></button><span className="num">{focus ? `Before ${no(focus.ply)} ${focus.san}` : ply ? `${no(ply - 1)} ${sans[ply - 1]}` : 'Start'}</span><button className="icon-btn" aria-label="Next move" onClick={() => jump((focus ? focus.ply : ply) + 1)}><Icon name="next" /></button></div>
        {report && <WinGraph win={report.whiteWin} moves={report.moves} ply={focus ? focus.ply + 1 : ply} onPick={jump} marks={report.moments} />}
      </div>
      <div className="feedback">
        <h1>{title}</h1>
        {game.rated ? <p className="delta">Rating <Count from={game.before} to={game.before + game.delta} /> <span className={game.delta > 0 ? 'ok' : game.delta < 0 ? 'error' : 'muted'}>{game.delta > 0 ? `up ${game.delta}` : game.delta < 0 ? `down ${-game.delta}` : 'no change'}</span></p> : <p className="muted">Practice game, so your rating did not change.</p>}
        {error ? <div className="note error" role="alert">I could not finish the review: {error} <button className="btn small" onClick={retry}>Try again</button></div>
          : !report ? <div className="bubble"><Coach mood="think" /><div><p>Give me a moment. I’m going through every move.</p><progress value={progress} aria-label="Review progress" /></div></div>
          : <>
            <div className="bubble"><Coach talking={!!focus} mood={game.result === 'win' ? 'happy' : 'calm'} /><p aria-live="polite">{focus ? focus.text : headline(report, game.result)}</p></div>
            {report.accuracy != null && <dl className="stats"><div><dt>Accuracy</dt><dd className="num">{Math.round(report.accuracy)}%</dd></div>{[['Inaccuracies', 'inaccuracy'], ['Mistakes', 'mistake'], ['Blunders', 'blunder']].map(([n, k]) => <div key={k}><dt>{n}</dt><dd className="num">{report.counts[k]}</dd></div>)}</dl>}
            {report.moments.length > 0 && <section><h2>The moments that mattered</h2><ul className="moments">{report.moments.map((m) => <li key={m.ply}><button aria-pressed={focus?.ply === m.ply} onClick={() => setFocus(m)}><span className="num">{no(m.ply)} {m.san}</span><span>{m.text}</span></button></li>)}</ul></section>}
            {report.strengths.length > 0 && <section><h2>What you did well</h2><ul className="good">{report.strengths.map((s) => <li key={s}><Icon name="check" />{s}</li>)}</ul></section>}
            {report.improvements.length > 0 && <section><h2>What to work on</h2>{report.improvements.map((i) => <article className="fix" key={i.tag}><h3>{i.title}</h3><p>{i.tip} <span className="muted">{i.seen}</span></p><p className="links"><a href={`#/watch/${i.lesson}`}>Watch: {lessonById(i.lesson).title}</a><a href={`#/puzzles?theme=${i.theme}`}>Practise: {themeName(i.theme).toLowerCase()}</a></p></article>)}</section>}
            <div className="actions">{report.puzzles.length > 0 && <a className="btn primary" href={`#/puzzles?game=${game.id}`}>Solve {report.puzzles.length === 1 ? 'the puzzle' : `${report.puzzles.length} puzzles`} from this game</a>}<a className={report.puzzles.length ? 'btn' : 'btn primary'} href="#/play">Play again</a></div>
          </>}
      </div>
    </div>
  );
}
