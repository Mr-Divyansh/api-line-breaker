export type UserRole = 'Patient' | 'Receptionist' | 'Doctor' | 'Admin';

export type TokenStatus =
  | 'Waiting'
  | 'Called'
  | 'In Consultation'
  | 'Completed'
  | 'Skipped'
  | 'Cancelled'
  | 'No Show';

export type LocationCategory =
  | 'Entrance'
  | 'Department'
  | 'Diagnostics'
  | 'Emergency'
  | 'Amenity'
  | 'Transit'
  | 'Ward';

export interface StorageStatus {
  mode: 'postgres' | 'demo-memory';
  persistent: boolean;
  provider: string;
  connected: boolean;
  message: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  designation: string;
  department_id: string | null;
  department_name: string | null;
  is_active: boolean;
}

export interface DoctorInfo {
  id: string;
  name: string;
  designation: string;
  department_id: string;
  department_name: string;
  room_label: string;
  is_active: boolean;
}

export interface Department {
  id: string;
  hospital_id: string;
  name: string;
  code: string;
  floor_room: string;
  location_code?: string;
  description: string;
  avg_consultation_mins: number;
  is_active: boolean;
  waiting_count?: number;
  active_count?: number;
  completed_today?: number;
  no_show_today?: number;
  currently_serving?: string | null;
  next_token?: string | null;
  estimated_wait_mins?: number;
}

export interface PatientRecord {
  id: string;
  patient_reference: string;
  full_name: string;
  age: number;
  phone: string;
  visit_reason?: string;
  created_at: string;
}

export interface QueueToken {
  id: string;
  hospital_id: string;
  department_id: string;
  department_name: string;
  department_code: string;
  floor_room: string;
  location_code?: string;
  doctor_id?: string | null;
  doctor_name?: string | null;
  patient_id?: string;
  patient_reference?: string;
  patient_name?: string;
  patient_age?: number;
  visit_reason?: string;
  token_number: string;
  queue_status: TokenStatus;
  priority: 'Standard' | 'Emergency';
  priority_note?: string;
  status_reason?: string | null;
  issued_at: string;
  called_at: string | null;
  grace_expires_at: string | null;
  extension_minutes: number;
  extension_reason: string | null;
  extended_by_name: string | null;
  consultation_started_at: string | null;
  completed_at: string | null;
  queue_position?: number;
  patients_ahead?: number;
  estimated_wait_mins?: number;
  currently_serving?: string | null;
  room_label?: string | null;
  total_active_in_dept?: number;
  waiting_count_in_dept?: number;
  avg_consultation_mins?: number;
  queue_updated_at?: string;
  is_demo_data?: boolean;
  registration_source: 'Self-Service' | 'Reception';
}

export interface QueueStatusHistoryEntry {
  id: string;
  token_id: string;
  previous_status: TokenStatus | null;
  new_status: TokenStatus;
  changed_by_name: string;
  note?: string;
  changed_at: string;
}

export interface QueueMessage {
  id: string;
  token_id: string;
  sender_role: 'Patient' | 'Doctor' | 'Receptionist' | 'Admin' | 'System';
  sender_name: string;
  body: string;
  simulated: boolean;
  created_at: string;
}

export interface QueueSettings {
  grace_period_seconds: number;
  default_extension_minutes: number;
  auto_no_show_enabled: boolean;
  auto_advance_enabled: boolean;
  demo_mode: boolean;
}

export interface AuditLogEntry {
  id: string;
  actor_id: string;
  actor_name: string;
  actor_role: UserRole;
  action: string;
  entity_type: string;
  entity_id: string;
  created_at: string;
}

export interface StaffMember {
  id: string;
  user_id: string;
  name: string;
  email: string;
  role: UserRole;
  designation: string;
  department_id: string | null;
  department_name: string | null;
  is_active: boolean;
  created_at: string;
}

export interface DisplayDepartmentCard {
  department_id: string;
  department_name: string;
  department_code: string;
  floor_room: string;
  currently_serving: {
    token_number: string;
    queue_status: TokenStatus;
    priority: 'Standard' | 'Emergency';
  } | null;
  next_token: {
    token_number: string;
    priority: 'Standard' | 'Emergency';
  } | null;
  called_tokens: {
    token_number: string;
    priority: 'Standard' | 'Emergency';
  }[];
  upcoming_tokens: {
    token_number: string;
    priority: 'Standard' | 'Emergency';
  }[];
  waiting_count: number;
  estimated_wait_mins: number;
}

export interface AnalyticsOverview {
  is_demo_data: boolean;
  total_registrations_today: number;
  active_tokens: number;
  waiting_tokens: number;
  completed_consultations: number;
  skipped_tokens: number;
  no_show_tokens: number;
  cancelled_or_no_show: number;
  avg_wait_mins: number;
  avg_consultation_mins: number;
}

export interface DepartmentAnalyticsRow {
  department_id: string;
  department_name: string;
  department_code: string;
  total_registered: number;
  active_tokens: number;
  waiting_tokens: number;
  completed_consultations: number;
  no_show_tokens: number;
  cancelled_or_no_show: number;
  avg_wait_mins: number;
  avg_consultation_mins: number;
}

export interface HourlyFlowPoint {
  hour: string;
  registrations: number;
  completed: number;
  avg_wait_mins: number;
}

export interface DailyFlowPoint {
  day: string;
  registrations: number;
  completed: number;
  avg_wait_mins: number;
}

export interface HospitalFloor {
  floor_number: number;
  label: string;
  wing_summary: string;
}

export interface HospitalLocation {
  code: string;
  name: string;
  category: LocationCategory;
  floor_number: number;
  floor_label: string;
  x: number;
  y: number;
  description: string;
  is_accessible: boolean;
}

export interface NavigationEdge {
  from_code: string;
  to_code: string;
  weight: number;
  floor_number?: number;
  is_vertical?: boolean;
  corridor_label?: string;
}

export interface NavigationStep {
  step_number: number;
  code: string;
  location_name: string;
  floor_number: number;
  floor_label: string;
  instruction_en: string;
  instruction_hi: string;
  distance_m: number;
  corridor_label?: string;
  is_floor_change?: boolean;
}

export interface NavigationRouteResult {
  from: HospitalLocation;
  to: HospitalLocation;
  node_path: HospitalLocation[];
  edges: NavigationEdge[];
  steps: NavigationStep[];
  floors_traversed: number[];
  total_distance_m: number;
  estimated_walk_mins: number;
  floor_changes: number;
  uses_lift: boolean;
}
