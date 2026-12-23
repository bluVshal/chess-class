import test from 'node:test';
import assert from 'node:assert/strict';
import { availableParallelism } from 'node:os';
import { Chess } from 'chess.js';
import { LESSONS } from '../app/data/lessons.js';
import { compile } from '../app/lib/episode.js';
import { winPct, fromUci } from '../app/lib/analysis.js';
import { nodeEngine } from './engine-node.mjs';

test('every lesson compiles, and every answer matches the move the lesson plays', () => {
  for (const l of LESSONS) {
    const ep = compile(l);
    assert.ok(ep.duration > 30, l.id);
    assert.ok(l.steps[l.cover], `${l.id} cover`);
    for (const [i, s] of l.steps.entries()) {
      if (s.ask) assert.ok(s.ask.answer.includes(s.moves[0]), `${l.id} step ${i}`);
      const squares = [...(s.arrows ?? []).flat(), ...(s.mark ?? [])];
      for (const q of squares) assert.match(q, /^[a-h][1-8]$/);
      for (const [from] of s.arrows ?? []) {
        const boards = ep.frames.filter((f) => f.step === i).map((f) => new Chess(f.fen));
        if (!boards.some((b) => b.get(from))) console.log(`note: ${l.id} step ${i}: arrow from empty ${from}`);
      }
    }
  }
});

test('Stockfish agrees with every "your turn" answer', async () => {
  const engines = Array.from({ length: Math.max(2, Math.min(8, Math.floor(availableParallelism() / 2))) }, nodeEngine);
  const asks = LESSONS.flatMap((l) => compile(l).steps.filter((s) => s.ask).map((s) => ({ id: l.id, i: s.i, ...s.ask })));
  const problems = [];
  const check = async (a, engine) => {
    const { lines } = await engine.search(a.fen, { depth: 16, multipv: 4 });
    const rows = lines.map((l) => ({ san: new Chess(a.fen).move(fromUci(l.move)).san, w: winPct(l), cp: l.cp, mate: l.mate }));
    const mine = rows.find((r) => a.answer.includes(r.san));
    if (!mine || rows[0].w - mine.w > 5) problems.push(`${a.id} step ${a.i}: ${a.answer} vs ${JSON.stringify(rows)}`);
  };
  // Each engine takes the next question as soon as it is free.
  await Promise.all(engines.map(async (e) => { while (asks.length) await check(asks.shift(), e); }));
  engines.forEach((e) => e.close());
  assert.deepEqual(problems, []);
});
