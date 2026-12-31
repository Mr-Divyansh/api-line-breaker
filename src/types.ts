import type { EtaBreakdown } from './lib/smartEta';

export type UserRole = 'Patient' | 'Receptionist' | 'Doctor' | 'Admin';

export type AccessRole =
  | 'Super Admin'
  | 'Hospital Admin'
  | 'Reception Staff'
  | 'Receptionist'
  | 'Queue Manager'
  | 'Doctor'
  | 'Emergency Staff';

export type AvailabilityStatus = 'Available' | 'In Clinic' | 'On Break' | 'Off Duty';

export type AppointmentStatus = 'Scheduled' | 'Checked In' | 'Completed' | 'Cancelled' | 'No Show';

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
  access_role?: AccessRole;
  designation: string;
  specialization?: string | null;
  schedule_summary?: string | null;
  availability_status?: AvailabilityStatus;
  phone?: string | null;
  room_label?: string | null;
  department_id: string | null;
  department_name: string | null;
  is_active: boolean;
  is_demo?: boolean;
}

export interface DoctorInfo {
  id: string;
  name: string;
  email?: string;
  designation: string;
  specialization?: string | null;
  schedule_summary?: string | null;
  availability_status?: AvailabilityStatus;
  phone?: string | null;
  department_id: string;
  department_name: string;
  room_label: string;
  is_active: boolean;
  is_demo?: boolean;
  waiting_count?: number;
  active_count?: number;
  appointments_count?: number;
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
  is_demo?: boolean;
  waiting_count?: number;
  active_count?: number;
  completed_today?: number;
  no_show_today?: number;
  doctor_count?: number;
  currently_serving?: string | null;
  next_token?: string | null;
  estimated_wait_mins?: number;
}

export interface PatientRecord {
  id: string;
  patient_reference: string;
  user_id?: string | null;
  email?: string | null;
  full_name: string;
  age: number;
  phone: string;
  visit_reason?: string;
  is_demo?: boolean;
  created_at: string;
  latest_token_number?: string | null;
  latest_status?: TokenStatus | null;
  latest_department_name?: string | null;
  latest_department_id?: string | null;
  total_tokens?: number;
}

export interface PatientDetail {
  patient: PatientRecord;
  tokens: QueueToken[];
  appointments: AppointmentRecord[];
}

export interface AppointmentRecord {
  id: string;
  hospital_id: string;
  patient_id: string;
  patient_reference: string;
  patient_name: string;
  department_id: string;
  department_name: string;
  doctor_id: string | null;
  doctor_name: string | null;
  scheduled_at: string;
  status: AppointmentStatus;
  reason?: string;
  notes?: string;
  linked_token_id?: string | null;
  linked_token_number?: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface AdminOverviewStats {
  storage: StorageStatus;
  hospital: {
    id: string;
    name: string;
    address: string;
    contact: string;
  };
  total_patients: number;
  demo_patients: number;
  real_patients: number;
  total_departments: number;
  active_departments: number;
  total_doctors: number;
  available_doctors: number;
  total_staff: number;
  active_staff: number;
  total_tokens: number;
  active_tokens: number;
  waiting_tokens: number;
  called_tokens: number;
  in_consultation_tokens: number;
  completed_tokens: number;
  skipped_tokens: number;
  no_show_tokens: number;
  total_appointments?: number;
  scheduled_appointments?: number;
  checked_in_appointments?: number;
  appointments_total?: number;
  appointments_pending?: number;
  avg_wait_mins?: number;
  avg_consultation_mins?: number;
  realtime_clients: number;
  recent_audits: AuditLogEntry[];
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
  patient_user_id?: string | null;
  patient_reference?: string;
  patient_name?: string;
  patient_age?: number;
  visit_reason?: string;
  initial_message?: string | null;
  token_number: string;
  queue_status: TokenStatus;
  priority: 'Standard' | 'Emergency';
  priority_category?: PriorityCategory | PriorityPolicyCategory | null;
  priority_label?: string;
  wait_aging_alert?: boolean;
  eta_breakdown?: EtaBreakdown;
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
  is_approximate_wait?: boolean;
  wait_confidence?: 'high' | 'moderate' | 'insufficient_history';
  wait_explanation?: string;
  currently_serving?: string | null;
  room_label?: string | null;
  total_active_in_dept?: number;
  waiting_count_in_dept?: number;
  avg_consultation_mins?: number;
  queue_updated_at?: string;
  message_count?: number;
  unread_for_doctor_count?: number;
  unread_for_patient_count?: number;
  latest_message_sender_role?: 'Patient' | 'Doctor' | 'Receptionist' | 'Admin' | 'System' | null;
  latest_message_preview?: string | null;
  latest_message_at?: string | null;
  is_demo_data?: boolean;
  is_demo?: boolean;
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

export type PriorityCategory =
  | 'Standard'
  | 'Priority'
  | 'Senior Citizen'
  | 'Maternity'
  | 'Pediatric'
  | 'Emergency';

export type PriorityPolicyCategory =
  | 'standard'
  | 'senior'
  | 'pregnant'
  | 'accessibility'
  | 'followup_urgent'
  | 'emergency';

export type DeliveryStatus =
  | 'pending'
  | 'saved_in_app'
  | 'submitted_to_provider'
  | 'failed'
  | 'expired_subscription'
  | 'provider_not_configured';

export interface NotificationPreferences {
  user_id: string;
  user_role: UserRole;
  enabled: boolean;
  queue_updates: boolean;
  messages: boolean;
  appointments: boolean;
  reassignments: boolean;
  browser_push_enabled: boolean;
  updated_at?: string;
}

export interface AppointmentReminder {
  id: string;
  appointment_id: string;
  reminder_window: '24h' | '2h' | '30m' | 'manual';
  scheduled_for: string;
  delivery_status: DeliveryStatus;
  channel: 'in_app' | 'web_push';
  error_message?: string | null;
  sent_at?: string | null;
  created_at: string;
}

export interface QueueMessage {
  id: string;
  token_id: string;
  patient_id?: string | null;
  doctor_id?: string | null;
  department_id?: string | null;
  sender_id?: string | null;
  client_message_id?: string | null;
  sender_role: 'Patient' | 'Doctor' | 'Receptionist' | 'Admin' | 'System';
  sender_name: string;
  body: string;
  simulated: boolean;
  delivery_status?: DeliveryStatus;
  read_by_doctor?: boolean;
  read_by_patient?: boolean;
  read_at?: string | null;
  created_at: string;
}

export interface DemoNotification {
  id: string;
  recipient_role: UserRole;
  recipient_id: string | null;
  department_id?: string | null;
  token_id?: string | null;
  token_number?: string | null;
  title: string;
  body: string;
  kind: 'message' | 'status' | 'appointment' | 'reassignment' | 'system';
  delivery_status?: DeliveryStatus;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
}

export interface QueueSettings {
  grace_period_seconds: number;
  default_extension_minutes: number;
  auto_no_show_enabled: boolean;
  auto_advance_enabled: boolean;
  auto_demo_arrivals_enabled?: boolean;
  demo_arrival_interval_seconds?: number;
  demo_max_waiting_per_dept?: number;
  demo_max_total_tokens?: number;
  demo_batch_size?: number;
  demo_mode: boolean;
  hospital_name?: string;
  hospital_address?: string;
  hospital_contact?: string;
  token_prefix_mode?: 'Department Code' | 'Sequential' | 'department-code' | 'opd-date';
  allow_walk_in_self_service?: boolean;
  priority_policy?: {
    enabled_categories: PriorityPolicyCategory[];
    allow_reception_non_clinical_priority: boolean;
    max_wait_alert_mins: number;
  };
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
  access_role?: AccessRole;
  designation: string;
  specialization?: string | null;
  schedule_summary?: string | null;
  availability_status?: AvailabilityStatus;
  phone?: string | null;
  room_label?: string | null;
  department_id: string | null;
  department_name: string | null;
  is_active: boolean;
  is_demo?: boolean;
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
