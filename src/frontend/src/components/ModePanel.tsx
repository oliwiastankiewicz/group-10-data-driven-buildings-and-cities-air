import type { ConnectivityResponse, InterventionsResponse, ThermalResponse } from '../api/contracts';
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
  thermal?: ThermalResponse;
  connectivity?: ConnectivityResponse;
  planning?: InterventionsResponse;
  selectionKind: 'node' | 'route' | null;
  mode: AnalysisMode;
  selectedNode: string | null;
  selectNode: (id: string | null) => void;
  selectedRoute: string;
  selectRoute: (id: string) => void;
  openRoutes: boolean;
  setOpenRoutes: (show: boolean) => void;
}

export function ModePanel({
  thermal,
  connectivity,
  planning,
  mode,
  selectionKind,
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
    toggleLayer,
    activeMods
  } = useAppState();
  const remote = mode === 'thermal' ? thermal : mode === 'connectivity' ? connectivity : planning;
  const catalogue = planning?.catalogue ?? interventions;
  const mods = remote?.mods ?? activeMods;
  const projectedMods = modsFor(active);
  const projected = remote ? remote.projected : derive(scenario, hour, threshold, projectedMods);
  const baseline = remote ? remote.baseline : derive(scenario, hour, threshold);
  const d = remote ? remote.state : derive(scenario, hour, threshold, mods);
  const node = d.nodes.find((n) => n.id === selectedNode);
  const route = d.routes.find((r) => r.id === selectedRoute)!;
  const hours = planning?.connected_hours ?? connectivity?.connected_hours ?? connectedHours(scenario, threshold, mods);
  const series = mode === 'thermal' && thermal ? thermal.series : [nodes[0], nodes[1], nodes[2]].map((n, i) => ({
    name: n.name,
    color: ['#C65B4B', '#378B75', '#367E9B'][i],
    values: getScenario(scenario).curve.map(
      (t) => t + n.shade + (mods.air ?? 0) + (mods.node ?? 0)
    )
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
  const selectionReadout = (
    <>
      {selectionKind === 'node' && node && (
        <div className="selection-readout">
          <strong>{node.name}</strong>
          <span>
            {temperature(node.temp)} °{unit} ·{' '}
            {node.usable ? 'Usable' : 'Above threshold'}
          </span>
        </div>
      )}
      {selectionKind === 'route' && (
        <div className="selection-readout">
          <strong>{route.name}</strong>
          <span>
            {route.length.toLocaleString()} m · {temperature(route.temp)} °{unit}
          </span>
          <span>{route.passable ? 'Open' : 'Heat barrier'}</span>
        </div>
      )}
    </>
  );

  return (
    <>
      {mode === 'thermal' && (
        <>
          <p className="mb-4 text-xs leading-relaxed text-[#626b66]">Illustrative data — no live measurements or calibrated model.</p>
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
          {selectionReadout}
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
        </>
      )}
      {mode === 'connectivity' && (
        <>
          <p className="mb-4 text-xs leading-relaxed text-[#626b66]">Illustrative data — no validated pedestrian routing model.</p>
          <dl className="panel-metrics">
            <Metric
              label="Open routes"
              value={`${d.passableRoutes} / ${d.routes.length}`}
            />
            <Metric label="Connected hours" value={`${hours.toFixed(1)} h`} />
          </dl>
          <p className="panel-caption">
            {connectivity?.reachable_nodes ?? d.nodes.filter((n) => n.usable && reached.has(n.id)).length}{' '}
            cooling spaces reachable from Home
          </p>
          {selectionReadout}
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
        </>
      )}
      {mode === 'interventions' && (
        <>
          <p className="mb-4 text-xs leading-relaxed text-[#626b66]">Illustrative cooling effects and placeholder costs.</p>
          {selectionReadout}
          <div className="preset-row">
            <button onClick={() => setActive(['shade', 'link'])}>
              Quick shade
            </button>
            <button onClick={() => setActive(catalogue.map((i) => i.id))}>
              Select all
            </button>
            <button onClick={() => setActive([])}>Clear</button>
          </div>
          <div className="intervention-list">
            {catalogue.map((i) => (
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
              value={`${d.accessibleNodes} / ${d.nodes.length}`}
            />
            <Metric label="Connected hours" value={`${hours.toFixed(1)} h`} />
          </dl>
          <p className="panel-caption">
            {Math.round(d.usableShare * 100)}% usable public space
          </p>
        </>
      )}
      {active.length > 0 && (
        <p className="comparison-deltas">
          After − Before:{' '}
          {mode === 'thermal'
            ? `${((projected.air - baseline.air) * (unit === 'F' ? 1.8 : 1)).toFixed(1)} °${unit} · +${Math.round(projected.usableShare * 100) - Math.round(baseline.usableShare * 100)} pp usable`
            : mode === 'connectivity'
              ? `+${projected.passableRoutes - baseline.passableRoutes} open routes · +${((planning?.projected_connected_hours ?? connectivity?.projected_connected_hours ?? connectedHours(scenario, threshold, projectedMods)) - (planning?.baseline_connected_hours ?? connectivity?.baseline_connected_hours ?? connectedHours(scenario, threshold))).toFixed(1)} h`
              : `+${projected.accessibleNodes - baseline.accessibleNodes} spaces · +${((planning?.projected_connected_hours ?? connectivity?.projected_connected_hours ?? connectedHours(scenario, threshold, projectedMods)) - (planning?.baseline_connected_hours ?? connectivity?.baseline_connected_hours ?? connectedHours(scenario, threshold))).toFixed(1)} h`}
        </p>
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
              values={connectivity?.chain_profile ?? Array.from({ length: 24 }, (_, h) =>
                chainCredit(scenario, h, threshold, mods)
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
              values={planning?.baseline_chain_profile ?? Array.from({ length: 24 }, (_, h) =>
                chainCredit(scenario, h, threshold)
              )}
            />
            <HourStrip
              label="With selection"
              values={planning?.projected_chain_profile ?? Array.from({ length: 24 }, (_, h) =>
                chainCredit(scenario, h, threshold, projectedMods)
              )}
            />
            <ProfileChart
              title="Air temperature comparison"
              series={[
                {
                  name: 'Baseline',
                  color: '#C65B4B',
                  values: planning?.baseline_air_profile ?? dayProfile(scenario, threshold).map((p) => p.air)
                },
                {
                  name: 'With selection',
                  color: '#378B75',
                  values: planning?.projected_air_profile ?? dayProfile(scenario, threshold, projectedMods).map(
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
                planning?.estimated_cost_eur ?? catalogue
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
