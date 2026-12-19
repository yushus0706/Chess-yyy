import { useState, useEffect, useCallback, useRef } from 'react';
import { ChessBoard } from './components/ChessBoard';
import { ScoreBox } from './components/ScoreBox';
import { GameControls } from './components/GameControls';
import { ReviewPanel } from './components/ReviewPanel';
import { TimeControlSelector, PlayerClock } from './components/ChessClock';
import { useChessGame } from './hooks/useChessGame';
import type { TournamentState, GameResult, BotConfig, EngineType, Move, TimeControlConfig, ClockState, EditorState } from './types/chess';
import { createTournament, createAdaptiveTournament, updateTournament } from './utils/tournamentSystem';
import { BOT_PRESETS, AdaptiveBot, BotPlayer } from './utils/botSystem';
import { gameReviewer } from './utils/reviewSystem';
import { TIME_CONTROL_PRESETS } from './types/chess';
import { DEFAULT_EDITOR_STATE } from './types/chess';
import { buildFen, parseFen, isValidFen, parsePgn } from './utils/fenUtils';
import './App.css';

// Helper functions for position editor
const PIECE_CHARS = 'pnbrqkPNBRQK';

function fenToPieces(piecePlacement: string): Record<string, string> {
  const pieces: Record<string, string> = {};
  const ranks = piecePlacement.split('/');
  
  for (let rankIndex = 0; rankIndex < 8; rankIndex++) {
    const rank = ranks[rankIndex];
    let fileIndex = 0;
    
    for (const char of rank) {
      if (char >= '1' && char <= '8') {
        fileIndex += parseInt(char);
      } else if (PIECE_CHARS.includes(char)) {
        const file = String.fromCharCode(97 + fileIndex); // a-h
        const rankChar = String.fromCharCode(56 - rankIndex); // 8-1
        const square = `${file}${rankChar}`;
        const color = char === char.toUpperCase() ? 'w' : 'b';
        const pieceType = char.toUpperCase();
        pieces[square] = `${color}${pieceType}`;
        fileIndex++;
      }
    }
  }
  
  return pieces;
}

function piecesToFen(pieces: Record<string, string>): string {
  const ranks: string[] = [];
  
  for (let rank = 8; rank >= 1; rank--) {
    let rankStr = '';
    let emptyCount = 0;
    
    for (let file = 0; file < 8; file++) {
      const square = `${String.fromCharCode(97 + file)}${rank}`;
      const piece = pieces[square];
      
      if (piece) {
        if (emptyCount > 0) {
          rankStr += emptyCount;
          emptyCount = 0;
        }
        const pieceChar = piece[1].toLowerCase();
        rankStr += piece[0] === 'w' ? pieceChar.toUpperCase() : pieceChar;
      } else {
        emptyCount++;
      }
    }
    
    if (emptyCount > 0) {
      rankStr += emptyCount;
    }
    
    ranks.push(rankStr);
  }
  
  return ranks.join('/');
}

function App() {
  // Game state
  const [orientation, setOrientation] = useState<'white' | 'black'>('white');
  const [isFlipping, setIsFlipping] = useState(false);
  const [gameState, setGameState] = useState<any>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [currentTurn, setCurrentTurn] = useState<'w' | 'b'>('w');
  
  // Tournament state
  const [tournament, setTournament] = useState<TournamentState | null>(null);
  
  // Bot state
  const [botConfig, setBotConfig] = useState<BotConfig>(BOT_PRESETS[2]); // Club Player
  const [engineType, setEngineType] = useState<EngineType>('custom');
  const [adaptiveMode, setAdaptiveMode] = useState(false);
  const [adaptiveBot] = useState<AdaptiveBot | null>(null);
  const [botPlayer, setBotPlayer] = useState<any>(null);
  const [isBotThinking, setIsBotThinking] = useState(false);
  
  // Review state
  const [review, setReview] = useState<any>(null);
  const [showReview, setShowReview] = useState(false);
  const [currentReviewMove, setCurrentReviewMove] = useState<number | null>(null);
  const [reviewing, setReviewing] = useState(false);
  
  // UI state
  const [showControls, setShowControls] = useState(true);
  
  // Time control state
  const [timeControl, setTimeControl] = useState<TimeControlConfig>(TIME_CONTROL_PRESETS[2]); // Blitz 3 min
  const [clockState, setClockState] = useState<ClockState>({
    whiteTime: TIME_CONTROL_PRESETS[2].initialTime * 1000,
    blackTime: TIME_CONTROL_PRESETS[2].initialTime * 1000,
    activeColor: null,
    isRunning: false,
    lastUpdate: Date.now(),
  });
  
  // Position Editor state
  const [editorMode, setEditorMode] = useState(false);
  const [editorState, setEditorState] = useState<EditorState>(DEFAULT_EDITOR_STATE);
  const [selectedEditorPiece, setSelectedEditorPiece] = useState<string | null>(null);
  
  // Chess game hook
  const chessGame = useChessGame(undefined, timeControl);
  
  // Sync game state from hook
  useEffect(() => {
    setGameState(chessGame.gameState);
    setCanUndo(chessGame.gameState.moves.length > 0);
    setGameOver(chessGame.gameState.gameOver);
    setCurrentTurn(chessGame.gameState.turn);
  }, [chessGame.gameState]);
  
  // Sync clock state from hook
  useEffect(() => {
    setClockState(chessGame.clockState);
  }, [chessGame.clockState]);
  
  // Display time for smooth countdown animation (synced from hook + local animation)
  const [displayTime, setDisplayTime] = useState({
    white: TIME_CONTROL_PRESETS[2].initialTime * 1000,
    black: TIME_CONTROL_PRESETS[2].initialTime * 1000,
  });
  const lastClockStateRef = useRef(clockState);
  
  useEffect(() => {
    // Reset animation when clock state changes authoritatively
    if (clockState.whiteTime !== lastClockStateRef.current.whiteTime || 
        clockState.blackTime !== lastClockStateRef.current.blackTime ||
        clockState.activeColor !== lastClockStateRef.current.activeColor ||
        clockState.isRunning !== lastClockStateRef.current.isRunning) {
      
      setDisplayTime({
        white: clockState.whiteTime,
        black: clockState.blackTime,
      });
      lastClockStateRef.current = clockState;
    }
  }, [clockState.whiteTime, clockState.blackTime, clockState.activeColor, clockState.isRunning]);
  
  // Local animation interval for smooth countdown
  const animationRef = useRef<number | null>(null);
  useEffect(() => {
    if (!clockState.isRunning || !clockState.activeColor || gameOver) {
      if (animationRef.current) {
        clearInterval(animationRef.current);
        animationRef.current = null;
      }
      return;
    }

    animationRef.current = window.setInterval(() => {
      setDisplayTime(prev => {
        const activeTime = clockState.activeColor === 'w' ? prev.white : prev.black;
        const newActiveTime = Math.max(0, activeTime - 100);
        
        return clockState.activeColor === 'w'
          ? { ...prev, white: newActiveTime }
          : { ...prev, black: newActiveTime };
      });
    }, 100);

    return () => {
      if (animationRef.current) {
        clearInterval(animationRef.current);
        animationRef.current = null;
      }
    };
  }, [clockState.isRunning, clockState.activeColor, gameOver]);
  
  // Default game state until hook initializes
  const initialGameState = chessGame.gameState;

  // Initialize bot player
  useEffect(() => {
    const bot = new BotPlayer(botConfig, engineType);
    setBotPlayer(bot);
    gameReviewer.setEngineType(engineType);
  }, [botConfig, engineType]);

  // Handle bot move
  const handleBotMove = useCallback(async () => {
    if (!botPlayer || !gameState || gameState.gameOver || isBotThinking) return;
    
    const currentPlayer = tournament?.players.find(p => p.color === gameState.turn);
    if (!currentPlayer || !currentPlayer.isBot) return;
    
    setIsBotThinking(true);
    
    try {
      const move = await botPlayer.getBestMove(gameState, 2000);
      if (move) {
        chessGame.makeMove(move.from, move.to, move.promotion);
      }
    } catch (error) {
      console.error('Bot move error:', error);
    } finally {
      setIsBotThinking(false);
    }
  }, [botPlayer, gameState, tournament, isBotThinking, chessGame]);

  // Trigger bot move when it's bot's turn
  useEffect(() => {
    if (gameState && !gameState.gameOver && !isBotThinking) {
      const currentPlayer = tournament?.players.find(p => p.color === gameState.turn);
      if (currentPlayer?.isBot) {
        const delay = adaptiveMode ? 500 + Math.random() * 1000 : 300;
        setTimeout(handleBotMove, delay);
      }
    }
  }, [gameState?.turn, gameState?.gameOver, tournament, isBotThinking, handleBotMove, adaptiveMode]);

  // Handle game over
  useEffect(() => {
    if (gameState?.gameOver && tournament && !tournament.finished) {
      // Create game result
      const whitePlayer = tournament.players.find(p => p.color === 'w');
      const blackPlayer = tournament.players.find(p => p.color === 'b');
      
      let result: '1-0' | '0-1' | '1/2-1/2' = '1/2-1/2';
      if (gameState.result === '1-0') result = '1-0';
      else if (gameState.result === '0-1') result = '0-1';
      
      const gameResult: GameResult = {
        gameNumber: tournament.currentGame,
        white: whitePlayer?.name || 'White',
        black: blackPlayer?.name || 'Black',
        result,
        moves: gameState.moves,
        fen: gameState.fen,
        duration: 0, // Would track actual time
      };
      
      // Update tournament
      const updatedTournament = updateTournament(tournament, gameResult);
      setTournament(updatedTournament);
      
      // Update adaptive bot
      if (adaptiveMode && adaptiveBot) {
        const humanPlayer = tournament.players.find(p => !p.isBot);
        const botPlayerT = tournament.players.find(p => p.isBot);
        if (humanPlayer && botPlayerT) {
          const botResult = result === '1-0' ? (botPlayerT.color === 'w' ? 1 : 0) :
                           result === '0-1' ? (botPlayerT.color === 'b' ? 1 : 0) : 0.5;
          adaptiveBot.updateFromResult(botResult, humanPlayer.rating);
        }
      }
    }
  }, [gameState?.gameOver, tournament, adaptiveMode, adaptiveBot]);

  // Handlers
  const handleUndo = () => {
    chessGame.undoMove();
    setReview(null);
    setShowReview(false);
  };

  const handleReset = () => {
    chessGame.resetGame();
    chessGame.resetClock();
    setReview(null);
    setShowReview(false);
    if (editorMode) {
      setEditorState(DEFAULT_EDITOR_STATE);
      setSelectedEditorPiece(null);
    }
  };

  const handleNewGame = () => {
    chessGame.resetGame();
    chessGame.resetClock();
    setReview(null);
    setShowReview(false);
    if (editorMode) {
      setEditorMode(false);
      setEditorState(DEFAULT_EDITOR_STATE);
      setSelectedEditorPiece(null);
    }
  };

  const handleLoadFen = (fen: string) => {
    if (editorMode) {
      const parsed = parseFen(fen);
      if (parsed) {
        setEditorState({
          pieces: fenToPieces(parsed.piecePlacement),
          activeColor: parsed.activeColor,
          castlingRights: parsed.castlingRights,
          enPassantTarget: parsed.enPassantTarget,
          halfmoveClock: parsed.halfmoveClock,
          fullmoveNumber: parsed.fullmoveNumber,
        });
      }
    } else {
      chessGame.loadFen(fen);
      chessGame.resetClock();
      setReview(null);
      setShowReview(false);
    }
  };

  const handleFlipBoard = () => {
    if (isFlipping) return;
    setIsFlipping(true);
    setOrientation(prev => prev === 'white' ? 'black' : 'white');
    window.setTimeout(() => setIsFlipping(false), 420);
  };

  // Editor handlers
  const handleEditorPieceSelect = (piece: string | null) => {
    setSelectedEditorPiece(piece);
  };

  const handleEditorSquareClick = (square: string) => {
    if (selectedEditorPiece) {
      setEditorState(prev => ({
        ...prev,
        pieces: {
          ...prev.pieces,
          [square]: selectedEditorPiece,
        },
      }));
    } else if (editorState.pieces[square]) {
      // Remove piece if clicking on occupied square with no piece selected
      const newPieces = { ...editorState.pieces };
      delete newPieces[square];
      setEditorState(prev => ({ ...prev, pieces: newPieces }));
    }
  };

  const handleEditorClearBoard = () => {
    setEditorState(prev => ({ ...prev, pieces: {} }));
  };

  const handleEditorResetPosition = () => {
    // Set up standard starting position
    const startingPieces = fenToPieces('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR');
    setEditorState(prev => ({
      ...prev,
      pieces: startingPieces,
      activeColor: 'w',
      castlingRights: 'KQkq',
      enPassantTarget: '-',
      halfmoveClock: 0,
      fullmoveNumber: 1,
    }));
  };

  const handleEditorToggleColor = () => {
    setEditorState(prev => ({
      ...prev,
      activeColor: prev.activeColor === 'w' ? 'b' : 'w',
    }));
  };

  const handleEditorCastlingChange = (rights: string) => {
    setEditorState(prev => ({ ...prev, castlingRights: rights }));
  };

  const handleEditorExportFen = (): string => {
    const piecePlacement = piecesToFen(editorState.pieces);
    return buildFen(
      piecePlacement,
      editorState.activeColor,
      editorState.castlingRights,
      editorState.enPassantTarget,
      editorState.halfmoveClock,
      editorState.fullmoveNumber
    );
  };

  const handleEditorImportFen = (fen: string) => {
    if (isValidFen(fen)) {
      handleLoadFen(fen);
    }
  };

  const handleEditorStartGame = () => {
    const fen = handleEditorExportFen();
    if (isValidFen(fen)) {
      setEditorMode(false);
      chessGame.loadFen(fen);
      chessGame.resetClock();
      chessGame.startClock();
      setReview(null);
      setShowReview(false);
    }
  };

  const handleStartTournament = (config: any) => {
    let newTournament: TournamentState;
    
    if (adaptiveMode) {
      newTournament = createAdaptiveTournament(
        config.white,
        config.white.rating,
        config.white.color,
        config.maxGames,
        config.targetScore
      );
    } else {
      newTournament = createTournament(config.white, config.black, config.maxGames, config.targetScore);
    }
    
    setTournament(newTournament);
    chessGame.resetGame();
    chessGame.resetClock();
    chessGame.startClock();
    setReview(null);
    setShowReview(false);
  };

  const handleResetTournament = () => {
    setTournament(null);
    chessGame.resetGame();
    setReview(null);
    setShowReview(false);
  };

  const handleBotConfigChange = (config: BotConfig) => {
    setBotConfig(config);
    if (botPlayer) {
      botPlayer.setConfig(config);
    }
  };

  const handleReviewGame = async () => {
    if (!gameState || gameState.moves.length === 0) return;

    setReviewing(true);
    try {
      const analysis = await gameReviewer.analyzeGame(gameState, 'w');
      setReview(analysis);
      setShowReview(true);
    } catch (error) {
      console.error('Review error:', error);
    } finally {
      setReviewing(false);
    }
  };

  const handleReviewPgn = async (pgn: string) => {
    const importedGame = parsePgn(pgn);
    if (importedGame.moves.length === 0) {
      throw new Error('This PGN contains no moves.');
    }

    setReviewing(true);
    try {
      const analysis = await gameReviewer.analyzeGame(importedGame, 'w');
      setReview(analysis);
      setShowReview(true);
      setCurrentReviewMove(null);
    } catch (error) {
      console.error('PGN review error:', error);
      throw new Error('Analysis failed. Check the browser console for details.');
    } finally {
      setReviewing(false);
    }
  };

  const handleReviewMoveSelect = (moveIndex: number) => {
    setCurrentReviewMove(moveIndex);
    // Could navigate to that position in the game
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        e.preventDefault();
        if (canUndo) handleUndo();
      }
      if (e.key === 'f') {
        handleFlipBoard();
      }
      if (e.key === 'r' && !e.ctrlKey && !e.metaKey) {
        handleReset();
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canUndo, handleUndo, handleFlipBoard, handleReset]);

  return (
    <div className="app">
      <header className="app-header">
        <h1>♟️ Chess Tournament</h1>
        <div className="header-controls">
          <button className="header-btn" onClick={() => setShowControls(!showControls)}>
            {showControls ? '◀' : '▶'} Panel
          </button>
        </div>
      </header>

      <main className="app-main">
        <div className="game-area">
          <div className={`board-section ${isFlipping ? 'board-flipping' : ''}`}>
            {/* Top player bar (Black when white at bottom) */}
            <div className="player-bar player-bar-top">
              <PlayerClock
                color="black"
                time={displayTime.black}
                isActive={clockState.activeColor === 'b' && clockState.isRunning && !gameOver}
                label="Black"
              />
              <TimeControlSelector
                selectedControl={timeControl}
                onChange={(control) => {
                  setTimeControl(control);
                  chessGame.resetClock();
                }}
              />
            </div>

            <div className="board-with-clock">
              <ChessBoard
                gameState={gameState || initialGameState}
                selectedSquare={chessGame.selectedSquare}
                legalMoves={chessGame.legalMoves}
                highlights={chessGame.highlights}
                orientation={orientation}
                showCoordinates={true}
                size={520}
                onSquareClick={editorMode ? handleEditorSquareClick : chessGame.handleSquareClick}
                editorMode={editorMode}
                editorPieces={editorState.pieces}
                onEditorPiecePlace={(square, piece) => setEditorState(prev => ({ ...prev, pieces: { ...prev.pieces, [square]: piece } }))}
                onEditorPieceRemove={(square) => {
                  const newPieces = { ...editorState.pieces };
                  delete newPieces[square];
                  setEditorState(prev => ({ ...prev, pieces: newPieces }));
                }}
              />
            </div>

            {/* Bottom player bar (White when white at bottom) */}
            <div className="player-bar player-bar-bottom">
              <PlayerClock
                color="white"
                time={displayTime.white}
                isActive={clockState.activeColor === 'w' && clockState.isRunning && !gameOver}
                label="White"
              />
              <div className="clock-controls">
                <button 
                  className={`clock-toggle ${clockState.isRunning ? 'running' : 'paused'}`}
                  onClick={() => {
                    if (clockState.isRunning) {
                      chessGame.pauseClock();
                    } else {
                      chessGame.resumeClock();
                    }
                  }}
                  aria-label={clockState.isRunning ? 'Pause clock' : 'Resume clock'}
                  disabled={gameOver}
                >
                  {clockState.isRunning ? '⏸' : '▶'}
                </button>
              </div>
            </div>
            
            {/* Move History */}
            <div className="move-history">
              <h3>Move History</h3>
              <div className="moves-list">
                {gameState?.moves.map((move: Move, index: number) => {
                  const moveNumber = Math.floor(index / 2) + 1;
                  const isWhite = index % 2 === 0;
                  if (isWhite) {
                    return (
                      <div key={index} className="move-pair">
                        <span className="move-number">{moveNumber}.</span>
                        <span className="move-white">{move.san}</span>
                        {gameState.moves[index + 1] && (
                          <span className="move-black">{gameState.moves[index + 1].san}</span>
                        )}
                      </div>
                    );
                  }
                  return null;
                })}
              </div>
            </div>
          </div>

          <div className="side-panel">
            {tournament && (
              <ScoreBox
                tournament={tournament}
                onReset={handleResetTournament}
                onNewGame={handleNewGame}
              />
            )}
            
            {showControls && (
              <GameControls
                onUndo={handleUndo}
                onReset={handleReset}
                onNewGame={handleNewGame}
                onLoadFen={handleLoadFen}
                onFlipBoard={handleFlipBoard}
                canUndo={canUndo}
                gameOver={gameOver}
                currentTurn={currentTurn}
                tournament={tournament || { 
                  players: [], 
                  currentGame: 0, 
                  maxGames: 14, 
                  targetScore: 7.5, 
                  scores: {}, 
                  games: [], 
                  finished: false, 
                  winner: null 
                }}
                onStartTournament={handleStartTournament}
                onResetTournament={handleResetTournament}
                botConfig={botConfig}
                onBotConfigChange={handleBotConfigChange}
                engineType={engineType}
                onEngineTypeChange={setEngineType}
                adaptiveMode={adaptiveMode}
                onAdaptiveModeChange={setAdaptiveMode}
                onReviewGame={handleReviewGame}
                onReviewPgn={handleReviewPgn}
                reviewing={reviewing}
                reviewAvailable={gameState && gameState.moves.length > 0}
                editorMode={editorMode}
                onEditorModeChange={setEditorMode}
                editorState={editorState}
                selectedEditorPiece={selectedEditorPiece}
                onEditorPieceSelect={handleEditorPieceSelect}
                onEditorClearBoard={handleEditorClearBoard}
                onEditorResetPosition={handleEditorResetPosition}
                onEditorToggleColor={handleEditorToggleColor}
                onEditorCastlingChange={handleEditorCastlingChange}
                onEditorExportFen={handleEditorExportFen}
                onEditorImportFen={handleEditorImportFen}
                onEditorStartGame={handleEditorStartGame}
              />
            )}
          </div>
        </div>

        {/* Review Panel */}
        {showReview && review && (
          <div className="review-overlay" onClick={() => setShowReview(false)}>
            <div className="review-modal" onClick={(e) => e.stopPropagation()}>
              <div className="review-modal-header">
                <h2>📊 Game Review</h2>
                <button className="close-btn" onClick={() => setShowReview(false)}>×</button>
              </div>
              <ReviewPanel
                review={review}
                currentMoveIndex={currentReviewMove ?? undefined}
                onMoveSelect={handleReviewMoveSelect}
                playerColor={'w'}
              />
            </div>
          </div>
        )}
      </main>

      {/* Status Bar */}
      <footer className="app-footer">
        <div className="status-items">
          <div className="status-item">
            <span className="status-label">Turn:</span>
            <span className={`status-value turn-${currentTurn}`}>
              {currentTurn === 'w' ? '♔ White' : '♚ Black'}
            </span>
          </div>
          {gameOver && (
            <div className="status-item game-over">
              Game Over - {gameState?.result === '1-0' ? 'White wins' : gameState?.result === '0-1' ? 'Black wins' : 'Draw'}
            </div>
          )}
          {isBotThinking && (
            <div className="status-item thinking">
              🤖 Bot thinking...
            </div>
          )}
          {reviewing && (
            <div className="status-item reviewing">
              📊 Analyzing game...
            </div>
          )}
          {tournament && (
            <div className="status-item tournament">
              Tournament: Game {tournament.currentGame}/{tournament.maxGames} | Target: {tournament.targetScore} pts
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}

export default App;
