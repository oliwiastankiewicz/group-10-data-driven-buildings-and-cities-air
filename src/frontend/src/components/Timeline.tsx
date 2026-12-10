import { temperatureColor } from './mapPresentation';
import { useEffect, useRef, useState } from 'react';
import { getScenario } from '../data/cityData';
import { clamp, hourLabel, useAppState } from '../state/AppContext';

interface TimelineProps {
  airProfile?: number[] | null;
  caption?: string;
  showPlay?: boolean;
  paused?: boolean;
}

const TICKS = [0, 3, 6, 9, 12, 15, 18, 21, 24];

export function Timeline({
  caption = 'Local time · CET',
  airProfile,
  showPlay = true,
  paused = false
}: TimelineProps) {
  const { scenario, hour, setHour, activeMods, colorblind } = useAppState();
  const scn = getScenario(scenario);

  const [playing, setPlaying] = useState(false);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const hourRef = useRef(hour);

  useEffect(() => {
    hourRef.current = hour;
  }, [hour]);

  useEffect(() => {
    if (!playing || paused) return;

    let rafId = 0;
    let last = 0;

    const tick = (t: number) => {
      if (!last) last = t;
      if (t - last > 260) {
        last = t;
        const next = hourRef.current + 0.5;
        setHour(next > 24 ? 0 : next);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [playing, paused, setHour]);

  const updateFromClientX = (clientX: number) => {
    if (!trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
    setHour(ratio * 24);
  };

  const pct = (hour / 24) * 100;
  const label = hourLabel(hour);

  return (
    <div className="timeline">
      <div className="timeline__top">
        {showPlay && (
          <button
            type="button"
            className="timeline__play"
            aria-label={playing ? 'Pause' : 'Play through the day'}
            onClick={() => setPlaying((p) => !p)}
          >
            {playing ? (
              <svg width="8" height="10" viewBox="0 0 8 10" aria-hidden="true">
                <path d="M0 0h2.5v10H0zM5.5 0H8v10H5.5z" fill="currentColor" />
              </svg>
            ) : (
              <svg width="9" height="10" viewBox="0 0 9 10" aria-hidden="true">
                <path d="M0 0l9 5-9 5z" fill="currentColor" />
              </svg>
            )}
          </button>
        )}

        <div className="timeline__readout">
          <span className="mono">{label}</span>
          <span className="kicker">{caption}</span>
        </div>
      </div>

      <div
        ref={trackRef}
        className="timeline__track"
        role="slider"
        tabIndex={0}
        aria-label="Hour of day"
        aria-valuemin={0}
        aria-valuemax={24}
        aria-valuenow={hour}
        aria-valuetext={label}
        onPointerDown={(e) => {
          draggingRef.current = true;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          updateFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          updateFromClientX(e.clientX);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 1 : 0.5;
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
            setHour(hour + step);
            e.preventDefault();
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
            setHour(hour - step);
            e.preventDefault();
          } else if (e.key === 'Home') {
            setHour(0);
            e.preventDefault();
          } else if (e.key === 'End') {
            setHour(24);
            e.preventDefault();
          }
        }}
      >
        <div className="timeline__segs">
          {Array.from({ length: 24 }, (_, h) => (
            <i
              key={h}
              style={{
                background: airProfile === null ? '#dde1dd' : temperatureColor(
                  airProfile ? (airProfile[h] + airProfile[h + 1]) / 2 : (scn.curve[h] + scn.curve[h + 1]) / 2 + (activeMods.air ?? 0), colorblind
                ),
                opacity: 0.72
              }}
            />
          ))}
        </div>
        <div className="timeline__handle" style={{ left: `${pct}%` }}>
          <b>{label}</b>
        </div>
      </div>

      <div className="timeline__ticks">
        {TICKS.map((t) => (
          <span key={t} style={{ left: `${(t / 24) * 100}%` }}>
            {String(t).padStart(2, '0')}
          </span>
        ))}
      </div>
    </div>
  );
}
