import crypto from 'crypto';
import { generateTrackingCredential, hashPassword } from './security.ts';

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

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  password_salt: string;
  password_hash: string;
  role: UserRole;
  access_role?: AccessRole;
  designation: string;
  specialization?: string | null;
  schedule_summary?: string | null;
  availability_status?: AvailabilityStatus;
  phone?: string | null;
  department_id: string | null;
  room_label?: string;
  is_active: boolean;
  is_demo?: boolean;
  created_at: string;
}

export interface StoredDepartment {
  id: string;
  hospital_id: string;
  name: string;
  code: string;
  floor_room: string;
  location_code: string;
  description: string;
  avg_consultation_mins: number;
  is_active: boolean;
  is_demo?: boolean;
  last_token_seq: number;
}

export interface StoredPatient {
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
}

export interface StoredToken {
  id: string;
  hospital_id: string;
  department_id: string;
  doctor_id: string | null;
  patient_id: string;
  patient_user_id?: string | null;
  initial_message?: string | null;
  token_number: string;
  tracking_token_hash: string;
  queue_status: TokenStatus;
  priority: 'Standard' | 'Emergency';
  priority_category?: 'Standard' | 'Priority' | 'Senior Citizen' | 'Maternity' | 'Pediatric' | 'Emergency';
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
  registration_source: 'Self-Service' | 'Reception';
  is_demo?: boolean;
}

export interface StoredAppointment {
  id: string;
  hospital_id: string;
  patient_id: string;
  department_id: string;
  doctor_id: string | null;
  scheduled_at: string;
  status: AppointmentStatus;
  reason?: string;
  notes?: string;
  linked_token_id?: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface StoredHistoryEntry {
  id: string;
  token_id: string;
  previous_status: TokenStatus | null;
  new_status: TokenStatus;
  changed_by_name: string;
  note?: string;
  changed_at: string;
}

export interface StoredMessage {
  id: string;
  token_id: string;
  sender_id?: string | null;
  client_message_id?: string | null;
  sender_role: 'Patient' | 'Doctor' | 'Receptionist' | 'Admin' | 'System';
  sender_name: string;
  body: string;
  simulated: boolean;
  read_by_doctor?: boolean;
  read_by_patient?: boolean;
  read_at?: string | null;
  created_at: string;
}

export interface StoredNotification {
  id: string;
  recipient_role: UserRole;
  recipient_id: string | null;
  department_id?: string | null;
  token_id?: string | null;
  token_number?: string | null;
  title: string;
  body: string;
  kind: 'message' | 'status' | 'appointment' | 'reassignment' | 'system';
  delivery_status: 'pending' | 'saved_in_app' | 'submitted_to_provider' | 'failed' | 'expired_subscription' | 'provider_not_configured';
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
}

export interface StoredNotificationPreferences {
  user_id: string;
  user_role: UserRole;
  enabled: boolean;
  queue_updates: boolean;
  messages: boolean;
  appointments: boolean;
  reassignments: boolean;
  browser_push_enabled: boolean;
  updated_at: string;
}

export interface StoredAppointmentReminder {
  id: string;
  appointment_id: string;
  reminder_window: '24h' | '2h' | '30m' | 'manual';
  scheduled_for: string;
  delivery_status: 'pending' | 'saved_in_app' | 'submitted_to_provider' | 'failed' | 'expired_subscription' | 'provider_not_configured';
  channel: 'in_app' | 'web_push';
  error_message?: string | null;
  sent_at?: string | null;
  created_at: string;
}

export interface StoredReassignment {
  id: string;
  token_id: string;
  department_id: string;
  from_doctor_id: string | null;
  to_doctor_id: string | null;
  reason: string;
  reassigned_by_id: string;
  reassigned_by_name: string;
  created_at: string;
}

export interface StoredAuditLog {
  id: string;
  actor_id: string;
  actor_name: string;
  actor_role: UserRole;
  action: string;
  entity_type: string;
  entity_id: string;
  created_at: string;
}

export interface StoredFloor {
  floor_number: number;
  label: string;
  wing_summary: string;
}

export interface StoredLocation {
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

export interface StoredEdge {
  from_code: string;
  to_code: string;
  weight: number;
  is_vertical?: boolean;
  corridor_label?: string;
  instruction_en?: string;
  reverse_instruction_en?: string;
  instruction_hi?: string;
  reverse_instruction_hi?: string;
}

export interface SessionEntry {
  token: string;
  user_id: string;
  created_at: string;
  expires_at: number;
}

export const DEMO_MODE_ENABLED =
  process.env.NODE_ENV !== 'production' && process.env.ENABLE_DEMO_ACCOUNTS !== 'false';
export const DEMO_STAFF_PASSWORD = process.env.DEMO_STAFF_PASSWORD?.trim() || 'AlbDemo!2026#Opd';

export function isPublicDemoPortalsEnabled(): boolean {
  return process.env.ENABLE_PUBLIC_DEMO_PORTALS?.trim().toLowerCase() === 'true';
}

export const HOSPITAL = {
  id: 'hosp-city-opd',
  name: 'City General Hospital — OPD Block',
  address: '140 Civic Health Avenue, Sector 4',
  contact: '+1 (555) 014-8200',
};

export const queueSettings = {
  grace_period_seconds: 300, // 5 minutes default
  default_extension_minutes: 5,
  auto_no_show_enabled: true,
  auto_advance_enabled: true,
  auto_demo_arrivals_enabled: DEMO_MODE_ENABLED,
  demo_arrival_interval_seconds: 45,
  demo_max_waiting_per_dept: 5,
  demo_max_total_tokens: 45,
  demo_batch_size: 3,
  demo_mode: DEMO_MODE_ENABLED,
  hospital_name: HOSPITAL.name,
  hospital_address: HOSPITAL.address,
  hospital_contact: HOSPITAL.contact,
  token_prefix_mode: 'Department Code' as 'Department Code' | 'Sequential' | 'department-code' | 'opd-date',
  allow_walk_in_self_service: true,
};

const now = Date.now();
const minsAgo = (m: number) => new Date(now - m * 60_000).toISOString();
const secsFromNow = (s: number) => new Date(now + s * 1000).toISOString();

function makeUser(
  id: string,
  name: string,
  email: string,
  password: string,
  role: UserRole,
  designation: string,
  department_id: string | null,
  room_label?: string,
  extras?: {
    access_role?: AccessRole;
    specialization?: string;
    schedule_summary?: string;
    availability_status?: AvailabilityStatus;
    phone?: string;
  },
): StoredUser {
  const { salt, hash } = hashPassword(password);
  return {
    id,
    name,
    email: email.toLowerCase(),
    password_salt: salt,
    password_hash: hash,
    role,
    access_role:
      extras?.access_role ??
      (role === 'Admin'
        ? 'Hospital Admin'
        : role === 'Doctor'
          ? 'Doctor'
          : 'Reception Staff'),
    designation,
    specialization: extras?.specialization ?? null,
    schedule_summary: extras?.schedule_summary ?? 'Mon–Sat · 09:00–17:00',
    availability_status: extras?.availability_status ?? 'Available',
    phone: extras?.phone ?? null,
    department_id,
    room_label,
    is_active: true,
    is_demo: true,
    created_at: minsAgo(60 * 24 * 14),
  };
}

// Runtime-only demo tracking credentials so reviewers can preview sample slips securely
export const demoTrackingSlips = new Map<string, string>();

function makeToken(
  base: Omit<StoredToken, 'tracking_token_hash'>,
  exposeInDemoPreview = false,
): StoredToken {
  const cred = generateTrackingCredential();
  if (exposeInDemoPreview && DEMO_MODE_ENABLED) {
    demoTrackingSlips.set(base.token_number, cred.raw);
  }
  return {
    ...base,
    is_demo: base.is_demo ?? true,
    tracking_token_hash: cred.hash,
  };
}

export const departments: StoredDepartment[] = [
  {
    id: 'dept-gm',
    hospital_id: HOSPITAL.id,
    name: 'General Medicine',
    code: 'A',
    floor_room: 'Ground Floor · Room 102',
    location_code: 'GM-01',
    description: 'Primary adult consultations, fever, blood pressure, and general checkups.',
    avg_consultation_mins: 8,
    is_active: true,
    last_token_seq: 18,
  },
  {
    id: 'dept-or',
    hospital_id: HOSPITAL.id,
    name: 'Orthopaedics',
    code: 'B',
    floor_room: '1st Floor · Room 210',
    location_code: 'OR-01',
    description: 'Joint pain, fractures, spine care, and mobility assessments.',
    avg_consultation_mins: 12,
    is_active: true,
    last_token_seq: 10,
  },
  {
    id: 'dept-cd',
    hospital_id: HOSPITAL.id,
    name: 'Cardiology',
    code: 'CD',
    floor_room: '2nd Floor · Room 301',
    location_code: 'CD-01',
    description: 'Heart health screening, ECG follow-ups, and specialist consultations.',
    avg_consultation_mins: 15,
    is_active: true,
    last_token_seq: 4,
  },
  {
    id: 'dept-rad',
    hospital_id: HOSPITAL.id,
    name: 'Radiology',
    code: 'C',
    floor_room: '1st Floor · Suite 218',
    location_code: 'RAD-01',
    description: 'X-Ray, Ultrasound, and outpatient diagnostic imaging.',
    avg_consultation_mins: 10,
    is_active: true,
    last_token_seq: 5,
  },
  {
    id: 'dept-pd',
    hospital_id: HOSPITAL.id,
    name: 'Pediatrics',
    code: 'PD',
    floor_room: '1st Floor · Room 204',
    location_code: 'PD-01',
    description: 'Outpatient care for infants, children, and adolescents.',
    avg_consultation_mins: 10,
    is_active: true,
    last_token_seq: 6,
  },
  {
    id: 'dept-lab',
    hospital_id: HOSPITAL.id,
    name: 'Laboratory',
    code: 'LB',
    floor_room: '2nd Floor · Room 308',
    location_code: 'LAB-01',
    description: 'Pathology, blood collection, and outpatient lab reports.',
    avg_consultation_mins: 6,
    is_active: true,
    last_token_seq: 4,
  },
  {
    id: 'dept-eye',
    hospital_id: HOSPITAL.id,
    name: 'Ophthalmology (Eye)',
    code: 'EY',
    floor_room: '1st Floor · Room 206',
    location_code: 'PD-01',
    description: 'Vision checks, eye irritation, and outpatient eye care.',
    avg_consultation_mins: 10,
    is_active: true,
    last_token_seq: 2,
  },
  {
    id: 'dept-ent',
    hospital_id: HOSPITAL.id,
    name: 'ENT Clinic',
    code: 'EN',
    floor_room: 'Ground Floor · Room 105',
    location_code: 'GM-01',
    description: 'Ear, nose, throat, sinus, and hearing consultations.',
    avg_consultation_mins: 9,
    is_active: true,
    last_token_seq: 3,
  },
  {
    id: 'dept-derm',
    hospital_id: HOSPITAL.id,
    name: 'Dermatology (Skin)',
    code: 'DM',
    floor_room: '1st Floor · Room 212',
    location_code: 'OR-01',
    description: 'Rashes, allergies, skin infections, and follow-up care.',
    avg_consultation_mins: 9,
    is_active: true,
    last_token_seq: 2,
  },
  {
    id: 'dept-dent',
    hospital_id: HOSPITAL.id,
    name: 'Dental Care',
    code: 'DN',
    floor_room: 'Ground Floor · Room 108',
    location_code: 'PHM-01',
    description: 'Toothache, oral hygiene, and outpatient dental consultations.',
    avg_consultation_mins: 14,
    is_active: true,
    last_token_seq: 2,
  },
  {
    id: 'dept-gyn',
    hospital_id: HOSPITAL.id,
    name: "Women's Healthcare",
    code: 'GY',
    floor_room: '2nd Floor · Room 304',
    location_code: 'WRD-01',
    description: 'Gynecology, prenatal checkups, and women’s outpatient care.',
    avg_consultation_mins: 12,
    is_active: true,
    last_token_seq: 3,
  },
  {
    id: 'dept-gi',
    hospital_id: HOSPITAL.id,
    name: 'Gastroenterology',
    code: 'GI',
    floor_room: '2nd Floor · Room 305',
    location_code: 'CD-01',
    description: 'Stomach pain, digestion, acidity, and liver consultations.',
    avg_consultation_mins: 11,
    is_active: true,
    last_token_seq: 1,
  },
  {
    id: 'dept-neuro',
    hospital_id: HOSPITAL.id,
    name: 'Neurology',
    code: 'NR',
    floor_room: '2nd Floor · Room 306',
    location_code: 'CD-01',
    description: 'Headaches, dizziness, nerve assessments, and follow-ups.',
    avg_consultation_mins: 15,
    is_active: true,
    last_token_seq: 1,
  },
  {
    id: 'dept-resp',
    hospital_id: HOSPITAL.id,
    name: 'Respiratory / Pulmonology',
    code: 'PL',
    floor_room: 'Ground Floor · Room 104',
    location_code: 'GM-01',
    description: 'Cough, asthma, breathing concerns, and lung follow-ups.',
    avg_consultation_mins: 10,
    is_active: true,
    last_token_seq: 2,
  },
];

export const users: StoredUser[] = [
  makeUser('usr-rec-1', 'Priya Sharma', 'reception@hospital.demo', DEMO_STAFF_PASSWORD, 'Receptionist', 'Senior Front Desk Officer', null, 'REC-01', {
    access_role: 'Reception Staff',
    schedule_summary: 'Mon–Sat · 08:00–16:00',
    availability_status: 'Available',
    phone: '555-0201',
  }),
  makeUser('usr-rec-2', 'Siddharth Kapoor', 'desk2@hospital.demo', DEMO_STAFF_PASSWORD, 'Receptionist', 'Patient Intake Coordinator', null, 'REG-01', {
    access_role: 'Reception Staff',
    schedule_summary: 'Mon–Sat · 10:00–18:00',
    availability_status: 'Available',
    phone: '555-0202',
  }),
  makeUser('usr-qm-1', 'Nandini Rao', 'queue.manager@hospital.demo', DEMO_STAFF_PASSWORD, 'Receptionist', 'OPD Queue Coordinator', null, 'Central Hub', {
    access_role: 'Queue Manager',
    schedule_summary: 'Mon–Sat · 08:30–16:30',
    availability_status: 'Available',
    phone: '555-0203',
  }),
  makeUser('usr-emg-1', 'Karan Malhotra', 'triage@hospital.demo', DEMO_STAFF_PASSWORD, 'Receptionist', 'Emergency Desk Officer', null, 'EMG-01', {
    access_role: 'Emergency Staff',
    schedule_summary: 'Rotational · 24/7 Shift',
    availability_status: 'In Clinic',
    phone: '555-0204',
  }),
  makeUser('usr-doc-gm', 'Dr. Arjun Mehta', 'dr.mehta@hospital.demo', DEMO_STAFF_PASSWORD, 'Doctor', 'Consultant Physician', 'dept-gm', 'Room 102', {
    access_role: 'Doctor',
    specialization: 'Internal Medicine',
    schedule_summary: 'Mon–Fri · 09:00–15:00',
    availability_status: 'In Clinic',
    phone: '555-0211',
  }),
  makeUser('usr-doc-gm2', 'Dr. Meera Iyer', 'dr.iyer@hospital.demo', DEMO_STAFF_PASSWORD, 'Doctor', 'Senior Resident (Medicine)', 'dept-gm', 'Room 103', {
    access_role: 'Doctor',
    specialization: 'Family & Primary Care',
    schedule_summary: 'Mon–Sat · 11:00–17:00',
    availability_status: 'Available',
    phone: '555-0212',
  }),
  makeUser('usr-doc-or', 'Dr. Rohan Kulkarni', 'dr.kulkarni@hospital.demo', DEMO_STAFF_PASSWORD, 'Doctor', 'Orthopaedic Surgeon', 'dept-or', 'Room 210', {
    access_role: 'Doctor',
    specialization: 'Joint & Spine Care',
    schedule_summary: 'Mon–Sat · 09:30–16:00',
    availability_status: 'In Clinic',
    phone: '555-0213',
  }),
  makeUser('usr-doc-pd', 'Dr. Kavita Nair', 'dr.nair@hospital.demo', DEMO_STAFF_PASSWORD, 'Doctor', 'Pediatric Specialist', 'dept-pd', 'Room 204', {
    access_role: 'Doctor',
    specialization: 'Neonatal & Child Care',
    schedule_summary: 'Mon–Fri · 09:00–14:30',
    availability_status: 'In Clinic',
    phone: '555-0214',
  }),
  makeUser('usr-doc-cd', 'Dr. Vikram Rao', 'dr.rao@hospital.demo', DEMO_STAFF_PASSWORD, 'Doctor', 'Consultant Cardiologist', 'dept-cd', 'Room 301', {
    access_role: 'Doctor',
    specialization: 'Preventive Cardiology',
    schedule_summary: 'Tue–Sat · 10:00–16:30',
    availability_status: 'In Clinic',
    phone: '555-0215',
  }),
  makeUser('usr-doc-ent', 'Dr. Sneha Joshi', 'dr.joshi@hospital.demo', DEMO_STAFF_PASSWORD, 'Doctor', 'ENT Consultant', 'dept-ent', 'Room 105', {
    access_role: 'Doctor',
    specialization: 'Otolaryngology',
    schedule_summary: 'Mon–Sat · 10:00–15:30',
    availability_status: 'On Break',
    phone: '555-0216',
  }),
  makeUser('usr-admin-1', 'Ananya Verma', 'admin@hospital.demo', DEMO_STAFF_PASSWORD, 'Admin', 'Hospital Operations Administrator', null, 'Admin Block', {
    access_role: 'Super Admin',
    schedule_summary: 'Mon–Sat · 08:30–17:30',
    availability_status: 'Available',
    phone: '555-0299',
  }),
];

export const patients: StoredPatient[] = [
  { id: 'pat-01', patient_reference: 'PT-2041', full_name: 'Ramesh Iyer', age: 54, phone: '555-0101', visit_reason: 'Follow-up blood pressure check', is_demo: true, created_at: minsAgo(95) },
  { id: 'pat-02', patient_reference: 'PT-2042', full_name: 'Meena Patel', age: 41, phone: '555-0102', visit_reason: 'Seasonal fever and fatigue', is_demo: true, created_at: minsAgo(82) },
  { id: 'pat-03', patient_reference: 'PT-2043', full_name: 'Suresh Rao', age: 62, phone: '555-0103', visit_reason: 'Routine medication renewal', is_demo: true, created_at: minsAgo(74) },
  { id: 'pat-04', patient_reference: 'PT-2044', full_name: 'Neha Gupta', age: 29, phone: '555-0104', visit_reason: 'Persistent cough', is_demo: true, created_at: minsAgo(64) },
  { id: 'pat-05', patient_reference: 'PT-2045', full_name: 'Vikram Singh', age: 47, phone: '555-0105', visit_reason: 'General checkup', is_demo: true, created_at: minsAgo(44) },
  { id: 'pat-06', patient_reference: 'PT-2046', full_name: 'Sunita Joshi', age: 36, phone: '555-0106', visit_reason: 'Wellness consultation', is_demo: true, created_at: minsAgo(30) },
  { id: 'pat-07', patient_reference: 'PT-2047', full_name: 'Deepak Das', age: 58, phone: '555-0107', visit_reason: 'Dizziness episodes', is_demo: true, created_at: minsAgo(22) },
  { id: 'pat-08', patient_reference: 'PT-2048', full_name: 'Kiran Desai', age: 33, phone: '555-0108', visit_reason: 'Annual physical', is_demo: true, created_at: minsAgo(15) },
  { id: 'pat-09', patient_reference: 'PT-2049', full_name: 'Harish Kumar', age: 49, phone: '555-0109', visit_reason: 'Migraine follow-up', is_demo: true, created_at: minsAgo(8) },
  // Orthopaedics
  { id: 'pat-10', patient_reference: 'PT-2050', full_name: 'Rajesh Nair', age: 52, phone: '555-0110', visit_reason: 'Knee stiffness', is_demo: true, created_at: minsAgo(70) },
  { id: 'pat-11', patient_reference: 'PT-2051', full_name: 'Pooja Bhat', age: 31, phone: '555-0111', visit_reason: 'Wrist sprain', is_demo: true, created_at: minsAgo(42) },
  { id: 'pat-12', patient_reference: 'PT-2052', full_name: 'Arvind Chawla', age: 60, phone: '555-0112', visit_reason: 'Lower back pain', is_demo: true, created_at: minsAgo(24) },
  { id: 'pat-13', patient_reference: 'PT-2053', full_name: 'Gaurav Malik', age: 28, phone: '555-0113', visit_reason: 'Ankle X-ray review', is_demo: true, created_at: minsAgo(11) },
  // Radiology
  { id: 'pat-14', patient_reference: 'PT-2054', full_name: 'Amit Saxena', age: 35, phone: '555-0114', visit_reason: 'Chest X-Ray referral', is_demo: true, created_at: minsAgo(62) },
  { id: 'pat-15', patient_reference: 'PT-2055', full_name: 'Rekha Pillai', age: 42, phone: '555-0115', visit_reason: 'Knee X-Ray', is_demo: true, created_at: minsAgo(36) },
  { id: 'pat-16', patient_reference: 'PT-2056', full_name: 'Manish Tiwari', age: 38, phone: '555-0116', visit_reason: 'Abdominal ultrasound', is_demo: true, created_at: minsAgo(19) },
  { id: 'pat-17', patient_reference: 'PT-2057', full_name: 'Farah Khan', age: 27, phone: '555-0117', visit_reason: 'Follow-up imaging', is_demo: true, created_at: minsAgo(10) },
  // Pediatrics
  { id: 'pat-18', patient_reference: 'PT-2058', full_name: 'Aarav Menon', age: 6, phone: '555-0118', visit_reason: 'Vaccination check', is_demo: true, created_at: minsAgo(75) },
  { id: 'pat-19', patient_reference: 'PT-2059', full_name: 'Diya Kapoor', age: 4, phone: '555-0119', visit_reason: 'Earache and cold', is_demo: true, created_at: minsAgo(40) },
  { id: 'pat-20', patient_reference: 'PT-2060', full_name: 'Kabir Shah', age: 8, phone: '555-0120', visit_reason: 'Mild fever', is_demo: true, created_at: minsAgo(20) },
  // Cardiology
  { id: 'pat-21', patient_reference: 'PT-2061', full_name: 'Devendra Bose', age: 65, phone: '555-0121', visit_reason: 'ECG follow-up', is_demo: true, created_at: minsAgo(72) },
  { id: 'pat-22', patient_reference: 'PT-2062', full_name: 'Lata Menon', age: 59, phone: '555-0122', visit_reason: 'Lipid profile review', is_demo: true, created_at: minsAgo(38) },
  { id: 'pat-23', patient_reference: 'PT-2063', full_name: 'Prakash Sen', age: 57, phone: '555-0123', visit_reason: 'Hypertension consult', is_demo: true, created_at: minsAgo(16) },
  // Laboratory
  { id: 'pat-24', patient_reference: 'PT-2064', full_name: 'Savitri Devi', age: 66, phone: '555-0124', visit_reason: 'Fasting blood test', is_demo: true, created_at: minsAgo(55) },
  { id: 'pat-25', patient_reference: 'PT-2065', full_name: 'Tanvi Arora', age: 23, phone: '555-0125', visit_reason: 'CBC panel', is_demo: true, created_at: minsAgo(25) },
  { id: 'pat-26', patient_reference: 'PT-2066', full_name: 'Vivek Chopra', age: 51, phone: '555-0126', visit_reason: 'Thyroid screen', is_demo: true, created_at: minsAgo(12) },
];

export const tokens: StoredToken[] = [
  // General Medicine (A-012 .. A-017)
  makeToken({ id: 'tok-a-012', hospital_id: HOSPITAL.id, department_id: 'dept-gm', doctor_id: 'usr-doc-gm', patient_id: 'pat-01', token_number: 'A-012', queue_status: 'Completed', priority: 'Standard', issued_at: minsAgo(95), called_at: minsAgo(88), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(86), completed_at: minsAgo(78), registration_source: 'Reception', is_demo: true }),
  makeToken({ id: 'tok-a-013', hospital_id: HOSPITAL.id, department_id: 'dept-gm', doctor_id: 'usr-doc-gm', patient_id: 'pat-02', token_number: 'A-013', queue_status: 'No Show', priority: 'Standard', status_reason: 'Did not arrive within 5-minute grace period', issued_at: minsAgo(82), called_at: minsAgo(68), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: minsAgo(63), registration_source: 'Self-Service', is_demo: true }),
  makeToken({ id: 'tok-a-014', hospital_id: HOSPITAL.id, department_id: 'dept-gm', doctor_id: 'usr-doc-gm', patient_id: 'pat-05', token_number: 'A-014', queue_status: 'In Consultation', priority: 'Standard', issued_at: minsAgo(44), called_at: minsAgo(16), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(12), completed_at: null, registration_source: 'Self-Service', is_demo: true }, true),
  makeToken({ id: 'tok-a-015', hospital_id: HOSPITAL.id, department_id: 'dept-gm', doctor_id: 'usr-doc-gm', patient_id: 'pat-06', token_number: 'A-015', queue_status: 'Called', priority: 'Standard', issued_at: minsAgo(30), called_at: minsAgo(1), grace_expires_at: secsFromNow(240), extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Self-Service', is_demo: true }, true),
  makeToken({ id: 'tok-a-016', hospital_id: HOSPITAL.id, department_id: 'dept-gm', doctor_id: 'usr-doc-gm', patient_id: 'pat-07', token_number: 'A-016', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(22), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Reception', is_demo: true }, true),
  makeToken({ id: 'tok-a-017', hospital_id: HOSPITAL.id, department_id: 'dept-gm', doctor_id: 'usr-doc-gm2', patient_id: 'pat-08', token_number: 'A-017', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(15), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Self-Service', is_demo: true }),
  makeToken({ id: 'tok-a-018', hospital_id: HOSPITAL.id, department_id: 'dept-gm', doctor_id: 'usr-doc-gm2', patient_id: 'pat-09', token_number: 'A-018', queue_status: 'Skipped', priority: 'Standard', status_reason: 'Patient stepped out for blood pressure chart', issued_at: minsAgo(52), called_at: minsAgo(39), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: minsAgo(35), registration_source: 'Reception', is_demo: true }),
  // Orthopaedics (B-007 .. B-010)
  makeToken({ id: 'tok-b-007', hospital_id: HOSPITAL.id, department_id: 'dept-or', doctor_id: 'usr-doc-or', patient_id: 'pat-10', token_number: 'B-007', queue_status: 'Completed', priority: 'Standard', issued_at: minsAgo(70), called_at: minsAgo(58), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(55), completed_at: minsAgo(42), registration_source: 'Reception', is_demo: true }),
  makeToken({ id: 'tok-b-008', hospital_id: HOSPITAL.id, department_id: 'dept-or', doctor_id: 'usr-doc-or', patient_id: 'pat-11', token_number: 'B-008', queue_status: 'In Consultation', priority: 'Standard', issued_at: minsAgo(42), called_at: minsAgo(18), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(14), completed_at: null, registration_source: 'Self-Service', is_demo: true }, true),
  makeToken({ id: 'tok-b-009', hospital_id: HOSPITAL.id, department_id: 'dept-or', doctor_id: 'usr-doc-or', patient_id: 'pat-12', token_number: 'B-009', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(24), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Reception', is_demo: true }),
  makeToken({ id: 'tok-b-010', hospital_id: HOSPITAL.id, department_id: 'dept-or', doctor_id: 'usr-doc-or', patient_id: 'pat-13', token_number: 'B-010', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(11), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Self-Service', is_demo: true }),
  // Radiology (C-002 .. C-005)
  makeToken({ id: 'tok-c-002', hospital_id: HOSPITAL.id, department_id: 'dept-rad', doctor_id: null, patient_id: 'pat-14', token_number: 'C-002', queue_status: 'Completed', priority: 'Standard', issued_at: minsAgo(62), called_at: minsAgo(52), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(50), completed_at: minsAgo(38), registration_source: 'Reception', is_demo: true }),
  makeToken({ id: 'tok-c-003', hospital_id: HOSPITAL.id, department_id: 'dept-rad', doctor_id: null, patient_id: 'pat-15', token_number: 'C-003', queue_status: 'In Consultation', priority: 'Standard', issued_at: minsAgo(36), called_at: minsAgo(14), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(11), completed_at: null, registration_source: 'Self-Service', is_demo: true }),
  makeToken({ id: 'tok-c-004', hospital_id: HOSPITAL.id, department_id: 'dept-rad', doctor_id: null, patient_id: 'pat-16', token_number: 'C-004', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(19), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Self-Service', is_demo: true }, true),
  makeToken({ id: 'tok-c-005', hospital_id: HOSPITAL.id, department_id: 'dept-rad', doctor_id: null, patient_id: 'pat-17', token_number: 'C-005', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(10), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Reception', is_demo: true }),
  // Pediatrics
  makeToken({ id: 'tok-pd-004', hospital_id: HOSPITAL.id, department_id: 'dept-pd', doctor_id: 'usr-doc-pd', patient_id: 'pat-18', token_number: 'PD-004', queue_status: 'Completed', priority: 'Standard', issued_at: minsAgo(75), called_at: minsAgo(64), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(61), completed_at: minsAgo(50), registration_source: 'Reception', is_demo: true }),
  makeToken({ id: 'tok-pd-005', hospital_id: HOSPITAL.id, department_id: 'dept-pd', doctor_id: 'usr-doc-pd', patient_id: 'pat-19', token_number: 'PD-005', queue_status: 'In Consultation', priority: 'Standard', issued_at: minsAgo(40), called_at: minsAgo(11), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(8), completed_at: null, registration_source: 'Self-Service', is_demo: true }),
  makeToken({ id: 'tok-pd-006', hospital_id: HOSPITAL.id, department_id: 'dept-pd', doctor_id: 'usr-doc-pd', patient_id: 'pat-20', token_number: 'PD-006', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(20), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Self-Service', is_demo: true }),
  // Cardiology
  makeToken({ id: 'tok-cd-002', hospital_id: HOSPITAL.id, department_id: 'dept-cd', doctor_id: 'usr-doc-cd', patient_id: 'pat-21', token_number: 'CD-002', queue_status: 'Completed', priority: 'Standard', issued_at: minsAgo(72), called_at: minsAgo(60), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(58), completed_at: minsAgo(43), registration_source: 'Reception', is_demo: true }),
  makeToken({ id: 'tok-cd-003', hospital_id: HOSPITAL.id, department_id: 'dept-cd', doctor_id: 'usr-doc-cd', patient_id: 'pat-22', token_number: 'CD-003', queue_status: 'In Consultation', priority: 'Standard', issued_at: minsAgo(38), called_at: minsAgo(15), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(13), completed_at: null, registration_source: 'Reception', is_demo: true }),
  makeToken({ id: 'tok-cd-004', hospital_id: HOSPITAL.id, department_id: 'dept-cd', doctor_id: 'usr-doc-cd', patient_id: 'pat-23', token_number: 'CD-004', queue_status: 'Waiting', priority: 'Emergency', priority_note: 'Elevated BP follow-up', issued_at: minsAgo(16), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Self-Service', is_demo: true }),
  // Laboratory
  makeToken({ id: 'tok-lb-002', hospital_id: HOSPITAL.id, department_id: 'dept-lab', doctor_id: null, patient_id: 'pat-24', token_number: 'LB-002', queue_status: 'Completed', priority: 'Standard', issued_at: minsAgo(55), called_at: minsAgo(47), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(45), completed_at: minsAgo(39), registration_source: 'Reception', is_demo: true }),
  makeToken({ id: 'tok-lb-003', hospital_id: HOSPITAL.id, department_id: 'dept-lab', doctor_id: null, patient_id: 'pat-25', token_number: 'LB-003', queue_status: 'In Consultation', priority: 'Standard', issued_at: minsAgo(25), called_at: minsAgo(9), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(6), completed_at: null, registration_source: 'Self-Service', is_demo: true }),
  makeToken({ id: 'tok-lb-004', hospital_id: HOSPITAL.id, department_id: 'dept-lab', doctor_id: null, patient_id: 'pat-26', token_number: 'LB-004', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(12), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Self-Service', is_demo: true }),
];

const minsFromNow = (m: number) => new Date(now + m * 60_000).toISOString();

export const appointments: StoredAppointment[] = [
  { id: 'apt-101', hospital_id: HOSPITAL.id, patient_id: 'pat-01', department_id: 'dept-gm', doctor_id: 'usr-doc-gm', scheduled_at: minsAgo(90), status: 'Completed', reason: 'Blood pressure follow-up', notes: 'Prescription renewed', linked_token_id: 'tok-a-012', is_demo: true, created_at: minsAgo(180), updated_at: minsAgo(78) },
  { id: 'apt-102', hospital_id: HOSPITAL.id, patient_id: 'pat-05', department_id: 'dept-gm', doctor_id: 'usr-doc-gm', scheduled_at: minsAgo(35), status: 'Checked In', reason: 'General annual checkup', linked_token_id: 'tok-a-014', is_demo: true, created_at: minsAgo(160), updated_at: minsAgo(44) },
  { id: 'apt-103', hospital_id: HOSPITAL.id, patient_id: 'pat-07', department_id: 'dept-gm', doctor_id: 'usr-doc-gm2', scheduled_at: minsFromNow(25), status: 'Scheduled', reason: 'Dizziness assessment', is_demo: true, created_at: minsAgo(120), updated_at: minsAgo(120) },
  { id: 'apt-104', hospital_id: HOSPITAL.id, patient_id: 'pat-12', department_id: 'dept-or', doctor_id: 'usr-doc-or', scheduled_at: minsFromNow(40), status: 'Scheduled', reason: 'Lower back pain review', is_demo: true, created_at: minsAgo(110), updated_at: minsAgo(110) },
  { id: 'apt-105', hospital_id: HOSPITAL.id, patient_id: 'pat-13', department_id: 'dept-or', doctor_id: 'usr-doc-or', scheduled_at: minsFromNow(90), status: 'Scheduled', reason: 'Ankle X-ray follow-up', is_demo: true, created_at: minsAgo(100), updated_at: minsAgo(100) },
  { id: 'apt-106', hospital_id: HOSPITAL.id, patient_id: 'pat-18', department_id: 'dept-pd', doctor_id: 'usr-doc-pd', scheduled_at: minsAgo(70), status: 'Completed', reason: 'Vaccination check', linked_token_id: 'tok-pd-004', is_demo: true, created_at: minsAgo(200), updated_at: minsAgo(50) },
  { id: 'apt-107', hospital_id: HOSPITAL.id, patient_id: 'pat-20', department_id: 'dept-pd', doctor_id: 'usr-doc-pd', scheduled_at: minsFromNow(55), status: 'Checked In', reason: 'Mild fever & follow-up', linked_token_id: 'tok-pd-006', is_demo: true, created_at: minsAgo(140), updated_at: minsAgo(20) },
  { id: 'apt-108', hospital_id: HOSPITAL.id, patient_id: 'pat-22', department_id: 'dept-cd', doctor_id: 'usr-doc-cd', scheduled_at: minsAgo(25), status: 'Checked In', reason: 'Lipid profile review', linked_token_id: 'tok-cd-003', is_demo: true, created_at: minsAgo(190), updated_at: minsAgo(38) },
  { id: 'apt-109', hospital_id: HOSPITAL.id, patient_id: 'pat-23', department_id: 'dept-cd', doctor_id: 'usr-doc-cd', scheduled_at: minsFromNow(120), status: 'Scheduled', reason: 'Hypertension consult', is_demo: true, created_at: minsAgo(80), updated_at: minsAgo(80) },
  { id: 'apt-110', hospital_id: HOSPITAL.id, patient_id: 'pat-04', department_id: 'dept-ent', doctor_id: 'usr-doc-ent', scheduled_at: minsFromNow(150), status: 'Scheduled', reason: 'Persistent sinus congestion', is_demo: true, created_at: minsAgo(90), updated_at: minsAgo(90) },
  { id: 'apt-111', hospital_id: HOSPITAL.id, patient_id: 'pat-17', department_id: 'dept-rad', doctor_id: null, scheduled_at: minsAgo(15), status: 'Cancelled', reason: 'Rescheduled by patient', notes: 'Patient requested afternoon slot', is_demo: true, created_at: minsAgo(240), updated_at: minsAgo(55) },
  { id: 'apt-112', hospital_id: HOSPITAL.id, patient_id: 'pat-26', department_id: 'dept-lab', doctor_id: null, scheduled_at: minsFromNow(30), status: 'Scheduled', reason: 'Thyroid screening panel', is_demo: true, created_at: minsAgo(60), updated_at: minsAgo(60) },
];

export const statusHistory: StoredHistoryEntry[] = [
  { id: 'hist-1', token_id: 'tok-a-014', previous_status: null, new_status: 'Waiting', changed_by_name: 'Self-Service Registration', changed_at: minsAgo(44) },
  { id: 'hist-2', token_id: 'tok-a-014', previous_status: 'Waiting', new_status: 'Called', changed_by_name: 'Dr. Arjun Mehta', changed_at: minsAgo(16) },
  { id: 'hist-3', token_id: 'tok-a-014', previous_status: 'Called', new_status: 'In Consultation', changed_by_name: 'Dr. Arjun Mehta', changed_at: minsAgo(12) },
  { id: 'hist-4', token_id: 'tok-a-015', previous_status: null, new_status: 'Waiting', changed_by_name: 'Self-Service Registration', changed_at: minsAgo(30) },
  { id: 'hist-5', token_id: 'tok-a-015', previous_status: 'Waiting', new_status: 'Called', changed_by_name: 'Dr. Arjun Mehta', note: '5-minute arrival grace period started', changed_at: minsAgo(1) },
  { id: 'hist-6', token_id: 'tok-a-016', previous_status: null, new_status: 'Waiting', changed_by_name: 'Priya Sharma (Reception)', changed_at: minsAgo(22) },
  { id: 'hist-7', token_id: 'tok-a-013', previous_status: 'Called', new_status: 'No Show', changed_by_name: 'System (Grace Timer)', note: 'Auto-marked No Show after 5-min grace period', changed_at: minsAgo(63) },
];

export const queueMessages: StoredMessage[] = [
  {
    id: 'msg-1',
    token_id: 'tok-a-015',
    sender_role: 'Doctor',
    sender_name: 'Dr. Arjun Mehta',
    body: 'Your token A-015 has been called to Room 102. Are you available to proceed?',
    simulated: true,
    created_at: minsAgo(1),
  },
  {
    id: 'msg-2',
    token_id: 'tok-a-015',
    sender_role: 'Patient',
    sender_name: 'Patient (A-015)',
    body: 'Yes, I am near the pharmacy and walking towards Room 102 now.',
    simulated: true,
    created_at: secsFromNow(-30),
  },
];

export const auditLogs: StoredAuditLog[] = [
  { id: 'aud-1', actor_id: 'usr-admin-1', actor_name: 'Ananya Verma', actor_role: 'Admin', action: 'Initialized OPD queue configuration (5-min no-show grace period)', entity_type: 'Settings', entity_id: 'queue-settings', created_at: minsAgo(120) },
  { id: 'aud-2', actor_id: 'usr-doc-gm', actor_name: 'Dr. Arjun Mehta', actor_role: 'Doctor', action: 'Completed consultation for token A-012', entity_type: 'QueueToken', entity_id: 'tok-a-012', created_at: minsAgo(78) },
  { id: 'aud-3', actor_id: 'sys', actor_name: 'System Grace Timer', actor_role: 'Admin', action: 'Auto-marked token A-013 as No Show after 5-minute grace expiry', entity_type: 'QueueToken', entity_id: 'tok-a-013', created_at: minsAgo(63) },
  { id: 'aud-4', actor_id: 'usr-doc-gm', actor_name: 'Dr. Arjun Mehta', actor_role: 'Doctor', action: 'Started consultation for token A-014', entity_type: 'QueueToken', entity_id: 'tok-a-014', created_at: minsAgo(12) },
  { id: 'aud-5', actor_id: 'usr-doc-gm', actor_name: 'Dr. Arjun Mehta', actor_role: 'Doctor', action: 'Called token A-015 (5-minute grace period started)', entity_type: 'QueueToken', entity_id: 'tok-a-015', created_at: minsAgo(1) },
];

// =====================================================================
// INDOOR HOSPITAL NAVIGATION GRAPH (Simulated Demo Floor Map 960 x 560)
// Generously spaced coordinates so zero labels overlap on any floor.
// =====================================================================
export const hospitalFloors: StoredFloor[] = [
  { floor_number: 0, label: 'Ground Floor', wing_summary: 'Main Entrance, Reception, General Medicine, Emergency, Pharmacy & Elevator Bank' },
  { floor_number: 1, label: 'First Floor', wing_summary: 'Orthopaedics, Pediatrics, Eye, Dermatology, Radiology, X-Ray & Ultrasound' },
  { floor_number: 2, label: 'Second Floor', wing_summary: 'Cardiology, GI, Neurology, Laboratory, Blood Collection & Inpatient Wards' },
];

export const hospitalLocations: StoredLocation[] = [
  // Ground Floor (0) — 960 x 560 spacious blueprint grid
  { code: 'ENT-01', name: 'Main Entrance', category: 'Entrance', floor_number: 0, floor_label: 'Ground Floor', x: 115, y: 420, description: 'Primary OPD visitor entry with wheelchair ramp and QR check-in stand.', is_accessible: true },
  { code: 'REC-01', name: 'Reception', category: 'Amenity', floor_number: 0, floor_label: 'Ground Floor', x: 285, y: 340, description: 'Central helpdesk for patient guidance and walk-in assistance.', is_accessible: true },
  { code: 'WSH-01', name: 'Washrooms', category: 'Amenity', floor_number: 0, floor_label: 'Ground Floor', x: 120, y: 125, description: 'Accessible restrooms near the west lobby corridor.', is_accessible: true },
  { code: 'REG-01', name: 'Registration Desk', category: 'Amenity', floor_number: 0, floor_label: 'Ground Floor', x: 285, y: 125, description: 'Assisted OPD registration and printed token slip desk.', is_accessible: true },
  { code: 'GM-01', name: 'General Medicine', category: 'Department', floor_number: 0, floor_label: 'Ground Floor', x: 480, y: 115, description: 'Rooms 102–105 · Adult OPD, ENT & Respiratory consultations.', is_accessible: true },
  { code: 'PHM-01', name: 'Pharmacy', category: 'Amenity', floor_number: 0, floor_label: 'Ground Floor', x: 700, y: 115, description: 'Outpatient medicine dispensing counter & Dental corridor (Room 108).', is_accessible: true },
  { code: 'LFT-01', name: 'Main Lift', category: 'Transit', floor_number: 0, floor_label: 'Ground Floor', x: 455, y: 245, description: 'Step-free central elevator bank connecting Ground, 1st & 2nd floors.', is_accessible: true },
  { code: 'STR-01', name: 'Central Stairs', category: 'Transit', floor_number: 0, floor_label: 'Ground Floor', x: 615, y: 245, description: 'Main stairwell adjacent to the elevator lobby (not wheelchair accessible).', is_accessible: false },
  { code: 'WTA-01', name: 'Waiting Area', category: 'Amenity', floor_number: 0, floor_label: 'Ground Floor', x: 445, y: 405, description: 'Seated central waiting hall with live public queue display screens.', is_accessible: true },
  { code: 'WTR-01', name: 'Drinking Water', category: 'Amenity', floor_number: 0, floor_label: 'Ground Floor', x: 625, y: 405, description: 'Filtered drinking water station along the south waiting corridor.', is_accessible: true },
  { code: 'EMG-02', name: 'Emergency Dept', category: 'Emergency', floor_number: 0, floor_label: 'Ground Floor', x: 825, y: 255, description: '24/7 urgent triage and emergency medical stabilization wing.', is_accessible: true },
  { code: 'EMG-01', name: 'Emergency Entrance', category: 'Emergency', floor_number: 0, floor_label: 'Ground Floor', x: 825, y: 420, description: 'Direct ambulance bay and urgent walk-in entry (no OPD token needed).', is_accessible: true },

  // First Floor (1)
  { code: 'OR-01', name: 'Orthopaedics', category: 'Department', floor_number: 1, floor_label: 'First Floor', x: 185, y: 140, description: 'Room 210–212 · Bone, joint, mobility & Dermatology clinics.', is_accessible: true },
  { code: 'PD-01', name: 'Pediatrics', category: 'Department', floor_number: 1, floor_label: 'First Floor', x: 185, y: 375, description: 'Room 204–206 · Child Healthcare & Ophthalmology (Eye) wing.', is_accessible: true },
  { code: 'LFT-02', name: 'Main Lift (1F)', category: 'Transit', floor_number: 1, floor_label: 'First Floor', x: 455, y: 255, description: 'First floor elevator lobby serving Orthopaedics, Pediatrics & Radiology.', is_accessible: true },
  { code: 'STR-02', name: 'Central Stairs (1F)', category: 'Transit', floor_number: 1, floor_label: 'First Floor', x: 615, y: 255, description: 'First floor stairwell landing next to Radiology corridor.', is_accessible: false },
  { code: 'RAD-01', name: 'Radiology Suite', category: 'Diagnostics', floor_number: 1, floor_label: 'First Floor', x: 660, y: 130, description: 'Suite 218 · Imaging reception connecting X-Ray and Ultrasound.', is_accessible: true },
  { code: 'RAD-02', name: 'X-Ray Room', category: 'Diagnostics', floor_number: 1, floor_label: 'First Floor', x: 830, y: 130, description: 'Digital radiography room inside the east Radiology wing.', is_accessible: true },
  { code: 'RAD-03', name: 'Ultrasound Room', category: 'Diagnostics', floor_number: 1, floor_label: 'First Floor', x: 810, y: 375, description: 'Diagnostic ultrasound suite along the south imaging corridor.', is_accessible: true },

  // Second Floor (2)
  { code: 'CD-01', name: 'Cardiology', category: 'Department', floor_number: 2, floor_label: 'Second Floor', x: 195, y: 145, description: 'Rooms 301–306 · Heart, ECG, GI & Neurology specialist wing.', is_accessible: true },
  { code: 'WRD-01', name: 'Hospital Wards', category: 'Ward', floor_number: 2, floor_label: 'Second Floor', x: 195, y: 375, description: 'Inpatient Wards A & B and Women’s Healthcare (Room 304).', is_accessible: true },
  { code: 'LFT-03', name: 'Main Lift (2F)', category: 'Transit', floor_number: 2, floor_label: 'Second Floor', x: 455, y: 255, description: 'Second floor elevator lobby for Cardiology, Labs & Wards.', is_accessible: true },
  { code: 'LAB-01', name: 'Laboratory', category: 'Diagnostics', floor_number: 2, floor_label: 'Second Floor', x: 665, y: 145, description: 'Room 308 · Diagnostic pathology and report pickup.', is_accessible: true },
  { code: 'BLD-01', name: 'Blood Collection', category: 'Diagnostics', floor_number: 2, floor_label: 'Second Floor', x: 800, y: 375, description: 'Sample collection counter connected to the Laboratory corridor.', is_accessible: true },
];

export const navigationEdges: StoredEdge[] = [
  // Ground floor corridors with explicit directional instructions
  {
    from_code: 'ENT-01',
    to_code: 'REC-01',
    weight: 18,
    corridor_label: 'Main Entrance Foyer',
    instruction_en: 'Enter through the Main Entrance foyer and walk straight 18m to the Reception helpdesk.',
    reverse_instruction_en: 'Walk 18m south through the Main Entrance foyer to exit.',
    instruction_hi: 'मुख्य प्रवेश द्वार से अंदर आएं और सीधे 18 मीटर चलकर रिसेप्शन हेल्पडेस्क तक पहुंचें।',
    reverse_instruction_hi: 'रिसेप्शन से 18 मीटर आगे मुख्य प्रवेश द्वार की ओर जाएं।',
  },
  {
    from_code: 'REC-01',
    to_code: 'REG-01',
    weight: 14,
    corridor_label: 'West OPD Corridor',
    instruction_en: 'Head past the Reception desk along the West OPD Corridor (14m) to the Registration Desk.',
    reverse_instruction_en: 'Walk 14m down the West OPD Corridor back to Reception.',
    instruction_hi: 'रिसेप्शन से पश्चिमी ओपीडी गलियारे से होते हुए 14 मीटर चलकर रजिस्ट्रेशन डेस्क पर पहुंचें।',
    reverse_instruction_hi: 'रजिस्ट्रेशन डेस्क से पश्चिमी ओपीडी गलियारे से होते हुए रिसेप्शन पर लौटें।',
  },
  {
    from_code: 'REC-01',
    to_code: 'WSH-01',
    weight: 18,
    corridor_label: 'West Lobby Hall',
    instruction_en: 'Turn into the West Lobby Hall (18m) towards the accessible Washrooms.',
    reverse_instruction_en: 'Return along the West Lobby Hall (18m) to Reception.',
    instruction_hi: 'वेस्ट लॉबी हॉल की तरफ मुड़ें और 18 मीटर चलकर शौचालय तक पहुंचें।',
    reverse_instruction_hi: 'वेस्ट लॉबी हॉल से वापस रिसेप्शन तक आएं।',
  },
  {
    from_code: 'REC-01',
    to_code: 'WTA-01',
    weight: 16,
    corridor_label: 'Central Atrium Walkway',
    instruction_en: 'Follow the Central Atrium Walkway (16m) to the seated Waiting Area.',
    reverse_instruction_en: 'Walk 16m through the Central Atrium Walkway to Reception.',
    instruction_hi: 'सेंट्रल एट्रियम वॉकवे से 16 मीटर चलकर प्रतीक्षा कक्ष (Waiting Area) तक जाएं।',
    reverse_instruction_hi: 'प्रतीक्षा कक्ष से सेंट्रल एट्रियम वॉकवे द्वारा रिसेप्शन पर लौटें।',
  },
  {
    from_code: 'REC-01',
    to_code: 'LFT-01',
    weight: 15,
    corridor_label: 'Elevator Concourse',
    instruction_en: 'Walk along the Elevator Concourse (15m) from Reception to the Main Lift bank.',
    reverse_instruction_en: 'Exit the Main Lift lobby and walk 15m via the Elevator Concourse to Reception.',
    instruction_hi: 'रिसेप्शन से एलिवेटर कॉनकोर्स (15 मीटर) पर चलकर मुख्य लिफ्ट तक पहुंचें।',
    reverse_instruction_hi: 'मुख्य लिफ्ट से निकलकर 15 मीटर चलकर रिसेप्शन पर जाएं।',
  },
  {
    from_code: 'REG-01',
    to_code: 'GM-01',
    weight: 18,
    corridor_label: 'North OPD Corridor',
    instruction_en: 'Proceed 18m east along the North OPD Corridor to General Medicine (Rooms 102–105).',
    reverse_instruction_en: 'Walk 18m west along the North OPD Corridor to the Registration Desk.',
    instruction_hi: 'उत्तरी ओपीडी गलियारे से 18 मीटर पूर्व में जनरल मेडिसिन (कमरा 102–105) की ओर जाएं।',
    reverse_instruction_hi: 'उत्तरी ओपीडी गलियारे से रजिस्ट्रेशन डेस्क की ओर लौटें।',
  },
  {
    from_code: 'REG-01',
    to_code: 'LFT-01',
    weight: 16,
    corridor_label: 'North Concourse Link',
    instruction_en: 'Follow the North Concourse Link (16m) to reach the Main Lift lobby.',
    reverse_instruction_en: 'Take the North Concourse Link (16m) to the Registration Desk.',
    instruction_hi: 'नॉर्थ कॉनकोर्स लिंक से 16 मीटर चलकर मुख्य लिफ्ट लॉबी तक जाएं।',
    reverse_instruction_hi: 'मुख्य लिफ्ट लॉबी से नॉर्थ कॉनकोर्स लिंक द्वारा रजिस्ट्रेशन डेस्क पर पहुंचें।',
  },
  {
    from_code: 'GM-01',
    to_code: 'LFT-01',
    weight: 10,
    corridor_label: 'Central Spine Passage',
    instruction_en: 'Walk 10m via the Central Spine Passage from General Medicine to the Main Lift.',
    reverse_instruction_en: 'Exit the Main Lift and follow the Central Spine Passage (10m) to General Medicine.',
    instruction_hi: 'जनरल मेडिसिन से सेंट्रल स्पाइन पैसेज द्वारा 10 मीटर चलकर मुख्य लिफ्ट तक पहुंचें।',
    reverse_instruction_hi: 'लिफ्ट से निकलकर 10 मीटर सीधे जनरल मेडिसिन की तरफ जाएं।',
  },
  {
    from_code: 'GM-01',
    to_code: 'PHM-01',
    weight: 18,
    corridor_label: 'North OPD Corridor',
    instruction_en: 'Continue 18m east along the North OPD Corridor to the Pharmacy counter.',
    reverse_instruction_en: 'Walk 18m west along the North OPD Corridor to General Medicine.',
    instruction_hi: 'उत्तरी ओपीडी गलियारे पर 18 मीटर आगे बढ़कर फार्मेसी काउंटर पर पहुंचें।',
    reverse_instruction_hi: 'फार्मेसी से उत्तरी गलियारे द्वारा जनरल मेडिसिन जाएं।',
  },
  {
    from_code: 'LFT-01',
    to_code: 'STR-01',
    weight: 10,
    corridor_label: 'Vertical Transit Hall',
    instruction_en: 'Cross the Vertical Transit Hall (10m) from the Main Lift to the Central Stairs.',
    reverse_instruction_en: 'Walk 10m across the Vertical Transit Hall to the Main Lift.',
    instruction_hi: 'लिफ्ट लॉबी से 10 मीटर आगे मुख्य सीढ़ियों तक पहुंचें।',
    reverse_instruction_hi: 'सीढ़ियों से 10 मीटर चलकर मुख्य लिफ्ट लॉबी तक जाएं।',
  },
  {
    from_code: 'LFT-01',
    to_code: 'WTA-01',
    weight: 12,
    corridor_label: 'Central Atrium Walkway',
    instruction_en: 'Head 12m into the Central Atrium Walkway toward the Waiting Area.',
    reverse_instruction_en: 'Walk 12m from the Waiting Area to the Main Lift lobby.',
    instruction_hi: 'मुख्य लिफ्ट से 12 मीटर चलकर प्रतीक्षा कक्ष तक पहुंचें।',
    reverse_instruction_hi: 'प्रतीक्षा कक्ष से 12 मीटर चलकर मुख्य लिफ्ट लॉबी तक जाएं।',
  },
  {
    from_code: 'WTA-01',
    to_code: 'WTR-01',
    weight: 14,
    corridor_label: 'South Waiting Corridor',
    instruction_en: 'Walk 14m east along the South Waiting Corridor to the Drinking Water station.',
    reverse_instruction_en: 'Walk 14m west along the South Waiting Corridor to the Waiting Area.',
    instruction_hi: 'दक्षिणी प्रतीक्षा गलियारे पर 14 मीटर चलकर पीने के पानी के स्टेशन तक पहुंचें।',
    reverse_instruction_hi: 'पीने के पानी के स्टेशन से प्रतीक्षा कक्ष की ओर लौटें।',
  },
  {
    from_code: 'STR-01',
    to_code: 'PHM-01',
    weight: 14,
    corridor_label: 'East Pharmacy Passage',
    instruction_en: 'Take the East Pharmacy Passage (14m) to the Pharmacy counter.',
    reverse_instruction_en: 'Walk 14m via the East Pharmacy Passage back to the Central Stairs.',
    instruction_hi: 'ईस्ट फार्मेसी पैसेज से 14 मीटर चलकर फार्मेसी तक जाएं।',
    reverse_instruction_hi: 'फार्मेसी से ईस्ट फार्मेसी पैसेज द्वारा मुख्य सीढ़ियों पर पहुंचें।',
  },
  {
    from_code: 'STR-01',
    to_code: 'WTR-01',
    weight: 10,
    corridor_label: 'South Transit Link',
    instruction_en: 'Walk 10m down the South Transit Link to the Drinking Water station.',
    reverse_instruction_en: 'Follow the South Transit Link (10m) to the Central Stairs.',
    instruction_hi: 'साउथ ट्रांजिट लिंक से 10 मीटर चलकर पीने के पानी के स्टेशन तक जाएं।',
    reverse_instruction_hi: 'पीने के पानी के स्टेशन से मुख्य सीढ़ियों तक जाएं।',
  },
  {
    from_code: 'WTR-01',
    to_code: 'EMG-02',
    weight: 16,
    corridor_label: 'Red-Line Emergency Corridor',
    instruction_en: 'Follow the red floor line along the Emergency Corridor (16m) to the Emergency Dept.',
    reverse_instruction_en: 'Exit the Emergency wing along the corridor (16m) to the Waiting Area hall.',
    instruction_hi: 'लाल निशान वाले इमरजेंसी गलियारे पर 16 मीटर चलकर इमरजेंसी विभाग पहुंचें।',
    reverse_instruction_hi: 'इमरजेंसी विभाग से निकलकर प्रतीक्षा कक्ष की ओर जाएं।',
  },
  {
    from_code: 'EMG-02',
    to_code: 'EMG-01',
    weight: 12,
    corridor_label: 'Ambulance Bay Access',
    instruction_en: 'Proceed 12m straight through the Emergency triage corridor to the Emergency Entrance.',
    reverse_instruction_en: 'Enter directly from the Emergency Entrance (12m) into the Emergency Dept.',
    instruction_hi: 'इमरजेंसी ट्राइएज गलियारे से 12 मीटर चलकर इमरजेंसी प्रवेश द्वार तक पहुंचें।',
    reverse_instruction_hi: 'इमरजेंसी प्रवेश द्वार से सीधे इमरजेंसी विभाग में आएं।',
  },
  {
    from_code: 'PHM-01',
    to_code: 'EMG-02',
    weight: 14,
    corridor_label: 'East Emergency Link',
    instruction_en: 'Follow the East Emergency Link (14m) beside the Pharmacy to the Emergency Dept.',
    reverse_instruction_en: 'Walk 14m north along the East Emergency Link to the Pharmacy.',
    instruction_hi: 'फार्मेसी के बगल से ईस्ट इमरजेंसी लिंक (14 मीटर) द्वारा इमरजेंसी विभाग जाएं।',
    reverse_instruction_hi: 'इमरजेंसी विभाग से फार्मेसी की ओर जाएं।',
  },

  // Vertical connections (Lift & Stairs)
  { from_code: 'LFT-01', to_code: 'LFT-02', weight: 12, is_vertical: true, corridor_label: 'Central Elevator Shaft' },
  { from_code: 'LFT-02', to_code: 'LFT-03', weight: 12, is_vertical: true, corridor_label: 'Central Elevator Shaft' },
  { from_code: 'STR-01', to_code: 'STR-02', weight: 16, is_vertical: true, corridor_label: 'Central Stairwell' },

  // First floor corridors
  {
    from_code: 'LFT-02',
    to_code: 'OR-01',
    weight: 20,
    corridor_label: '1F West Bone & Skin Wing',
    instruction_en: 'Turn west from the lift lobby and walk 20m along the 1F West Wing to Orthopaedics.',
    reverse_instruction_en: 'Walk 20m east from Orthopaedics back to the First Floor Lift lobby.',
    instruction_hi: 'पहली मंजिल लिफ्ट लॉबी से पश्चिम की ओर 20 मीटर चलकर ऑर्थोपेडिक्स विभाग पहुंचें।',
    reverse_instruction_hi: 'ऑर्थोपेडिक्स से 20 मीटर पूर्व की ओर लिफ्ट लॉबी तक जाएं।',
  },
  {
    from_code: 'LFT-02',
    to_code: 'PD-01',
    weight: 22,
    corridor_label: '1F Family & Eye Wing',
    instruction_en: 'Follow the 1F Family Wing corridor (22m) to Pediatrics and Ophthalmology.',
    reverse_instruction_en: 'Walk 22m back from Pediatrics to the First Floor Lift lobby.',
    instruction_hi: 'पहली मंजिल के फैमिली विंग गलियारे (22 मीटर) से पीडियाट्रिक्स और नेत्र विभाग पहुंचें।',
    reverse_instruction_hi: 'पीडियाट्रिक्स से वापस लिफ्ट लॉबी तक जाएं।',
  },
  {
    from_code: 'LFT-02',
    to_code: 'STR-02',
    weight: 10,
    corridor_label: '1F Transit Hall',
    instruction_en: 'Walk 10m across the 1F Transit Hall to the Central Stairs landing.',
    reverse_instruction_en: 'Walk 10m across the 1F Transit Hall to the Main Lift.',
    instruction_hi: 'ट्रांजिट हॉल से 10 मीटर आगे पहली मंजिल की सीढ़ियों तक जाएं।',
    reverse_instruction_hi: 'सीढ़ियों से 10 मीटर चलकर लिफ्ट तक जाएं।',
  },
  {
    from_code: 'LFT-02',
    to_code: 'RAD-01',
    weight: 18,
    corridor_label: '1F Imaging Corridor',
    instruction_en: 'Turn east from the lift lobby along the 1F Imaging Corridor (18m) to the Radiology Suite.',
    reverse_instruction_en: 'Walk 18m west along the 1F Imaging Corridor to the Lift lobby.',
    instruction_hi: 'लिफ्ट लॉबी से पूर्व में इमेजिंग गलियारे (18 मीटर) से रेडियोलॉजी सुइट पहुंचें।',
    reverse_instruction_hi: 'रेडियोलॉजी से इमेजिंग गलियारे द्वारा लिफ्ट लॉबी तक लौटें।',
  },
  {
    from_code: 'STR-02',
    to_code: 'RAD-01',
    weight: 12,
    corridor_label: '1F Imaging Corridor',
    instruction_en: 'Step out of the stairwell and walk 12m along the Imaging Corridor to Radiology.',
    reverse_instruction_en: 'Walk 12m back to the First Floor stairwell landing.',
    instruction_hi: 'सीढ़ियों से निकलकर इमेजिंग गलियारे पर 12 मीटर चलकर रेडियोलॉजी पहुंचें।',
    reverse_instruction_hi: 'रेडियोलॉजी से वापस सीढ़ियों तक आएं।',
  },
  {
    from_code: 'RAD-01',
    to_code: 'RAD-02',
    weight: 12,
    corridor_label: 'Radiology Suite Wing',
    instruction_en: 'Continue 12m inside the Radiology Suite wing to the X-Ray Room.',
    reverse_instruction_en: 'Return 12m to the Radiology reception desk.',
    instruction_hi: 'रेडियोलॉजी सुइट के अंदर 12 मीटर आगे चलकर एक्स-रे रूम पहुंचें।',
    reverse_instruction_hi: 'एक्स-रे रूम से रेडियोलॉजी रिसेप्शन लौटें।',
  },
  {
    from_code: 'RAD-01',
    to_code: 'RAD-03',
    weight: 16,
    corridor_label: 'East Imaging Passage',
    instruction_en: 'Follow the East Imaging Passage (16m) inside Radiology to the Ultrasound Room.',
    reverse_instruction_en: 'Walk 16m back to the Radiology Suite reception.',
    instruction_hi: 'ईस्ट इमेजिंग पैसेज (16 मीटर) से अल्ट्रासाउंड रूम तक पहुंचें।',
    reverse_instruction_hi: 'अल्ट्रासाउंड रूम से रेडियोलॉजी रिसेप्शन लौटें।',
  },

  // Second floor corridors
  {
    from_code: 'LFT-03',
    to_code: 'CD-01',
    weight: 20,
    corridor_label: '2F Specialty Wing',
    instruction_en: 'Turn west from the 2F lift lobby and walk 20m along the Specialty Wing to Cardiology.',
    reverse_instruction_en: 'Walk 20m east from Cardiology back to the Second Floor Lift.',
    instruction_hi: 'दूसरी मंजिल लिफ्ट लॉबी से पश्चिम की ओर 20 मीटर चलकर कार्डियोलॉजी पहुंचें।',
    reverse_instruction_hi: 'कार्डियोलॉजी से लिफ्ट लॉबी तक लौटें।',
  },
  {
    from_code: 'LFT-03',
    to_code: 'WRD-01',
    weight: 20,
    corridor_label: '2F Inpatient Ward Corridor',
    instruction_en: 'Follow the 2F Inpatient Ward Corridor (20m) to Hospital Wards & Women’s Care.',
    reverse_instruction_en: 'Return 20m along the Ward Corridor to the Second Floor Lift.',
    instruction_hi: 'इनपेशेंट वार्ड गलियारे (20 मीटर) से अस्पताल वार्ड तक पहुंचें।',
    reverse_instruction_hi: 'वार्ड से लिफ्ट लॉबी की ओर लौटें।',
  },
  {
    from_code: 'LFT-03',
    to_code: 'LAB-01',
    weight: 18,
    corridor_label: '2F Diagnostics Corridor',
    instruction_en: 'Turn east from the lift lobby along the 2F Diagnostics Corridor (18m) to the Laboratory.',
    reverse_instruction_en: 'Walk 18m west from the Laboratory back to the Second Floor Lift.',
    instruction_hi: 'लिफ्ट लॉबी से पूर्व में डायग्नोस्टिक्स गलियारे (18 मीटर) से लैबोरेटरी पहुंचें।',
    reverse_instruction_hi: 'लैबोरेटरी से लिफ्ट लॉबी तक लौटें।',
  },
  {
    from_code: 'LAB-01',
    to_code: 'BLD-01',
    weight: 14,
    corridor_label: 'Pathology Sample Corridor',
    instruction_en: 'Continue 14m along the Pathology Sample Corridor to the Blood Collection counter.',
    reverse_instruction_en: 'Return 14m to the Laboratory report counter.',
    instruction_hi: 'पैथोलॉजी सैंपल गलियारे से 14 मीटर चलकर ब्लड कलेक्शन काउंटर तक पहुंचें।',
    reverse_instruction_hi: 'ब्लड कलेक्शन से लैबोरेटरी काउंटर लौटें।',
  },
];

export const sessions = new Map<string, SessionEntry>();
export const notifications: StoredNotification[] = [];
export const notificationPreferences = new Map<string, StoredNotificationPreferences>();
export const appointmentReminders: StoredAppointmentReminder[] = [];
export const queueReassignments: StoredReassignment[] = [];
export const priorityRules = {
  weights: {
    Emergency: 100,
    Maternity: 70,
    'Senior Citizen': 65,
    Pediatric: 60,
    Priority: 50,
    Standard: 0,
  },
  fairness_wait_threshold_mins: 45,
  fairness_boost_per_min: 1.5,
  fairness_max_boost: 80,
};

let idCounter = 700;
export function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${idCounter}`;
}

/**
 * Consistent entity ID generator: emits UUIDs when backed by PostgreSQL
 * (preserving foreign-key integrity across patients, tokens, departments,
 * appointments, and staff) and readable prefixed IDs in local demo-memory mode.
 */
export function nextEntityId(prefix: string, useUuid: boolean): string {
  return useUuid ? crypto.randomUUID() : nextId(prefix);
}

export type CanonicalTokenPrefixMode = 'Department Code' | 'Sequential';

/**
 * Normalizes legacy DB/env token_prefix_mode values (e.g. 'department-code')
 * to the canonical API values ('Department Code' | 'Sequential').
 */
export function normalizeTokenPrefixMode(raw: unknown): CanonicalTokenPrefixMode {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (val === 'sequential') return 'Sequential';
  return 'Department Code';
}

let patientRefCounter = 2070;
export function getNextPatientReference(): string {
  patientRefCounter += 1;
  return `PT-${patientRefCounter}`;
}

export const historicalHourlyFlow = [
  { hour: '08:00', registrations: 14, completed: 8, avg_wait_mins: 9 },
  { hour: '09:00', registrations: 26, completed: 19, avg_wait_mins: 13 },
  { hour: '10:00', registrations: 34, completed: 25, avg_wait_mins: 17 },
  { hour: '11:00', registrations: 29, completed: 27, avg_wait_mins: 15 },
  { hour: '12:00', registrations: 18, completed: 22, avg_wait_mins: 11 },
  { hour: '13:00', registrations: 12, completed: 14, avg_wait_mins: 8 },
  { hour: '14:00', registrations: 21, completed: 18, avg_wait_mins: 12 },
];

export const historicalWeeklyFlow = [
  { day: 'Mon', registrations: 168, completed: 159, avg_wait_mins: 14 },
  { day: 'Tue', registrations: 152, completed: 146, avg_wait_mins: 12 },
  { day: 'Wed', registrations: 174, completed: 166, avg_wait_mins: 15 },
  { day: 'Thu', registrations: 149, completed: 141, avg_wait_mins: 11 },
  { day: 'Fri', registrations: 161, completed: 153, avg_wait_mins: 13 },
  { day: 'Sat', registrations: 118, completed: 112, avg_wait_mins: 10 },
];
