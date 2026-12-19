import type { TournamentState, Player, GameResult, BotConfig } from '../types/chess';
import { BOT_PRESETS, TournamentBotManager } from './botSystem';

// Tournament configuration constants
export const TOURNAMENT_CONFIG = {
  DEFAULT_MAX_GAMES: 14,
  DEFAULT_TARGET_SCORE: 7.5,
  SCORING: {
    WIN: 1,
    DRAW: 0.5,
    LOSS: 0,
  },
} as const;

// Generate tournament ID
export function generateTournamentId(): string {
  return `tournament_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

// Create a new tournament
export function createTournament(
  whitePlayer: Player,
  blackPlayer: Player,
  maxGames: number = TOURNAMENT_CONFIG.DEFAULT_MAX_GAMES,
  targetScore: number = TOURNAMENT_CONFIG.DEFAULT_TARGET_SCORE
): TournamentState {
  return {
    players: [whitePlayer, blackPlayer],
    currentGame: 1,
    maxGames,
    targetScore,
    scores: {
      [whitePlayer.id]: 0,
      [blackPlayer.id]: 0,
    },
    games: [],
    finished: false,
    winner: null,
  };
}

// Create tournament with bots
export function createBotTournament(
  humanPlayer: Player,
  botConfig: BotConfig,
  humanColor: 'w' | 'b' = 'w',
  maxGames: number = TOURNAMENT_CONFIG.DEFAULT_MAX_GAMES,
  targetScore: number = TOURNAMENT_CONFIG.DEFAULT_TARGET_SCORE
): TournamentState {
  const botPlayer: Player = {
    id: `bot_${Date.now()}`,
    name: botConfig.name,
    color: humanColor === 'w' ? 'b' : 'w',
    rating: botConfig.elo,
    isBot: true,
    botLevel: botConfig.level,
  };

  const whitePlayer = humanColor === 'w' ? humanPlayer : botPlayer;
  const blackPlayer = humanColor === 'b' ? humanPlayer : botPlayer;

  return createTournament(whitePlayer, blackPlayer, maxGames, targetScore);
}

// Create adaptive tournament
export function createAdaptiveTournament(
  humanPlayer: Player,
  humanRating: number,
  humanColor: 'w' | 'b' = 'w',
  maxGames: number = TOURNAMENT_CONFIG.DEFAULT_MAX_GAMES,
  targetScore: number = TOURNAMENT_CONFIG.DEFAULT_TARGET_SCORE
): TournamentState {
  const botConfig = TournamentBotManager.getRecommendedBot(humanRating);
  return createBotTournament(humanPlayer, botConfig, humanColor, maxGames, targetScore);
}

// Update tournament with game result
export function updateTournament(
  tournament: TournamentState,
  gameResult: GameResult
): TournamentState {
  const newTournament = { ...tournament };
  newTournament.games = [...tournament.games, gameResult];
  newTournament.currentGame = tournament.games.length + 1;

  // Update scores
  const whitePlayer = tournament.players.find(p => p.color === 'w');
  const blackPlayer = tournament.players.find(p => p.color === 'b');

  if (whitePlayer && blackPlayer) {
    let whiteScoreChange = 0;
    let blackScoreChange = 0;

    switch (gameResult.result) {
      case '1-0':
        whiteScoreChange = TOURNAMENT_CONFIG.SCORING.WIN;
        blackScoreChange = TOURNAMENT_CONFIG.SCORING.LOSS;
        break;
      case '0-1':
        whiteScoreChange = TOURNAMENT_CONFIG.SCORING.LOSS;
        blackScoreChange = TOURNAMENT_CONFIG.SCORING.WIN;
        break;
      case '1/2-1/2':
        whiteScoreChange = TOURNAMENT_CONFIG.SCORING.DRAW;
        blackScoreChange = TOURNAMENT_CONFIG.SCORING.DRAW;
        break;
    }

    newTournament.scores = {
      ...tournament.scores,
      [whitePlayer.id]: tournament.scores[whitePlayer.id] + whiteScoreChange,
      [blackPlayer.id]: tournament.scores[blackPlayer.id] + blackScoreChange,
    };

    // Check for tournament end conditions
    const whiteScore = newTournament.scores[whitePlayer.id];
    const blackScore = newTournament.scores[blackPlayer.id];

    // Check if target score reached
    if (whiteScore >= tournament.targetScore || blackScore >= tournament.targetScore) {
      newTournament.finished = true;
      newTournament.winner = whiteScore > blackScore ? whitePlayer.name : 
                              blackScore > whiteScore ? blackPlayer.name : 'Draw';
    }
    // Check if max games reached
    else if (newTournament.currentGame > tournament.maxGames) {
      newTournament.finished = true;
      newTournament.winner = whiteScore > blackScore ? whitePlayer.name : 
                              blackScore > whiteScore ? blackPlayer.name : 'Draw';
    }
  }

  return newTournament;
}

// Get tournament status
export function getTournamentStatus(tournament: TournamentState): {
  status: 'ongoing' | 'finished' | 'decisive';
  leader: string | null;
  scoreDifference: number;
  gamesRemaining: number;
} {
  if (tournament.finished) {
    return {
      status: 'finished',
      leader: tournament.winner,
      scoreDifference: 0,
      gamesRemaining: 0,
    };
  }

  const whitePlayer = tournament.players.find(p => p.color === 'w');
  const blackPlayer = tournament.players.find(p => p.color === 'b');

  if (!whitePlayer || !blackPlayer) {
    return { status: 'ongoing', leader: null, scoreDifference: 0, gamesRemaining: tournament.maxGames - tournament.currentGame + 1 };
  }

  const whiteScore = tournament.scores[whitePlayer.id] || 0;
  const blackScore = tournament.scores[blackPlayer.id] || 0;
  const scoreDiff = Math.abs(whiteScore - blackScore);
  const gamesRemaining = tournament.maxGames - tournament.currentGame + 1;

  // Check if tournament is mathematically decided
  const maxPossibleScore = gamesRemaining * TOURNAMENT_CONFIG.SCORING.WIN;
  const isDecisive = scoreDiff > maxPossibleScore;

  let leader: string | null = null;
  if (whiteScore > blackScore) leader = whitePlayer.name;
  else if (blackScore > whiteScore) leader = blackPlayer.name;

  return {
    status: isDecisive ? 'decisive' : 'ongoing',
    leader,
    scoreDifference: scoreDiff,
    gamesRemaining,
  };
}

// Get available bot presets
export function getBotPresets(): BotConfig[] {
  return [...BOT_PRESETS];
}

// Create custom bot
export function createCustomBot(
  name: string,
  elo: number,
  style: BotConfig['style'] = 'balanced'
): BotConfig {
  const level = Math.max(0, Math.min(20, Math.floor((elo - 1300) / 85)));
  return { name, elo: Math.max(400, Math.min(3200, elo)), level, style };
}

// Validate tournament state
export function validateTournament(tournament: TournamentState): boolean {
  if (tournament.players.length !== 2) return false;
  if (tournament.currentGame < 1) return false;
  if (tournament.maxGames < 1) return false;
  if (tournament.targetScore < 0.5) return false;
  if (tournament.targetScore > tournament.maxGames) return false;
  
  const hasWhite = tournament.players.some(p => p.color === 'w');
  const hasBlack = tournament.players.some(p => p.color === 'b');
  if (!hasWhite || !hasBlack) return false;

  return true;
}

// Export tournament to JSON
export function exportTournament(tournament: TournamentState): string {
  return JSON.stringify(tournament, null, 2);
}

// Import tournament from JSON
export function importTournament(json: string): TournamentState | null {
  try {
    const tournament = JSON.parse(json);
    if (validateTournament(tournament)) {
      return tournament;
    }
    return null;
  } catch {
    return null;
  }
}