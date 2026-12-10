import { SERIES_COLORS } from './mapPresentation';
import { hourLabel, useAppState } from '../state/AppContext';

export interface ProfileSeries {
  name: string;
  color: string;
  values: number[];
}
export function ProfileChart({
  series,
  title
}: {
  series: ProfileSeries[];
  title: string;
}) {
  const { hour, threshold, temperature, unit, colorblind, highContrast } = useAppState();
  const low = Math.min(20, ...series.flatMap((s) => s.values)) - 1;
  const high = Math.max(40, ...series.flatMap((s) => s.values)) + 1;
  const y = (v: number) => 154 - ((v - low) / (high - low)) * 132;
  return (
    <section className="chartcard">
      <div className="chartcard__head">
        <span className="kicker">{title}</span>
        <span className="mono">
          {hourLabel(hour)} · °{unit}
        </span>
      </div>
      <div className="chart" style={{ height: 180 }}>
        <svg viewBox="0 0 320 180" role="img" aria-label={title}>
          {[24, 28, 32, 36, 40].map((t) => (
            <g key={t}>
              <line className="gridline" x1="36" x2="306" y1={y(t)} y2={y(t)} />
              <text x="0" y={y(t)}>
                {temperature(t)}
              </text>
            </g>
          ))}
          {[0, 6, 12, 18, 24].map((h) => (
            <text key={h} x={36 + (h / 24) * 264} y="177" textAnchor="middle">
              {h === 24 ? '24:00' : hourLabel(h)}
            </text>
          ))}
          <line
            className="threshold"
            x1="36"
            x2="306"
            y1={y(threshold)}
            y2={y(threshold)}
          >
            <title>
              Comfort threshold {temperature(threshold)} °{unit}
            </title>
          </line>
          {series.map((s, index) => (
            <polyline
              key={s.name}
              fill="none"
              stroke={colorblind || highContrast ? SERIES_COLORS[index % SERIES_COLORS.length] : s.color}
              strokeDasharray={colorblind || highContrast ? [undefined, '7 3', '2 3'][index % 3] : undefined}
              strokeWidth="2"
              points={s.values
                .map((v, h) => `${36 + (h / 24) * 264},${y(v)}`)
                .join(' ')}
            >
              <title>{s.name}</title>
            </polyline>
          ))}
          <line
            className="cursor"
            x1={36 + (hour / 24) * 264}
            x2={36 + (hour / 24) * 264}
            y1="16"
            y2="154"
          />
        </svg>
      </div>
      <div className="legend-inline">
        {series.map((s, index) => (
          <span key={s.name}>
            <i style={colorblind || highContrast ? { background: 'none', borderTop: `2px ${index % 3 === 0 ? 'solid' : index % 3 === 1 ? 'dashed' : 'dotted'} ${SERIES_COLORS[index % SERIES_COLORS.length]}` } : { background: s.color }} />
            {s.name}
          </span>
        ))}
      </div>
    </section>
  );
}

export function HourStrip({
  label,
  values
}: {
  label: string;
  values: number[];
}) {
  const { hour, setHour } = useAppState();
  return (
    <div className="hour-profile">
      <span>{label}</span>
      <svg
        viewBox="0 0 480 24"
        role="group"
        aria-label={`${label} hourly availability`}
      >
        {values.slice(0, 24).map((v, h) => (
          <rect
            key={h}
            x={h * 20}
            width="19"
            height="24"
            fill={v >= 0.999 ? '#378B75' : v > 0 ? '#C8A75E' : '#EFC4A8'}
            stroke={Math.floor(hour) % 24 === h ? '#193F3B' : 'none'}
            role="button"
            tabIndex={0}
            aria-label={`${label} ${hourLabel(h)}: ${v >= 0.999 ? 'usable' : v > 0 ? 'partial' : 'above threshold'}`}
            onClick={() => setHour(h)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setHour(h);
              }
            }}
          >
            <title>{hourLabel(h)}</title>
          </rect>
        ))}
      </svg>
    </div>
  );
}
