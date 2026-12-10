import { apiClient } from './client';

export type FormTask = 'comfortable_hours' | 'coolest_route' | 'destinations' | 'interventions';

export interface FormRequest {
  task: FormTask;
  destination_name?: string;
  start_name?: string; start_lon?: number; start_lat?: number;
  end_name?: string; end_lon?: number; end_lat?: number;
  origin_name?: string; origin_lon?: number; origin_lat?: number;
  category?: 'restaurant' | 'grocery' | 'school';
  departure_time?: string;
  top_n?: number;
}

export interface RouteSummary { distance_m: number; travel_time_min: number; mean_pet_c: number }

export interface ComfortableHoursResult {
  destination: string;
  hours: { start_time: string; end_time: string; fraction_below_38: number; thermal_state?: string }[];
}
export interface CoolestRouteResult {
  thermal_raster_used: string;
  routes: { shortest: RouteSummary; coolest: RouteSummary };
  comparison: { additional_distance_m: number; additional_travel_time_min: number; thermal_difference_c: number };
}
export interface DestinationRoutesResult {
  destination: { name: string; address: string | null };
  coolest_route: RouteSummary;
  balanced_route: RouteSummary;
}
export interface InterventionsResult {
  candidates: { rank: number; length_m: number; longitude: number; latitude: number }[];
}

export interface FormResponse {
  success: boolean;
  task: FormTask;
  results?: unknown;
  error?: string | null;
}

export async function runForm(request: FormRequest): Promise<FormResponse> {
  try {
    const { data } = await apiClient.post<FormResponse>('/form', request);
    return data;
  } catch {
    return { success: false, task: request.task, error: 'The analysis service could not be reached. Is the backend running?' };
  }
}
