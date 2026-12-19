import { useState, useCallback, useEffect, useRef } from 'react';
import { Chess } from 'chess.js';
import type { GameState, Move, Premove, SquareHighlight, ClockState, TimeControlConfig } from '../types/chess';

function getGameStateFromChess(chess: Chess, initialFen: string): GameState {
  const history = chess.history({ verbose: true });
  const moves: Move[] = history.map((h) => ({
    from: h.from,
    to: h.to,
    promotion: h.promotion as Move['promotion'] | undefined,
    san: h.san,
  }));

  return {
    initialFen,
    fen: chess.fen(),
    turn: chess.turn() as 'w' | 'b',
    moves,
    gameOver: chess.isGameOver(),
    result: chess.isCheckmate() ? (chess.turn() === 'w' ? '0-1' : '1-0') : 
            chess.isDraw() ? '1/2-1/2' : null,
    check: chess.isCheck(),
    checkmate: chess.isCheckmate(),
    stalemate: chess.isStalemate(),
    draw: chess.isDraw(),
    inCheckmate: chess.isCheckmate(),
    inStalemate: chess.isStalemate(),
    inDraw: chess.isDraw(),
    insufficientMaterial: chess.isInsufficientMaterial(),
    threefoldRepetition: chess.isThreefoldRepetition(),
    fiftyMoveRule: chess.isDrawByFiftyMoves(),
  };
}

export function useChessGame(initialFen?: string, timeControl?: TimeControlConfig) {
  const startingFenRef = useRef(initialFen || new Chess().fen());
  const [gameState, setGameState] = useState<GameState>(() => {
    const chess = new Chess(startingFenRef.current);
    return getGameStateFromChess(chess, startingFenRef.current);
  });
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [legalMoves, setLegalMoves] = useState<string[]>([]);
  const [highlights, setHighlights] = useState<SquareHighlight[]>([]);
  const [premove, setPremove] = useState<Premove | null>(null);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [clockState, setClockState] = useState<ClockState>({
    whiteTime: timeControl ? timeControl.initialTime * 1000 : 0,
    blackTime: timeControl ? timeControl.initialTime * 1000 : 0,
    activeColor: null,
    isRunning: false,
    lastUpdate: Date.now(),
  });
  const chessRef = useRef(new Chess(startingFenRef.current));
  const premoveRef = useRef<Premove | null>(null);
  const clockIntervalRef = useRef<number | null>(null);

  const updateGameState = useCallback(() => {
    const state = getGameStateFromChess(chessRef.current, startingFenRef.current);
    setGameState(state);
  }, []);

  const makeMove = useCallback((from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => {
    const chess = chessRef.current;
    const move = chess.move({ from, to, promotion });
    
    if (move) {
      setLastMove({ from, to });
      updateGameState();
      
      // Clear premove after successful move
      if (premoveRef.current && premoveRef.current.from === from && premoveRef.current.to === to) {
        premoveRef.current = null;
        setPremove(null);
      }
      
      // Update highlights
      setHighlights([
        { square: from, type: 'last-move' },
        { square: to, type: 'last-move' },
      ]);
      
      if (chess.isCheck()) {
        const kingSquare = chess.turn() === 'w' 
          ? chess.board().flat().find(p => p?.type === 'k' && p.color === 'w')?.square
          : chess.board().flat().find(p => p?.type === 'k' && p.color === 'b')?.square;
        if (kingSquare) {
          setHighlights(prev => [...prev, { square: kingSquare, type: 'check' }]);
        }
      }
      
      return move;
    }
    return null;
  }, []);

  const handleSquareClick = useCallback((square: string) => {
    const chess = chessRef.current;
    
    if (selectedSquare === null) {
      // Select piece if it's the current player's turn
      const piece = chess.get(square as any);
      if (piece && piece.color === chess.turn()) {
        setSelectedSquare(square);
        const moves = chess.moves({ square: square as any, verbose: true });
        setLegalMoves(moves.map(m => m.to));
        setHighlights(prev => [...prev, { square, type: 'selected' as const }, ...moves.map(m => ({ square: m.to, type: 'legal' as const }))]);
      }
    } else if (selectedSquare === square) {
      // Deselect on double-click same square
      setSelectedSquare(null);
      setLegalMoves([]);
      setHighlights(prev => prev.filter(h => h.type !== 'selected' && h.type !== 'legal'));
    } else {
      // Check if clicking a different own piece - allow flexible selection change
      const piece = chess.get(square as any);
      if (piece && piece.color === chess.turn()) {
        // Switch selection to new piece
        setSelectedSquare(square);
        const moves = chess.moves({ square: square as any, verbose: true });
        setLegalMoves(moves.map(m => m.to));
        setHighlights(prev => prev.filter(h => h.type !== 'selected' && h.type !== 'legal'));
        setHighlights(prev => [...prev, { square, type: 'selected' as const }, ...moves.map(m => ({ square: m.to, type: 'legal' as const }))]);
        return;
      }
      
      // Try to make move
      const move = makeMove(selectedSquare, square);
      if (move) {
        setSelectedSquare(null);
        setLegalMoves([]);
        setHighlights(prev => prev.filter(h => h.type !== 'selected' && h.type !== 'legal'));
        
        // Handle premove if it's opponent's turn and we have a premove
        if (premoveRef.current && chess.turn() !== move.color) {
          const premoveMove = premoveRef.current;
          setTimeout(() => {
            const currentTurn = chessRef.current.turn();
            const premoveColor = premoveMove.from[1] === '1' || premoveMove.from[1] === '8' ? 'w' : 'b';
            if (currentTurn === premoveColor) {
              makeMove(premoveMove.from, premoveMove.to, premoveMove.promotion);
            }
          }, 50);
        }
        
        // Switch clock after move
        if (timeControl) {
          const newActiveColor = chess.turn() === 'w' ? 'w' : 'b';
          setClockState(prev => ({
            ...prev,
            activeColor: newActiveColor,
            isRunning: true,
            lastUpdate: Date.now(),
            // Add increment to the player who just moved
            whiteTime: newActiveColor === 'w' 
              ? prev.whiteTime + timeControl.increment * 1000 
              : prev.whiteTime,
            blackTime: newActiveColor === 'b' 
              ? prev.blackTime + timeControl.increment * 1000 
              : prev.blackTime,
          }));
        }
      } else {
        // Illegal move - try selecting new piece if it's own piece, otherwise deselect
        const piece = chess.get(square as any);
        if (piece && piece.color === chess.turn()) {
          setSelectedSquare(square);
          const moves = chess.moves({ square: square as any, verbose: true });
          setLegalMoves(moves.map(m => m.to));
          setHighlights(prev => prev.filter(h => h.type !== 'selected' && h.type !== 'legal'));
          setHighlights(prev => [...prev, { square, type: 'selected' as const }, ...moves.map(m => ({ square: m.to, type: 'legal' as const }))]);
        } else {
          setSelectedSquare(null);
          setLegalMoves([]);
          setHighlights(prev => prev.filter(h => h.type !== 'selected' && h.type !== 'legal'));
        }
      }
    }
  }, [selectedSquare, makeMove, timeControl]);

  const setPremoveMove = useCallback((from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => {
    // Validate premove is legal for when it becomes our turn
    // We can't easily test this, so just store it
    const premove: Premove = { from, to, promotion };
    premoveRef.current = premove;
    setPremove(premove);
    setHighlights(prev => [...prev.filter(h => h.type !== 'premove'), { square: from, type: 'premove' as const }, { square: to, type: 'premove' as const }]);
  }, []);

  const clearPremove = useCallback(() => {
    premoveRef.current = null;
    setPremove(null);
    setHighlights(prev => prev.filter(h => h.type !== 'premove'));
  }, []);

  const undoMove = useCallback(() => {
    const chess = chessRef.current;
    const move = chess.undo();
    if (move) {
      updateGameState();
      setHighlights(prev => prev.filter(h => h.type !== 'last-move'));
      clearPremove();
    }
    return move;
  }, [updateGameState, clearPremove]);

  const resetGame = useCallback((fen?: string) => {
    chessRef.current = new Chess(fen);
    startingFenRef.current = chessRef.current.fen();
    updateGameState();
    setSelectedSquare(null);
    setLegalMoves([]);
    setHighlights([]);
    setPremove(null);
    premoveRef.current = null;
    setLastMove(null);
  }, [updateGameState]);

  const loadFen = useCallback((fen: string) => {
    try {
      chessRef.current.load(fen);
      startingFenRef.current = chessRef.current.fen();
      updateGameState();
      setSelectedSquare(null);
      setLegalMoves([]);
      setHighlights([]);
      setPremove(null);
      premoveRef.current = null;
      setLastMove(null);
      return true;
    } catch {
      return false;
    }
  }, [updateGameState]);

  const getLegalMovesForSquare = useCallback((square: string) => {
    return chessRef.current.moves({ square: square as any, verbose: true }).map(m => m.to);
  }, []);

  const isSquareAttacked = useCallback((square: string, color: 'w' | 'b') => {
    return chessRef.current.isAttacked(square as any, color);
  }, []);

  // Clock control functions
  const startClock = useCallback(() => {
    if (!timeControl) return;
    const chess = chessRef.current;
    setClockState(prev => ({
      ...prev,
      activeColor: chess.turn() === 'w' ? 'w' : 'b',
      isRunning: true,
      lastUpdate: Date.now(),
    }));
  }, [timeControl]);

  const pauseClock = useCallback(() => {
    setClockState(prev => ({
      ...prev,
      isRunning: false,
    }));
  }, []);

  const resumeClock = useCallback(() => {
    if (!timeControl || gameState.gameOver) return;
    setClockState(prev => ({
      ...prev,
      isRunning: true,
      lastUpdate: Date.now(),
    }));
  }, [timeControl, gameState.gameOver]);

  const resetClock = useCallback(() => {
    if (!timeControl) return;
    const initialTime = timeControl.initialTime * 1000;
    setClockState({
      whiteTime: initialTime,
      blackTime: initialTime,
      activeColor: 'w',
      isRunning: false,
      lastUpdate: Date.now(),
    });
  }, [timeControl]);

  // Handle clock tick
  useEffect(() => {
    if (!timeControl || !clockState.isRunning || !clockState.activeColor || gameState.gameOver) {
      if (clockIntervalRef.current) {
        clearInterval(clockIntervalRef.current);
        clockIntervalRef.current = null;
      }
      return;
    }

    clockIntervalRef.current = window.setInterval(() => {
      const now = Date.now();
      const elapsed = now - clockState.lastUpdate;
      
      setClockState(prev => {
        const activeTime = clockState.activeColor === 'w' ? prev.whiteTime : prev.blackTime;
        const newActiveTime = Math.max(0, activeTime - elapsed);
        
        const newClockState = {
          ...prev,
          whiteTime: clockState.activeColor === 'w' ? newActiveTime : prev.whiteTime,
          blackTime: clockState.activeColor === 'b' ? newActiveTime : prev.blackTime,
          lastUpdate: now,
        };
        
        if (newActiveTime <= 0) {
          // Time up - handled by parent
          newClockState.isRunning = false;
        }
        
        return newClockState;
      });
    }, 100);

    return () => {
      if (clockIntervalRef.current) {
        clearInterval(clockIntervalRef.current);
        clockIntervalRef.current = null;
      }
    };
  }, [clockState.isRunning, clockState.activeColor, clockState.lastUpdate, timeControl, gameState.gameOver]);

  return {
    gameState,
    selectedSquare,
    legalMoves,
    highlights,
    premove,
    lastMove,
    clockState,
    handleSquareClick,
    makeMove,
    setPremoveMove,
    clearPremove,
    undoMove,
    resetGame,
    loadFen,
    getLegalMovesForSquare,
    isSquareAttacked,
    chess: chessRef.current,
    startClock,
    pauseClock,
    resumeClock,
    resetClock,
  };
}