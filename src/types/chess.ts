export interface Position {
  x: number;
  y: number;
}

// Position Editor types
export interface EditorState {
  pieces: Record<string, string>; // square -> piece (e.g., "e4" -> "wK")
  activeColor: 'w' | 'b';
  castlingRights: string; // KQkq format
  enPassantTarget: string; // e.g., "e3" or "-"
  halfmoveClock: number;
  fullmoveNumber: number;
}

export const DEFAULT_EDITOR_STATE: EditorState = {
  pieces: {},
  activeColor: 'w',
  castlingRights: 'KQkq',
  enPassantTarget: '-',
  halfmoveClock: 0,
  fullmoveNumber: 1,
};

export interface Move {
  from: string;
  to: string;
  promotion?: 'q' | 'r' | 'b' | 'n';
  san: string;
}

export interface GameState {
  initialFen: string;
  fen: string;
  turn: 'w' | 'b';
  moves: Move[];
  gameOver: boolean;
  result: string | null;
  check: boolean;
  checkmate: boolean;
  stalemate: boolean;
  draw: boolean;
  inCheckmate: boolean;
  inStalemate: boolean;
  inDraw: boolean;
  insufficientMaterial: boolean;
  threefoldRepetition: boolean;
  fiftyMoveRule: boolean;
}

export interface Player {
  id: string;
  name: string;
  color: 'w' | 'b';
  rating: number;
  isBot: boolean;
  botLevel?: number;
}

export interface TournamentState {
  players: Player[];
  currentGame: number;
  maxGames: number;
  targetScore: number;
  scores: Record<string, number>;
  games: GameResult[];
  finished: boolean;
  winner: string | null;
}

export interface GameResult {
  gameNumber: number;
  white: string;
  black: string;
  result: '1-0' | '0-1' | '1/2-1/2';
  moves: Move[];
  fen: string;
  duration: number;
}

export interface BotConfig {
  name: string;
  elo: number;
  level: number; // 1-20 custom engine strength
  style: 'aggressive' | 'positional' | 'balanced' | 'random';
}

export interface ReviewMove {
  moveNumber: number;
  whiteMove: Move | null;
  blackMove: Move | null;
  evaluation: number | null;
  centipawnLoss: number | null;
  bestMove: Move | null;
  classification: 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder' | 'brilliant';
  comment: string;
}

export interface GameReview {
  moves: ReviewMove[];
  accuracy: {
    white: number;
    black: number;
  };
  blunders: number;
  mistakes: number;
  inaccuracies: number;
  brilliantMoves: number;
}

export interface Premove {
  from: string;
  to: string;
  promotion?: 'q' | 'r' | 'b' | 'n';
}

export type EngineType = 'custom' | 'stockfish';

export type TimeControlType = 'bullet' | 'blitz' | 'rapid' | 'classical' | 'custom';

export interface TimeControlConfig {
  type: TimeControlType;
  initialTime: number; // in seconds
  increment: number; // in seconds
  name: string;
}

export interface ClockState {
  whiteTime: number; // in milliseconds
  blackTime: number; // in milliseconds
  activeColor: 'w' | 'b' | null;
  isRunning: boolean;
  lastUpdate: number; // timestamp
}

export const TIME_CONTROL_PRESETS: TimeControlConfig[] = [
  { type: 'bullet', initialTime: 60, increment: 0, name: 'Bullet (1 min)' },
  { type: 'bullet', initialTime: 120, increment: 1, name: 'Bullet (2 min + 1s)' },
  { type: 'blitz', initialTime: 180, increment: 0, name: 'Blitz (3 min)' },
  { type: 'blitz', initialTime: 300, increment: 3, name: 'Blitz (5 min + 3s)' },
  { type: 'blitz', initialTime: 180, increment: 2, name: 'Blitz (3 min + 2s)' },
  { type: 'rapid', initialTime: 600, increment: 5, name: 'Rapid (10 min + 5s)' },
  { type: 'rapid', initialTime: 900, increment: 10, name: 'Rapid (15 min + 10s)' },
  { type: 'classical', initialTime: 1800, increment: 30, name: 'Classical (30 min + 30s)' },
  { type: 'classical', initialTime: 3600, increment: 0, name: 'Classical (60 min)' },
];

export interface EngineConfig {
  type: EngineType;
  path?: string;
  depth?: number;
  nodes?: number;
  time?: number;
  skillLevel?: number;
  uciOptions?: Record<string, string | number>;
}

export interface SquareHighlight {
  square: string;
  type: 'last-move' | 'check' | 'legal' | 'premove' | 'selected';
}