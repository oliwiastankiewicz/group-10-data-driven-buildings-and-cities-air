import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { createGame } from '../game/engine';
import '../styles/game.css';

export default function GameMode({ onExit }: { onExit: () => void }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const game = createGame(host);
    return game.destroy;
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onExit();
      } else if (event.key === 'Tab') {
        const host = hostRef.current;
        if (!host) return;
        const buttons = host.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        const focus = document.activeElement;
        if (!host.contains(focus) || focus === (event.shiftKey ? first : last)) {
          event.preventDefault();
          (event.shiftKey ? last : first)?.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onExit]);

  useLayoutEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const appRoot = document.getElementById('root');
    const wasInert = appRoot?.hasAttribute('inert');
    appRoot?.setAttribute('inert', '');
    closeRef.current?.focus({ preventScroll: true });

    return () => {
      document.body.style.overflow = previousOverflow;
      if (!wasInert) appRoot?.removeAttribute('inert');
    };
  }, []);

  return createPortal(
    <div
      ref={hostRef}
      className="game-mode"
      role="dialog"
      aria-modal="true"
      aria-label="Mario vs il Solleone game"
    >
      <header className="game-mode__top">
        <div>
          <h1>
            Mario vs. <em>il Solleone</em>
          </h1>
          <p className="game-mode__dataset">
            Game data: 8 July 2026, 15:00 · UTCI threshold 44.6&nbsp;°C · separate
            from the analysis model.
          </p>
        </div>
        <div className="game-mode__exit">
          <button aria-label="Game mode" aria-pressed="true" title="Exit game mode" onClick={onExit}>
            Game
          </button>
          <button ref={closeRef} aria-label="Close game mode" onClick={onExit}>
            Back to Open City
          </button>
        </div>
      </header>

      <div className="game-mode__wrap">
        <div className="game-mode__stage">
          <canvas
            data-game="canvas"
            width={1040}
            height={1120}
            aria-label="Game map of central Torino"
            tabIndex={-1}
          />
          <div data-game="overlay" className="game-mode__overlay" />
        </div>

        <section className="game-mode__box game-mode__play" aria-label="Play controls">
          <h2>Mario feels</h2>
          <div className="game-mode__hud">
            <div>
              <b data-game="feel">--</b>
              <span>°C UTCI</span>
            </div>
            <div>
              <b data-game="time">0.0</b>
              <span>seconds</span>
            </div>
            <div>
              <b data-game="distance">0</b>
              <span>metres</span>
            </div>
          </div>
          <div className="game-mode__meter">
            <i data-game="feel-bar" />
          </div>
          <div data-game="category" className="game-mode__category">
            Press Start to begin
          </div>
          <div className="game-mode__controls">
            <div className="game-mode__pad">
              <button data-k="up" aria-label="Up">
                ▲
              </button>
              <button data-k="left" aria-label="Left">
                ◀
              </button>
              <button data-k="down" aria-label="Down">
                ▼
              </button>
              <button data-k="right" aria-label="Right">
                ▶
              </button>
            </div>
            <div className="game-mode__play-buttons">
              <button data-game="start" disabled>Start</button>
              <button data-game="data-toggle" className="alt" disabled>
                Show heat data
              </button>
              <button data-game="mute" className="alt" aria-pressed="false">
                Sound on
              </button>
            </div>
          </div>
          <p className="game-mode__keys">
            Arrows or WASD to walk · Space to start · R to retry
          </p>
        </section>

        <aside className="game-mode__guide" aria-label="Mission and legend">
          <div className="game-mode__box">
            <h2>Mission</h2>
            <p>
              Mario is on the hill at <b>X</b> (Monte dei Cappuccini) and has a
              gig at <b>O</b>, the jazz club in Piazzale Valdo Fusi. Every
              burning sun marks a heat island. Touch one and Mario is grilled.
            </p>
          </div>

          <div className="game-mode__box game-mode__legend">
            <h2>Legend</h2>
            <div>
              <span>36 °C</span>
              <span className="game-mode__ramp" />
              <span>46.6 °C</span>
            </div>
            <div>
              <canvas
                data-game="legend-sun"
                width={16}
                height={16}
                aria-hidden="true"
              />
              <span>
                Heat island: feels like{' '}
                <span data-game="legend-threshold">44.6</span> °C or more
              </span>
            </div>
            <div>
              <span className="game-mode__swatch" style={{ color: '#e2483a' }}>
                X
              </span>
              <span>Start on the hill</span>
            </div>
            <div>
              <span className="game-mode__swatch" style={{ color: '#1f5fbf' }}>
                O
              </span>
              <span>Cool Jazz Club, the goal</span>
            </div>
          </div>
        </aside>
      </div>

      <section className="game-mode__band">
        <h2>Every sun comes from the data</h2>
        <div className="game-mode__facts" data-game="facts" />
      </section>
      <footer className="game-mode__footer">
        Data is important. Memorize it.
      </footer>
    </div>,
    document.body
  );
}
