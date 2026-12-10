import { apiClient } from './client';
import type { AnalysisQuery, ThermalResponse } from './contracts';

export async function fetchThermal(query: AnalysisQuery, signal?: AbortSignal): Promise<ThermalResponse> {
  const { data } = await apiClient.get<ThermalResponse>('/analysis/thermal', { signal, params: {
    scenario: query.scenario, hour: query.hour, threshold: query.threshold,
    interventions: [...query.activeInterventions].sort().join(','), comparison: query.comparison
  } });
  if (data.demo_data !== true || !data.source || !Number.isFinite(data.state?.air) ||
      !Array.isArray(data.state.nodes) || !data.state.nodes.length || !Array.isArray(data.state.routes) ||
      !Array.isArray(data.series) || !data.series.length || data.series.some((s) => s.values.length !== 25 || s.values.some((v) => !Number.isFinite(v))) ||
      data.air_profile?.length !== 25 || data.state.hour !== query.hour || data.state.threshold !== query.threshold || data.state.scenario.id !== query.scenario) {
    throw new Error('Invalid Thermal analysis response');
  }
  return data;
}
