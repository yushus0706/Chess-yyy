import { useState } from 'react';
import type { TournamentState } from '../types/chess';
import './ScoreBox.css';

interface ScoreBoxProps {
  tournament: TournamentState;
  onReset?: () => void;
  onNewGame?: () => void;
}

export function ScoreBox({
  tournament,
  onReset,
  onNewGame,
}: ScoreBoxProps) {
  const [expanded, setExpanded] = useState(false);

  const whitePlayer = tournament.players.find(p => p.color === 'w');
  const blackPlayer = tournament.players.find(p => p.color === 'b');
  const whiteScore = whitePlayer ? tournament.scores[whitePlayer.id] || 0 : 0;
  const blackScore = blackPlayer ? tournament.scores[blackPlayer.id] || 0 : 0;

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const getResultColor = (result: string, _color: 'w' | 'b') => {
    if (result === '1-0') return 'win';
    if (result === '0-1') return 'loss';
    return 'draw';
  };

  return (
    <div className="score-box">
      <button className="score-header" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
        <h2>Tournament Score</h2>
        <span className="expand-icon" aria-hidden="true">{expanded ? '▼' : '▶'}</span>
      </button>

      <div className={`score-content ${expanded ? 'expanded' : ''}`} role="region" aria-label="Tournament details">
        {/* Current Match */}
        <div className="current-match">
          <div className="player-row white">
            <div className="player-info">
              <span className="player-name">{whitePlayer?.name || 'White'}</span>
              <span className="player-rating">({whitePlayer?.rating || '?'} ELO)</span>
              {whitePlayer?.isBot && <span className="bot-badge">BOT</span>}
            </div>
            <div className="player-score">
              <span className={`score ${whiteScore >= tournament.targetScore ? 'winner' : ''}`}>
                {whiteScore.toFixed(1)}
              </span>
            </div>
          </div>

          <div className="vs-divider">
            <span>vs</span>
            <div className="game-count">
              Game {tournament.currentGame} / {tournament.maxGames}
            </div>
          </div>

          <div className="player-row black">
            <div className="player-info">
              <span className="player-name">{blackPlayer?.name || 'Black'}</span>
              <span className="player-rating">({blackPlayer?.rating || '?'} ELO)</span>
              {blackPlayer?.isBot && <span className="bot-badge">BOT</span>}
            </div>
            <div className="player-score">
              <span className={`score ${blackScore >= tournament.targetScore ? 'winner' : ''}`}>
                {blackScore.toFixed(1)}
              </span>
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="progress-section">
          <div className="progress-bar" role="img" aria-label={`Score progress: White ${whiteScore.toFixed(1)}, Black ${blackScore.toFixed(1)}, target ${tournament.targetScore}`}>
            <div 
              className="progress-fill white" 
              style={{ width: `${Math.min(100, (whiteScore / tournament.maxGames) * 100)}%` }}
            />
            <div 
              className="progress-fill black" 
              style={{ width: `${Math.min(100, (blackScore / tournament.maxGames) * 100)}%` }}
            />
            <div 
              className="progress-target" 
              style={{ left: `${Math.min(100, (tournament.targetScore / tournament.maxGames) * 100)}%` }}
            />
          </div>
          <div className="progress-labels">
            <span>Target: {tournament.targetScore} pts</span>
            <span>Max: {tournament.maxGames} games</span>
          </div>
        </div>

        {expanded && (
          <>
            {/* Game History */}
            <div className="game-history">
              <h3>Game History</h3>
              <div className="games-list">
                {tournament.games.map((game, index) => (
                  <div key={index} className="game-entry">
                    <div className="game-number">#{game.gameNumber}</div>
                    <div className="game-players">
                      <span className="white-player">{game.white}</span>
                      <span className={`result ${getResultColor(game.result, 'w')}`}>{game.result}</span>
                      <span className="black-player">{game.black}</span>
                    </div>
                    <div className="game-meta">
                      <span>{game.moves.length} moves</span>
                      <span>{formatTime(game.duration)}</span>
                    </div>
                  </div>
                ))}
                {tournament.games.length === 0 && (
                  <div className="no-games">No games played yet</div>
                )}
              </div>
            </div>

            {/* Tournament Controls */}
            <div className="tournament-controls">
              {tournament.finished && tournament.winner && (
                <div className="winner-announcement" role="status" aria-live="polite">
                  {tournament.winner} wins the tournament!
                </div>
              )}
              <div className="control-buttons">
                {onNewGame && !tournament.finished && (
                  <button className="btn primary" onClick={onNewGame}>
                    Next Game
                  </button>
                )}
                {onReset && (
                  <button className="btn secondary" onClick={onReset}>
                    Reset Tournament
                  </button>
                )}
              </div>
            </div>
          </>
        )}

        {/* Target Score Indicator */}
        <div className="target-indicator">
          First to <strong>{tournament.targetScore}</strong> points in <strong>{tournament.maxGames}</strong> games
        </div>
      </div>
    </div>
  );
};

export default ScoreBox;