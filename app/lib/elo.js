// Elo maths (FIDE-style K factors) and what to work on at each rating.

export const FLOOR = 100;

export const expected = (mine, theirs) => 1 / (1 + 10 ** ((theirs - mine) / 400));

/** K factor: 40 while a rating is new, 20 once settled, 10 from 2400 up. */
export const kFactor = (rating, games) => (games < 30 ? 40 : rating >= 2400 ? 10 : 20);

/** score: 1 win, 0.5 draw, 0 loss. Returns the signed rating change. */
export function ratingChange(mine, theirs, score, games) {
  const d = Math.round(kFactor(mine, games) * (score - expected(mine, theirs)));
  return Math.max(FLOOR, mine + d) - mine;
}

export const START_LEVELS = [
  { rating: 400, name: 'New to chess', detail: 'I know how the pieces move, or nearly' },
  { rating: 800, name: 'Casual', detail: 'I play now and then and sometimes lose pieces for nothing' },
  { rating: 1200, name: 'Club beginner', detail: 'I know basic tactics and a few openings' },
  { rating: 1600, name: 'Club player', detail: 'I plan, calculate and know key endgames' },
];

export const BANDS = [
  { min: 0, name: 'Foundations', daily: 10, focus: 'Stop giving pieces away',
    why: 'Most games at this level are decided by a piece left where it can be taken for free. Fixing that alone moves your rating more than any opening.',
    plan: ['Before every move, ask what your opponent can capture', 'Solve 10 easy puzzles a day', 'Learn one basic checkmate'],
    themes: ['hangingPiece', 'mateIn1'] },
  { min: 700, name: 'Board vision', daily: 10, focus: 'See one-move threats, both ways',
    why: 'You know the rules well. Now games turn on forks and short checkmates that one side did not see.',
    plan: ['Look at every check and capture before you choose', 'Castle by move ten', 'Solve 10 fork and back-rank puzzles a day'],
    themes: ['fork', 'backRankMate', 'mateIn2'] },
  { min: 1000, name: 'Tactics', daily: 15, focus: 'Two- and three-move tactics',
    why: 'Free pieces are rarer now. You win material by combining threats: pins, skewers and discovered attacks.',
    plan: ['Solve 15 mixed puzzles a day, without guessing', 'Review every loss and find the turning point', 'Learn king and pawn endings'],
    themes: ['pin', 'skewer', 'discoveredAttack'] },
  { min: 1400, name: 'Technique', daily: 10, focus: 'Attack with purpose and convert endings',
    why: 'You will reach winning positions regularly. Knowing how to finish them is where the points are.',
    plan: ['Study rook endings weekly', 'Calculate three moves deep before you sacrifice', 'Play longer games and review each one'],
    themes: ['deflection', 'kingsideAttack', 'rookEndgame'] },
  { min: 1800, name: 'Strategy', daily: 6, focus: 'Plans, pawn structures and precise calculation',
    why: 'Your opponents see simple tactics too. The better plan creates the tactics.',
    plan: ['Study one pawn structure at a time', 'Solve fewer, harder puzzles and write the line down first', 'Analyse your games before you turn the engine on'],
    themes: ['sacrifice', 'pawnEndgame', 'deflection'] },
];

export const bandFor = (rating) => BANDS.findLast((b) => rating >= b.min) ?? BANDS[0];
export const nextBand = (rating) => BANDS.find((b) => b.min > rating);

/** Slightly stronger than you: about a 40% score, enough to stretch without crushing. */
export const suggestedOpponent = (rating) => Math.min(2400, Math.max(300, Math.round((rating + 50) / 50) * 50));
