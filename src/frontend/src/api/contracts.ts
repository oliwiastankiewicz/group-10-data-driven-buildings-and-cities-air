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

export interface ThermalResponse {
  demo_data: true;
  source: string;
  state: import('../data/cityData').DerivedState;
  baseline: import('../data/cityData').DerivedState;
  projected: import('../data/cityData').DerivedState;
  series: { name: string; color: string; values: number[] }[];
  air_profile: number[];
}
