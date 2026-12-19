import { useMemo, useRef } from 'react';
import type { GameState, SquareHighlight } from '../types/chess';
import './ChessBoard.css';

interface ChessBoardProps {
  gameState: GameState;
  selectedSquare: string | null;
  legalMoves: string[];
  highlights: SquareHighlight[];
  orientation?: 'white' | 'black';
  showCoordinates?: boolean;
  size?: number;
  onSquareClick: (square: string) => void;
  // Position editor mode
  editorMode?: boolean;
  editorPieces?: Record<string, string>;
  onEditorPiecePlace?: (square: string, piece: string) => void;
  onEditorPieceRemove?: (square: string) => void;
}

const PIECE_UNICODE: Record<string, string> = {
  'wK': '♚', 'wQ': '♛', 'wR': '♜', 'wB': '♝', 'wN': '♞', 'wP': '♟',
  'bK': '♚', 'bQ': '♛', 'bR': '♜', 'bB': '♝', 'bN': '♞', 'bP': '♟',
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

export function ChessBoard({
  gameState,
  selectedSquare,
  legalMoves,
  highlights,
  orientation = 'white',
  showCoordinates = true,
  size = 480,
  onSquareClick,
  editorMode = false,
  editorPieces = {},
  onEditorPiecePlace,
  onEditorPieceRemove,
}: ChessBoardProps) {
  const boardSquares = useMemo(() => {
    const squares: Array<{ square: string; x: number; y: number; piece: string | null; color: 'light' | 'dark' }> = [];
    
    for (let rank = 0; rank < 8; rank++) {
      for (let file = 0; file < 8; file++) {
        const fileChar = FILES[file];
        const rankChar = RANKS[rank];
        const square = `${fileChar}${rankChar}`;
        
        // Calculate position based on orientation
        const displayFile = orientation === 'white' ? file : 7 - file;
        const displayRank = orientation === 'white' ? rank : 7 - rank;
        
        // In editor mode, use editorPieces; otherwise use game state FEN
        let piece: string | null = null;
        if (editorMode) {
          piece = editorPieces[square] || null;
        } else if (gameState.fen) {
          piece = getPieceAtSquare(gameState.fen, square);
        }
        const isLight = (file + rank) % 2 === 0;
        
        squares.push({
          square,
          x: displayFile,
          y: displayRank,
          piece,
          color: isLight ? 'light' : 'dark',
        });
      }
    }
    return squares;
  }, [gameState.fen, orientation, editorMode, editorPieces]);

  const getHighlightClass = (square: string) => {
    const highlight = highlights.find(h => h.square === square);
    if (!highlight) return '';
    
    switch (highlight.type) {
      case 'last-move': return 'highlight-last-move';
      case 'check': return 'highlight-check';
      case 'legal': return 'highlight-legal';
      case 'premove': return 'highlight-premove';
      case 'selected': return 'highlight-selected';
      default: return '';
    }
  };

  const pointerDragRef = useRef<{
    source: string;
    pointerId: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);

  const handlePointerDown = (e: React.PointerEvent, square: string) => {
    if (e.pointerType === 'mouse') {
      onSquareClick(square);
      return;
    }

    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      e.preventDefault();
      pointerDragRef.current = {
        source: square,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.classList.add('dragging');
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const drag = pointerDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const distance = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
    if (distance > 6) {
      drag.moved = true;
      e.preventDefault();

      document.querySelectorAll('.square.drag-target').forEach(el => el.classList.remove('drag-target'));
      const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('.square') as HTMLElement | null;
      target?.classList.add('drag-target');
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    const drag = pointerDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    document.querySelectorAll('.square.drag-target').forEach(el => el.classList.remove('drag-target'));
    document.querySelectorAll('.square.dragging').forEach(el => el.classList.remove('dragging'));

    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('.square') as HTMLElement | null;
    const targetSquare = target?.getAttribute('data-square');

    if (drag.moved && targetSquare && targetSquare !== drag.source) {
      if (editorMode) {
        const piece = editorPieces[drag.source];
        if (piece && onEditorPiecePlace) {
          onEditorPiecePlace(targetSquare, piece);
          onEditorPieceRemove?.(drag.source);
        }
      } else {
        onSquareClick(drag.source);
        onSquareClick(targetSquare);
      }
    } else if (!drag.moved) {
      onSquareClick(drag.source);
    }

    pointerDragRef.current = null;
  };

  const handleContextMenu = (e: React.MouseEvent, _square: string) => {
    e.preventDefault();
    // Premove handled by hook
  };

  const handleDragStart = (e: React.DragEvent, square: string) => {
    // In editor mode, get piece from editorPieces; otherwise from game state
    let piece: string | null = null;
    if (editorMode) {
      piece = editorPieces[square] || null;
    } else {
      piece = getPieceAtSquare(gameState.fen, square);
    }
    
    if (piece && (editorMode || ((piece.startsWith('w') && gameState.turn === 'w') || (piece.startsWith('b') && gameState.turn === 'b')))) {
      if (e.dataTransfer) {
        e.dataTransfer.setData('text/plain', square);
        e.dataTransfer.effectAllowed = 'move';
        // Set drag image for visual feedback
        const dragImage = document.createElement('div');
        dragImage.className = 'drag-piece-preview';
        dragImage.textContent = PIECE_UNICODE[piece];
        dragImage.style.cssText = `
          position: absolute; top: -9999px; left: -9999px;
          font-size: 48px; pointer-events: none;
          color: ${piece.startsWith('w') ? '#fffdf5' : '#233a32'};
          text-shadow: 0 2px 4px rgba(0,0,0,0.3);
        `;
        document.body.appendChild(dragImage);
        e.dataTransfer.setDragImage(dragImage, 24, 24);
        setTimeout(() => document.body.removeChild(dragImage), 0);
      }
      
      // Select the piece on drag start (only in game mode)
      if (!editorMode) {
        onSquareClick(square);
      }
      
      // Add dragging class to the piece element
      const pieceEl = e.currentTarget.querySelector('.piece');
      if (pieceEl) {
        pieceEl.classList.add('dragging');
      }
      // Add dragging class to square
      e.currentTarget.classList.add('dragging');
    } else {
      e.preventDefault();
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'move';
    }
  };

  const handleDrop = (e: React.DragEvent, square: string) => {
    e.preventDefault();
    if (e.dataTransfer) {
      const fromSquare = e.dataTransfer.getData('text/plain');
      if (fromSquare && fromSquare !== square) {
        if (editorMode) {
          // In editor mode, move the piece
          const piece = editorPieces[fromSquare];
          if (piece && onEditorPiecePlace) {
            onEditorPiecePlace(square, piece);
            onEditorPieceRemove?.(fromSquare);
          }
        } else {
          onSquareClick(square);
        }
      }
    }
  };

  const handleDragEnd = (e: React.DragEvent) => {
    // Clean up dragging classes
    const pieceEl = e.currentTarget.querySelector('.piece');
    if (pieceEl) {
      pieceEl.classList.remove('dragging');
    }
    e.currentTarget.classList.remove('dragging');
    if (e.dataTransfer) {
      e.dataTransfer.clearData();
    }
  };

  const orderedSquares = [...boardSquares].sort((a, b) => a.y - b.y || a.x - b.x);
  const maxBoardSize = size ? `${size}px` : '100%';

  return (
    <div className="chess-board-container" style={{ '--board-max-size': maxBoardSize } as React.CSSProperties}>
      <div className="chess-board" role="grid" aria-label={`Chess board, ${orientation} at the bottom`}>
        {orderedSquares.map(({ square, x, y, piece, color }) => {
          const isFileEdge = y === 7;
          const isRankEdge = x === 0;
          const isCapture = legalMoves.includes(square) && Boolean(piece);

          return (
            <div
              key={square}
              data-square={square}
              className={`square ${color} ${getHighlightClass(square)} ${selectedSquare === square ? 'selected' : ''} ${isCapture ? 'can-capture' : ''} ${legalMoves.includes(square) ? 'drag-target' : ''}`}
              style={{ gridColumn: x + 1, gridRow: y + 1 }}
              role="gridcell"
              aria-label={`${square}${piece ? `, ${piece[0] === 'w' ? 'white' : 'black'} ${piece[1]}` : ''}`}
              onPointerDown={(e) => handlePointerDown(e, square)}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onContextMenu={(e) => handleContextMenu(e, square)}
              onDragStart={(e) => handleDragStart(e, square)}
              onDragOver={handleDragOver}
              onDrop={(e) => handleDrop(e, square)}
              onDragEnd={handleDragEnd}
              draggable={Boolean(piece)}
            >
              {showCoordinates && isRankEdge && <span className="coordinate rank">{square[1]}</span>}
              {showCoordinates && isFileEdge && <span className="coordinate file">{square[0]}</span>}
              {piece && <span className="piece" data-piece={piece}>{PIECE_UNICODE[piece]}</span>}
              {legalMoves.includes(square) && !piece && <span className="legal-move-indicator" />}
            </div>
          );
        })}
      </div>
    </div>
  );
};

function getPieceAtSquare(fen: string, square: string): string | null {
  const ranks = fen.split(' ')[0].split('/');
  const file = square.charCodeAt(0) - 97; // a=0, b=1, etc.
  const rank = 8 - parseInt(square[1]); // 8=0, 7=1, etc.
  
  if (rank < 0 || rank > 7 || file < 0 || file > 7) return null;
  
  let fileIndex = 0;
  for (const char of ranks[rank]) {
    if (char >= '1' && char <= '8') {
      fileIndex += parseInt(char);
    } else {
      if (fileIndex === file) {
        const color = char === char.toUpperCase() ? 'w' : 'b';
        const pieceType = char.toUpperCase();
        return `${color}${pieceType}`;
      }
      fileIndex++;
    }
  }
  return null;
}

export default ChessBoard;