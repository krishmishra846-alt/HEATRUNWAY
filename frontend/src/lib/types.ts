export type ConfidenceLevel = "HIGH" | "MEDIUM" | "LOW" | "INSUFFICIENT";

export type PriorityTier =
  | "EMERGENCY_ESCALATION"
  | "URGENT_REVIEW"
  | "SCHEDULED"
  | "MONITOR";

export type UserRole = "resident" | "coordinator" | "volunteer" | "resource_manager";

export interface DemoIdentity {
  token: string;
  role: UserRole;
  displayName: string;
  initials: string;
}

export interface HeatEstimate {
  id?: string;
  household_id?: string;
  runway_low_min: number | null;
  runway_high_min: number | null;
  runway_point_min?: number | null;
  tau_minutes?: number | null;
  confidence: ConfidenceLevel;
  assumptions: string[];
  inputs_used: string[];
  warnings: string[];
  explanation: string;
  target_temp_c?: number;
  outdoor_temp_c?: number | null;
  calculated_at: string;
  disclaimer: string;
  pseudonym_code?: string;
  home_context?: Record<string, unknown>;
  readings?: Array<{
    indoor_temp_c: number;
    recorded_at: string;
    source: string;
  }>;
}

export interface AssistanceRequestSummary {
  id: string;
  reference_code: string;
  household_id: string;
  pseudonym_code: string;
  approximate_zone: string;
  approx_lat: number | null;
  approx_lon: number | null;
  request_type: "welfare_check" | "transport" | "supplies" | "emergency_flag";
  status: string;
  priority_tier: PriorityTier;
  reason_codes: string[];
  intervention_slack_min: number | null;
  estimated_response_min: number | null;
  immediate_danger: boolean;
  latest_indoor_temp_c: number | null;
  latest_reading_at: string | null;
  estimate: HeatEstimate | null;
  active_assignment_id: string | null;
  active_assignment_status: string | null;
  created_at: string;
  updated_at: string;
}

export interface CandidateOption {
  candidate_type: "volunteer" | "warming_centre";
  candidate_id: string;
  label: string;
  suitable: boolean;
  estimated_response_min: number;
  distance_km: number;
  status_badge: string;
  reasons: string[];
  capacity_available: number | null;
}

export interface WarmingCentre {
  id: string;
  name: string;
  zone_name: string;
  lat: number | null;
  lon: number | null;
  capacity_total: number;
  capacity_available: number;
  accessibility_json: Record<string, unknown>;
  status: "verified" | "check_needed" | "stale" | "closed";
  verified_at: string;
  resources: Array<{
    id: string;
    resource_type: string;
    quantity_available: number;
    unit: string;
  }>;
}

export interface VolunteerTask {
  id: string;
  request_id: string;
  reference_code: string;
  request_type: string;
  status: string;
  estimated_response_min: number | null;
  approximate_zone: string;
  approx_lat: number | null;
  approx_lon: number | null;
  destination_centre: string;
  instructions: string;
  assigned_at: string;
}

export interface WeatherResponse {
  available: boolean;
  provider: string;
  outdoor_temp_c: number;
  wind_speed_kmh: number | null;
  units: string;
  forecast_time: string | null;
  retrieved_at: string;
  stale: boolean;
  message: string;
}

export interface SimulatorResponse {
  synthetic_disclaimer: string;
  seed: number;
  scenario: {
    storm_severity: string;
    assumed_outdoor_temp_c: number;
    outage_duration_hours: number;
    num_households: number;
    num_volunteers: number;
    centre_capacity: number;
  };
  first_come_first_served: {
    requests_total: number;
    requests_assigned: number;
    intervention_windows_met: number;
    unresolved_requests: number;
    avg_volunteer_workload: number;
    centre_capacity_remaining: number;
  };
  heatrunway_intervention_slack: {
    requests_total: number;
    requests_assigned: number;
    intervention_windows_met: number;
    unresolved_requests: number;
    avg_volunteer_workload: number;
    centre_capacity_remaining: number;
  };
}
