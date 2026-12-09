import {
  chainCredit,
  connectedHours,
  dayProfile,
  derive,
  getScenario,
  interventions,
  modsFor,
  nodes
} from '../data/cityData';
import { useAppState } from '../state/AppContext';
import { HourStrip, ProfileChart } from './AnalysisCharts';
import type { AnalysisMode } from './Workspace';

interface ModePanelProps {
  pickedKind?: 'node' | 'route' | null;
  mode: AnalysisMode;
  selectedNode: string | null;
  selectNode: (id: string | null) => void;
  selectedRoute: string;
  selectRoute: (id: string) => void;
  openRoutes: boolean;
  setOpenRoutes: (show: boolean) => void;
}

export function ModePanel({
  mode,
  pickedKind,
  selectedNode,
  selectNode,
  selectedRoute,
  selectRoute,
  openRoutes,
  setOpenRoutes
}: ModePanelProps) {
  const {
    scenario,
    hour,
    threshold,
    setThreshold,
    temperature,
    unit,
    activeInterventions: active,
    setActiveInterventions: setActive,
    layers,
    toggleLayer
  } = useAppState();
  const mods = mode === 'interventions' ? modsFor(active) : {};
  const baseline = derive(scenario, hour, threshold);
  const d = derive(scenario, hour, threshold, mods);
  const node = d.nodes.find((n) => n.id === selectedNode);
  const route = d.routes.find((r) => r.id === selectedRoute)!;
  const hours = connectedHours(scenario, threshold, mods);
  const series = [nodes[0], nodes[1], nodes[2]].map((n, i) => ({
    name: n.name,
    color: ['#C65B4B', '#378B75', '#367E9B'][i],
    values: getScenario(scenario).curve.map((t) => t + n.shade)
  }));
  const reached = new Set(['Home']);
  for (let i = 0; i < d.nodes.length; i++)
    d.routes
      .filter((r) => r.passable)
      .forEach((r) => {
        if (reached.has(r.from)) reached.add(r.to);
        if (reached.has(r.to)) reached.add(r.from);
      });
  const Metric = ({ label, value }: { label: string; value: string }) => (
    <div className="panel-metric">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );

  return (
    <>
      {mode === 'thermal' && (
        <>
          <dl className="panel-metrics">
            <Metric
              label="Air temperature"
              value={`${temperature(d.air)} °${unit}`}
            />
            <Metric
              label="Usable public space"
              value={`${Math.round(d.usableShare * 100)}%`}
            />
          </dl>
          <label className="field-label" htmlFor="threshold">
            Comfort threshold{' '}
            <span>
              {temperature(threshold)} °{unit}
            </span>
          </label>
          <input
            id="threshold"
            type="range"
            min="26"
            max="36"
            step="0.5"
            value={threshold}
            aria-valuetext={`${temperature(threshold)} °${unit}`}
            onChange={(e) => setThreshold(Number(e.target.value))}
          />
          <label className="field-label" htmlFor="location">
            Cooling location
          </label>
          <select
            id="location"
            value={selectedNode ?? ''}
            onChange={(e) => selectNode(e.target.value || null)}
          >
            <option value="">All cooling spaces</option>
            {d.nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name}
              </option>
            ))}
          </select>
          {pickedKind === 'route' ? (
            <div className="selection-readout">
              <strong>{route.name}</strong>
              <span>
                {route.length.toLocaleString()} m · {temperature(route.temp)} °
                {unit}
              </span>
              <span>{route.passable ? 'Open' : 'Heat barrier'}</span>
            </div>
          ) : (
            node && (
              <div className="selection-readout">
                <strong>{node.name}</strong>
                <span>
                  {temperature(node.temp)} °{unit} ·{' '}
                  {node.usable ? 'Usable' : 'Above threshold'}
                </span>
              </div>
            )
          )}
        </>
      )}
      {mode === 'connectivity' && (
        <>
          <dl className="panel-metrics">
            <Metric
              label="Open routes"
              value={`${d.passableRoutes} / ${d.routes.length}`}
            />
            <Metric label="Connected hours" value={`${hours.toFixed(1)} h`} />
          </dl>
          <p className="panel-caption">
            {d.nodes.filter((n) => n.usable && reached.has(n.id)).length}{' '}
            cooling spaces reachable from Home
          </p>
          <div className="filter-row">
            <label>
              <input
                type="checkbox"
                checked={openRoutes}
                onChange={(e) => setOpenRoutes(e.target.checked)}
              />
              Open routes
            </label>
            <label>
              <input
                type="checkbox"
                checked={layers.barriers}
                onChange={() => toggleLayer('barriers')}
              />
              Heat barriers
            </label>
          </div>
          <label className="field-label" htmlFor="corridor">
            Corridor
          </label>
          <select
            id="corridor"
            value={selectedRoute}
            onChange={(e) => selectRoute(e.target.value)}
          >
            {d.routes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
          {pickedKind === 'node' && node ? (
            <div className="selection-readout">
              <strong>{node.name}</strong>
              <span>
                {temperature(node.temp)} °{unit} ·{' '}
                {node.usable ? 'Usable' : 'Above threshold'}
              </span>
            </div>
          ) : (
            <div className="selection-readout">
              <strong>{route.name}</strong>
              <span>
                {route.length.toLocaleString()} m · {temperature(route.temp)} °
                {unit}
              </span>
              <span>{route.passable ? 'Open' : 'Heat barrier'}</span>
            </div>
          )}
        </>
      )}
      {mode === 'interventions' && (
        <>
          <div className="preset-row">
            <button onClick={() => setActive(['shade', 'link'])}>
              Quick shade
            </button>
            <button onClick={() => setActive(interventions.map((i) => i.id))}>
              Select all
            </button>
            <button onClick={() => setActive([])}>Clear</button>
          </div>
          <div className="intervention-list">
            {interventions.map((i) => (
              <label key={i.id}>
                <input
                  type="checkbox"
                  checked={active.includes(i.id)}
                  onChange={() =>
                    setActive(
                      active.includes(i.id)
                        ? active.filter((id) => id !== i.id)
                        : [...active, i.id]
                    )
                  }
                />
                <span>
                  <strong>{i.title}</strong>
                  <small>
                    {i.cost} · {i.effort}
                  </small>
                </span>
              </label>
            ))}
          </div>
          <dl className="panel-metrics">
            <Metric
              label="Usable spaces"
              value={`${baseline.accessibleNodes} → ${d.accessibleNodes}`}
            />
            <Metric
              label="Connected hours"
              value={`${connectedHours(scenario, threshold).toFixed(1)} → ${hours.toFixed(1)}`}
            />
          </dl>
          <p className="panel-caption">
            {Math.round(baseline.usableShare * 100)} →{' '}
            {Math.round(d.usableShare * 100)}% usable public space
          </p>
        </>
      )}
      {mode === 'interventions' && pickedKind === 'node' && node && (
        <div className="selection-readout">
          <strong>{node.name}</strong>
          <span>
            {temperature(node.temp)} °{unit} ·{' '}
            {node.usable ? 'Usable' : 'Above threshold'}
          </span>
        </div>
      )}
      {mode === 'interventions' && pickedKind === 'route' && (
        <div className="selection-readout">
          <strong>{route.name}</strong>
          <span>
            {route.length.toLocaleString()} m · {temperature(route.temp)} °
            {unit}
          </span>
          <span>{route.passable ? 'Open' : 'Heat barrier'}</span>
        </div>
      )}
      <details className="analysis-details">
        <summary>Details</summary>
        {mode === 'thermal' && (
          <>
            <ProfileChart title="Hourly temperatures" series={series} />
            {series.map((s) => (
              <div key={s.name}>
                <HourStrip
                  label={s.name}
                  values={s.values.map((v) => (v <= threshold ? 1 : 0))}
                />
                <p className="panel-caption">
                  {s.values.slice(0, 24).filter((v) => v <= threshold).length}{' '}
                  usable hours
                </p>
              </div>
            ))}
            <table>
              <caption>District zones</caption>
              <thead>
                <tr>
                  <th>Zone</th>
                  <th>°{unit}</th>
                  <th>Usable</th>
                </tr>
              </thead>
              <tbody>
                {Array.from(new Set(d.nodes.map((n) => n.area))).map((area) => {
                  const group = d.nodes.filter((n) => n.area === area);
                  return (
                    <tr key={area}>
                      <td>{area}</td>
                      <td>
                        {temperature(
                          group.reduce((sum, n) => sum + n.temp, 0) /
                            group.length
                        )}
                      </td>
                      <td>
                        {group.filter((n) => n.usable).length}/{group.length}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        )}
        {mode === 'connectivity' && (
          <>
            <HourStrip
              label="Home → Piazza → Park"
              values={Array.from({ length: 24 }, (_, h) =>
                chainCredit(scenario, h, threshold)
              )}
            />
            <table>
              <caption>Corridor status</caption>
              <thead>
                <tr>
                  <th>Corridor</th>
                  <th>°{unit}</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {d.routes.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <button
                        className="table-selection"
                        onClick={() => selectRoute(r.id)}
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
          </>
        )}
        {mode === 'interventions' && (
          <>
            <HourStrip
              label="Baseline"
              values={Array.from({ length: 24 }, (_, h) =>
                chainCredit(scenario, h, threshold)
              )}
            />
            <HourStrip
              label="With selection"
              values={Array.from({ length: 24 }, (_, h) =>
                chainCredit(scenario, h, threshold, mods)
              )}
            />
            <ProfileChart
              title="Air temperature comparison"
              series={[
                {
                  name: 'Baseline',
                  color: '#C65B4B',
                  values: dayProfile(scenario, threshold).map((p) => p.air)
                },
                {
                  name: 'With selection',
                  color: '#378B75',
                  values: dayProfile(scenario, threshold, mods).map(
                    (p) => p.air
                  )
                }
              ]}
            />
            <p className="panel-caption">
              Total estimate:{' '}
              {new Intl.NumberFormat('en', {
                style: 'currency',
                currency: 'EUR',
                notation: 'compact'
              }).format(
                interventions
                  .filter((i) => active.includes(i.id))
                  .reduce(
                    (sum, i) =>
                      sum +
                      Number(i.cost.replace(/[^\d.]/g, '')) *
                        (i.cost.includes('M') ? 1000000 : 1000),
                    0
                  )
              )}
            </p>
          </>
        )}
      </details>
    </>
  );
}
