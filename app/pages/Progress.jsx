import { useState } from 'react';
import { useStore } from '../store.js';
import { bandFor, nextBand, suggestedOpponent } from '../lib/elo.js';
import { ALL, KINDS, nextUnlock } from '../lib/unlocks.js';
import { recommend } from '../lib/episode.js';
import { themeName } from '../lib/themes.js';
import { RatingChart } from '../components/charts.jsx';
import LessonCard from '../components/LessonCard.jsx';

export default function Progress() {
  const { rating, peak, history, games, puzzleRating, watched, ratedGames, reset } = useStore();
  const [sure, setSure] = useState(false);
  const band = bandFor(rating), up = nextBand(rating), next = nextUnlock(peak);
  const tags = {};
  games.forEach((g) => g.report?.improvements.forEach((i) => { (tags[i.title] ??= { ...i, n: 0 }).n++; }));
  const habits = Object.values(tags).filter((t) => t.n > 1).sort((a, b) => b.n - a.n).slice(0, 3);
  const ticks = ALL.filter((i) => i.at > peak).sort((a, b) => a.at - b.at).slice(0, 1);
  return (
    <div className="progress-page">
      <h1>{band.name}: {band.focus.toLowerCase()}</h1>
      <p className="lede">{band.why}</p>
      <dl className="stats"><div><dt>Rating</dt><dd className="num">{rating}</dd></div><div><dt>Best</dt><dd className="num">{peak}</dd></div><div><dt>Puzzles</dt><dd className="num">{puzzleRating}</dd></div><div><dt>Rated games</dt><dd className="num">{ratedGames}</dd></div><div><dt>Lessons watched</dt><dd className="num">{Object.values(watched).filter((w) => w.done).length}</dd></div></dl>
      {history.length > 1 ? <RatingChart points={history} ticks={ticks} /> : <div className="note">Your rating graph starts with your first rated game. <a href="#/play">Play one against {suggestedOpponent(rating)}</a></div>}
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
