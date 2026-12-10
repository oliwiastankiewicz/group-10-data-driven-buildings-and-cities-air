import { chainCredit, connectedHours, comparisonMods, derive, getScenario, interventions, modsFor, nodes } from '../data/cityData';
import type { AnalysisQuery, ConnectivityResponse, InterventionsResponse, ThermalResponse } from '../api/contracts';

// A fake HTTP-boundary fixture for UI interaction tests; no application fallback.
export function thermalFixture(query: AnalysisQuery): ThermalResponse {
  const mods = comparisonMods(query.activeInterventions, query.comparison);
  return {
    demo_data: true,
    mods: { air: 0, route: 0, node: 0, sample: 0, ...mods },
    source: 'Illustrative test HTTP fixture',
    state: derive(query.scenario, query.hour, query.threshold, mods),
    baseline: derive(query.scenario, query.hour, query.threshold),
    projected: derive(query.scenario, query.hour, query.threshold, modsFor(query.activeInterventions)),
    series: nodes.slice(0, 3).map((node, i) => ({
      name: node.name, color: ['#c65b4b', '#378b75', '#367e9b'][i],
      values: getScenario(query.scenario).curve.map((value) => value + (mods.air ?? 0) + node.shade + (mods.node ?? 0))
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
    demo_data: true, mods: thermal.mods, source: thermal.source, state: thermal.state, baseline: thermal.baseline,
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


export function interventionsFixture(query: AnalysisQuery): InterventionsResponse {
  const connectivity = connectivityFixture(query);
  return {
    ...connectivity,
    catalogue: interventions.map((item) => ({ ...item })),
    estimated_cost_eur: interventions.filter((item) => query.activeInterventions.includes(item.id))
      .reduce((sum, item) => sum + Number(item.cost.replace(/[^\d.]/g, '')) * (item.cost.includes('M') ? 1000000 : 1000), 0),
    baseline_air_profile: [...getScenario(query.scenario).curve],
    projected_air_profile: getScenario(query.scenario).curve.map((value) => value + (modsFor(query.activeInterventions).air ?? 0))
  };
}
