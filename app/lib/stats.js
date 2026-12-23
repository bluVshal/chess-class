// Numbers behind the Progress page.
import { moveAccuracy } from './analysis.js';
import { bandFor } from './elo.js';

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Adds one to today's count and keeps the most recent 90 active days. */
export function addActivity(activity = {}, kind, key = dayKey()) {
  const today = { puzzles: 0, lessons: 0, games: 0, ...activity[key] };
  const all = { ...activity, [key]: { ...today, [kind]: today[kind] + 1 } };
  return Object.fromEntries(Object.entries(all).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-90));
}
export function todayPlan(activity, rating, key = dayKey()) {
  const d = activity?.[key] ?? {};
  return [
    { id: 'puzzles', name: 'Puzzles', done: d.puzzles ?? 0, target: bandFor(rating).daily },
    { id: 'lessons', name: 'Lesson', done: d.lessons ?? 0, target: 1 },
    { id: 'games', name: 'Game', done: d.games ?? 0, target: 1 },
  ];
}

export const MIN_TRIES = 5;
/** First-try success by theme, weakest first. `few` holds themes without enough attempts yet. */
export function themeStats(results, puzzles) {
  const by = {};
  for (const p of puzzles) if (results[p.id] != null) for (const t of p.themes) { by[t] ??= { theme: t, tried: 0, solved: 0 }; by[t].tried++; by[t].solved += results[p.id]; }
  const all = Object.values(by).map((x) => ({ ...x, pct: (x.solved / x.tried) * 100 }));
  return { ready: all.filter((x) => x.tried >= MIN_TRIES).sort((a, b) => a.pct - b.pct || b.tried - a.tried), few: all.filter((x) => x.tried < MIN_TRIES) };
}

const RECENT = 5, MIN_MOVES = 10;
/** Accuracy per reviewed game (oldest first), and per phase: last five games against the ones before. */
export function gameQuality(games) {
  const done = games.filter((g) => g.report?.accuracy != null).reverse();
  const pool = (set, phase) => {
    const m = set.flatMap((g) => g.report.moves.filter((x) => x.color === g.color && x.phase === phase));
    return m.length >= MIN_MOVES ? m.reduce((s, x) => s + moveAccuracy(x.drop), 0) / m.length : null;
  };
  const recent = done.slice(-RECENT), before = done.slice(0, -RECENT);
  return { points: done.map((g) => ({ r: Math.round(g.report.accuracy), id: g.id })), phases: ['opening', 'middlegame', 'endgame'].map((phase) => ({ phase, now: pool(recent, phase), before: pool(before, phase) })) };
}
