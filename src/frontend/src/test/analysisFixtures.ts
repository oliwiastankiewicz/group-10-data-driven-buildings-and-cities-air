import { chainCredit, connectedHours, comparisonMods, derive, getScenario, modsFor, nodes } from '../data/cityData';
import type { AnalysisQuery, ConnectivityResponse, ThermalResponse } from '../api/contracts';

// A fake HTTP-boundary fixture for UI interaction tests; no application fallback.
export function thermalFixture(query: AnalysisQuery): ThermalResponse {
  const mods = comparisonMods(query.activeInterventions, query.comparison);
  return {
    demo_data: true,
    source: 'Illustrative test HTTP fixture',
    state: derive(query.scenario, query.hour, query.threshold, mods),
    baseline: derive(query.scenario, query.hour, query.threshold),
    projected: derive(query.scenario, query.hour, query.threshold, modsFor(query.activeInterventions)),
    series: nodes.slice(0, 3).map((node, i) => ({
      name: node.name, color: ['#c65b4b', '#378b75', '#367e9b'][i],
      values: getScenario(query.scenario).curve.map((value) => value + node.shade + (mods.air ?? 0) + (mods.node ?? 0))
    })),
    air_profile: getScenario(query.scenario).curve.map((value) => value + (mods.air ?? 0))
  };
}


export function connectivityFixture(query: AnalysisQuery): ConnectivityResponse {
  const thermal = thermalFixture(query);
  const mods = comparisonMods(query.activeInterventions, query.comparison);
  const projected = modsFor(query.activeInterventions);
  const reached = new Set(['Home']);
  for (let i = 0; i < thermal.state.nodes.length; i++) {
    for (const route of thermal.state.routes.filter((route) => route.passable)) {
      if (reached.has(route.from)) reached.add(route.to);
      if (reached.has(route.to)) reached.add(route.from);
    }
  }
  const ids = thermal.state.nodes.filter((node) => node.usable && reached.has(node.id)).map((node) => node.id);
  return {
    demo_data: true, source: thermal.source, state: thermal.state, baseline: thermal.baseline,
    projected: thermal.projected, air_profile: thermal.air_profile,
    connected_hours: connectedHours(query.scenario, query.threshold, mods),
    baseline_connected_hours: connectedHours(query.scenario, query.threshold),
    projected_connected_hours: connectedHours(query.scenario, query.threshold, projected),
    reachable_nodes: ids.length, reachable_node_ids: ids,
    chain_profile: Array.from({ length: 24 }, (_, hour) => chainCredit(query.scenario, hour, query.threshold, mods)),
    baseline_chain_profile: Array.from({ length: 24 }, (_, hour) => chainCredit(query.scenario, hour, query.threshold)),
    projected_chain_profile: Array.from({ length: 24 }, (_, hour) => chainCredit(query.scenario, hour, query.threshold, projected))
  };
}
