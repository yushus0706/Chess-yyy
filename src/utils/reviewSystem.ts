import type { EngineType, GameReview, ReviewMove, Move, GameState } from '../types/chess';
import { Chess } from 'chess.js';
import { getChessEngine } from './chessEngine';
import { getFenAtMove } from './fenUtils';

// Classification thresholds (in centipawns)
const CLASSIFICATION_THRESHOLDS = {
  best: 10,
  good: 50,
  inaccuracy: 100,
  mistake: 250,
} as const;

export class GameReviewer {
  private engine: ReturnType<typeof getChessEngine>;
  private analysisDepth: number;
  private initialized: boolean = false;

  constructor(depth: number = 15, engineType: EngineType = 'custom') {
    this.engine = getChessEngine({ type: engineType, depth });
    this.analysisDepth = depth;
  }

  setEngineType(engineType: EngineType): void {
    this.engine = getChessEngine({ type: engineType, depth: this.analysisDepth });
    this.initialized = false;
  }

  private async ensureInitialized(): Promise<void> {
    if (!this.initialized) {
      await this.engine.initialize();
      this.initialized = true;
    }
  }

  // Analyze a complete game
  async analyzeGame(gameState: GameState, _playerColor: 'w' | 'b' = 'w'): Promise<GameReview> {
    await this.ensureInitialized();
    
    const reviewMoves: ReviewMove[] = [];
    let whiteAccuracy = 0;
    let blackAccuracy = 0;
    let whiteMoveCount = 0;
    let blackMoveCount = 0;
    let blunders = 0;
    let mistakes = 0;
    let inaccuracies = 0;
    let brilliantMoves = 0;

    for (let i = 0; i < gameState.moves.length; i++) {
      const move = gameState.moves[i];
      // Get position before move
      const fenBefore = getFenAtMove(gameState, i);
      const fenParts = fenBefore.split(/\s+/);
      const currentColor = fenParts[1] === 'b' ? 'b' : 'w';
      const moveNumber = Number(fenParts[5] || 1);
      // Analyze the move
      const analysis = await this.analyzeMove(fenBefore, move);
      
      const reviewMove: ReviewMove = {
        moveNumber,
        whiteMove: currentColor === 'w' ? move : null,
        blackMove: currentColor === 'b' ? move : null,
        evaluation: analysis.evaluation,
        centipawnLoss: analysis.centipawnLoss,
        bestMove: analysis.bestMove,
        classification: analysis.classification,
        comment: analysis.comment,
      };
      
      reviewMoves.push(reviewMove);
      
      // Update statistics
      if (currentColor === 'w') {
        whiteMoveCount++;
        whiteAccuracy += this.classificationToAccuracy(analysis.classification);
        if (analysis.classification === 'blunder') blunders++;
        else if (analysis.classification === 'mistake') mistakes++;
        else if (analysis.classification === 'inaccuracy') inaccuracies++;
        else if (analysis.classification === 'brilliant') brilliantMoves++;
      } else {
        blackMoveCount++;
        blackAccuracy += this.classificationToAccuracy(analysis.classification);
        if (analysis.classification === 'blunder') blunders++;
        else if (analysis.classification === 'mistake') mistakes++;
        else if (analysis.classification === 'inaccuracy') inaccuracies++;
        else if (analysis.classification === 'brilliant') brilliantMoves++;
      }
    }

    return {
      moves: reviewMoves,
      accuracy: {
        white: whiteMoveCount > 0 ? Math.round(whiteAccuracy / whiteMoveCount) : 100,
        black: blackMoveCount > 0 ? Math.round(blackAccuracy / blackMoveCount) : 100,
      },
      blunders,
      mistakes,
      inaccuracies,
      brilliantMoves,
    };
  }

  // Analyze a single move
  private async analyzeMove(
    fen: string, 
    playedMove: Move
  ): Promise<{
    evaluation: number | null;
    centipawnLoss: number | null;
    bestMove: Move | null;
    classification: ReviewMove['classification'];
    comment: string;
  }> {
    try {
      const bestResult = await this.engine.getBestMove(fen, [], { depth: this.analysisDepth });
      const position = new Chess(fen);
      const played = position.move({
        from: playedMove.from,
        to: playedMove.to,
        promotion: playedMove.promotion,
      });
      if (!played) throw new Error('Recorded move is illegal in reconstructed position');

      const playedResult = await this.engine.getBestMove(position.fen(), [], { depth: this.analysisDepth });
      const playedMoveStr = `${playedMove.from}${playedMove.to}${playedMove.promotion || ''}`;
      const bestMoveStr = bestResult.move;
      const playedEvaluationForMover = -playedResult.evaluation;
      const centipawnLoss = Math.max(0, bestResult.evaluation - playedEvaluationForMover);
      const whiteEvaluation = position.turn() === 'w' ? playedResult.evaluation : -playedResult.evaluation;
      const classification = playedMoveStr === bestMoveStr
        ? 'best'
        : this.classifyCentipawnLoss(centipawnLoss);
      const comment = this.getClassificationComment(classification, centipawnLoss);

      return {
        evaluation: whiteEvaluation,
        centipawnLoss,
        bestMove: this.parseMove(bestMoveStr),
        classification,
        comment,
      };
    } catch (error) {
      console.error('Move analysis error:', error);
      return {
        evaluation: null,
        centipawnLoss: null,
        bestMove: null,
        classification: 'good',
        comment: 'Analysis unavailable',
      };
    }
  }

  // Estimate move classification from evaluation
  private classifyCentipawnLoss(loss: number): ReviewMove['classification'] {
    if (loss <= CLASSIFICATION_THRESHOLDS.best) return 'best';
    if (loss <= CLASSIFICATION_THRESHOLDS.good) return 'good';
    if (loss <= CLASSIFICATION_THRESHOLDS.inaccuracy) return 'inaccuracy';
    if (loss <= CLASSIFICATION_THRESHOLDS.mistake) return 'mistake';
    return 'blunder';
  }

  // Get human-readable comment for classification
  private getClassificationComment(classification: ReviewMove['classification'], loss: number): string {
    const lossText = loss > 0 ? ` (${(loss / 100).toFixed(1)} pawns lost)` : '';
    
    switch (classification) {
      case 'brilliant':
        return `Brilliant move${lossText}`;
      case 'best':
        return `Best move${lossText}`;
      case 'good':
        return `Good move${lossText}`;
      case 'inaccuracy':
        return `Inaccuracy${lossText}`;
      case 'mistake':
        return `Mistake${lossText}`;
      case 'blunder':
        return `Blunder${lossText}`;
      default:
        return 'Move played';
    }
  }

  // Convert classification to accuracy percentage
  private classificationToAccuracy(classification: ReviewMove['classification']): number {
    switch (classification) {
      case 'brilliant': return 100;
      case 'best': return 100;
      case 'good': return 90;
      case 'inaccuracy': return 70;
      case 'mistake': return 40;
      case 'blunder': return 10;
      default: return 80;
    }
  }

  // Parse move string to Move object
  private parseMove(moveStr: string): Move {
    return {
      from: moveStr.slice(0, 2),
      to: moveStr.slice(2, 4),
      promotion: moveStr[4] as Move['promotion'] || undefined,
      san: '',
    };
  }

  // Quick analysis for real-time feedback
  async quickAnalyze(fen: string, moves: string[], move: Move, color: 'w' | 'b'): Promise<ReviewMove> {
    const analysis = await this.analyzeMove(fen, move);
    return {
      moveNumber: Math.floor(moves.length / 2) + 1,
      whiteMove: color === 'w' ? move : null,
      blackMove: color === 'b' ? move : null,
      evaluation: analysis.evaluation,
      centipawnLoss: analysis.centipawnLoss,
      bestMove: analysis.bestMove,
      classification: analysis.classification,
      comment: analysis.comment,
    };
  }
}

// Export singleton
export const gameReviewer = new GameReviewer(15);

// Helper functions for UI
export function getClassificationColor(classification: ReviewMove['classification']): string {
  switch (classification) {
    case 'brilliant': return '#00ff00';
    case 'best': return '#4CAF50';
    case 'good': return '#8BC34A';
    case 'inaccuracy': return '#FF9800';
    case 'mistake': return '#FF5722';
    case 'blunder': return '#F44336';
    default: return '#9E9E9E';
  }
}

export function getClassificationIcon(classification: ReviewMove['classification']): string {
  switch (classification) {
    case 'brilliant': return '✨';
    case 'best': return '✅';
    case 'good': return '👍';
    case 'inaccuracy': return '🤔';
    case 'mistake': return '❌';
    case 'blunder': return '💥';
    default: return '•';
  }
}

export function formatEvaluation(evalCp: number | null, color: 'w' | 'b' = 'w'): string {
  if (evalCp === null) return '—';
  
  const perspectiveEval = color === 'w' ? evalCp : -evalCp;
  const absEval = Math.abs(perspectiveEval);
  
  if (absEval >= 10000) {
    // Mate score
    const mateIn = 10000 - absEval;
    return perspectiveEval > 0 ? `#${mateIn}` : `#-${mateIn}`;
  }
  
  const sign = perspectiveEval > 0 ? '+' : perspectiveEval < 0 ? '-' : '=';
  return `${sign}${(absEval / 100).toFixed(2)}`;
}