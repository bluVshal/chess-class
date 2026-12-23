import { useMemo, useState } from 'react';
import puzzleSet from '../data/puzzles.json';
import { useStore } from '../store.js';
import { bandFor, nextBand, suggestedOpponent } from '../lib/elo.js';
import { ALL, KINDS, nextUnlock } from '../lib/unlocks.js';
import { recommend } from '../lib/episode.js';
import { themeName } from '../lib/themes.js';
import { gameQuality, MIN_TRIES, themeStats } from '../lib/stats.js';
import { LineChart } from '../components/charts.jsx';
import LessonCard from '../components/LessonCard.jsx';
import Today from '../components/Today.jsx';

function Themes() {
  const results = useStore((s) => s.puzzles);
  const { ready, few } = useMemo(() => themeStats(results, puzzleSet), [results]);
  const weakest = ready[0];
  return (
    <section>
      <h2>Puzzles by theme</h2>
      {weakest ? <>
        <p className="muted">Solved on the first try, weakest first.</p>
        <ul className="bars">{ready.map((t) => <li key={t.theme}><a href={`#/puzzles?theme=${t.theme}`}>{themeName(t.theme)}</a><i className="meter"><i style={{ width: `${t.pct}%` }} /></i><span className="num">{t.solved} of {t.tried}</span></li>)}</ul>
        {weakest.pct < 100 && <a className="btn" href={`#/puzzles?theme=${weakest.theme}`}>Practise {themeName(weakest.theme).toLowerCase()}</a>}
      </> : <p>Solve {MIN_TRIES} puzzles of one theme and I can show how you do on it. <a href="#/puzzles">Start with your plan</a></p>}
      {few.length > 0 && <p className="muted">Fewer than {MIN_TRIES} tries so far: {few.map((t) => themeName(t.theme).toLowerCase()).join(', ')}.</p>}
    </section>
  );
}

function Quality() {
  const games = useStore((s) => s.games);
  const { points, phases } = useMemo(() => gameQuality(games), [games]);
  const change = (p) => { const d = Math.round(p.now) - Math.round(p.before); return d ? `${d > 0 ? 'up' : 'down'} ${Math.abs(d)} on earlier games` : 'same as earlier games'; };
  return (
    <section>
      <h2>How well you play</h2>
      {points.length > 1 ? <LineChart title="Accuracy in each reviewed game" points={points} name={(k) => `Game ${k + 1} of ${points.length}`} unit="%" min={0} max={100} ticks={[{ id: 'half', at: 50, name: '50%' }]} />
        : <p>{points.length ? `Your first reviewed game was ${points[0].r}% accurate. After the next one you’ll see a graph.` : 'Accuracy appears here once your games have been reviewed.'} <a href="#/play">Play a game</a></p>}
      {points.length > 0 && <><ul className="bars">{phases.map((p) => <li key={p.phase}><span className="cap">{p.phase}</span><i className="meter"><i style={{ width: `${p.now ?? 0}%` }} /></i><span className="num">{p.now == null ? 'Too few moves' : `${Math.round(p.now)}%`}</span>{p.now != null && p.before != null && <small className="muted">{change(p)}</small>}</li>)}</ul>
        <p className="muted">Average over your last {Math.min(5, points.length)} reviewed {points.length === 1 ? 'game' : 'games'}. Openings usually score highest because they have more safe moves, so compare each phase with its own past.</p></>}
    </section>
  );
}

export default function Progress() {
  const { rating, peak, history, games, puzzleRating, watched, ratedGames, reset } = useStore();
  const [sure, setSure] = useState(false);
  const band = bandFor(rating), up = nextBand(rating), next = nextUnlock(peak);
  const tags = {};
  games.forEach((g) => g.report?.improvements.forEach((i) => { (tags[i.title] ??= { ...i, n: 0 }).n++; }));
  const habits = Object.values(tags).filter((t) => t.n > 1).sort((a, b) => b.n - a.n).slice(0, 3);
  return (
    <div className="progress-page">
      <h1>{band.name}: {band.focus.toLowerCase()}</h1>
      <p className="lede">{band.why}</p>
      <Today />
      <dl className="stats"><div><dt>Rating</dt><dd className="num">{rating}</dd></div><div><dt>Best</dt><dd className="num">{peak}</dd></div><div><dt>Puzzles</dt><dd className="num">{puzzleRating}</dd></div><div><dt>Rated games</dt><dd className="num">{ratedGames}</dd></div><div><dt>Lessons watched</dt><dd className="num">{Object.values(watched).filter((w) => w.done).length}</dd></div></dl>
      {history.length > 1 ? <LineChart title="Rating after each rated game" points={history} name={(k) => (k ? `Game ${k}` : 'Start')} ticks={next ? [{ id: next.id, at: next.at, name: `${next.at}: ${next.name}` }] : []} /> : <div className="note">Your rating graph starts with your first rated game. <a href="#/play">Play one against {suggestedOpponent(rating)}</a></div>}
      <div className="two"><Themes /><Quality /></div>
      <div className="two">
        <section><h2>Your plan at {rating}</h2><ul className="plan">{band.plan.map((p) => <li key={p}>{p}</li>)}<li>Play opponents rated around {suggestedOpponent(rating)}</li></ul>
          <p className="links">{band.themes.map((t) => <a key={t} href={`#/puzzles?theme=${t}`}>{themeName(t)}</a>)}</p>
          {up && <p className="muted">At {up.min} the focus changes to: {up.focus.toLowerCase()}.</p>}
          {habits.length > 0 && <><h2>Patterns across your games</h2><ul className="plan">{habits.map((h) => <li key={h.title}><a href={`#/watch/${h.lesson}`}>{h.title}</a>, in {h.n} of your last {games.length} games</li>)}</ul></>}
          {next && <p>Next unlock: <a href="#/locker">{next.name}</a> ({KINDS[next.kind].toLowerCase()}) at {next.at}, {next.at - rating} points away.</p>}</section>
        <section><h2>Lessons for you</h2>{recommend(rating, watched).slice(0, 3).map((l) => <LessonCard key={l.id} lesson={l} row />)}</section>
      </div>
      <p className="muted fine">Ratings here come from games against the computer, so treat them as a guide, not an official or online rating. <button className="link" onBlur={() => setSure(false)} onClick={() => (sure ? reset() : setSure(true))}>{sure ? 'Yes, erase all my progress' : 'Start over'}</button></p>
    </div>
  );
}
