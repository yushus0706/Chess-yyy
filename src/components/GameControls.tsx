import { useState } from 'react';
import type { FormEvent } from 'react';
import type { BotConfig, EngineType, Player, EditorState } from '../types/chess';
import { BOT_PRESETS } from '../utils/botSystem';
import './GameControls.css';

// Piece tray pieces
const EDITOR_PIECES = [
  { piece: 'wK', label: 'White King' },
  { piece: 'wQ', label: 'White Queen' },
  { piece: 'wR', label: 'White Rook' },
  { piece: 'wB', label: 'White Bishop' },
  { piece: 'wN', label: 'White Knight' },
  { piece: 'wP', label: 'White Pawn' },
  { piece: 'bK', label: 'Black King' },
  { piece: 'bQ', label: 'Black Queen' },
  { piece: 'bR', label: 'Black Rook' },
  { piece: 'bB', label: 'Black Bishop' },
  { piece: 'bN', label: 'Black Knight' },
  { piece: 'bP', label: 'Black Pawn' },
];

const CASTLING_RIGHTS = [
  { value: 'KQkq', label: 'All (KQkq)' },
  { value: 'KQk', label: 'White K+Q, Black K' },
  { value: 'KQq', label: 'White K+Q, Black Q' },
  { value: 'Kkq', label: 'White K, Black K+Q' },
  { value: 'Qkq', label: 'White Q, Black K+Q' },
  { value: 'KQ', label: 'White K+Q only' },
  { value: 'Kk', label: 'White K, Black K' },
  { value: 'Qq', label: 'White Q, Black Q' },
  { value: 'K', label: 'White K only' },
  { value: 'Q', label: 'White Q only' },
  { value: 'k', label: 'Black K only' },
  { value: 'q', label: 'Black Q only' },
  { value: '-', label: 'None' },
];

interface GameControlsProps {
  // Game controls
  onUndo: () => void;
  onReset: () => void;
  onNewGame: () => void;
  onLoadFen: (fen: string) => void;
  onFlipBoard: () => void;
  canUndo: boolean;
  gameOver: boolean;
  currentTurn: 'w' | 'b';
  
  // Tournament controls
  tournament: { players: Player[]; games: any[]; finished: boolean; currentGame: number; maxGames: number; targetScore: number; scores: Record<string, number>; winner: string | null };
  onStartTournament: (config: { white: Player; black: Player; maxGames: number; targetScore: number }) => void;
  onResetTournament: () => void;
  
  // Bot settings
  botConfig: BotConfig;
  onBotConfigChange: (config: BotConfig) => void;
  engineType: EngineType;
  onEngineTypeChange: (engineType: EngineType) => void;
  adaptiveMode: boolean;
  onAdaptiveModeChange: (enabled: boolean) => void;
  
  // Review
  onReviewGame: () => void;
  onReviewPgn: (pgn: string) => Promise<void>;
  reviewing: boolean;
  reviewAvailable: boolean;
  
  // Editor mode
  editorMode: boolean;
  onEditorModeChange: (enabled: boolean) => void;
  editorState: EditorState;
  selectedEditorPiece: string | null;
  onEditorPieceSelect: (piece: string | null) => void;
  onEditorClearBoard: () => void;
  onEditorResetPosition: () => void;
  onEditorToggleColor: () => void;
  onEditorCastlingChange: (rights: string) => void;
  onEditorExportFen: () => string;
  onEditorImportFen: (fen: string) => void;
  onEditorStartGame: () => void;
}

export const GameControls: React.FC<GameControlsProps> = ({
  onUndo,
  onReset,
  onNewGame,
  onLoadFen,
  onFlipBoard,
  canUndo,
  gameOver,
  currentTurn,
  tournament,
  onStartTournament,
  onResetTournament,
  botConfig,
  onBotConfigChange,
  engineType,
  onEngineTypeChange,
  adaptiveMode,
  onAdaptiveModeChange,
  onReviewGame,
  onReviewPgn,
  reviewing,
  reviewAvailable,
  editorMode,
  onEditorModeChange,
  editorState,
  selectedEditorPiece,
  onEditorPieceSelect,
  onEditorClearBoard,
  onEditorResetPosition,
  onEditorToggleColor,
  onEditorCastlingChange,
  onEditorExportFen,
  onEditorImportFen,
  onEditorStartGame,
}) => {
  const [showFenInput, setShowFenInput] = useState(false);
  const [fenInput, setFenInput] = useState('');
  const [showTournamentSetup, setShowTournamentSetup] = useState(false);
  const [showBotSettings, setShowBotSettings] = useState(false);
  const [humanPlayerName, setHumanPlayerName] = useState('You');
  const [humanRating, setHumanRating] = useState(1500);
  const [humanColor, setHumanColor] = useState<'w' | 'b'>('w');
  const [maxGames, setMaxGames] = useState(14);
  const [targetScore, setTargetScore] = useState(7.5);
  const [selectedBotPreset, setSelectedBotPreset] = useState(botConfig.name);
  const [pgnInput, setPgnInput] = useState('');
  const [pgnError, setPgnError] = useState('');

  const handleFenSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (fenInput.trim()) {
      onLoadFen(fenInput.trim());
      setShowFenInput(false);
      setFenInput('');
    }
  };

  const handlePgnReview = async () => {
    setPgnError('');
    try {
      await onReviewPgn(pgnInput);
      setPgnInput('');
    } catch (error) {
      setPgnError(error instanceof Error ? error.message : 'Unable to review this PGN.');
    }
  };

  const handleTournamentStart = () => {
    const whitePlayer: Player = {
      id: 'human',
      name: humanPlayerName,
      color: humanColor,
      rating: humanRating,
      isBot: false,
    };

    const blackPlayer: Player = {
      id: 'bot',
      name: selectedBotPreset,
      color: humanColor === 'w' ? 'b' : 'w',
      rating: botConfig.elo,
      isBot: true,
      botLevel: botConfig.level,
    };

    const white = humanColor === 'w' ? whitePlayer : blackPlayer;
    const black = humanColor === 'w' ? blackPlayer : whitePlayer;

    onStartTournament({
      white,
      black,
      maxGames,
      targetScore,
    });

    setShowTournamentSetup(false);
  };

  const handleBotPresetChange = (presetName: string) => {
    const preset = BOT_PRESETS.find(p => p.name === presetName);
    if (preset) {
      setSelectedBotPreset(presetName);
      onBotConfigChange(preset);
    }
  };

  const handleCustomEloChange = (elo: number) => {
    const level = Math.max(0, Math.min(20, Math.floor((elo - 1300) / 85)));
    const newConfig: BotConfig = {
      name: `Custom ${elo}`,
      elo: Math.max(400, Math.min(3200, elo)),
      level,
      style: botConfig.style,
    };
    onBotConfigChange(newConfig);
    setSelectedBotPreset(newConfig.name);
  };

  return (
    <div className="game-controls">
      {/* Game Controls Section */}
      <section className="control-section" aria-labelledby="game-controls-title">
        <h3 id="game-controls-title">Game Controls</h3>
        <div className="button-group" role="group" aria-label="Game actions">
          <button 
            className="btn" 
            onClick={onUndo} 
            disabled={!canUndo || gameOver}
            title="Undo last move (Ctrl+Z)"
            aria-disabled={!canUndo || gameOver}
          >
            ↶ Undo
          </button>
          <button 
            className="btn" 
            onClick={onReset}
            disabled={gameOver}
            title="Restart current game"
            aria-disabled={gameOver}
          >
            ↻ Reset
          </button>
          <button 
            className="btn primary" 
            onClick={onNewGame}
            disabled={gameOver}
            title="Start new game"
            aria-disabled={gameOver}
          >
            New Game
          </button>
          <button 
            className="btn" 
            onClick={onFlipBoard}
            title="Flip board orientation"
          >
            ⇄ Flip
          </button>
        </div>

        {/* FEN Input */}
        {showFenInput ? (
          <form onSubmit={handleFenSubmit} className="fen-input-form">
            <label htmlFor="fen-input" className="visually-hidden">FEN string</label>
            <input
              id="fen-input"
              type="text"
              value={fenInput}
              onChange={(e) => setFenInput(e.target.value)}
              placeholder="Enter FEN string..."
              className="fen-input"
              autoFocus
            />
            <div className="fen-buttons">
              <button type="submit" className="btn small">Load</button>
              <button type="button" className="btn small secondary" onClick={() => setShowFenInput(false)}>Cancel</button>
            </div>
          </form>
        ) : (
          <button className="btn small" onClick={() => setShowFenInput(true)}>
            Load FEN
          </button>
        )}
      </section>

      {/* Position Editor Section */}
      <section className="control-section" aria-labelledby="editor-title">
        <h3 id="editor-title">Position Editor</h3>
        <button 
          className={`btn wide ${editorMode ? 'primary' : ''}`} 
          onClick={() => onEditorModeChange(!editorMode)}
          aria-pressed={editorMode}
        >
          {editorMode ? 'Exit Editor' : 'Position Editor'}
        </button>

        {editorMode && (
          <div className="editor-panel" role="region" aria-label="Position editor">
            {/* Piece Tray */}
            <div className="editor-tray">
              <h4>Pieces</h4>
              <div className="piece-tray-grid">
                {EDITOR_PIECES.map(({ piece, label }) => (
                  <button
                    key={piece}
                    className={`tray-piece ${selectedEditorPiece === piece ? 'selected' : ''}`}
                    onClick={() => onEditorPieceSelect(selectedEditorPiece === piece ? null : piece)}
                    title={label}
                    aria-label={label}
                    aria-pressed={selectedEditorPiece === piece}
                  >
                    {piece[0] === 'w' ? '♔♕♖♗♘♙'['KQRBNP'.indexOf(piece[1])] : '♚♛♜♝♞♟'['KQRBNP'.indexOf(piece[1])]}
                  </button>
                ))}
                <button
                  className={`tray-piece erase ${selectedEditorPiece === 'erase' ? 'selected' : ''}`}
                  onClick={() => onEditorPieceSelect(selectedEditorPiece === 'erase' ? null : 'erase')}
                  title="Eraser (click piece to remove)"
                  aria-label="Eraser"
                  aria-pressed={selectedEditorPiece === 'erase'}
                >
                  🗑
                </button>
              </div>
            </div>

            {/* Board Controls */}
            <div className="editor-controls">
              <div className="control-row">
                <button className="btn small" onClick={onEditorClearBoard}>Clear Board</button>
                <button className="btn small" onClick={onEditorResetPosition}>Reset Position</button>
              </div>

              <div className="control-row">
                <label>
                  <input
                    type="checkbox"
                    checked={editorState.activeColor === 'w'}
                    onChange={onEditorToggleColor}
                  />
                  White to move
                </label>
              </div>

              <div className="control-row">
                <label htmlFor="castling-rights">Castling Rights:</label>
                <select
                  id="castling-rights"
                  value={editorState.castlingRights}
                  onChange={(e) => onEditorCastlingChange(e.target.value)}
                  className="castling-select"
                >
                  {CASTLING_RIGHTS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              {/* FEN Import/Export */}
              <div className="editor-fen">
                <h4>FEN</h4>
                <div className="fen-display">
                  <input
                    type="text"
                    value={onEditorExportFen()}
                    readOnly
                    className="fen-output"
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                    title="Click to copy"
                  />
                  <button className="btn small" onClick={(e) => {
                    e.preventDefault();
                    navigator.clipboard.writeText(onEditorExportFen());
                  }}>Copy</button>
                </div>
                <div className="fen-input-form">
                  <input
                    type="text"
                    placeholder="Paste FEN to import..."
                    className="fen-input"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        onEditorImportFen(e.currentTarget.value);
                        e.currentTarget.value = '';
                      }
                    }}
                    onBlur={(e) => {
                      if (e.currentTarget.value) {
                        onEditorImportFen(e.currentTarget.value);
                        e.currentTarget.value = '';
                      }
                    }}
                  />
                </div>
              </div>

              <button className="btn primary wide" onClick={onEditorStartGame}>
                Start Game from Position
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Tournament Section */}
      <section className="control-section" aria-labelledby="tournament-title">
        <h3 id="tournament-title">Tournament</h3>
        {tournament.finished ? (
          <div className="tournament-finished" role="status" aria-live="polite">
            <div className="winner-badge">
              🏆 {tournament.winner} wins!
            </div>
            <div className="final-score">
              {tournament.players[0]?.name}: {tournament.scores[tournament.players[0]?.id]?.toFixed(1) || '0'} - 
              {tournament.players[1]?.name}: {tournament.scores[tournament.players[1]?.id]?.toFixed(1) || '0'}
            </div>
            <button className="btn" onClick={onResetTournament}>
              New Tournament
            </button>
          </div>
        ) : tournament.games.length > 0 ? (
          <div className="tournament-active">
            <div className="tournament-progress">
              Game {tournament.currentGame} / {tournament.maxGames}
            </div>
            <div className="tournament-score">
              {tournament.players.map((p: Player) => (
                <span key={p.id} className={`score ${p.color}`}>
                  {p.name}: {tournament.scores[p.id]?.toFixed(1) || '0'}
                </span>
              ))}
            </div>
            <div className="target-info">
              First to {targetScore} pts
            </div>
            <button className="btn primary" onClick={onNewGame}>
              Next Game
            </button>
          </div>
        ) : (
          <button className="btn primary wide" onClick={() => setShowTournamentSetup(true)}>
            Start Tournament
          </button>
        )}

        {/* Tournament Setup Modal */}
        {showTournamentSetup && (
          <div className="modal-overlay" onClick={() => setShowTournamentSetup(false)} role="dialog" aria-modal="true" aria-labelledby="tournament-setup-title">
            <div className="modal" onClick={(e) => e.stopPropagation()}>
              <h4 id="tournament-setup-title">Tournament Setup</h4>
              
              <div className="form-group">
                <label htmlFor="human-name">Your Name</label>
                <input
                  id="human-name"
                  type="text"
                  value={humanPlayerName}
                  onChange={(e) => setHumanPlayerName(e.target.value)}
                  placeholder="Enter your name"
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="human-rating">Your Rating (ELO)</label>
                  <input
                    id="human-rating"
                    type="number"
                    value={humanRating}
                    onChange={(e) => setHumanRating(Math.max(400, Math.min(3200, parseInt(e.target.value) || 1500)))}
                    min={400}
                    max={3200}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="human-color">Your Color</label>
                  <select id="human-color" value={humanColor} onChange={(e) => setHumanColor(e.target.value as 'w' | 'b')}>
                    <option value="w">White</option>
                    <option value="b">Black</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="bot-preset">Opponent Bot</label>
                <select id="bot-preset" value={selectedBotPreset} onChange={(e) => handleBotPresetChange(e.target.value)}>
                  {BOT_PRESETS.map(bot => (
                    <option key={bot.name} value={bot.name}>
                      {bot.name} ({bot.elo} ELO)
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="max-games">Max Games</label>
                  <input
                    id="max-games"
                    type="number"
                    value={maxGames}
                    onChange={(e) => setMaxGames(Math.max(1, Math.min(50, parseInt(e.target.value) || 14)))}
                    min={1}
                    max={50}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="target-score">Target Score</label>
                  <input
                    id="target-score"
                    type="number"
                    value={targetScore}
                    onChange={(e) => setTargetScore(Math.max(0.5, Math.min(50, parseFloat(e.target.value) || 7.5)))}
                    min={0.5}
                    max={50}
                    step={0.5}
                  />
                </div>
              </div>

              <div className="form-group checkbox-group">
                <label>
                  <input
                    type="checkbox"
                    checked={adaptiveMode}
                    onChange={(e) => onAdaptiveModeChange(e.target.checked)}
                  />
                  <span>Adaptive Difficulty (bot adjusts to your level)</span>
                </label>
              </div>

              <div className="modal-buttons">
                <button className="btn secondary" onClick={() => setShowTournamentSetup(false)}>
                  Cancel
                </button>
                <button className="btn primary" onClick={handleTournamentStart}>
                  Start Tournament
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Bot Settings Section */}
      <section className="control-section" aria-labelledby="bot-settings-title">
        <h3 id="bot-settings-title">Bot Settings</h3>
        <button className="btn wide" onClick={() => setShowBotSettings(!showBotSettings)} aria-expanded={showBotSettings}>
          {showBotSettings ? '▼' : '▶'} Bot Configuration
        </button>

        {showBotSettings && (
          <div className="bot-settings" role="region" aria-label="Bot configuration">
            <div className="form-group">
              <label htmlFor="engine-select">Chess engine</label>
              <select
                id="engine-select"
                value={engineType}
                onChange={(event) => onEngineTypeChange(event.target.value as EngineType)}
              >
                <option value="custom">Custom engine</option>
                <option value="stockfish">Stockfish 19 ASM-JS</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="bot-preset-select">Bot Preset</label>
              <select id="bot-preset-select" value={selectedBotPreset} onChange={(e) => handleBotPresetChange(e.target.value)}>
                {BOT_PRESETS.map(bot => (
                  <option key={bot.name} value={bot.name}>
                    {bot.name} ({bot.elo} ELO, Level {bot.level})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="elo-slider">Custom ELO: {botConfig.elo}</label>
              <input
                id="elo-slider"
                type="range"
                min={400}
                max={3200}
                step={50}
                value={botConfig.elo}
                onChange={(e) => handleCustomEloChange(parseInt(e.target.value))}
              />
              <div className="elo-labels">
                <span>400</span>
                <span>1500</span>
                <span>2500</span>
                <span>3200</span>
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="bot-style">Playing Style</label>
              <select 
                id="bot-style"
                value={botConfig.style} 
                onChange={(e) => onBotConfigChange({ ...botConfig, style: e.target.value as BotConfig['style'] })}
              >
                <option value="balanced">Balanced</option>
                <option value="aggressive">Aggressive</option>
                <option value="positional">Positional</option>
                <option value="random">Random</option>
              </select>
            </div>

            <div className="form-group checkbox-group">
              <label>
                <input
                  type="checkbox"
                  checked={adaptiveMode}
                  onChange={(e) => onAdaptiveModeChange(e.target.checked)}
                />
                <span>Adaptive Mode - Bot adjusts strength based on your performance</span>
              </label>
            </div>

            {adaptiveMode && (
              <div className="adaptive-info">
                <small>In adaptive mode, the bot will analyze your games and adjust its ELO to provide a ~50% win rate challenge.</small>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Review Section */}
      <section className="control-section" aria-labelledby="review-title">
        <h3 id="review-title">Game Review</h3>
        <button 
          className={`btn wide ${reviewAvailable ? 'primary' : 'disabled'}`}
          onClick={onReviewGame}
          disabled={!reviewAvailable || reviewing}
        >
          {reviewing ? 'Analyzing…' : reviewAvailable ? 'Analyze Current Game' : 'No moves to analyze'}
        </button>
        <small className="hint">Analysis uses the selected engine.</small>
        <div className="pgn-review-import">
          <label htmlFor="review-pgn">Review a PGN</label>
          <textarea
            id="review-pgn"
            value={pgnInput}
            onChange={(event) => setPgnInput(event.target.value)}
            placeholder={'Paste PGN, including optional [FEN "..."] headers'}
            rows={4}
            spellCheck={false}
          />
          <button
            type="button"
            className="btn wide"
            onClick={handlePgnReview}
            disabled={!pgnInput.trim() || reviewing}
          >
            {reviewing ? 'Analyzing…' : 'Import and Analyze PGN'}
          </button>
          {pgnError && <p className="pgn-review-error" role="alert">{pgnError}</p>}
        </div>
      </section>

      {/* Current Turn Indicator */}
      <div className="turn-indicator" aria-live="polite" aria-atomic="true">
        <span className="turn-label">Turn:</span>
        <span className={`turn-piece ${currentTurn}`}>
          {currentTurn === 'w' ? 'White' : 'Black'}
        </span>
        {gameOver && <span className="game-over-badge">Game Over</span>}
      </div>
    </div>
  );
};

export default GameControls;