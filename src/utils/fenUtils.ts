import type { GameState } from '../types/chess';
import { Chess } from 'chess.js';

/**
 * Reconstructs the FEN at a specific move index by replaying the game from the start.
 * This is used for game review/analysis to get the position before each move.
 */
export function getFenAtMove(gameState: GameState, moveIndex: number): string {
  const chess = new Chess(gameState.initialFen || STARTING_FEN);
  
  // Replay moves up to (but not including) moveIndex
  for (let i = 0; i < moveIndex && i < gameState.moves.length; i++) {
    const move = gameState.moves[i];
    chess.move({
      from: move.from,
      to: move.to,
      promotion: move.promotion,
    });
  }
  
  return chess.fen();
}

/**
 * Gets the FEN before each move in the game, returning an array of FENs.
 * The first FEN is the starting position, then after each move.
 */
export function getAllFens(gameState: GameState): string[] {
  const fens: string[] = [];
  const chess = new Chess(gameState.initialFen || STARTING_FEN);
  
  // Starting position
  fens.push(chess.fen());
  
  // Replay each move and record FEN
  for (const move of gameState.moves) {
    chess.move({
      from: move.from,
      to: move.to,
      promotion: move.promotion,
    });
    fens.push(chess.fen());
  }
  
  return fens;
}

export function parsePgn(pgn: string): GameState {
  const chess = new Chess();
  chess.loadPgn(pgn);
  const headers = chess.getHeaders();
  const initialFen = headers.FEN || STARTING_FEN;
  const history = chess.history({ verbose: true });
  const moves = history.map(move => ({
    from: move.from,
    to: move.to,
    promotion: move.promotion as GameState['moves'][number]['promotion'],
    san: move.san,
  }));
  const checkmate = chess.isCheckmate();
  const stalemate = chess.isStalemate();
  const draw = chess.isDraw();

  return {
    initialFen,
    fen: chess.fen(),
    turn: chess.turn(),
    moves,
    gameOver: chess.isGameOver(),
    result: headers.Result || (checkmate ? (chess.turn() === 'w' ? '0-1' : '1-0') : draw ? '1/2-1/2' : null),
    check: chess.isCheck(),
    checkmate,
    stalemate,
    draw,
    inCheckmate: checkmate,
    inStalemate: stalemate,
    inDraw: draw,
    insufficientMaterial: chess.isInsufficientMaterial(),
    threefoldRepetition: chess.isThreefoldRepetition(),
    fiftyMoveRule: chess.isDrawByFiftyMoves(),
  };
}

/**
 * Gets the move history in UCI format (e.g., "e2e4", "e7e5q" for promotion)
 */
export function getMovesUci(gameState: GameState): string[] {
  return gameState.moves.map(move => 
    `${move.from}${move.to}${move.promotion || ''}`
  );
}

/**
 * Validates if a FEN string is valid by attempting to load it in chess.js
 */
export function isValidFen(fen: string): boolean {
  try {
    new Chess(fen);
    return true;
  } catch {
    return false;
  }
}

/**
 * Parses a FEN string into its components
 */
export interface ParsedFen {
  piecePlacement: string;
  activeColor: 'w' | 'b';
  castlingRights: string;
  enPassantTarget: string;
  halfmoveClock: number;
  fullmoveNumber: number;
}

export function parseFen(fen: string): ParsedFen | null {
  const parts = fen.trim().split(/\s+/);
  if (parts.length !== 6) return null;
  
  return {
    piecePlacement: parts[0],
    activeColor: parts[1] as 'w' | 'b',
    castlingRights: parts[2],
    enPassantTarget: parts[3],
    halfmoveClock: parseInt(parts[4], 10),
    fullmoveNumber: parseInt(parts[5], 10),
  };
}

/**
 * Creates a FEN string from components (useful for position editor)
 */
export function buildFen(
  piecePlacement: string,
  activeColor: 'w' | 'b',
  castlingRights: string,
  enPassantTarget: string,
  halfmoveClock: number,
  fullmoveNumber: number
): string {
  return `${piecePlacement} ${activeColor} ${castlingRights} ${enPassantTarget} ${halfmoveClock} ${fullmoveNumber}`;
}

/**
 * Gets the standard starting FEN
 */
export const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';