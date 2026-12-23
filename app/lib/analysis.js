// Turns a finished game into a coach's report. Pure logic: the engine is passed in as `evaluate`.
import { Chess } from 'chess.js';

const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export const PIECE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const other = (c) => (c === 'w' ? 'b' : 'w');
export const fromUci = (m) => ({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });

/** Winning chances 0-100 for the side the score belongs to (Lichess's published curve). */
export function winPct(s) {
  if (s.mate != null) return s.mate > 0 ? 100 : 0;
  const cp = Math.max(-1000, Math.min(1000, s.cp ?? 0));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}
export const moveAccuracy = (drop) => Math.min(100, Math.max(0, 103.1668 * Math.exp(-0.04354 * drop) - 3.1669));
export const classify = (drop) => (drop >= 15 ? 'blunder' : drop >= 10 ? 'mistake' : drop >= 5 ? 'inaccuracy' : 'good');

function material(chess, color) {
  let m = 0;
  for (const p of chess.board().flat()) if (p) m += p.color === color ? VALUE[p.type] : -VALUE[p.type];
  return m;
}

/** Net material for `color` along an engine line, stopping once captures die down. */
export function lineGain(fen, pv, color) {
  const c = new Chess(fen);
  const start = material(c, color);
  for (let i = 0; i < pv.length; i++) {
    let mv;
    try { mv = c.move(fromUci(pv[i])); } catch { break; }
    const next = pv[i + 1];
    if (i >= 2 && !mv.captured && !(next && c.get(next.slice(2, 4)))) break;
    if (i >= 9) break;
  }
  return material(c, color) - start;
}

/** Enemy pieces worth winning that the piece on `sq` attacks. */
function targets(chess, sq) {
  const me = chess.get(sq);
  const foe = other(me.color);
  return chess.board().flat().filter((p) => p && p.color === foe && p.type !== 'p'
    && chess.attackers(p.square, me.color).includes(sq)
    && (p.type === 'k' || VALUE[p.type] > VALUE[me.type] || !chess.isAttacked(p.square, foe)));
}

function phaseOf(fen, ply) {
  const pieces = (fen.split(' ')[0].match(/[nbrq]/gi) ?? []).length;
  return pieces <= 6 ? 'endgame' : ply < 20 ? 'opening' : 'middlegame';
}

function playLine(fen, pv, max = 5) {
  const c = new Chess(fen);
  const out = [];
  for (const m of pv.slice(0, max)) { try { out.push(c.move(fromUci(m)).san); } catch { break; } }
  return out;
}

/** Names what went wrong with one move, in words a learner can act on. */
function explain({ fen, move, before, after, color }) {
  const best = before.lines[0];
  const reply = after.lines[0];
  const bestChess = new Chess(fen);
  const bestMove = bestChess.move(fromUci(best.move));
  const played = new Chess(fen);
  played.move(move.san);
  const lost = reply?.pv ? -lineGain(played.fen(), reply.pv, color) : 0;
  const gained = lineGain(fen, best.pv, color);

  if (best.mate > 0) {
    const n = best.mate;
    return { tag: 'missedMate', text: n === 1
      ? `You had checkmate in one here: ${bestMove.san}. Look at every check before you settle on a move.`
      : `There was a forced checkmate in ${n}, starting with ${bestMove.san}. When the king is exposed, start with the checks.` };
  }
  if (reply?.mate > 0 && reply.move) {
    const san = new Chess(played.fen()).move(fromUci(reply.move)).san;
    return { tag: 'allowedMate', text: `This let your opponent force checkmate${reply.mate === 1 ? ` at once with ${san}` : `, starting with ${san}`}. ${bestMove.san} kept your king safe.` };
  }
  if (reply?.move && lost >= 2) {
    const c = new Chess(played.fen());
    const r = c.move(fromUci(reply.move));
    if (r.captured && r.captured !== 'p') {
      const own = r.to === move.to;
      const guarded = new Chess(played.fen()).attackers(r.to, color).length > 0;
      return { tag: 'hanging', text: `${own ? `Your ${PIECE[r.captured]} landed on ${r.to}, where ${r.san} takes it` : `This left your ${PIECE[r.captured]} on ${r.to} open to ${r.san}`}${guarded ? ', and you lose out in the exchange' : ' for free'}. ${bestMove.san} was better.` };
    }
    if (targets(c, r.to).length >= 2) {
      return { tag: 'allowedFork', text: `This allowed ${r.san}, which attacks ${list(targets(c, r.to).map((p) => `your ${PIECE[p.type]}`))} at once. ${bestMove.san} avoided it.` };
    }
    return { tag: 'lostMaterial', text: `After ${r.san} you cannot hold everything, and you lose material. ${bestMove.san} kept things together.` };
  }
  if (gained >= 2) {
    const t = targets(bestChess, bestMove.to);
    if (bestMove.captured) return { tag: 'missedCapture', text: `You could have won material with ${bestMove.san}, taking the ${PIECE[bestMove.captured]} on ${bestMove.to}. Check every capture first.` };
    if (t.length >= 2) return { tag: 'missedFork', text: `${bestMove.san} was a fork, hitting ${list(t.map((p) => `the ${PIECE[p.type]}`))} together.` };
    return { tag: 'missedTactic', text: `${bestMove.san} won material by force: ${playLine(fen, best.pv).join(' ')}.` };
  }
  if (phaseOf(fen, move.ply) === 'endgame') return { tag: 'endgame', text: `In this ending ${bestMove.san} was more precise. ${bestMove.piece === 'k' ? 'Your king is a fighting piece now, so bring it forward.' : 'Small tempo losses decide endings.'}` };
  if (/^O-O/.test(bestMove.san)) return { tag: 'kingSafety', text: `Castling was best here. Your king stayed in the centre while the position opened.` };
  return { tag: 'positional', text: `${bestMove.san} was stronger. The engine expects ${playLine(fen, best.pv, 4).join(' ')}.` };
}
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

/** Which lesson and puzzle theme helps with each kind of mistake. */
export const REMEDY = {
  hanging: { title: 'Check that your pieces are safe', lesson: 'hanging', theme: 'hangingPiece', tip: 'Before you let go of a piece, look at every capture your opponent will have.' },
  lostMaterial: { title: 'Look for your opponent’s threats', lesson: 'hanging', theme: 'fork', tip: 'Ask what your opponent’s last move is aiming at before starting your own idea.' },
  allowedFork: { title: 'See forks coming', lesson: 'fork', theme: 'fork', tip: 'Knights fork pieces standing on the same colour square. Notice when yours line up.' },
  missedFork: { title: 'Spot your own forks', lesson: 'fork', theme: 'fork', tip: 'When two enemy pieces are undefended, look for one move that hits both.' },
  missedCapture: { title: 'Take what is on offer', lesson: 'piece-values', theme: 'hangingPiece', tip: 'Run through every capture on the board each move, even the silly-looking ones.' },
  missedTactic: { title: 'Calculate forcing moves first', lesson: 'legal', theme: 'discoveredAttack', tip: 'Checks, then captures, then threats. In that order, every move.' },
  missedMate: { title: 'Finish the game', lesson: 'back-rank', theme: 'mateIn2', tip: 'When you are attacking, look at every check, including the ones that give up a piece.' },
  allowedMate: { title: 'Keep your king safe', lesson: 'back-rank', theme: 'backRankMate', tip: 'Give your king an escape square before you need it.' },
  kingSafety: { title: 'Castle sooner', lesson: 'opening', theme: 'kingsideAttack', tip: 'Aim to castle in your first ten moves.' },
  opening: { title: 'Develop faster', lesson: 'opening', theme: 'hangingPiece', tip: 'One move per piece in the opening: knights and bishops out, then castle.' },
  endgame: { title: 'Sharpen your endings', lesson: 'opposition', theme: 'pawnEndgame', tip: 'Activate your king as soon as the queens are gone.' },
  positional: { title: 'Improve your worst piece', lesson: 'iqp', theme: 'deflection', tip: 'With no tactic on the board, find your least useful piece and give it a job.' },
};

function openingHabits(history, color) {
  const mine = history.filter((m) => m.color === color).slice(0, 12);
  const minors = new Set();
  const visits = {};
  let earlyQueen = false, castled = false, repeats = 0;
  mine.forEach((m, i) => {
    if ('nb'.includes(m.piece)) {
      const home = visits[m.from] ?? m.from;
      if (visits[m.from] && i < 8 && !m.captured) repeats++;
      delete visits[m.from];
      visits[m.to] = home;
      minors.add(home);
    }
    if (m.piece === 'q' && i < 6 && minors.size < 2 && !m.captured) earlyQueen = true;
    if (/^O-O/.test(m.san)) castled = true;
  });
  return { moves: mine.length, minors: minors.size, earlyQueen, castled, repeats };
}

const terminal = (chess) => (chess.isCheckmate() ? { best: null, lines: [{ mate: -0.5, pv: [] }] }
  : chess.isGameOver() ? { best: null, lines: [{ cp: 0, pv: [] }] } : null);

/**
 * sans: moves in SAN. color: the learner's colour.
 * evaluate(fen, multipv) -> { lines: [{ cp|mate, pv, move }] }
 */
export async function analyseGame({ sans, color, evaluate, onProgress = () => {} }) {
  const chess = new Chess();
  const fens = [chess.fen()];
  const history = [];
  const ends = [null];
  for (const s of sans) {
    history.push({ ...chess.move(s), ply: history.length });
    fens.push(chess.fen());
    ends.push(terminal(chess));
  }
  let done = 0;
  const evals = await Promise.all(fens.map(async (fen, i) => {
    const e = ends[i] ?? await evaluate(fen, fen.split(' ')[1] === color ? 2 : 1);
    onProgress(++done / fens.length);
    return e;
  }));
  return buildReport({ fens, history, evals, color });
}

export function buildReport({ fens, history, evals, color }) {
  const whiteWin = evals.map((e, i) => {
    const w = winPct(e.lines[0]);
    return fens[i].split(' ')[1] === 'w' ? w : 100 - w;
  });
  const uciOf = (m) => m.from + m.to + (m.promotion ?? '');
  const moves = history.map((m, i) => {
    const w0 = m.color === 'w' ? whiteWin[i] : 100 - whiteWin[i];
    const w1 = m.color === 'w' ? whiteWin[i + 1] : 100 - whiteWin[i + 1];
    const isBest = evals[i].lines[0]?.move === uciOf(m);
    const drop = isBest || /#$/.test(m.san) ? 0 : Math.max(0, w0 - w1);
    return { ply: i, san: m.san, color: m.color, from: m.from, to: m.to, drop, isBest, grade: isBest ? 'best' : classify(drop), phase: phaseOf(fens[i], i) };
  });
  const mine = moves.filter((m) => m.color === color);
  const mean = (a) => (a.length ? a.reduce((s, m) => s + moveAccuracy(m.drop), 0) / a.length : null);
  const phases = Object.fromEntries(['opening', 'middlegame', 'endgame'].map((p) => [p, mean(mine.filter((m) => m.phase === p))]));
  const count = (g) => mine.filter((m) => m.grade === g).length;

  const errors = mine.filter((m) => m.drop >= 5).map((m) => {
    const before = evals[m.ply], after = evals[m.ply + 1];
    const why = explain({ fen: fens[m.ply], move: { ...history[m.ply] }, before, after, color });
    const c = new Chess(fens[m.ply]);
    const best = c.move(fromUci(before.lines[0].move));
    const gap = before.lines[1] ? winPct(before.lines[0]) - winPct(before.lines[1]) : 100;
    return { ...m, ...why, fen: fens[m.ply], best: before.lines[0].move, bestSan: best.san, line: playLine(fens[m.ply], before.lines[0].pv), onlyMove: gap >= 10 };
  });
  const moments = [...errors].sort((a, b) => b.drop - a.drop).slice(0, 4).sort((a, b) => a.ply - b.ply);

  const habits = openingHabits(history, color);
  const weight = {};
  for (const e of errors) weight[e.tag] = (weight[e.tag] ?? 0) + e.drop;
  if (habits.earlyQueen || habits.repeats >= 2) weight.opening = (weight.opening ?? 0) + 8;
  if (habits.moves >= 12 && !habits.castled) weight.kingSafety = (weight.kingSafety ?? 0) + 8;
  const improvements = Object.entries(weight).sort((a, b) => b[1] - a[1]).filter(([, w], i) => !i || w >= 8).slice(0, 3).map(([tag]) => {
    const n = errors.filter((e) => e.tag === tag);
    const seen = n.length ? `Seen on move ${list(n.slice(0, 3).map((e) => `${Math.floor(e.ply / 2) + 1}`))}.`
      : tag === 'kingSafety' ? 'You had not castled after twelve moves.'
      : habits.earlyQueen ? 'Your queen came out before your knights and bishops.' : 'You moved the same piece more than once early on.';
    return { tag, ...REMEDY[tag], seen };
  });

  const strengths = [];
  const bestCount = count('best');
  if (mine.length >= 5 && bestCount / mine.length >= 0.35) strengths.push(`You found the engine’s first choice on ${bestCount} of your ${mine.length} moves.`);
  if (mine.length >= 8 && !count('blunder')) strengths.push('No blunders. That alone wins many games.');
  if (habits.castled) strengths.push('You castled in good time.');
  if (habits.minors >= 4) strengths.push('You developed all four knights and bishops early.');
  if (/#$/.test(history.at(-1)?.san ?? '') && history.at(-1).color === color) strengths.push(`You finished with checkmate: ${history.at(-1).san}.`);
  const top = Object.entries(phases).filter(([, v]) => v != null).sort((a, b) => b[1] - a[1])[0];
  if (top && top[1] >= 80) strengths.push(`Your ${top[0]} was your strongest phase, at ${Math.round(top[1])}% accuracy.`);

  return {
    color, whiteWin, moves, phases, moments, improvements, strengths: strengths.slice(0, 3),
    accuracy: mean(mine),
    counts: { best: bestCount, good: count('good'), inaccuracy: count('inaccuracy'), mistake: count('mistake'), blunder: count('blunder') },
    puzzles: errors.filter((e) => e.onlyMove && e.drop >= 10).sort((a, b) => b.drop - a.drop).slice(0, 5)
      .map((e) => ({ id: `own-${e.ply}`, fen: e.fen, solution: [e.best], themes: [REMEDY[e.tag].theme], note: e.text, ply: e.ply })),
  };
}

/** The coach's opening line, honest about how the game went. */
export function headline(report, result) {
  const a = report.accuracy ?? 0;
  const { blunder } = report.counts;
  if (result === 'win') return blunder ? `A win, with ${blunder === 1 ? 'one scare' : `${blunder} scares`} along the way. Let’s look at ${blunder === 1 ? 'it' : 'them'}.` : 'A clean win. Here is what made it work.';
  if (result === 'draw') return a >= 80 ? 'A solid draw. One or two moments could have tipped it.' : 'A draw, and there were chances for both of you.';
  if (a >= 80) return 'You played well and still lost. A few moves made the difference.';
  return blunder ? `This one turned on ${blunder === 1 ? 'a single move' : `${blunder} moves`}. All fixable.` : 'You were outplayed bit by bit. Let’s find where it started.';
}
