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
