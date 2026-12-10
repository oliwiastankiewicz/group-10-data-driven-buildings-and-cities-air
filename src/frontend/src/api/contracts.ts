export type UserRole = 'citizen' | 'delivery_driver' | 'urban_planner';

export interface ChatRequest {
  message: string;
  session_id: string;
  user_role: UserRole;
}

export interface ChatResponse {
  reply: string;
  session_id: string;
  demo_data: boolean;
}


export interface AnalysisQuery {
  scenario: string;
  hour: number;
  threshold: number;
  activeInterventions: string[];
  comparison: 'before' | 'after';
}

export interface AnalysisResponse {
  demo_data: true;
  source: string;
  state: import('../data/cityData').DerivedState;
  baseline: import('../data/cityData').DerivedState;
  projected: import('../data/cityData').DerivedState;
  air_profile: number[];
}

export interface ThermalResponse extends AnalysisResponse {
  series: { name: string; color: string; values: number[] }[];
}

export interface ConnectivityResponse extends AnalysisResponse {
  connected_hours: number;
  baseline_connected_hours: number;
  projected_connected_hours: number;
  reachable_nodes: number;
  reachable_node_ids: string[];
  chain_profile: number[];
  baseline_chain_profile: number[];
  projected_chain_profile: number[];
}
