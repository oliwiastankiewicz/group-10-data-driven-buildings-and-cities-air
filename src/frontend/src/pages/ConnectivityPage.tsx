import { useState } from 'react';
import { HourStrip } from '../components/AnalysisCharts';
import { Timeline } from '../components/Timeline';
import { chainCredit, connectedHours, derive, home } from '../data/cityData';
import { hourLabel, useAppState } from '../state/AppContext';

export function ConnectivityPage() {
  const { scenario, hour, threshold, temperature, unit } = useAppState();
  const [selected, setSelected] = useState('r1');
  const [showRoutes, setShowRoutes] = useState(true);
  const [showBarriers, setShowBarriers] = useState(true);
  const d = derive(scenario, hour, threshold);
  const corridor = d.routes.find((r) => r.id === selected)!;
  const visible = d.routes.filter((r) =>
    r.passable ? showRoutes : showBarriers
  );
  const reached = new Set(['Home']);
  for (let i = 0; i < d.nodes.length; i++)
    d.routes
      .filter((r) => r.passable)
      .forEach((r) => {
        if (reached.has(r.from)) reached.add(r.to);
        if (reached.has(r.to)) reached.add(r.from);
      });
  const point = (x: number, z: number) => `${(x + 62) * 5},${(z + 50) * 4}`;
  return (
    <main className="workspace workspace--wide workspace--headed" id="main">
      <div className="pagehead">
        <div>
          <h1>Connectivity</h1>
          <p>
            A cool space only helps if you can reach it. Inspect the routes that
            hold and the heat barriers that break the chain.
          </p>
        </div>
        <span className="chip">{hourLabel(hour)}</span>
      </div>
      <div className="stage">
        <div className="network-canvas">
          <svg
            viewBox="0 0 620 440"
            role="group"
            aria-label="Cooling corridor network"
          >
            <rect width="620" height="440" fill="#EFECE3" />
            {visible.map((r) => (
              <g
                key={r.id}
                role="button"
                tabIndex={0}
                aria-label={`Select ${r.label}`}
                aria-pressed={selected === r.id}
                onClick={() => setSelected(r.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelected(r.id);
                  }
                }}
              >
                <polyline
                  data-route={r.id}
                  points={r.path.map(([x, z]) => point(x, z)).join(' ')}
                  fill="none"
                  stroke={r.passable ? '#378B75' : '#C65B4B'}
                  strokeWidth={selected === r.id ? 8 : 4}
                  strokeDasharray={r.passable ? undefined : '9 5'}
                />
                <title>
                  {r.label}: {r.passable ? 'open' : 'heat barrier'}
                </title>
              </g>
            ))}
            {d.nodes.map((n) => (
              <g key={n.id}>
                <circle
                  cx={(n.x + 62) * 5}
                  cy={(n.z + 50) * 4}
                  r="6"
                  fill={reached.has(n.id) && n.usable ? '#378B75' : '#C8A75E'}
                />
                <text
                  x={(n.x + 62) * 5 + 10}
                  y={(n.z + 50) * 4 - 10}
                  fontSize="10"
                  fill="#193F3B"
                >
                  {n.name}
                </text>
              </g>
            ))}
            <circle
              cx={(home.x + 62) * 5}
              cy={(home.z + 50) * 4}
              r="8"
              fill="#193F3B"
            />
            <text
              x={(home.x + 62) * 5 - 12}
              y={(home.z + 50) * 4 - 15}
              fontSize="12"
            >
              HOME
            </text>
          </svg>
          <div className="legend-inline">
            <span>
              <i style={{ background: '#378B75' }} />
              Open route
            </span>
            <span>
              <i style={{ background: '#C65B4B' }} />
              Heat barrier
            </span>
          </div>
        </div>
        <Timeline />
        <section className="chartcard">
          <HourStrip
            label="Home → Piazza → Park"
            values={Array.from({ length: 24 }, (_, h) =>
              chainCredit(scenario, h, threshold)
            )}
          />
        </section>
      </div>
      <aside className="panel">
        <div className="panel__head">
          <div>
            <span className="kicker">Cooling network</span>
            <h2>Route inspection</h2>
          </div>
        </div>
        <section className="psec">
          <p>
            {d.passableRoutes} / {d.routes.length} routes open · {d.barriers}{' '}
            heat barriers
          </p>
          <p>
            {d.nodes.filter((n) => reached.has(n.id) && n.usable).length}{' '}
            cooling spaces reachable from home
          </p>
          <p>
            {connectedHours(scenario, threshold).toFixed(1)} connected outdoor
            hours
          </p>
          <p className="note">
            Reachability follows open routes from Home; disconnected cool spaces
            are excluded.
          </p>
        </section>
        <section className="psec">
          <span className="kicker">Network filters</span>
          <label className="preference">
            <input
              type="checkbox"
              checked={showRoutes}
              onChange={(e) => setShowRoutes(e.target.checked)}
            />
            Open routes
          </label>
          <label className="preference">
            <input
              type="checkbox"
              checked={showBarriers}
              onChange={(e) => setShowBarriers(e.target.checked)}
            />
            Heat barriers
          </label>
        </section>
        <section className="psec">
          <label htmlFor="corridor" className="kicker">
            Corridor
          </label>
          <select
            id="corridor"
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
          >
            {d.routes.map((r) => (
              <option value={r.id} key={r.id}>
                {r.label}
              </option>
            ))}
          </select>
          <h3>{corridor.name}</h3>
          <p>
            {corridor.length.toLocaleString()} m · {temperature(corridor.temp)}{' '}
            °{unit}
          </p>
          <span
            className={
              corridor.passable ? 'chip chip--good' : 'chip chip--warn'
            }
          >
            {corridor.passable ? 'Open' : 'Heat barrier'}
          </span>
          <p className="note">
            Threshold: {temperature(threshold)} °{unit}. Route temperature
            includes the corridor exposure offset.
          </p>
        </section>
        <section className="psec">
          <span className="kicker">Corridor status · {hourLabel(hour)}</span>
          <table className="data-table">
            <thead>
              <tr>
                <th>Route</th>
                <th>°{unit}</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {d.routes.map((r) => (
                <tr key={r.id}>
                  <td>
                    <button
                      className="text-button"
                      aria-pressed={r.id === selected}
                      onClick={() => setSelected(r.id)}
                    >
                      {r.label}
                    </button>
                  </td>
                  <td>{temperature(r.temp)}</td>
                  <td>{r.passable ? 'Open' : 'Cut'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </aside>
    </main>
  );
}
