// Builds app/data/puzzles.json from the Lichess puzzle database (CC0).
// Usage: node scripts/build-puzzles.mjs <lichess_db_puzzle.csv.zst, or the first few MB of it>
import { readFileSync, writeFileSync } from 'node:fs';
import { zstdDecompressSync } from 'node:zlib';
import { Chess } from 'chess.js';

const THEMES = ['hangingPiece', 'mateIn1', 'mateIn2', 'fork', 'pin', 'skewer', 'discoveredAttack', 'backRankMate',
  'deflection', 'sacrifice', 'kingsideAttack', 'pawnEndgame', 'rookEndgame'];
const PER_CELL = 7; // puzzles per theme per 200-point rating band
const band = (r) => Math.floor(r / 200);

const cells = new Map();
const picked = [];
let rows = 0, bad = 0;

function take(line) {
  const [id, fen, moves, rating, dev, pop, plays, themes] = line.split(',');
  const r = +rating;
  if (!themes || !(r >= 400 && r < 2400) || +dev > 95 || +pop < 88 || +plays < 800) return;
  const uci = moves.split(' ');
  if (uci.length > 8) return;
  const t = themes.split(' ').filter((x) => THEMES.includes(x));
  const cell = t.map((x) => `${x}:${band(r)}`).find((k) => (cells.get(k) ?? 0) < PER_CELL);
  if (!cell) return;
  try {
    const c = new Chess(fen);
    for (const m of uci) c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  } catch { bad++; return; }
  cells.set(cell, (cells.get(cell) ?? 0) + 1);
  picked.push({ id, fen, moves: uci, rating: r, themes: t });
}

// The file is in pzstd layout: a 12-byte skippable frame holding the size of the data frame after it.
const file = readFileSync(process.argv[2]);
let tail = '';
for (let at = 0; at + 12 <= file.length;) {
  if (file.readUInt32LE(at) !== 0x184d2a50) throw new Error(`Unexpected frame header at byte ${at}`);
  const size = file.readUInt32LE(at + 8);
  at += 12;
  if (at + size > file.length) break; // partial download: ignore the cut-off last frame
  const lines = (tail + zstdDecompressSync(file.subarray(at, at + size)).toString()).split('\n');
  tail = lines.pop();
  for (const l of lines) if (rows++) take(l); // row 0 is the header
  at += size;
}
if (!picked.length) throw new Error('No puzzles found: is the download at least 10 MB?');

picked.sort((a, b) => a.rating - b.rating);
writeFileSync(new URL('../app/data/puzzles.json', import.meta.url), '[\n' + picked.map((p) => JSON.stringify(p)).join(',\n') + '\n]\n');
const by = {};
for (const p of picked) by[band(p.rating) * 200] = (by[band(p.rating) * 200] ?? 0) + 1;
console.log({ rows, picked: picked.length, illegal: bad, by });
