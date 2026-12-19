import { useState } from 'react';
import type { FormEvent } from 'react';
import type { BotConfig, TimeControlConfig } from '../types/chess';
import { TIME_CONTROL_PRESETS } from '../types/chess';
import { BOT_PRESETS } from '../utils/botSystem';
import './HomePage.css';

type PlayerSide = 'white' | 'black' | 'random';

interface HomePageProps {
  onStartMatch: (config: { bot: BotConfig; timeControl: TimeControlConfig; side: PlayerSide }) => void;
  onStartTournament: () => void;
  onOpenReview: () => void;
  onOpenEditor: () => void;
}

export function HomePage({ onStartMatch, onStartTournament, onOpenReview, onOpenEditor }: HomePageProps) {
  const [setupOpen, setSetupOpen] = useState(false);
  const [botName, setBotName] = useState(BOT_PRESETS[2].name);
  const [timeControlName, setTimeControlName] = useState(TIME_CONTROL_PRESETS[2].name);
  const [side, setSide] = useState<PlayerSide>('white');

  const startMatch = (event: FormEvent) => {
    event.preventDefault();
    const bot = BOT_PRESETS.find((preset) => preset.name === botName) ?? BOT_PRESETS[2];
    const timeControl = TIME_CONTROL_PRESETS.find((preset) => preset.name === timeControlName) ?? TIME_CONTROL_PRESETS[2];
    onStartMatch({ bot, timeControl, side });
    setSetupOpen(false);
  };

  return (
    <main className="home-main">
      <section className="home-intro" aria-labelledby="home-title">
        <div className="home-kicker"><span className="home-kicker-mark" /> THE CHESS ROOM</div>
        <div className="home-intro-row">
          <div>
            <h2 id="home-title">Choose your game.</h2>
            <p>A quiet place to play, practice, and study.</p>
          </div>
          <div className="home-edition" aria-label="Chess studio">
            <span>EST.</span>
            <strong>64</strong>
            <span>STUDIO</span>
          </div>
        </div>
      </section>

      <section className="mode-grid" aria-label="Game modes">
        <button className="mode-card mode-card-play" onClick={() => setSetupOpen(true)}>
          <span className="mode-symbol" aria-hidden="true">♞</span>
          <span className="mode-card-copy">
            <span className="mode-eyebrow">ONE PLAYER</span>
            <strong>Play vs. Bots</strong>
            <span>Pick a strength, clock, and side.</span>
          </span>
          <span className="mode-arrow" aria-hidden="true">↗</span>
        </button>

        <button className="mode-card mode-card-tournament" onClick={onStartTournament}>
          <span className="mode-symbol" aria-hidden="true">♜</span>
          <span className="mode-card-copy">
            <span className="mode-eyebrow">FIVE-ROUND SERIES</span>
            <strong>Bot Tournament</strong>
            <span>Take on a rotating field of opponents.</span>
          </span>
          <span className="mode-arrow" aria-hidden="true">↗</span>
        </button>

        <div className="mode-card mode-card-disabled" aria-disabled="true">
          <span className="mode-symbol" aria-hidden="true">♙</span>
          <span className="mode-card-copy">
            <span className="mode-eyebrow">PLAYERS</span>
            <strong>Play Online</strong>
            <span>Challenge someone around the world.</span>
          </span>
          <span className="coming-soon">COMING SOON</span>
        </div>
      </section>

      <nav className="home-tools" aria-label="Chess tools">
        <span className="home-tools-label">STUDY TOOLS</span>
        <button className="home-tool-link" onClick={onOpenReview}>
          <span aria-hidden="true">⌕</span> Game review <span className="tool-arrow" aria-hidden="true">↗</span>
        </button>
        <button className="home-tool-link" onClick={onOpenEditor}>
          <span aria-hidden="true">▦</span> Position editor <span className="tool-arrow" aria-hidden="true">↗</span>
        </button>
      </nav>

      <div className="home-footnote"><span>64 SQUARES</span><span>·</span><span>ENDLESS POSSIBILITIES</span></div>

      {setupOpen && (
        <div className="setup-backdrop" onClick={() => setSetupOpen(false)}>
          <section className="setup-panel" role="dialog" aria-modal="true" aria-labelledby="setup-title" onClick={(event) => event.stopPropagation()}>
            <div className="setup-heading">
              <div>
                <span className="mode-eyebrow">NEW MATCH</span>
                <h2 id="setup-title">Set the board.</h2>
              </div>
              <button className="setup-close" type="button" aria-label="Close setup" onClick={() => setSetupOpen(false)}>×</button>
            </div>
            <form onSubmit={startMatch}>
              <label className="setup-field">
                <span>Opponent</span>
                <select value={botName} onChange={(event) => setBotName(event.target.value)}>
                  {BOT_PRESETS.map((preset) => <option key={preset.name} value={preset.name}>{preset.name} · {preset.elo} ELO</option>)}
                </select>
              </label>
              <label className="setup-field">
                <span>Time control</span>
                <select value={timeControlName} onChange={(event) => setTimeControlName(event.target.value)}>
                  {TIME_CONTROL_PRESETS.map((preset) => <option key={preset.name} value={preset.name}>{preset.name}</option>)}
                </select>
              </label>
              <fieldset className="side-picker">
                <legend>Your side</legend>
                {(['white', 'black', 'random'] as const).map((option) => (
                  <button key={option} type="button" className={side === option ? 'selected' : ''} aria-pressed={side === option} onClick={() => setSide(option)}>
                    {option === 'random' ? 'Random' : option[0].toUpperCase() + option.slice(1)}
                  </button>
                ))}
              </fieldset>
              <button className="setup-start" type="submit">Start game <span aria-hidden="true">→</span></button>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}