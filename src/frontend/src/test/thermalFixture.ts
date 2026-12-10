import { comparisonMods, derive, getScenario, modsFor, nodes } from '../data/cityData';
import type { AnalysisQuery, ThermalResponse } from '../api/contracts';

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
