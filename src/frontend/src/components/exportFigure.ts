import { presentationColors, SERIES_COLORS } from './mapPresentation';
import type { ConnectivityResponse, InterventionsResponse, ThermalResponse } from '../api/contracts';
import {
  comparisonMods,
  type Comparison,
  connectedHours,
  dayProfile,
  derive,
  getScenario,
  interventions,
  modsFor,
  nodeDayProfile,
  nodes,
  type ScenarioMods
} from '../data/cityData';
import { hourLabel } from '../state/AppContext';
import type { AnalysisMode } from './Workspace';

export interface FigureOptions {
  colorblind?: boolean;
  highContrast?: boolean;
  thermal?: ThermalResponse;
  connectivity?: ConnectivityResponse;
  planning?: InterventionsResponse;
  comparison?: Comparison;
  mode: AnalysisMode;
  scenario: string;
  hour: number;
  threshold: number;
  unit: 'C' | 'F';
  activeInterventions: string[];
  showOpenRoutes?: boolean;
  showBarriers?: boolean;
}

// Generate from explicit analysis state: export must not depend on visible panels.
export function buildFigure(options: FigureOptions): string {
  const { mode, scenario, hour, threshold, unit, activeInterventions } =
    options;
  const colors = presentationColors(Boolean(options.highContrast), Boolean(options.colorblind));
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 640 460');
  const add = (
    name: string,
    attrs: Record<string, string | number>,
    text?: string
  ) => {
    const el = document.createElementNS(svg.namespaceURI, name);
    Object.entries(attrs).forEach(([key, value]) =>
      el.setAttribute(key, String(value))
    );
    if (text) el.textContent = text;
    svg.appendChild(el);
    return el;
  };
  const label = (text: string, x: number, y: number, size = 12) =>
    add(
      'text',
      { x, y, fill: '#293d37', 'font-size': size, 'font-family': 'sans-serif' },
      text
    );
  const temperature = (c: number) =>
    `${(unit === 'F' ? (c * 9) / 5 + 32 : c).toFixed(1)} °${unit}`;
  const title = mode[0].toUpperCase() + mode.slice(1);
  add('rect', { width: 640, height: 460, fill: '#fff' });
  add('title', {}, `Open City · ${title}`);
  label(`Open City / ${title}`, 24, 28, 18);
  label(
    `${options.thermal?.state.scenario.label ?? options.connectivity?.state.scenario.label ?? options.planning?.state.scenario.label ?? getScenario(scenario).label} · ${hourLabel(hour)} · Threshold ${temperature(threshold)}`,
    24,
    52
  );
  const comparison = activeInterventions.length
    ? (options.comparison ?? 'after')
    : 'before';
  const mods = options.thermal?.mods ?? options.connectivity?.mods ?? options.planning?.mods ?? comparisonMods(activeInterventions, comparison);
  const remote = mode === 'thermal' ? options.thermal : mode === 'connectivity' ? options.connectivity : options.planning;
  const d = remote?.state ?? derive(scenario, hour, threshold, mods);
  label(
    `Comparison: ${comparison === 'before' ? 'Before' : 'After'} · Air ${temperature(d.air)} · Usable ${Math.round(d.usableShare * 100)}%`,
    24,
    72,
    11
  );
  label('Sample data — no live measurements', 24, 90, 9);
  if (mode === 'connectivity') {
    const point = (x: number, z: number) =>
      `${45 + (x + 62) * 4.4},${92 + (z + 50) * 2.5}`;
    d.routes
      .filter((r) =>
        r.passable
          ? options.showOpenRoutes !== false
          : options.showBarriers !== false
      )
      .forEach((r) => {
        add('polyline', {
          points: r.path.map(([x, z]) => point(x, z)).join(' '),
          fill: 'none',
          stroke: r.passable ? colors.route : colors.barrier,
          'stroke-width': 3,
          'stroke-dasharray': r.passable ? '' : '7 4'
        });
      });
    d.nodes.forEach((n) => {
      const x = 45 + (n.x + 62) * 4.4,
        y = 92 + (n.z + 50) * 2.5;
      add('circle', {
        cx: x,
        cy: y,
        r: 5,
        fill: n.usable ? colors.route : colors.barrier
      });
      label(n.name, x + 7, y - 7, 9);
    });
    label('Solid: open route · Dashed: heat barrier', 24, 390, 11);
    label(
      `${d.passableRoutes}/${d.routes.length} routes open · ${(options.planning?.connected_hours ?? options.connectivity?.connected_hours ?? connectedHours(scenario, threshold, mods)).toFixed(1)} connected hours`,
      24,
      420
    );
    if (options.connectivity) label(`${options.connectivity.reachable_nodes} cooling spaces reachable from Home`, 24, 442, 11);
  } else {
    const thermalSeries = (profileMods: ScenarioMods = {}) =>
      nodes.slice(0, 3).map((node, i) => ({
        name: node.name,
        color: ['#c65b4b', '#378b75', '#367e9b'][i],
        values: nodeDayProfile(scenario, node, profileMods)
      }));
    const projectedMods = modsFor(activeInterventions);
    const thermal = mode === 'thermal';
    const before = thermal
      ? (comparison === 'before' && options.thermal?.series ? options.thermal.series : thermalSeries())
      : [{
          name: 'Before',
          color: '#c65b4b',
          values: options.planning?.baseline_air_profile ?? dayProfile(scenario, threshold).map((p) => p.air)
        }];
    const after = thermal
      ? (comparison === 'after' && options.thermal?.series ? options.thermal.series : thermalSeries(projectedMods))
      : [{
          name: 'After',
          color: '#378b75',
          values: options.planning?.projected_air_profile ?? dayProfile(scenario, threshold, projectedMods).map((p) => p.air)
        }];
    const allSeries = [...before, ...after];
    const plottedSeries = thermal
      ? (comparison === 'before' ? before : after)
      : allSeries;
    // Include both sets of temperatures so separately exported comparisons share a scale.
    const values = allSeries.flatMap((s) => s.values);
    const low = Math.min(14, Math.min(...values) - 1);
    const high = Math.max(44, Math.max(...values) + 1);
    const plotTop = 110;
    const plotBottom = 350;
    const y = (t: number) =>
      plotBottom - ((t - low) / (high - low)) * (plotBottom - plotTop);
    for (let t = Math.ceil(low / 5) * 5; t <= high; t += 5) {
      add('line', { x1: 60, x2: 610, y1: y(t), y2: y(t), stroke: '#e1e6df' });
      label(temperature(t), 4, y(t) + 3, 10);
    }
    [0, 6, 12, 18, 24].forEach((h) =>
      label(`${String(h).padStart(2, '0')}:00`, 45 + (h / 24) * 550, 374, 10)
    );
    add('line', {
      x1: 60,
      x2: 610,
      y1: y(threshold),
      y2: y(threshold),
      stroke: '#293d37',
      'stroke-dasharray': '4 3'
    });
    plottedSeries.forEach((s, i) => {
      add('polyline', {
        points: s.values
          .map((t, h) => `${60 + (h / 24) * 550},${y(t)}`)
          .join(' '),
        fill: 'none',
        stroke: options.colorblind || options.highContrast ? SERIES_COLORS[i % SERIES_COLORS.length] : s.color,
        'stroke-dasharray': options.colorblind || options.highContrast ? ['', '7 3', '2 3'][i % 3] : '',
        'stroke-width':
          mode === 'interventions' && s.name.toLowerCase() !== comparison
            ? 1
            : 2,
        'aria-label': s.name,
        'aria-current': String(
          mode !== 'interventions' || s.name.toLowerCase() === comparison
        )
      });
      add('rect', {
        x: 24 + i * 205,
        y: 397,
        width: 8,
        height: 8,
        fill: options.colorblind || options.highContrast ? SERIES_COLORS[i % SERIES_COLORS.length] : s.color
      });
      label(s.name, 38 + i * 205, 405, 10);
    });
    add('line', {
      x1: 60 + (hour / 24) * 550,
      x2: 60 + (hour / 24) * 550,
      y1: plotTop,
      y2: plotBottom,
      stroke: '#293d37'
    });
    if (mode === 'interventions') {
      add(
        'desc',
        {},
        (options.planning?.catalogue ?? interventions)
          .filter((i) => activeInterventions.includes(i.id))
          .map((i) => i.title)
          .join('; ') || 'No interventions selected'
      );
      label(
        `${activeInterventions.length} interventions · ${d.accessibleNodes} usable spaces · ${(options.planning?.connected_hours ?? options.connectivity?.connected_hours ?? connectedHours(scenario, threshold, mods)).toFixed(1)} connected hours`,
        24,
        438,
        11
      );
      if (options.planning) label(`Illustrative cost estimate: ${new Intl.NumberFormat('en', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(options.planning.estimated_cost_eur)}`, 24, 455, 9);
    }
  }
  return new XMLSerializer().serializeToString(svg);
}

export function downloadFigure(options: FigureOptions): void {
  const url = URL.createObjectURL(
    new Blob([buildFigure(options)], { type: 'image/svg+xml' })
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = `open-city_${options.mode}_${options.comparison ?? (options.activeInterventions.length ? 'after' : 'before')}_${hourLabel(options.hour).replace(':', '')}.svg`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
