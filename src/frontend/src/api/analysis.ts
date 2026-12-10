import { apiClient } from './client';
import type { AnalysisQuery, AnalysisResponse, ConnectivityResponse, ThermalResponse } from './contracts';

function params(query: AnalysisQuery) {
  return { scenario: query.scenario, hour: query.hour, threshold: query.threshold,
    interventions: [...query.activeInterventions].sort().join(','), comparison: query.comparison };
}

function validateAnalysis(data: AnalysisResponse, query: AnalysisQuery) {
  if (data.demo_data !== true || typeof data.source !== 'string' || !data.source.trim() ||
      [data.state, data.baseline, data.projected].some((state) => !Number.isFinite(state?.air) ||
        !Array.isArray(state.nodes) || !state.nodes.length || state.nodes.some((node) => !Number.isFinite(node.temp) || !Number.isFinite(node.x) || !Number.isFinite(node.z) || typeof node.usable !== 'boolean') ||
        !Array.isArray(state.routes) || state.routes.some((route) => !Number.isFinite(route.temp) || typeof route.passable !== 'boolean' || !Array.isArray(route.path) || route.path.some((point) => point.length !== 2 || point.some((value) => !Number.isFinite(value))))) ||
      data.air_profile?.length !== 25 || data.air_profile.some((value) => !Number.isFinite(value)) ||
      data.state.hour !== query.hour || data.state.threshold !== query.threshold || data.state.scenario.id !== query.scenario) {
    throw new Error('Invalid analysis response');
  }
}

export async function fetchThermal(query: AnalysisQuery, signal?: AbortSignal): Promise<ThermalResponse> {
  const { data } = await apiClient.get<ThermalResponse>('/analysis/thermal', { signal, params: params(query) });
  validateAnalysis(data, query);
  if (!Array.isArray(data.series) || !data.series.length || data.series.some((series) => series.values.length !== 25 || series.values.some((value) => !Number.isFinite(value)))) {
    throw new Error('Invalid Thermal profiles');
  }
  return data;
}

export async function fetchConnectivity(query: AnalysisQuery, signal?: AbortSignal): Promise<ConnectivityResponse> {
  const { data } = await apiClient.get<ConnectivityResponse>('/analysis/connectivity', { signal, params: params(query) });
  validateAnalysis(data, query);
  if ([data.connected_hours, data.baseline_connected_hours, data.projected_connected_hours].some((value) => !Number.isFinite(value) || value < 0 || value > 15) ||
      [data.chain_profile, data.baseline_chain_profile, data.projected_chain_profile].some((profile) => profile.length !== 24 || profile.some((value) => !Number.isFinite(value) || value < 0 || value > 1)) ||
      !Number.isInteger(data.reachable_nodes) || data.reachable_nodes < 0 || data.reachable_node_ids.length !== data.reachable_nodes || new Set(data.reachable_node_ids).size !== data.reachable_nodes ||
      data.reachable_node_ids.some((id) => !data.state.nodes.some((node) => node.id === id && node.usable))) {
    throw new Error('Invalid Connectivity response');
  }
  return data;
}
