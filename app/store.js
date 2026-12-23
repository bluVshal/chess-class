import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ratingChange } from './lib/elo.js';
import { newlyUnlocked } from './lib/unlocks.js';

const fresh = {
  onboarded: false, rating: 400, peak: 400, startRating: 400, ratedGames: 0, history: [],
  puzzleRating: 500, puzzleCount: 0, puzzles: {}, // id -> 1 solved, 0 missed
  equipped: { board: 'vinyl', pieces: 'plastic', backdrop: 'hall' },
  watched: {}, games: [], current: null, unlocked: [],
  voice: true, view: 'angle',
};

export const useStore = create(persist((set, get) => ({
  ...fresh,
  start: (rating) => set({ ...fresh, onboarded: true, rating, peak: rating, startRating: rating, puzzleRating: Math.max(500, rating), history: [{ t: Date.now(), r: rating }] }),
  set: (patch) => set(patch),
  equip: (kind, id) => set((s) => ({ equipped: { ...s.equipped, [kind]: id } })),
  watch: (id, t, done) => set((s) => ({ watched: { ...s.watched, [id]: { t, done: done || !!s.watched[id]?.done } } })),
  solve: (p, solved) => {
    const s = get();
    if (!p.rating || s.puzzles[p.id] != null) return 0;
    const d = ratingChange(s.puzzleRating, p.rating, solved ? 1 : 0, s.puzzleCount);
    set({ puzzleRating: s.puzzleRating + d, puzzleCount: s.puzzleCount + 1, puzzles: { ...s.puzzles, [p.id]: solved ? 1 : 0 } });
    return d;
  },
  /** Ends the current game, applies the rating change and any unlocks, and returns the game id. */
  finish: (result, reason) => {
    const s = get(), g = s.current;
    if (!g) return null;
    const score = { win: 1, draw: 0.5, loss: 0 }[result];
    const delta = g.rated ? ratingChange(s.rating, g.elo, score, s.ratedGames) : 0;
    const rating = s.rating + delta, peak = Math.max(s.peak, rating);
    const id = String(Date.now());
    const game = { ...g, id, date: Date.now(), result, reason, delta, before: s.rating };
    set({
      current: null, rating, peak, ratedGames: s.ratedGames + (g.rated ? 1 : 0),
      history: g.rated ? [...s.history, { t: Date.now(), r: rating }] : s.history,
      games: [game, ...s.games].slice(0, 20),
      unlocked: [...s.unlocked, ...newlyUnlocked(s.peak, peak).map((i) => i.id)],
    });
    return id;
  },
  saveReport: (id, report) => set((s) => ({ games: s.games.map((g) => (g.id === id ? { ...g, report } : g)) })),
  reset: () => set(fresh),
}), { name: 'hobbs-on-chess', version: 1 }));
