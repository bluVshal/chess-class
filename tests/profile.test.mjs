import test from 'node:test';
import assert from 'node:assert/strict';
const box = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
globalThis.localStorage = box(); globalThis.sessionStorage = box();
const auth = await import('../app/lib/auth.js');
const { makeBackup, readBackup } = await import('../app/lib/backup.js');
const { addActivity, dayKey, gameQuality, themeStats, todayPlan } = await import('../app/lib/stats.js');

test('profiles: create, reject, sign in, copy guest progress, delete', async () => {
  const guest = JSON.stringify({ state: { onboarded: true, rating: 777 }, version: 1 });
  localStorage.setItem(auth.GUEST_KEY, guest);
  await assert.rejects(auth.register({ name: 'Ana', password: 'short' }), /8 characters/);
  await auth.register({ name: 'Ana', password: 'correct horse', remember: false, copyGuest: true });
  const u = auth.currentUser();
  assert.equal(u.name, 'Ana'); assert.equal(localStorage.getItem(auth.keyFor(u.id)), guest);
  assert.equal(localStorage.getItem('hobbs-session'), null, 'not remembered');
  assert.ok(![...localStorage.m.values()].join().includes('correct horse'), 'password is never stored');
  await assert.rejects(auth.register({ name: 'ana', password: 'another one' }), /already used/);
  auth.signOut(); assert.equal(auth.currentUser(), null);
  await assert.rejects(auth.signIn({ name: 'Ana', password: 'wrong one' }), /do not match/);
  await assert.rejects(auth.signIn({ name: 'Bo', password: 'wrong one' }), /do not match/);
  await auth.signIn({ name: 'ANA', password: 'correct horse', remember: true });
  assert.equal(auth.currentUser().id, u.id);
  auth.removeProfile(u.id);
  assert.equal(auth.currentUser(), null); assert.equal(localStorage.getItem(auth.keyFor(u.id)), null);
  assert.equal(localStorage.getItem(auth.GUEST_KEY), guest, 'guest progress untouched');
});
test('backup: round trip, and hostile files are cleaned or refused', () => {
  const g = { id: '1', date: 5, color: 'w', elo: 700, rated: true, sans: ['e4', 'e5'], result: 'win', reason: 'by checkmate', delta: 9, before: 700 };
  const s = { rating: 709, peak: 800, puzzles: { a: 1 }, equipped: { board: 'maple', pieces: 'plastic', backdrop: 'hall' }, games: [g], activity: { '2026-12-23': { puzzles: 3, lessons: 1, games: 0 } } };
  const r = readBackup(makeBackup(s));
  assert.deepEqual(r.games, [g]); assert.equal(r.peak, 800); assert.equal(r.equipped.board, 'maple'); assert.deepEqual(r.activity, s.activity);
  const bad = readBackup(makeBackup({ rating: 500, equipped: { board: 'nope' }, games: [{ ...g, sans: ['Zz9'] }, { ...g, report: { moves: 'x' } }, null], watched: { ghost: { t: 1 } }, puzzles: [1], current: 7 }));
  assert.equal(bad.equipped.board, 'vinyl'); assert.equal(bad.games.length, 1); assert.equal(bad.games[0].report, undefined); assert.deepEqual(bad.watched, {}); assert.equal(bad.current, null); assert.equal(bad.seat, null);
  assert.equal(readBackup(makeBackup({ rating: 500, seat: { az: 'x', pol: 9 } })).seat, null); assert.deepEqual(readBackup(makeBackup({ rating: 500, seat: { az: 1, pol: 1 } })).seat, { az: 1, pol: 1 });
  for (const x of ['', '{}', 'null', '{"app":"hobbs-on-chess","version":1,"state":{"rating":"9"}}']) assert.throws(() => readBackup(x), /not a backup/);
});
test('daily activity and plan', () => {
  assert.equal(dayKey(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  let a = {}; for (let i = 0; i < 100; i++) a = addActivity(a, 'puzzles', dayKey(new Date(2026, 0, 1 + i)));
  assert.equal(Object.keys(a).length, 90);
  a = addActivity(addActivity({}, 'puzzles', 'd'), 'puzzles', 'd');
  assert.deepEqual(todayPlan(a, 640, 'd').map((x) => [x.done, x.target]), [[2, 10], [0, 1], [0, 1]]);
  assert.equal(todayPlan(undefined, 1100)[0].target, 15);
});
test('theme and phase statistics', () => {
  const ps = Array.from({ length: 8 }, (_, i) => ({ id: `${i}`, themes: i < 6 ? ['fork'] : ['pin'] }));
  const t = themeStats({ 0: 1, 1: 0, 2: 1, 3: 0, 4: 0, 6: 1 }, ps);
  assert.deepEqual(t.ready, [{ theme: 'fork', tried: 5, solved: 2, pct: 40 }]); assert.equal(t.few[0].theme, 'pin');
  const game = (id, drop) => ({ id, color: 'w', report: { accuracy: 100 - drop, moves: Array.from({ length: 12 }, () => ({ color: 'w', phase: 'opening', drop })).concat({ color: 'b', phase: 'opening', drop: 90 }) } });
  const q = gameQuality([...Array.from({ length: 5 }, (_, i) => game(`n${i}`, 0)), game('old', 20), { id: 'unreviewed' }]); // newest first
  assert.equal(q.points[0].id, 'old'); assert.equal(q.points.length, 6);
  assert.ok(q.phases[0].now > 99.9 && q.phases[0].before < 50); assert.equal(q.phases[2].now, null);
});
