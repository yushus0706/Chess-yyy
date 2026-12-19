import { useState, useEffect, useRef } from 'react';
import type { TimeControlConfig, ClockState } from '../types/chess';
import { TIME_CONTROL_PRESETS } from '../types/chess';
import './ChessClock.css';

interface ChessClockProps {
  timeControl: TimeControlConfig;
  clockState: ClockState;
  gameOver: boolean;
  currentTurn: 'w' | 'b';
  onTimeUp: (color: 'w' | 'b') => void;
  onPause?: () => void;
  onResume?: () => void;
}

export function ChessClock({
  clockState,
  gameOver,
  onPause,
  onResume,
}: ChessClockProps) {
  // Display time for smooth countdown animation
  // The authoritative clock logic lives in useChessGame hook
  const [displayTime, setDisplayTime] = useState({
    white: clockState.whiteTime,
    black: clockState.blackTime,
  });

  // Smooth animation: run a local interval to decrement display time
  // This provides smooth visual countdown between authoritative updates from the hook
  const animationRef = useRef<number | null>(null);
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
        const newActiveTime = Math.max(0, activeTime - 100); // Decrement by 100ms
        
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

  const formatTime = (ms: number): string => {
    const totalSeconds = Math.ceil(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const isWhiteActive = clockState.activeColor === 'w' && clockState.isRunning;
  const isBlackActive = clockState.activeColor === 'b' && clockState.isRunning;

  return (
    <div className="chess-clock" role="timer" aria-label="Game clock">
      <div className={`clock-panel black ${isBlackActive ? 'active' : ''}`}>
        <div className="clock-display" aria-label={`Black time: ${formatTime(displayTime.black)}`}>
          {formatTime(displayTime.black)}
        </div>
        <div className="clock-label">Black</div>
        {isBlackActive && <div className="clock-indicator" aria-hidden="true" />}
      </div>
      
      <div className="clock-separator">
        <button 
          className={`clock-toggle ${clockState.isRunning ? 'running' : 'paused'}`}
          onClick={() => {
            if (clockState.isRunning) {
              onPause?.();
            } else {
              onResume?.();
            }
          }}
          aria-label={clockState.isRunning ? 'Pause clock' : 'Resume clock'}
          disabled={gameOver}
        >
          {clockState.isRunning ? '⏸' : '▶'}
        </button>
      </div>
      
      <div className={`clock-panel white ${isWhiteActive ? 'active' : ''}`}>
        <div className="clock-display" aria-label={`White time: ${formatTime(displayTime.white)}`}>
          {formatTime(displayTime.white)}
        </div>
        <div className="clock-label">White</div>
        {isWhiteActive && <div className="clock-indicator" aria-hidden="true" />}
      </div>
    </div>
  );
}

interface TimeControlSelectorProps {
  selectedControl: TimeControlConfig;
  onChange: (control: TimeControlConfig) => void;
}

export function TimeControlSelector({ selectedControl, onChange }: TimeControlSelectorProps) {
  return (
    <div className="time-control-selector">
      <label htmlFor="time-control" className="visually-hidden">Time control</label>
      <select
        id="time-control"
        value={selectedControl.type}
        onChange={(e) => {
          const preset = TIME_CONTROL_PRESETS.find(p => p.type === e.target.value);
          if (preset) onChange(preset);
        }}
        className="time-control-select"
      >
        {TIME_CONTROL_PRESETS.map((preset, index) => (
          <option key={index} value={preset.type}>
            {preset.name}
          </option>
        ))}
      </select>
    </div>
  );
}

// PlayerClock component for player bars (top/bottom of board)
export interface PlayerClockProps {
  color: 'white' | 'black';
  time: number;
  isActive: boolean;
  label: string;
}

export function PlayerClock({ color, time, isActive, label }: PlayerClockProps) {
  const formatTime = (ms: number): string => {
    const totalSeconds = Math.ceil(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  return (
    <div className={`player-clock ${color} ${isActive ? 'active' : ''}`}>
      <div className="player-clock-time" aria-label={`${label} time: ${formatTime(time)}`}>
        {formatTime(time)}
      </div>
      <div className="player-clock-label">{label}</div>
      {isActive && <div className="player-clock-indicator" aria-hidden="true" />}
    </div>
  );
}

export default ChessClock;