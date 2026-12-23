import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { readFileSync } from 'node:fs';
import { ratingChange, bandFor, BANDS, suggestedOpponent } from '../app/lib/elo.js';
import { newlyUnlocked, ALL } from '../app/lib/unlocks.js';
import { analyseGame, winPct, fromUci, REMEDY } from '../app/lib/analysis.js';
import { pickWeakMove } from '../app/lib/engine.js';
import { lessonById } from '../app/data/lessons.js';
import { nodeEngine } from './engine-node.mjs';

test('elo changes', () => {
  assert.equal(ratingChange(1000, 1000, 1, 0), 20);
  assert.equal(ratingChange(1000, 1000, 0.5, 0), 0);
  assert.equal(ratingChange(1000, 1000, 0, 50), -10);
  assert.ok(ratingChange(1000, 1400, 1, 50) > ratingChange(1000, 600, 1, 50));
  assert.equal(ratingChange(105, 105, 0, 0), -5, 'never below the floor');
});
test('bands, opponents and unlocks', () => {
  assert.equal(bandFor(100), BANDS[0]);
  assert.equal(bandFor(1000).min, 1000);
  assert.equal(suggestedOpponent(400), 450);
  assert.deepEqual(newlyUnlocked(440, 460).map((i) => i.id), ['navy']);
  assert.equal(newlyUnlocked(460, 460).length, 0);
  assert.equal(new Set(ALL.map((i) => i.id)).size, ALL.length);
});
test('every remedy points to a real lesson and a stocked puzzle theme', () => {
  const puzzles = JSON.parse(readFileSync(new URL('../app/data/puzzles.json', import.meta.url)));
  for (const r of [...Object.values(REMEDY), ...BANDS.flatMap((b) => b.themes.map((theme) => ({ theme })))]) {
    if (r.lesson) assert.ok(lessonById(r.lesson), r.lesson);
    assert.ok(puzzles.filter((p) => p.themes.includes(r.theme)).length > 40, r.theme);
  }
});
test('weak bots choose legal moves and get stronger with rating', () => {
  const lines = [{ cp: 300, move: 'a' }, { cp: 0, move: 'b' }, { cp: -300, move: 'c' }];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const best = (elo) => Array.from({ length: 2000 }, () => pickWeakMove(lines, ['a', 'b', 'c'], elo, winPct, rnd)).filter((m) => m === 'a').length;
  assert.ok(best(1300) > best(800) && best(800) > best(400));
});

const review = async (pgn, color) => {
  const c = new Chess(); c.loadPgn(pgn);
  const e = nodeEngine();
  try { return await analyseGame({ sans: c.history(), color, evaluate: (fen, multipv) => e.search(fen, { multipv, nodes: 60000 }) }); } finally { e.close(); }
};
test('review: loser of Scholar’s Mate is told about the mate', async () => {
  const r = await review('1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#', 'b');
  assert.equal(r.moments.at(-1).san, 'Nf6');
  assert.equal(r.moments.at(-1).tag, 'allowedMate');
  assert.match(r.moments.at(-1).text, /Qxf7#/);
  assert.ok(r.whiteWin.at(-1) > 99);
});
test('review: hung queen is named, and missed mate is named', async () => {
  const r = await review('1. e4 e5 2. Nf3 Nc6 3. Bc4 Qg5 4. Nxg5 h6 5. Nxf7 a6 6. Nxh8 a5', 'b');
  const q = r.moments.find((m) => m.san === 'Qg5');
  assert.equal(q.tag, 'hanging'); assert.match(q.text, /queen/);
  const m = await review('1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. d3 Nxh5', 'w');
  assert.equal(m.moments.find((x) => x.san === 'd3').tag, 'missedMate');
  for (const p of m.puzzles) for (const u of p.solution) new Chess(p.fen).move(fromUci(u));
});
test('review: a winner who plays well has few complaints', async () => {
  const r = await review('1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8#', 'w');
  assert.ok(r.accuracy > 85, `accuracy ${r.accuracy}`);
  assert.equal(r.counts.blunder, 0);
  console.log(r.strengths, r.moments.map((m) => m.text));
});
