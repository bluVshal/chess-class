// Backup files. A restored file is outside data, so everything is checked before it is used.
import { Chess } from 'chess.js';
import { CATALOG } from './unlocks.js';
import { lessonById } from '../data/lessons.js';

const DEFAULTS = { board: 'vinyl', pieces: 'plastic', backdrop: 'hall' };
export const makeBackup = (state) => JSON.stringify({ app: 'hobbs-on-chess', version: 1, saved: new Date().toISOString(), state }, null, 1);

const num = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi;
const int = (v, lo, hi, or) => (num(v, lo, hi) ? Math.round(v) : or);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const list = (v) => (Array.isArray(v) ? v : []);
const entries = (v, ok) => Object.fromEntries(Object.entries(obj(v)).filter(([k, x]) => k !== '__proto__' && ok(k, x)));

function board(g) {
  if (!g || !['w', 'b'].includes(g.color) || !num(g.elo, 100, 4000) || !Array.isArray(g.sans) || g.sans.length > 1000) return null;
  try { const c = new Chess(); g.sans.forEach((s) => c.move(s)); } catch { return null; }
  return { color: g.color, elo: g.elo, rated: !!g.rated, sans: g.sans };
}
function game(g) {
  const b = board(g);
  if (!b || !['win', 'loss', 'draw'].includes(g.result) || !/^\d+$/.test(g.id)) return null;
  // Reviews are left out: opening the game works the review out again.
  return { ...b, id: g.id, date: int(g.date, 0, 1e14, 0), result: g.result, reason: String(g.reason ?? '').slice(0, 60), delta: int(g.delta, -100, 100, 0), before: int(g.before, 100, 4000, 400),
    ...(okReport(g.report, b.sans.length) && { report: g.report }) };
}
const text = (...v) => v.every((x) => typeof x === 'string');
function okReport(r, plies) {
  try {
    const sq = /^[a-h][1-8]$/;
    return (r.accuracy === null || num(r.accuracy, 0, 100)) && r.whiteWin.length === plies + 1 && r.whiteWin.every((v) => num(v, 0, 100))
      && r.moves.length === plies && r.moves.every((m) => text(m.san, m.color, m.phase) && num(m.drop, 0, 100))
      && ['inaccuracy', 'mistake', 'blunder'].every((k) => num(r.counts[k], 0, 1000)) && r.strengths.every((s) => text(s))
      && r.improvements.every((i) => text(i.tag, i.title, i.tip, i.seen, i.theme) && lessonById(i.lesson))
      && r.moments.every((m) => num(m.ply, 0, plies - 1) && text(m.text, m.san) && sq.test(m.from) && sq.test(m.to) && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m.best))
      && r.puzzles.every((p) => { new Chess(p.fen).move({ from: p.solution[0].slice(0, 2), to: p.solution[0].slice(2, 4), promotion: p.solution[0][4] }); return p.solution.length === 1 && text(p.note) && p.themes.length > 0 && p.themes.every((t) => text(t)); });
  } catch { return false; }
}

/** Returns a clean state, or throws an Error with a message fit to show. */
export function readBackup(raw) {
  let file;
  try { file = JSON.parse(raw); } catch { throw new Error('That file is not a backup from this app.'); }
  const s = file?.state;
  if (file?.app !== 'hobbs-on-chess' || file.version !== 1 || !s || !num(s.rating, 100, 4000)) throw new Error('That file is not a backup from this app.');
  const rating = Math.round(s.rating);
  const day = (n) => int(n, 0, 1e5, 0);
  return {
    onboarded: true, rating, peak: Math.max(rating, int(s.peak, 100, 4000, rating)), startRating: int(s.startRating, 100, 4000, rating), ratedGames: int(s.ratedGames, 0, 1e6, 0),
    history: list(s.history).filter((h) => num(h?.r, 100, 4000)).map((h) => ({ t: int(h.t, 0, 1e14, 0), r: h.r })),
    puzzleRating: int(s.puzzleRating, 100, 4000, 500), puzzleCount: int(s.puzzleCount, 0, 1e6, 0), puzzles: entries(s.puzzles, (_, v) => v === 0 || v === 1),
    equipped: Object.fromEntries(Object.entries(DEFAULTS).map(([k, d]) => [k, CATALOG[k].some((i) => i.id === s.equipped?.[k]) ? s.equipped[k] : d])),
    watched: entries(s.watched, (k, v) => lessonById(k) && num(v?.t, 0, 1e5)),
    games: list(s.games).map(game).filter(Boolean).slice(0, 20), current: board(s.current), unlocked: [],
    activity: Object.fromEntries(Object.entries(obj(s.activity)).filter(([k]) => /^\d{4}-\d\d-\d\d$/.test(k)).map(([k, v]) => [k, { puzzles: day(v?.puzzles), lessons: day(v?.lessons), games: day(v?.games) }])),
    voice: s.voice !== false, view: s.view === 'top' ? 'top' : 'angle',
    boardStyle: s.boardStyle === '2d' ? '2d' : '3d',
    seat: num(s.seat?.az, -3.2, 3.2) && num(s.seat?.pol, 0, 1.25) ? { az: s.seat.az, pol: s.seat.pol } : null,
  };
}
