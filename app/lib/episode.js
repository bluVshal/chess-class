// Compiles a lesson script into a timeline: frames (board states) and steps (narration), in seconds.
import { Chess } from 'chess.js';
import { START, LESSONS } from '../data/lessons.js';

const words = (s) => s.split(/\s+/).length;
const cache = new Map();

export function compile(lesson) {
  if (cache.has(lesson.id)) return cache.get(lesson.id);
  const chess = new Chess(START);
  const frames = [], steps = [];
  let t = 0;
  lesson.steps.forEach((s, i) => {
    if (s.fen) chess.load(s.fen);
    const say = Math.max(2.6, words(s.say) * 0.36 + 0.9);
    const moves = s.moves ?? [];
    const lead = s.ask ? Math.max(2, say) : 0.7; // on an ask, narration comes first, then the pause
    const gap = s.ask ? 1.3 : Math.max(1.05, (say - lead - 0.6) / Math.max(1, moves.length));
    const end = t + Math.max(say, lead + moves.length * gap + (s.ask ? 0.8 : 0.4));
    const deco = { arrows: s.arrows ?? [], mark: s.mark ?? [] };
    const late = moves.length > 0;
    frames.push({ t, step: i, fen: chess.fen(), last: null, arrows: late && s.ask ? [] : late ? [] : deco.arrows, mark: late ? [] : deco.mark });
    const askAt = s.ask ? t + lead - 0.05 : null;
    const askFen = chess.fen();
    moves.forEach((m, k) => {
      const mv = chess.move(m);
      const lastOne = k === moves.length - 1;
      frames.push({ t: t + lead + k * gap, step: i, fen: chess.fen(), last: [mv.from, mv.to], arrows: lastOne ? deco.arrows : [], mark: lastOne ? deco.mark : [] });
    });
    steps.push({ i, start: t, end, say: s.say, chapter: s.chapter, ask: s.ask && { ...s.ask, at: askAt, fen: askFen } });
    t = end;
  });
  const out = { duration: t, frames, steps, chapters: steps.filter((s) => s.chapter).map((s) => ({ t: s.start, title: s.chapter })) };
  cache.set(lesson.id, out);
  return out;
}

const lastAt = (arr, t, key) => { let r = 0; for (let i = 0; i < arr.length && arr[i][key] <= t + 1e-6; i++) r = i; return r; };
export const frameAt = (ep, t) => lastAt(ep.frames, t, 't');
export const stepAt = (ep, t) => lastAt(ep.steps, t, 'start');
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Best position for a thumbnail: the end of the chosen step. */
export function coverFrame(lesson) {
  const ep = compile(lesson);
  return ep.frames.findLast((f) => f.step === lesson.cover) ?? ep.frames[0];
}

/** Lessons ordered for a rating: in range first, then nearest, unwatched before watched. */
export function recommend(rating, watched = {}) {
  const miss = (l) => (rating < l.min ? l.min - rating : rating > l.max ? (rating - l.max) * 1.5 : 0);
  const mid = (l) => Math.abs((l.min + l.max) / 2 - rating) / 10;
  return [...LESSONS].sort((a, b) => (miss(a) + mid(a) + (watched[a.id]?.done ? 400 : 0)) - (miss(b) + mid(b) + (watched[b.id]?.done ? 400 : 0)));
}
