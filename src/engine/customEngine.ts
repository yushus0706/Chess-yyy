export type Piece = 'P' | 'N' | 'B' | 'R' | 'Q' | 'K' | 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type Color = 'w' | 'b';

export interface Move {
  from: number;
  to: number;
  promotion?: Piece;
  flags: number;
}

export interface SearchResult {
  move: string;
  evaluation: number;
  depth: number;
  nodes: number;
}

interface Position {
  board: (Piece | null)[];
  side: Color;
  castling: number;
  ep: number;
  halfmove: number;
  fullmove: number;
}

const FILES = 'abcdefgh';
const KNIGHT_STEPS = [-17, -15, -10, -6, 6, 10, 15, 17];
const KING_STEPS = [-9, -8, -7, -1, 1, 7, 8, 9];
const BISHOP_DIRS = [-9, -7, 7, 9];
const ROOK_DIRS = [-8, -1, 1, 8];
const QUEEN_DIRS = [...BISHOP_DIRS, ...ROOK_DIRS];

function file(square: number): number { return square & 7; }
function rank(square: number): number { return square >> 3; }
function squareName(square: number): string { return `${FILES[file(square)]}${rank(square) + 1}`; }
function parseSquare(name: string): number { return (Number(name[1]) - 1) * 8 + FILES.indexOf(name[0]); }

function inBounds(from: number, to: number): boolean {
  if (to < 0 || to >= 64) return false;
  return Math.abs(file(from) - file(to)) <= 2;
}

const PST: Record<string, number[]> = {
  p: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
  n: [-50,-40,-30,-30,-30,-30,-40,-50,-40,-20,0,5,5,0,-20,-40,-30,5,10,15,15,10,5,-30,-30,0,15,20,20,15,0,-30,-30,5,15,20,20,15,5,-30,-30,0,10,15,15,10,0,-30,-40,-20,0,5,5,-20,-40,-50,-40,-30,-30,-30,-30,-40,-50],
  b: [-20,-10,-10,-10,-10,-10,-10,-20,-10,5,0,0,0,0,5,-10,-10,10,10,10,10,10,10,-10,-10,0,10,10,10,10,0,-10,-10,5,5,10,10,5,5,-10,-10,0,5,10,10,5,0,-10,-20,0,0,0,0,0,0,-20,-20,-10,-10,-10,-10,-10,-20],
  r: [0,0,0,5,5,0,0,0,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,0,0,0,0,0,0,0,20,10,10,10,10,10,10,20],
  q: [-20,-10,-10,-5,-5,-10,-10,-20,-10,0,0,0,0,0,0,-10,-10,0,5,5,5,5,0,-10,-10,0,5,5,5,5,0,-10,-10,0,5,5,5,5,0,-10,-10,0,5,5,5,5,0,-10,-20,-10,-5,-5,-10,-10,-20],
  k: [20,30,10,0,0,10,30,20,20,20,0,0,0,0,20,20,-10,-20,-20,-20,-20,-20,-20,-10,-20,-30,-30,-40,-40,-30,-30,-20,-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-30,-30,-40,-40,-50,-50,-40,-40,-30,-30,-20,-20,-20,-20,-20,-20,-30],
};

export class CustomChessEngine {
  private tt = new Map<string, { depth: number; value: number; flag: number; move?: Move }>();
  private killerMoves: Move[][] = Array.from({ length: 64 }, () => []);
  private history = new Int32Array(2 * 64 * 64);
  private stopped = false;
  private deadline = Infinity;
  private nodes = 0;

  parseFen(fen: string): Position {
    const parts = fen.split(/\s+/);
    const board: (Piece | null)[] = Array(64).fill(null);
    parts[0].split('/').forEach((row, rankIndex) => {
      let fileIndex = 0;
      const rank = 7 - rankIndex;
      for (const char of row) {
        if (/\d/.test(char)) fileIndex += Number(char);
        else {
          board[rank * 8 + fileIndex] = char as Piece;
          fileIndex++;
        }
      }
    });
    let castling = 0;
    if (parts[2]?.includes('K')) castling |= 1;
    if (parts[2]?.includes('Q')) castling |= 2;
    if (parts[2]?.includes('k')) castling |= 4;
    if (parts[2]?.includes('q')) castling |= 8;
    return {
      board,
      side: (parts[1]?.[0] === 'b' ? 'b' : 'w'),
      castling,
      ep: parts[3] && parts[3] !== '-' ? parseSquare(parts[3]) : -1,
      halfmove: Number(parts[4] || 0),
      fullmove: Number(parts[5] || 1),
    };
  }

  private pieceColor(piece: Piece): Color { return piece >= 'A' && piece <= 'Z' ? 'w' : 'b'; }
  private pieceType(piece: Piece): string { return piece.toLowerCase(); }

  private occupancy(pos: Position, color: Color): bigint {
    let bits = 0n;
    pos.board.forEach((piece, square) => {
      if (piece && this.pieceColor(piece) === color) bits |= 1n << BigInt(square);
    });
    return bits;
  }

  private isAttacked(pos: Position, square: number, by: Color): boolean {
    const pawn = by === 'w' ? 'P' : 'p';
    const pawnSourceRank = by === 'w' ? rank(square) - 1 : rank(square) + 1;
    for (const df of [-1, 1]) {
      const from = pawnSourceRank * 8 + file(square) - df;
      if (pawnSourceRank >= 0 && pawnSourceRank < 8 && from >= 0 && from < 64 && pos.board[from] === pawn) return true;
    }

    for (const step of KNIGHT_STEPS) {
      const from = square + step;
      if (inBounds(square, from) && pos.board[from] === (by === 'w' ? 'N' : 'n')) {
        if (Math.abs(file(square) - file(from)) === 1 || Math.abs(file(square) - file(from)) === 2) return true;
      }
    }

    for (const step of KING_STEPS) {
      const to = square + step;
      if (to >= 0 && to < 64 && inBounds(square, to) && pos.board[to] === (by === 'w' ? 'K' : 'k')) return true;
    }

    for (const dir of QUEEN_DIRS) {
      let to = square + dir;
      while (to >= 0 && to < 64 && inBounds(to - dir, to)) {
        const deltaFile = Math.abs(file(to) - file(to - dir));
        if (deltaFile > 2 && Math.abs(dir) !== 8) break;
        const piece = pos.board[to];
        if (piece) {
          const type = this.pieceType(piece);
          if (this.pieceColor(piece) === by && (BISHOP_DIRS.includes(dir) ? type === 'b' || type === 'q' : type === 'r' || type === 'q')) return true;
          break;
        }
        to += dir;
      }
    }
    return false;
  }

  private pseudoMoves(pos: Position): Move[] {
    const moves: Move[] = [];
    const own = pos.side;
    const enemy = own === 'w' ? 'b' : 'w';

    for (let from = 0; from < 64; from++) {
      const piece = pos.board[from];
      if (!piece || this.pieceColor(piece) !== own) continue;
      const type = this.pieceType(piece);

      if (type === 'p') {
        const dir = own === 'w' ? 8 : -8;
        const startRank = own === 'w' ? 1 : 6;
        const promotionRank = own === 'w' ? 7 : 0;
        const one = from + dir;
        if (one >= 0 && one < 64 && !pos.board[one]) {
          if (rank(one) === promotionRank) {
            for (const promotion of (own === 'w' ? ['Q','R','B','N'] : ['q','r','b','n']) as Piece[]) moves.push({ from, to: one, promotion, flags: 8 });
          } else {
            moves.push({ from, to: one, flags: 0 });
            const two = from + 2 * dir;
            if (rank(from) === startRank && !pos.board[two]) moves.push({ from, to: two, flags: 1 });
          }
        }
        for (const df of [-1, 1]) {
          const to = from + dir + df;
          if (to < 0 || to >= 64 || !inBounds(from, to)) continue;
          const target = pos.board[to];
          if (target && this.pieceColor(target) === enemy) {
            if (rank(to) === promotionRank) {
              for (const promotion of (own === 'w' ? ['Q','R','B','N'] : ['q','r','b','n']) as Piece[]) moves.push({ from, to, promotion, flags: 4 | 8 });
            } else moves.push({ from, to, flags: 4 });
          } else if (to === pos.ep) moves.push({ from, to, flags: 2 });
        }
      } else if (type === 'n') {
        for (const step of KNIGHT_STEPS) {
          const to = from + step;
          if (to >= 0 && to < 64 && inBounds(from, to)) {
            const df = Math.abs(file(from) - file(to));
            const dr = Math.abs(rank(from) - rank(to));
            if (df * dr === 2) {
              const target = pos.board[to];
              if (!target) moves.push({ from, to, flags: 0 });
              else if (this.pieceColor(target) === enemy) moves.push({ from, to, flags: 4 });
            }
          }
        }
      } else if (type === 'k') {
        for (const step of KING_STEPS) {
          const to = from + step;
          if (to >= 0 && to < 64 && inBounds(from, to) && Math.abs(file(from) - file(to)) <= 1) {
            const target = pos.board[to];
            if (!target) moves.push({ from, to, flags: 0 });
            else if (this.pieceColor(target) === enemy) moves.push({ from, to, flags: 4 });
          }
        }
        if (own === 'w' && from === 4) {
          if ((pos.castling & 1) && !pos.board[5] && !pos.board[6] && pos.board[7] === 'R' && !this.isAttacked(pos, 4, 'b') && !this.isAttacked(pos, 5, 'b') && !this.isAttacked(pos, 6, 'b')) moves.push({ from, to: 6, flags: 16 });
          if ((pos.castling & 2) && !pos.board[1] && !pos.board[2] && !pos.board[3] && pos.board[0] === 'R' && !this.isAttacked(pos, 4, 'b') && !this.isAttacked(pos, 3, 'b') && !this.isAttacked(pos, 2, 'b')) moves.push({ from, to: 2, flags: 16 });
        }
        if (own === 'b' && from === 60) {
          if ((pos.castling & 4) && !pos.board[61] && !pos.board[62] && pos.board[63] === 'r' && !this.isAttacked(pos, 60, 'w') && !this.isAttacked(pos, 61, 'w') && !this.isAttacked(pos, 62, 'w')) moves.push({ from, to: 62, flags: 16 });
          if ((pos.castling & 8) && !pos.board[57] && !pos.board[58] && !pos.board[59] && pos.board[56] === 'r' && !this.isAttacked(pos, 60, 'w') && !this.isAttacked(pos, 59, 'w') && !this.isAttacked(pos, 58, 'w')) moves.push({ from, to: 58, flags: 16 });
        }
      } else {
        const dirs = type === 'b' ? BISHOP_DIRS : type === 'r' ? ROOK_DIRS : QUEEN_DIRS;
        for (const dir of dirs) {
          let to = from + dir;
          while (to >= 0 && to < 64 && inBounds(to - dir, to)) {
            const deltaFile = Math.abs(file(to) - file(to - dir));
            if (deltaFile > 2 && Math.abs(dir) !== 8) break;
            const target = pos.board[to];
            if (!target) moves.push({ from, to, flags: 0 });
            else {
              if (this.pieceColor(target) === enemy) moves.push({ from, to, flags: 4 });
              break;
            }
            to += dir;
          }
        }
      }
    }
    return moves;
  }

  private makeMove(pos: Position, move: Move): Position {
    const board = pos.board.slice();
    const piece = board[move.from];
    board[move.from] = null;
    let castling = pos.castling;

    if (move.flags & 2) {
      board[pos.side === 'w' ? move.to - 8 : move.to + 8] = null;
    }
    if (move.flags & 16) {
      if (move.to === 6) { board[5] = board[7]; board[7] = null; }
      if (move.to === 2) { board[3] = board[0]; board[0] = null; }
      if (move.to === 62) { board[61] = board[63]; board[63] = null; }
      if (move.to === 58) { board[59] = board[56]; board[56] = null; }
    }

    board[move.to] = move.promotion || piece;
    if (piece === 'K') castling &= ~3;
    if (piece === 'k') castling &= ~12;
    if (move.from === 0) castling &= ~2;
    if (move.from === 7) castling &= ~1;
    if (move.from === 56) castling &= ~8;
    if (move.from === 63) castling &= ~4;
    if (move.to === 0) castling &= ~2;
    if (move.to === 7) castling &= ~1;
    if (move.to === 56) castling &= ~8;
    if (move.to === 63) castling &= ~4;

    let ep = -1;
    if (move.flags & 1) ep = pos.side === 'w' ? move.from + 8 : move.from - 8;
    return {
      board,
      side: pos.side === 'w' ? 'b' : 'w',
      castling,
      ep,
      halfmove: piece?.toLowerCase() === 'p' || (move.flags & 4) ? 0 : pos.halfmove + 1,
      fullmove: pos.fullmove + (pos.side === 'b' ? 1 : 0),
    };
  }

  private legalMoves(pos: Position): Move[] {
    return this.pseudoMoves(pos).filter(move => {
      const next = this.makeMove(pos, move);
      for (let square = 0; square < 64; square++) {
        const piece = next.board[square];
        if (piece === (pos.side === 'w' ? 'K' : 'k')) {
          return !this.isAttacked(next, square, pos.side === 'w' ? 'b' : 'w');
        }
      }
      return false;
    });
  }

  private makeNullMove(pos: Position): Position {
    return {
      ...pos,
      side: pos.side === 'w' ? 'b' : 'w',
      ep: -1,
      halfmove: pos.halfmove + 1,
      fullmove: pos.fullmove + (pos.side === 'b' ? 1 : 0),
    };
  }

  private moveScore(pos: Position, move: Move, ttMove?: Move, ply = 0): number {
    if (ttMove && ttMove.from === move.from && ttMove.to === move.to) return 100000;
    const target = pos.board[move.to];
    if (target) {
      const values: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };
      return 10000 + values[this.pieceType(target)] * 10 - values[this.pieceType(pos.board[move.from]!)] + (move.promotion ? 800 : 0);
    }
    for (const killer of this.killerMoves[Math.min(ply, 63)]) {
      if (killer.from === move.from && killer.to === move.to) return 9000;
    }
    return this.history[(pos.side === 'w' ? 0 : 4096) + move.from * 64 + move.to] || 0;
  }

  private key(pos: Position): string {
    return pos.board.map(p => p || '.').join('') + pos.side + pos.castling + pos.ep;
  }

  private evaluate(pos: Position): number {
    let value = 0;
    const white = this.occupancy(pos, 'w');
    const black = this.occupancy(pos, 'b');
    if (white === 0n) return -300000;
    if (black === 0n) return 300000;

    const values: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };
    for (let square = 0; square < 64; square++) {
      const piece = pos.board[square];
      if (!piece) continue;
      const type = this.pieceType(piece);
      const pst = PST[type] || [];
      const pstSquare = this.pieceColor(piece) === 'w' ? square : 63 - square;
      const pieceValue = values[type] + (pst[pstSquare] || 0);
      value += this.pieceColor(piece) === 'w' ? pieceValue : -pieceValue;
    }

    for (let square = 0; square < 64; square++) {
      const piece = pos.board[square];
      if (!piece) continue;
      if (this.pieceType(piece) === 'p') {
        const adjacent = [-1, 1].some(df => {
          const adj = square + df + (this.pieceColor(piece) === 'w' ? 8 : -8);
          return adj >= 0 && adj < 64 && pos.board[adj]?.toLowerCase() === 'p' && this.pieceColor(pos.board[adj]!) === this.pieceColor(piece);
        });
        if (!adjacent) value += this.pieceColor(piece) === 'w' ? -12 : 12;
      }
    }

    const whiteMobility = this.countMobilityFor(pos, 'w');
    const blackMobility = this.countMobilityFor(pos, 'b');
    value += (whiteMobility - blackMobility) * 3;
    return pos.side === 'w' ? value : -value;
  }

  private countMobilityFor(pos: Position, color: Color): number {
    const copy = { ...pos, side: color };
    return this.pseudoMoves(copy).filter(move => {
      const next = this.makeMove(copy, move);
      for (let square = 0; square < 64; square++) {
        if (next.board[square] === (color === 'w' ? 'K' : 'k')) return !this.isAttacked(next, square, color === 'w' ? 'b' : 'w');
      }
      return false;
    }).length;
  }

  private quiescence(pos: Position, alpha: number, beta: number): number {
    if ((this.nodes & 1023) === 0 && performance.now() >= this.deadline) throw new Error('TIMEOUT');
    this.nodes++;
    const standPat = this.evaluate(pos);
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;

    const captures = this.legalMoves(pos).filter(move => (move.flags & 4) || move.promotion);
    captures.sort((a, b) => this.moveScore(pos, b) - this.moveScore(pos, a));
    for (const move of captures) {
      const next = this.makeMove(pos, move);
      const score = -this.quiescence(next, -beta, -alpha);
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  private negamax(pos: Position, depth: number, alpha: number, beta: number, ply: number): number {
    if ((this.nodes & 1023) === 0 && performance.now() >= this.deadline) throw new Error('TIMEOUT');
    this.nodes++;
    if (depth <= 0) return this.quiescence(pos, alpha, beta);

    const alphaOrig = alpha;
    const key = this.key(pos);
    const tt = this.tt.get(key);
    if (tt && tt.depth >= depth) {
      if (tt.flag === 0) return tt.value;
      if (tt.flag === 1) alpha = Math.max(alpha, tt.value);
      if (tt.flag === 2) beta = Math.min(beta, tt.value);
      if (alpha >= beta) return tt.value;
    }

    const moves = this.legalMoves(pos);
    if (moves.length === 0) {
      const kingSquare = pos.board.findIndex(piece => piece === (pos.side === 'w' ? 'K' : 'k'));
      return kingSquare >= 0 && this.isAttacked(pos, kingSquare, pos.side === 'w' ? 'b' : 'w') ? -300000 + ply : 0;
    }
    if (pos.halfmove >= 100) return 0;

    const ttMove = tt?.move;
    moves.sort((a, b) => this.moveScore(pos, b, ttMove, ply) - this.moveScore(pos, a, ttMove, ply));

    const kingSquare = pos.board.findIndex(piece => piece === (pos.side === 'w' ? 'K' : 'k'));
    const inCheck = kingSquare >= 0 && this.isAttacked(pos, kingSquare, pos.side === 'w' ? 'b' : 'w');
    if (depth >= 3 && ply > 0 && !inCheck) {
      const bigPieces = pos.board.filter(piece => piece && !['p','P'].includes(piece)).length;
      if (bigPieces > 0) {
        const next = this.makeNullMove(pos);
        const score = -this.negamax(next, depth - 3, -beta, -beta + 1, ply + 1);
        if (score >= beta) return beta;
      }
    }

    let best = -Infinity;
    let bestMove: Move | undefined;
    for (let index = 0; index < moves.length; index++) {
      const move = moves[index];
      const next = this.makeMove(pos, move);
      let score: number;
      if (index === 0) {
        score = -this.negamax(next, depth - 1, -beta, -alpha, ply + 1);
      } else {
        const reduction = depth >= 3 && index >= 4 && !(move.flags & 4) && !move.promotion ? 1 : 0;
        score = -this.negamax(next, depth - 1 - reduction, -alpha - 1, -alpha, ply + 1);
        if (score > alpha) score = -this.negamax(next, depth - 1, -beta, -alpha, ply + 1);
      }
      if (score > best) { best = score; bestMove = move; }
      if (score > alpha) alpha = score;
      if (alpha >= beta) {
        if (!(move.flags & 4)) {
          this.killerMoves[Math.min(ply, 63)].push(move);
          if (this.killerMoves[Math.min(ply, 63)].length > 2) this.killerMoves[Math.min(ply, 63)].shift();
          this.history[(pos.side === 'w' ? 0 : 4096) + move.from * 64 + move.to] += depth * depth;
        }
        break;
      }
    }

    const flag = best <= alphaOrig ? 2 : best >= beta ? 1 : 0;
    this.tt.set(key, { depth, value: best, flag, move: bestMove });
    return best;
  }

  stop(): void { this.stopped = true; }

  perft(fen: string, depth: number): number {
    if (!Number.isInteger(depth) || depth < 0) throw new Error('Perft depth must be a non-negative integer');
    return this.perftPosition(this.parseFen(fen), depth);
  }

  private perftPosition(pos: Position, depth: number): number {
    if (depth === 0) return 1;
    return this.legalMoves(pos).reduce(
      (nodes, move) => nodes + this.perftPosition(this.makeMove(pos, move), depth - 1),
      0,
    );
  }

  search(fen: string, requestedDepth = 8, timeLimit = 1000): SearchResult {
    const pos = this.parseFen(fen);
    let bestMove = this.legalMoves(pos)[0];
    let bestEval = 0;
    let completedDepth = 0;
    this.nodes = 0;
    this.stopped = false;
    this.deadline = performance.now() + Math.max(50, timeLimit);

    for (let depth = 1; depth <= requestedDepth; depth++) {
      try {
        const rootMoves = this.legalMoves(pos);
        rootMoves.sort((a, b) => this.moveScore(pos, b) - this.moveScore(pos, a));
        let iterationMove = rootMoves[0];
        let iterationBest = -Infinity;
        for (const move of rootMoves) {
          const next = this.makeMove(pos, move);
          const score = -this.negamax(next, depth - 1, -Infinity, Infinity, 1);
          if (Number.isFinite(score) && score > iterationBest) { iterationBest = score; iterationMove = move; }
        }
        if (!Number.isFinite(iterationBest)) break;
        bestMove = iterationMove;
        bestEval = iterationBest;
        completedDepth = depth;
        if (this.stopped) break;
      } catch (error) {
        if (error instanceof Error && error.message === 'TIMEOUT') break;
        throw error;
      }
    }

    if (!bestMove) return { move: '0000', evaluation: 0, depth: completedDepth, nodes: this.nodes };
    let uci = squareName(bestMove.from) + squareName(bestMove.to);
    if (bestMove.promotion) uci += bestMove.promotion.toLowerCase();
    return { move: uci, evaluation: Math.round(bestEval), depth: completedDepth, nodes: this.nodes };
  }
}
