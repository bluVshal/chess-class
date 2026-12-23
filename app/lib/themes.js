export const THEMES = {
  hangingPiece: ['Hanging pieces', 'Something is undefended. Take it.'],
  mateIn1: ['Mate in one', 'One move ends the game. Look at every check.'],
  mateIn2: ['Mate in two', 'The first move leaves no good answer.'],
  fork: ['Forks', 'One move, two targets.'],
  pin: ['Pins', 'A piece cannot move without exposing something behind it.'],
  skewer: ['Skewers', 'Chase the big piece away and take what stands behind it.'],
  discoveredAttack: ['Discovered attacks', 'Move one piece to open the line of another.'],
  backRankMate: ['Back-rank mates', 'The king is trapped behind his own pawns.'],
  deflection: ['Deflection', 'Pull a defender away from its job.'],
  sacrifice: ['Sacrifices', 'Give something up to get more back.'],
  kingsideAttack: ['Kingside attacks', 'The castled king is the target.'],
  pawnEndgame: ['Pawn endings', 'Kings and pawns only. Every tempo counts.'],
  rookEndgame: ['Rook endings', 'Active rook, active king.'],
};
export const themeName = (t) => THEMES[t]?.[0] ?? 'Mixed';
