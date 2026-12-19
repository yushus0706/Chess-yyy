import { useState } from 'react';
import type { GameReview } from '../types/chess';
import { formatEvaluation, getClassificationColor, getClassificationIcon } from '../utils/reviewSystem';
import './ReviewPanel.css';

interface ReviewPanelProps {
  review: GameReview | null;
  currentMoveIndex?: number;
  onMoveSelect?: (moveIndex: number) => void;
  playerColor?: 'w' | 'b';
}

export const ReviewPanel: React.FC<ReviewPanelProps> = ({
  review,
  currentMoveIndex,
  onMoveSelect,
  playerColor = 'w',
}) => {
  const [expandedMove, setExpandedMove] = useState<number | null>(null);
  const [filter, setFilter] = useState<'all' | 'errors' | 'brilliant'>('all');

  if (!review) {
    return (
      <div className="review-panel empty">
        <div className="empty-state">
          <span className="icon" aria-hidden="true">📊</span>
          <p>No review available</p>
          <small>Complete a game to see analysis</small>
        </div>
      </div>
    );
  }

  const filteredMoves = review.moves.filter(move => {
    if (filter === 'all') return true;
    if (filter === 'errors') return ['inaccuracy', 'mistake', 'blunder'].includes(move.classification);
    if (filter === 'brilliant') return move.classification === 'brilliant';
    return true;
  });

  return (
    <div className="review-panel" role="region" aria-label="Game review">
      {/* Header with Accuracy */}
      <header className="review-header">
        <div className="accuracy-summary" role="img" aria-label={`White accuracy ${review.accuracy.white}%, Black accuracy ${review.accuracy.black}%`}>
          <div className="accuracy-item">
            <span className="label">White</span>
            <span className="accuracy-value" style={{ color: getAccuracyColor(review.accuracy.white) }}>
              {review.accuracy.white}%
            </span>
          </div>
          <div className="accuracy-divider" aria-hidden="true">|</div>
          <div className="accuracy-item">
            <span className="label">Black</span>
            <span className="accuracy-value" style={{ color: getAccuracyColor(review.accuracy.black) }}>
              {review.accuracy.black}%
            </span>
          </div>
        </div>

        {/* Stats */}
        <div className="review-stats" role="list" aria-label="Move quality statistics">
          <div className="stat" role="listitem" title="Brilliant moves">
            <span className="stat-icon" aria-hidden="true">✨</span>
            <span className="stat-value">{review.brilliantMoves}</span>
            <span className="stat-label">Brilliant</span>
          </div>
          <div className="stat" role="listitem" title="Blunders">
            <span className="stat-icon" style={{ color: 'var(--color-ruby)' }} aria-hidden="true">💥</span>
            <span className="stat-value" style={{ color: 'var(--color-ruby)' }}>{review.blunders}</span>
            <span className="stat-label">Blunders</span>
          </div>
          <div className="stat" role="listitem" title="Mistakes">
            <span className="stat-icon" style={{ color: 'var(--color-ruby-dim)' }} aria-hidden="true">❌</span>
            <span className="stat-value" style={{ color: 'var(--color-ruby-dim)' }}>{review.mistakes}</span>
            <span className="stat-label">Mistakes</span>
          </div>
          <div className="stat" role="listitem" title="Inaccuracies">
            <span className="stat-icon" style={{ color: 'var(--color-brass)' }} aria-hidden="true">🤔</span>
            <span className="stat-value" style={{ color: 'var(--color-brass)' }}>{review.inaccuracies}</span>
            <span className="stat-label">Inaccuracies</span>
          </div>
        </div>

        {/* Filter */}
        <div className="review-filter" role="group" aria-label="Filter moves">
          <button 
            className={filter === 'all' ? 'active' : ''}
            onClick={() => setFilter('all')}
            aria-pressed={filter === 'all'}
          >
            All
          </button>
          <button 
            className={filter === 'errors' ? 'active' : ''}
            onClick={() => setFilter('errors')}
            aria-pressed={filter === 'errors'}
          >
            Errors ({review.blunders + review.mistakes + review.inaccuracies})
          </button>
          <button 
            className={filter === 'brilliant' ? 'active' : ''}
            onClick={() => setFilter('brilliant')}
            aria-pressed={filter === 'brilliant'}
          >
            Brilliant ({review.brilliantMoves})
          </button>
        </div>
      </header>

      {/* Move List */}
      <div className="review-moves">
        {filteredMoves.length === 0 ? (
          <div className="no-moves">No moves match filter</div>
        ) : (
          filteredMoves.map((reviewMove) => {
            const originalIndex = review.moves.indexOf(reviewMove);
            const moveNumber = reviewMove.moveNumber;
            const whiteMove = reviewMove.whiteMove;
            const blackMove = reviewMove.blackMove;
            const isCurrent = originalIndex === currentMoveIndex;
            const isExpanded = expandedMove === originalIndex;

            return (
              <article
                key={originalIndex}
                className={`review-move ${isCurrent ? 'current' : ''} ${isExpanded ? 'expanded' : ''}`}
                onClick={() => {
                  setExpandedMove(isExpanded ? null : originalIndex);
                  onMoveSelect?.(originalIndex);
                }}
                tabIndex={0}
                role="button"
                aria-expanded={isExpanded}
                aria-label={`Move ${moveNumber}, ${reviewMove.classification}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setExpandedMove(isExpanded ? null : originalIndex);
                    onMoveSelect?.(originalIndex);
                  }
                }}
              >
                <div className="move-main">
                  <span className="move-number">{moveNumber}.</span>
                  
                  {whiteMove && (
                    <div className="move-entry white">
                      <span className="move-san">{whiteMove.san}</span>
                      <span 
                        className="move-classification"
                        style={{ backgroundColor: getClassificationColor(reviewMove.classification) }}
                        aria-label={`${reviewMove.classification} move`}
                      >
                        {getClassificationIcon(reviewMove.classification)}
                      </span>
                    </div>
                  )}

                  {blackMove && (
                    <div className="move-entry black">
                      <span className="move-san">{blackMove.san}</span>
                      <span 
                        className="move-classification"
                        style={{ backgroundColor: getClassificationColor(reviewMove.classification) }}
                        aria-label={`${reviewMove.classification} move`}
                      >
                        {getClassificationIcon(reviewMove.classification)}
                      </span>
                    </div>
                  )}

                  {reviewMove.evaluation !== null && (
                    <span className="move-evaluation" 
                      style={{ 
                        color: reviewMove.evaluation > 0 ? 'var(--color-sage)' : 
                               reviewMove.evaluation < 0 ? 'var(--color-ruby)' : 'var(--color-brass)' 
                      }}
                    >
                      {formatEvaluation(reviewMove.evaluation, playerColor)}
                    </span>
                  )}
                </div>

                {isExpanded && (
                  <div className="move-details">
                    <div className="detail-row">
                      <span className="detail-label">Classification:</span>
                      <span className="detail-value" style={{ color: getClassificationColor(reviewMove.classification) }}>
                        {reviewMove.classification.charAt(0).toUpperCase() + reviewMove.classification.slice(1)}
                      </span>
                    </div>
                    <div className="detail-row">
                      <span className="detail-label">Comment:</span>
                      <span className="detail-value">{reviewMove.comment}</span>
                    </div>
                    {reviewMove.bestMove && (
                      <div className="detail-row">
                        <span className="detail-label">Best move:</span>
                        <span className="detail-value best-move">
                          {reviewMove.bestMove.from}-{reviewMove.bestMove.to}{reviewMove.bestMove.promotion ? '=' + reviewMove.bestMove.promotion : ''}
                        </span>
                      </div>
                    )}
                    {reviewMove.evaluation !== null && (
                      <div className="detail-row">
                        <span className="detail-label">Evaluation:</span>
                        <span className="detail-value eval-detail">
                          {formatEvaluation(reviewMove.evaluation, playerColor)}
                        </span>
                      </div>
                    )}
                    {reviewMove.centipawnLoss !== null && (
                      <div className="detail-row">
                        <span className="detail-label">Loss:</span>
                        <span className="detail-value">{(reviewMove.centipawnLoss / 100).toFixed(2)} pawns</span>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      {/* Summary */}
      <footer className="review-summary">
        <h4>Game Summary</h4>
        <div className="summary-stats">
          <div className="summary-item">
            <span className="summary-value" style={{ color: getAccuracyColor(review.accuracy.white) }}>{review.accuracy.white}%</span>
            <span className="summary-label">White Accuracy</span>
          </div>
          <div className="summary-item">
            <span className="summary-value" style={{ color: getAccuracyColor(review.accuracy.black) }}>{review.accuracy.black}%</span>
            <span className="summary-label">Black Accuracy</span>
          </div>
        </div>
        <div className="summary-breakdown" role="list" aria-label="Move classification breakdown">
          <div className="breakdown-item brilliant" role="listitem">
            <span className="breakdown-count">{review.brilliantMoves}</span>
            <span className="breakdown-label">Brilliant</span>
          </div>
          <div className="breakdown-item good" role="listitem">
            <span className="breakdown-count">
              {review.moves.length - review.blunders - review.mistakes - review.inaccuracies - review.brilliantMoves}
            </span>
            <span className="breakdown-label">Best/Good</span>
          </div>
          <div className="breakdown-item inaccuracy" role="listitem">
            <span className="breakdown-count">{review.inaccuracies}</span>
            <span className="breakdown-label">Inaccuracies</span>
          </div>
          <div className="breakdown-item mistake" role="listitem">
            <span className="breakdown-count">{review.mistakes}</span>
            <span className="breakdown-label">Mistakes</span>
          </div>
          <div className="breakdown-item blunder" role="listitem">
            <span className="breakdown-count">{review.blunders}</span>
            <span className="breakdown-label">Blunders</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

function getAccuracyColor(accuracy: number): string {
  if (accuracy >= 90) return 'var(--color-sage)';
  if (accuracy >= 70) return 'var(--color-sage-light)';
  if (accuracy >= 50) return 'var(--color-brass)';
  if (accuracy >= 30) return 'var(--color-ruby-dim)';
  return 'var(--color-ruby)';
}

export default ReviewPanel;