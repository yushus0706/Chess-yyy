import type { BotConfig, EngineType, Move, GameState } from '../types/chess';
import { getChessEngine } from './chessEngine';

// Predefined bot personalities with different playing styles
export const BOT_PRESETS: BotConfig[] = [
  { name: 'Beginner', elo: 800, level: 1, style: 'random' },
  { name: 'Casual', elo: 1200, level: 3, style: 'balanced' },
  { name: 'Club Player', elo: 1600, level: 6, style: 'positional' },
  { name: 'Strong Club', elo: 2000, level: 10, style: 'balanced' },
  { name: 'Expert', elo: 2200, level: 13, style: 'aggressive' },
  { name: 'Master', elo: 2400, level: 16, style: 'positional' },
  { name: 'Grandmaster', elo: 2600, level: 18, style: 'balanced' },
  { name: 'Super GM', elo: 2800, level: 20, style: 'aggressive' },
  { name: 'Engine Max', elo: 3200, level: 20, style: 'balanced' },
];

// Adaptive bot that adjusts difficulty based on player performance
export class AdaptiveBot {
  private config: BotConfig;
  private playerRating: number;
  private gameHistory: Array<{ result: number; opponentRating: number }> = [];
  private targetWinRate = 0.5; // Aim for 50% win rate
  private adjustmentSpeed = 50; // ELO points per game

  constructor(initialConfig: BotConfig, playerRating: number = 1500) {
    this.config = { ...initialConfig };
    this.playerRating = playerRating;
  }

  // Update bot strength based on game result
  updateFromResult(result: number, opponentRating: number): void {
    // result: 1 = bot win, 0.5 = draw, 0 = bot loss
    this.gameHistory.push({ result, opponentRating });
    
    // Keep only last 20 games
    if (this.gameHistory.length > 20) {
      this.gameHistory.shift();
    }

    // Calculate recent performance
    const recentGames = this.gameHistory.slice(-10);
    const avgScore = recentGames.reduce((sum, g) => sum + g.result, 0) / recentGames.length;
    
    // Adjust ELO based on performance vs target
    const performanceDiff = avgScore - this.targetWinRate;
    const eloAdjustment = Math.round(performanceDiff * this.adjustmentSpeed);
    
    // Apply adjustment with limits
    const newElo = Math.max(400, Math.min(3200, this.config.elo + eloAdjustment));
    this.config.elo = newElo;
    
    // Update skill level
    this.config.level = Math.max(0, Math.min(20, Math.floor((newElo - 1300) / 85)));
    
    // Update engine
    const engine = getChessEngine();
    engine.setElo(newElo);
  }

  getConfig(): BotConfig {
    return { ...this.config };
  }

  getEstimatedPlayerRating(): number {
    if (this.gameHistory.length < 5) return this.playerRating;
    
    // Estimate player rating from game results
    const totalScore = this.gameHistory.reduce((sum, g) => sum + (1 - g.result), 0);
    const avgOppRating = this.gameHistory.reduce((sum, g) => sum + g.opponentRating, 0) / this.gameHistory.length;
    
    // Simple performance rating calculation
    const scorePercentage = totalScore / this.gameHistory.length;
    const ratingDiff = 400 * Math.log10(scorePercentage / (1 - scorePercentage) || 1);
    
    return Math.round(avgOppRating + ratingDiff);
  }

  reset(): void {
    this.gameHistory = [];
    this.config.elo = BOT_PRESETS[2].elo; // Reset to Club Player
    this.config.level = BOT_PRESETS[2].level;
    const engine = getChessEngine();
    engine.setElo(this.config.elo);
  }
}

// Bot move selection with style variations
export class BotPlayer {
  private config: BotConfig;
  private engine: ReturnType<typeof getChessEngine>;
  private moveCache: Map<string, Move> = new Map();

  constructor(config: BotConfig, engineType: EngineType = 'custom') {
    this.config = config;
    this.engine = getChessEngine({ type: engineType, skillLevel: config.level });
    this.engine.setSkillLevel(config.level);
  }

  async getBestMove(gameState: GameState, timeLimit: number = 1000): Promise<Move | null> {
    const cacheKey = `${gameState.fen}-${this.config.style}-${this.config.level}`;
    
    // Check cache first
    if (this.moveCache.has(cacheKey)) {
      const cached = this.moveCache.get(cacheKey)!;
      // Verify move is still legal
      if (this.isMoveLegal(gameState, cached)) {
        return cached;
      }
    }

    try {
      const moves = gameState.moves.map(m => `${m.from}${m.to}${m.promotion || ''}`);
      const result = await this.engine.getBestMove(gameState.fen, moves, { 
        time: timeLimit,
        depth: Math.max(1, Math.floor(this.config.level * 0.8))
      });

      if (result.move) {
        const move: Move = {
          from: result.move.slice(0, 2),
          to: result.move.slice(2, 4),
          promotion: (result.move[4] as Move['promotion']) || undefined,
          san: '', // Will be filled by chess.js
        };

        // Apply style modifications
        const styledMove = this.applyStyle(move, result.evaluation);
        
        // Cache the move
        this.moveCache.set(cacheKey, styledMove);
        if (this.moveCache.size > 100) {
          const firstKey = this.moveCache.keys().next().value;
          if (firstKey !== undefined) {
            this.moveCache.delete(firstKey);
          }
        }

        return styledMove;
      }
    } catch (error) {
      console.error('Bot move error:', error);
    }

    // Fallback: random legal move
    return this.getRandomMove(gameState);
  }

  private applyStyle(move: Move, _evaluation?: number): Move {
    // For now, return the engine move as-is
    // Style modifications would require deeper engine integration
    // This is where you'd implement style-specific adjustments
    return move;
  }

  private isMoveLegal(gameState: GameState, move: Move): boolean {
    return gameState.moves.some(m => m.from === move.from && m.to === move.to);
  }

  private getRandomMove(gameState: GameState): Move | null {
    if (gameState.moves.length === 0) return null;
    const randomIndex = Math.floor(Math.random() * gameState.moves.length);
    return gameState.moves[randomIndex];
  }

  setConfig(config: BotConfig): void {
    this.config = config;
    this.engine.setSkillLevel(config.level);
    this.moveCache.clear();
  }

  getConfig(): BotConfig {
    return { ...this.config };
  }
}

// Tournament bot manager
export class TournamentBotManager {
  private bots: Map<string, BotPlayer> = new Map();
  private adaptiveBots: Map<string, AdaptiveBot> = new Map();

  createBot(playerId: string, config: BotConfig): BotPlayer {
    const bot = new BotPlayer(config);
    this.bots.set(playerId, bot);
    return bot;
  }

  createAdaptiveBot(playerId: string, config: BotConfig, playerRating: number): AdaptiveBot {
    const adaptiveBot = new AdaptiveBot(config, playerRating);
    this.adaptiveBots.set(playerId, adaptiveBot);
    return adaptiveBot;
  }

  getBot(playerId: string): BotPlayer | undefined {
    return this.bots.get(playerId);
  }

  getAdaptiveBot(playerId: string): AdaptiveBot | undefined {
    return this.adaptiveBots.get(playerId);
  }

  removeBot(playerId: string): void {
    this.bots.delete(playerId);
    this.adaptiveBots.delete(playerId);
  }

  updateBotConfig(playerId: string, config: BotConfig): void {
    const bot = this.bots.get(playerId);
    if (bot) {
      bot.setConfig(config);
    }
  }

  // Get recommended bot for player rating
  static getRecommendedBot(playerRating: number): BotConfig {
    // Find bot slightly below player rating for fair game
    const targetElo = Math.max(400, playerRating - 100);
    
    let bestBot = BOT_PRESETS[0];
    let minDiff = Infinity;
    
    for (const bot of BOT_PRESETS) {
      const diff = Math.abs(bot.elo - targetElo);
      if (diff < minDiff) {
        minDiff = diff;
        bestBot = bot;
      }
    }
    
    return bestBot;
  }

  // Create balanced tournament lineup
  static createTournamentLineup(playerRating: number, count: number): BotConfig[] {
    const lineup: BotConfig[] = [];
    const baseBot = this.getRecommendedBot(playerRating);
    
    for (let i = 0; i < count; i++) {
      // Vary ELO by ±200 around recommended
      const variation = (Math.random() - 0.5) * 400;
      const targetElo = Math.max(400, Math.min(3200, baseBot.elo + variation));
      
      // Find closest preset
      let bestBot = BOT_PRESETS[0];
      let minDiff = Infinity;
      
      for (const bot of BOT_PRESETS) {
        const diff = Math.abs(bot.elo - targetElo);
        if (diff < minDiff) {
          minDiff = diff;
          bestBot = bot;
        }
      }
      
      lineup.push({ ...bestBot, name: `${bestBot.name} ${i + 1}` });
    }
    
    return lineup;
  }
}

// Export singleton
export const tournamentBotManager = new TournamentBotManager();