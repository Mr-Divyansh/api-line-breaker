import type {
  AccessRole,
  AppointmentStatus,
  AvailabilityStatus,
  DemoNotification,
  LocationCategory,
  PriorityCategory,
  TokenStatus,
  UserRole,
} from '../types';
import type { PriorityRulesConfig } from './queueIntelligence';

export const DEMO_HOSPITAL = {
  id: 'hosp-city-opd',
  name: 'City General Hospital — OPD Block',
  address: '140 Civic Health Avenue, Sector 4',
  contact: '+1 (555) 014-8200',
};

export interface DemoAccountRecord {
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
  department_id: string | null;
  patient_id?: string | null;
  room_label?: string | null;
  is_active: boolean;
  is_demo: boolean;
  created_at: string;
}

export interface DemoDepartmentRecord {
  id: string;
  hospital_id: string;
  name: string;
  code: string;
  floor_room: string;
  location_code: string;
  description: string;
  avg_consultation_mins: number;
  is_active: boolean;
  is_demo: boolean;
  last_token_seq: number;
}

export interface DemoPatientRecord {
  id: string;
  patient_reference: string;
  full_name: string;
  age: number;
  phone: string;
  visit_reason?: string;
  account_id?: string | null;
  is_demo: boolean;
  created_at: string;
}

export interface DemoTokenRecord {
  id: string;
  hospital_id: string;
  department_id: string;
  doctor_id: string | null;
  patient_id: string;
  token_number: string;
  tracking_token: string;
  queue_status: TokenStatus;
  priority: 'Standard' | 'Emergency';
  priority_category?: PriorityCategory;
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
  is_demo: boolean;
}

export interface DemoAppointmentRecord {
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

export interface DemoHistoryRecord {
  id: string;
  token_id: string;
  previous_status: TokenStatus | null;
  new_status: TokenStatus;
  changed_by_name: string;
  note?: string;
  changed_at: string;
}

export interface DemoMessageRecord {
  id: string;
  token_id: string;
  patient_id: string;
  doctor_id: string | null;
  department_id: string;
  sender_id: string | null;
  sender_role: 'Patient' | 'Doctor' | 'Receptionist' | 'Admin' | 'System';
  sender_name: string;
  body: string;
  simulated: boolean;
  read_by_doctor: boolean;
  read_by_patient: boolean;
  created_at: string;
}

export interface DemoAuditLogRecord {
  id: string;
  actor_id: string;
  actor_name: string;
  actor_role: UserRole;
  action: string;
  entity_type: string;
  entity_id: string;
  created_at: string;
}

export interface DemoLocationRecord {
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

export interface DemoSettingsRecord {
  key: 'queue_settings';
  grace_period_seconds: number;
  default_extension_minutes: number;
  auto_no_show_enabled: boolean;
  auto_advance_enabled: boolean;
  auto_demo_arrivals_enabled: boolean;
  demo_arrival_interval_seconds: number;
  demo_max_waiting_per_dept?: number;
  demo_max_total_tokens?: number;
  demo_batch_size?: number;
  demo_mode: boolean;
  hospital_name: string;
  hospital_address: string;
  hospital_contact: string;
  token_prefix_mode: 'Department Code' | 'Sequential';
  allow_walk_in_self_service: boolean;
  seeded_at: string;
  schema_version: number;
}

export interface DemoDatabaseSnapshot {
  settings: DemoSettingsRecord;
  accounts: DemoAccountRecord[];
  departments: DemoDepartmentRecord[];
  patients: DemoPatientRecord[];
  tokens: DemoTokenRecord[];
  appointments: DemoAppointmentRecord[];
  status_history: DemoHistoryRecord[];
  messages: DemoMessageRecord[];
  notifications: DemoNotification[];
  audit_logs: DemoAuditLogRecord[];
  locations: DemoLocationRecord[];
  priority_rules?: PriorityRulesConfig;
}

export const DEMO_DB_SCHEMA_VERSION = 1;

export function createDemoSeedSnapshot(nowMs = Date.now()): DemoDatabaseSnapshot {
  const minsAgo = (m: number) => new Date(nowMs - m * 60_000).toISOString();
  const minsFromNow = (m: number) => new Date(nowMs + m * 60_000).toISOString();
  const secsFromNow = (s: number) => new Date(nowMs + s * 1000).toISOString();

  const departments: DemoDepartmentRecord[] = [
    { id: 'dept-gm', hospital_id: DEMO_HOSPITAL.id, name: 'General Medicine', code: 'A', floor_room: 'Ground Floor · Room 102', location_code: 'GM-01', description: 'Primary adult consultations, fever, blood pressure, and general checkups.', avg_consultation_mins: 8, is_active: true, is_demo: true, last_token_seq: 18 },
    { id: 'dept-or', hospital_id: DEMO_HOSPITAL.id, name: 'Orthopaedics', code: 'B', floor_room: '1st Floor · Room 210', location_code: 'OR-01', description: 'Joint pain, fractures, spine care, and mobility assessments.', avg_consultation_mins: 12, is_active: true, is_demo: true, last_token_seq: 10 },
    { id: 'dept-cd', hospital_id: DEMO_HOSPITAL.id, name: 'Cardiology', code: 'CD', floor_room: '2nd Floor · Room 301', location_code: 'CD-01', description: 'Heart health screening, ECG follow-ups, and specialist consultations.', avg_consultation_mins: 15, is_active: true, is_demo: true, last_token_seq: 4 },
    { id: 'dept-rad', hospital_id: DEMO_HOSPITAL.id, name: 'Radiology', code: 'C', floor_room: '1st Floor · Suite 218', location_code: 'RAD-01', description: 'X-Ray, Ultrasound, and outpatient diagnostic imaging.', avg_consultation_mins: 10, is_active: true, is_demo: true, last_token_seq: 5 },
    { id: 'dept-pd', hospital_id: DEMO_HOSPITAL.id, name: 'Pediatrics', code: 'PD', floor_room: '1st Floor · Room 204', location_code: 'PD-01', description: 'Outpatient care for infants, children, and adolescents.', avg_consultation_mins: 10, is_active: true, is_demo: true, last_token_seq: 6 },
    { id: 'dept-lab', hospital_id: DEMO_HOSPITAL.id, name: 'Laboratory', code: 'LB', floor_room: '2nd Floor · Room 308', location_code: 'LAB-01', description: 'Pathology, blood collection, and outpatient lab reports.', avg_consultation_mins: 6, is_active: true, is_demo: true, last_token_seq: 4 },
    { id: 'dept-eye', hospital_id: DEMO_HOSPITAL.id, name: 'Ophthalmology (Eye)', code: 'EY', floor_room: '1st Floor · Room 206', location_code: 'PD-01', description: 'Vision checks, eye irritation, and outpatient eye care.', avg_consultation_mins: 10, is_active: true, is_demo: true, last_token_seq: 2 },
    { id: 'dept-ent', hospital_id: DEMO_HOSPITAL.id, name: 'ENT Clinic', code: 'EN', floor_room: 'Ground Floor · Room 105', location_code: 'GM-01', description: 'Ear, nose, throat, sinus, and hearing consultations.', avg_consultation_mins: 9, is_active: true, is_demo: true, last_token_seq: 3 },
    { id: 'dept-derm', hospital_id: DEMO_HOSPITAL.id, name: 'Dermatology (Skin)', code: 'DM', floor_room: '1st Floor · Room 212', location_code: 'OR-01', description: 'Rashes, allergies, skin infections, and follow-up care.', avg_consultation_mins: 9, is_active: true, is_demo: true, last_token_seq: 2 },
    { id: 'dept-dent', hospital_id: DEMO_HOSPITAL.id, name: 'Dental Care', code: 'DN', floor_room: 'Ground Floor · Room 108', location_code: 'PHM-01', description: 'Toothache, oral hygiene, and outpatient dental consultations.', avg_consultation_mins: 14, is_active: true, is_demo: true, last_token_seq: 2 },
    { id: 'dept-gyn', hospital_id: DEMO_HOSPITAL.id, name: "Women's Healthcare", code: 'GY', floor_room: '2nd Floor · Room 304', location_code: 'WRD-01', description: 'Gynecology, prenatal checkups, and women’s outpatient care.', avg_consultation_mins: 12, is_active: true, is_demo: true, last_token_seq: 3 },
    { id: 'dept-gi', hospital_id: DEMO_HOSPITAL.id, name: 'Gastroenterology', code: 'GI', floor_room: '2nd Floor · Room 305', location_code: 'CD-01', description: 'Stomach pain, digestion, acidity, and liver consultations.', avg_consultation_mins: 11, is_active: true, is_demo: true, last_token_seq: 1 },
    { id: 'dept-neuro', hospital_id: DEMO_HOSPITAL.id, name: 'Neurology', code: 'NR', floor_room: '2nd Floor · Room 306', location_code: 'CD-01', description: 'Headaches, dizziness, nerve assessments, and follow-ups.', avg_consultation_mins: 15, is_active: true, is_demo: true, last_token_seq: 1 },
    { id: 'dept-resp', hospital_id: DEMO_HOSPITAL.id, name: 'Respiratory / Pulmonology', code: 'PL', floor_room: 'Ground Floor · Room 104', location_code: 'GM-01', description: 'Cough, asthma, breathing concerns, and lung follow-ups.', avg_consultation_mins: 10, is_active: true, is_demo: true, last_token_seq: 2 },
  ];

  const accounts: DemoAccountRecord[] = [
    // Staff / Reception
    { id: 'usr-rec-1', name: 'Priya Sharma', email: 'reception@hospital.demo', role: 'Receptionist', access_role: 'Reception Staff', designation: 'Senior Front Desk Officer', schedule_summary: 'Mon–Sat · 08:00–16:00', availability_status: 'Available', phone: '555-0201', department_id: null, room_label: 'REC-01', is_active: true, is_demo: true, created_at: minsAgo(60 * 24 * 14) },
    { id: 'usr-rec-2', name: 'Siddharth Kapoor', email: 'desk2@hospital.demo', role: 'Receptionist', access_role: 'Reception Staff', designation: 'Patient Intake Coordinator', schedule_summary: 'Mon–Sat · 10:00–18:00', availability_status: 'Available', phone: '555-0202', department_id: null, room_label: 'REG-01', is_active: true, is_demo: true, created_at: minsAgo(60 * 24 * 14) },
    { id: 'usr-qm-1', name: 'Nandini Rao', email: 'queue.manager@hospital.demo', role: 'Receptionist', access_role: 'Queue Manager', designation: 'OPD Queue Coordinator', schedule_summary: 'Mon–Sat · 08:30–16:30', availability_status: 'Available', phone: '555-0203', department_id: null, room_label: 'Central Hub', is_active: true, is_demo: true, created_at: minsAgo(60 * 24 * 14) },
    { id: 'usr-emg-1', name: 'Karan Malhotra', email: 'triage@hospital.demo', role: 'Receptionist', access_role: 'Emergency Staff', designation: 'Emergency Desk Officer', schedule_summary: 'Rotational · 24/7 Shift', availability_status: 'In Clinic', phone: '555-0204', department_id: null, room_label: 'EMG-01', is_active: true, is_demo: true, created_at: minsAgo(60 * 24 * 14) },
    // Doctors
    { id: 'usr-doc-gm', name: 'Dr. Arjun Mehta', email: 'dr.mehta@hospital.demo', role: 'Doctor', access_role: 'Doctor', designation: 'Consultant Physician', specialization: 'Internal Medicine', schedule_summary: 'Mon–Fri · 09:00–15:00', availability_status: 'In Clinic', phone: '555-0211', department_id: 'dept-gm', room_label: 'Room 102', is_active: true, is_demo: true, created_at: minsAgo(60 * 24 * 14) },
    { id: 'usr-doc-gm2', name: 'Dr. Meera Iyer', email: 'dr.iyer@hospital.demo', role: 'Doctor', access_role: 'Doctor', designation: 'Senior Resident (Medicine)', specialization: 'Family & Primary Care', schedule_summary: 'Mon–Sat · 11:00–17:00', availability_status: 'Available', phone: '555-0212', department_id: 'dept-gm', room_label: 'Room 103', is_active: true, is_demo: true, created_at: minsAgo(60 * 24 * 14) },
    { id: 'usr-doc-or', name: 'Dr. Rohan Kulkarni', email: 'dr.kulkarni@hospital.demo', role: 'Doctor', access_role: 'Doctor', designation: 'Orthopaedic Surgeon', specialization: 'Joint & Spine Care', schedule_summary: 'Mon–Sat · 09:30–16:00', availability_status: 'In Clinic', phone: '555-0213', department_id: 'dept-or', room_label: 'Room 210', is_active: true, is_demo: true, created_at: minsAgo(60 * 24 * 14) },
    { id: 'usr-doc-pd', name: 'Dr. Kavita Nair', email: 'dr.nair@hospital.demo', role: 'Doctor', access_role: 'Doctor', designation: 'Pediatric Specialist', specialization: 'Neonatal & Child Care', schedule_summary: 'Mon–Fri · 09:00–14:30', availability_status: 'In Clinic', phone: '555-0214', department_id: 'dept-pd', room_label: 'Room 204', is_active: true, is_demo: true, created_at: minsAgo(60 * 24 * 14) },
    { id: 'usr-doc-cd', name: 'Dr. Vikram Rao', email: 'dr.rao@hospital.demo', role: 'Doctor', access_role: 'Doctor', designation: 'Consultant Cardiologist', specialization: 'Preventive Cardiology', schedule_summary: 'Tue–Sat · 10:00–16:30', availability_status: 'In Clinic', phone: '555-0215', department_id: 'dept-cd', room_label: 'Room 301', is_active: true, is_demo: true, created_at: minsAgo(60 * 24 * 14) },
    { id: 'usr-doc-ent', name: 'Dr. Sneha Joshi', email: 'dr.joshi@hospital.demo', role: 'Doctor', access_role: 'Doctor', designation: 'ENT Consultant', specialization: 'Otolaryngology', schedule_summary: 'Mon–Sat · 10:00–15:30', availability_status: 'On Break', phone: '555-0216', department_id: 'dept-ent', room_label: 'Room 105', is_active: true, is_demo: true, created_at: minsAgo(60 * 24 * 14) },
    // Admin
    { id: 'usr-admin-1', name: 'Ananya Verma', email: 'admin@hospital.demo', role: 'Admin', access_role: 'Super Admin', designation: 'Hospital Operations Administrator', schedule_summary: 'Mon–Sat · 08:30–17:30', availability_status: 'Available', phone: '555-0299', department_id: null, room_label: 'Admin Block', is_active: true, is_demo: true, created_at: minsAgo(60 * 24 * 14) },
    // Demo Patient Accounts (for testing Patient Portal & Patient <-> Doctor messaging)
    { id: 'usr-pat-06', name: 'Sunita Joshi', email: 'patient.sunita@hospital.demo', role: 'Patient', designation: 'OPD Patient · Token A-015', phone: '555-0106', department_id: 'dept-gm', patient_id: 'pat-06', is_active: true, is_demo: true, created_at: minsAgo(30) },
    { id: 'usr-pat-07', name: 'Deepak Das', email: 'patient.deepak@hospital.demo', role: 'Patient', designation: 'OPD Patient · Token A-016', phone: '555-0107', department_id: 'dept-gm', patient_id: 'pat-07', is_active: true, is_demo: true, created_at: minsAgo(22) },
    { id: 'usr-pat-12', name: 'Arvind Chawla', email: 'patient.arvind@hospital.demo', role: 'Patient', designation: 'OPD Patient · Token B-009', phone: '555-0112', department_id: 'dept-or', patient_id: 'pat-12', is_active: true, is_demo: true, created_at: minsAgo(24) },
    { id: 'usr-pat-20', name: 'Kabir Shah', email: 'patient.kabir@hospital.demo', role: 'Patient', designation: 'OPD Patient · Token PD-006', phone: '555-0120', department_id: 'dept-pd', patient_id: 'pat-20', is_active: true, is_demo: true, created_at: minsAgo(20) },
    { id: 'usr-pat-23', name: 'Prakash Sen', email: 'patient.prakash@hospital.demo', role: 'Patient', designation: 'OPD Patient · Token CD-004', phone: '555-0123', department_id: 'dept-cd', patient_id: 'pat-23', is_active: true, is_demo: true, created_at: minsAgo(16) },
  ];

  const patients: DemoPatientRecord[] = [
    { id: 'pat-01', patient_reference: 'PT-2041', full_name: 'Ramesh Iyer', age: 54, phone: '555-0101', visit_reason: 'Follow-up blood pressure check', is_demo: true, created_at: minsAgo(95) },
    { id: 'pat-02', patient_reference: 'PT-2042', full_name: 'Meena Patel', age: 41, phone: '555-0102', visit_reason: 'Seasonal fever and fatigue', is_demo: true, created_at: minsAgo(82) },
    { id: 'pat-03', patient_reference: 'PT-2043', full_name: 'Suresh Rao', age: 62, phone: '555-0103', visit_reason: 'Routine medication renewal', is_demo: true, created_at: minsAgo(74) },
    { id: 'pat-04', patient_reference: 'PT-2044', full_name: 'Neha Gupta', age: 29, phone: '555-0104', visit_reason: 'Persistent cough', is_demo: true, created_at: minsAgo(64) },
    { id: 'pat-05', patient_reference: 'PT-2045', full_name: 'Vikram Singh', age: 47, phone: '555-0105', visit_reason: 'General checkup', is_demo: true, created_at: minsAgo(44) },
    { id: 'pat-06', patient_reference: 'PT-2046', full_name: 'Sunita Joshi', age: 36, phone: '555-0106', visit_reason: 'Wellness consultation', account_id: 'usr-pat-06', is_demo: true, created_at: minsAgo(30) },
    { id: 'pat-07', patient_reference: 'PT-2047', full_name: 'Deepak Das', age: 58, phone: '555-0107', visit_reason: 'Dizziness episodes', account_id: 'usr-pat-07', is_demo: true, created_at: minsAgo(22) },
    { id: 'pat-08', patient_reference: 'PT-2048', full_name: 'Kiran Desai', age: 33, phone: '555-0108', visit_reason: 'Annual physical', is_demo: true, created_at: minsAgo(15) },
    { id: 'pat-09', patient_reference: 'PT-2049', full_name: 'Harish Kumar', age: 49, phone: '555-0109', visit_reason: 'Migraine follow-up', is_demo: true, created_at: minsAgo(8) },
    { id: 'pat-10', patient_reference: 'PT-2050', full_name: 'Rajesh Nair', age: 52, phone: '555-0110', visit_reason: 'Knee stiffness', is_demo: true, created_at: minsAgo(70) },
    { id: 'pat-11', patient_reference: 'PT-2051', full_name: 'Pooja Bhat', age: 31, phone: '555-0111', visit_reason: 'Wrist sprain', is_demo: true, created_at: minsAgo(42) },
    { id: 'pat-12', patient_reference: 'PT-2052', full_name: 'Arvind Chawla', age: 60, phone: '555-0112', visit_reason: 'Lower back pain', account_id: 'usr-pat-12', is_demo: true, created_at: minsAgo(24) },
    { id: 'pat-13', patient_reference: 'PT-2053', full_name: 'Gaurav Malik', age: 28, phone: '555-0113', visit_reason: 'Ankle X-ray review', is_demo: true, created_at: minsAgo(11) },
    { id: 'pat-14', patient_reference: 'PT-2054', full_name: 'Amit Saxena', age: 35, phone: '555-0114', visit_reason: 'Chest X-Ray referral', is_demo: true, created_at: minsAgo(62) },
    { id: 'pat-15', patient_reference: 'PT-2055', full_name: 'Rekha Pillai', age: 42, phone: '555-0115', visit_reason: 'Knee X-Ray', is_demo: true, created_at: minsAgo(36) },
    { id: 'pat-16', patient_reference: 'PT-2056', full_name: 'Manish Tiwari', age: 38, phone: '555-0116', visit_reason: 'Abdominal ultrasound', is_demo: true, created_at: minsAgo(19) },
    { id: 'pat-17', patient_reference: 'PT-2057', full_name: 'Farah Khan', age: 27, phone: '555-0117', visit_reason: 'Follow-up imaging', is_demo: true, created_at: minsAgo(10) },
    { id: 'pat-18', patient_reference: 'PT-2058', full_name: 'Aarav Menon', age: 6, phone: '555-0118', visit_reason: 'Vaccination check', is_demo: true, created_at: minsAgo(75) },
    { id: 'pat-19', patient_reference: 'PT-2059', full_name: 'Diya Kapoor', age: 4, phone: '555-0119', visit_reason: 'Earache and cold', is_demo: true, created_at: minsAgo(40) },
    { id: 'pat-20', patient_reference: 'PT-2060', full_name: 'Kabir Shah', age: 8, phone: '555-0120', visit_reason: 'Mild fever', account_id: 'usr-pat-20', is_demo: true, created_at: minsAgo(20) },
    { id: 'pat-21', patient_reference: 'PT-2061', full_name: 'Devendra Bose', age: 65, phone: '555-0121', visit_reason: 'ECG follow-up', is_demo: true, created_at: minsAgo(72) },
    { id: 'pat-22', patient_reference: 'PT-2062', full_name: 'Lata Menon', age: 59, phone: '555-0122', visit_reason: 'Lipid profile review', is_demo: true, created_at: minsAgo(38) },
    { id: 'pat-23', patient_reference: 'PT-2063', full_name: 'Prakash Sen', age: 57, phone: '555-0123', visit_reason: 'Hypertension consult', account_id: 'usr-pat-23', is_demo: true, created_at: minsAgo(16) },
    { id: 'pat-24', patient_reference: 'PT-2064', full_name: 'Savitri Devi', age: 66, phone: '555-0124', visit_reason: 'Fasting blood test', is_demo: true, created_at: minsAgo(55) },
    { id: 'pat-25', patient_reference: 'PT-2065', full_name: 'Tanvi Arora', age: 23, phone: '555-0125', visit_reason: 'CBC panel', is_demo: true, created_at: minsAgo(25) },
    { id: 'pat-26', patient_reference: 'PT-2066', full_name: 'Vivek Chopra', age: 51, phone: '555-0126', visit_reason: 'Thyroid screen', is_demo: true, created_at: minsAgo(12) },
  ];

  const tokens: DemoTokenRecord[] = [
    { id: 'tok-a-012', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-gm', doctor_id: 'usr-doc-gm', patient_id: 'pat-01', token_number: 'A-012', tracking_token: 'demo_track_a012_0001', queue_status: 'Completed', priority: 'Standard', issued_at: minsAgo(95), called_at: minsAgo(88), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(86), completed_at: minsAgo(78), registration_source: 'Reception', is_demo: true },
    { id: 'tok-a-013', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-gm', doctor_id: 'usr-doc-gm', patient_id: 'pat-02', token_number: 'A-013', tracking_token: 'demo_track_a013_0002', queue_status: 'No Show', priority: 'Standard', status_reason: 'Did not arrive within 5-minute grace period', issued_at: minsAgo(82), called_at: minsAgo(68), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: minsAgo(63), registration_source: 'Self-Service', is_demo: true },
    { id: 'tok-a-014', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-gm', doctor_id: 'usr-doc-gm', patient_id: 'pat-05', token_number: 'A-014', tracking_token: 'demo_track_a014_0003', queue_status: 'In Consultation', priority: 'Standard', issued_at: minsAgo(44), called_at: minsAgo(16), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(12), completed_at: null, registration_source: 'Self-Service', is_demo: true },
    { id: 'tok-a-015', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-gm', doctor_id: 'usr-doc-gm', patient_id: 'pat-06', token_number: 'A-015', tracking_token: 'demo_track_a015_0004', queue_status: 'Called', priority: 'Standard', issued_at: minsAgo(30), called_at: minsAgo(1), grace_expires_at: secsFromNow(240), extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Self-Service', is_demo: true },
    { id: 'tok-a-016', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-gm', doctor_id: 'usr-doc-gm', patient_id: 'pat-07', token_number: 'A-016', tracking_token: 'demo_track_a016_0005', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(22), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Reception', is_demo: true },
    { id: 'tok-a-017', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-gm', doctor_id: 'usr-doc-gm2', patient_id: 'pat-08', token_number: 'A-017', tracking_token: 'demo_track_a017_0006', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(15), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Self-Service', is_demo: true },
    { id: 'tok-a-018', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-gm', doctor_id: 'usr-doc-gm2', patient_id: 'pat-09', token_number: 'A-018', tracking_token: 'demo_track_a018_0007', queue_status: 'Skipped', priority: 'Standard', status_reason: 'Patient stepped out for blood pressure chart', issued_at: minsAgo(52), called_at: minsAgo(39), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: minsAgo(35), registration_source: 'Reception', is_demo: true },
    { id: 'tok-b-007', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-or', doctor_id: 'usr-doc-or', patient_id: 'pat-10', token_number: 'B-007', tracking_token: 'demo_track_b007_0008', queue_status: 'Completed', priority: 'Standard', issued_at: minsAgo(70), called_at: minsAgo(58), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(55), completed_at: minsAgo(42), registration_source: 'Reception', is_demo: true },
    { id: 'tok-b-008', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-or', doctor_id: 'usr-doc-or', patient_id: 'pat-11', token_number: 'B-008', tracking_token: 'demo_track_b008_0009', queue_status: 'In Consultation', priority: 'Standard', issued_at: minsAgo(42), called_at: minsAgo(18), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(14), completed_at: null, registration_source: 'Self-Service', is_demo: true },
    { id: 'tok-b-009', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-or', doctor_id: 'usr-doc-or', patient_id: 'pat-12', token_number: 'B-009', tracking_token: 'demo_track_b009_0010', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(24), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Reception', is_demo: true },
    { id: 'tok-b-010', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-or', doctor_id: 'usr-doc-or', patient_id: 'pat-13', token_number: 'B-010', tracking_token: 'demo_track_b010_0011', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(11), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Self-Service', is_demo: true },
    { id: 'tok-c-002', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-rad', doctor_id: null, patient_id: 'pat-14', token_number: 'C-002', tracking_token: 'demo_track_c002_0012', queue_status: 'Completed', priority: 'Standard', issued_at: minsAgo(62), called_at: minsAgo(52), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(50), completed_at: minsAgo(38), registration_source: 'Reception', is_demo: true },
    { id: 'tok-c-003', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-rad', doctor_id: null, patient_id: 'pat-15', token_number: 'C-003', tracking_token: 'demo_track_c003_0013', queue_status: 'In Consultation', priority: 'Standard', issued_at: minsAgo(36), called_at: minsAgo(14), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(11), completed_at: null, registration_source: 'Self-Service', is_demo: true },
    { id: 'tok-c-004', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-rad', doctor_id: null, patient_id: 'pat-16', token_number: 'C-004', tracking_token: 'demo_track_c004_0014', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(19), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Self-Service', is_demo: true },
    { id: 'tok-c-005', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-rad', doctor_id: null, patient_id: 'pat-17', token_number: 'C-005', tracking_token: 'demo_track_c005_0015', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(10), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Reception', is_demo: true },
    { id: 'tok-pd-004', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-pd', doctor_id: 'usr-doc-pd', patient_id: 'pat-18', token_number: 'PD-004', tracking_token: 'demo_track_pd004_0016', queue_status: 'Completed', priority: 'Standard', issued_at: minsAgo(75), called_at: minsAgo(64), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(61), completed_at: minsAgo(50), registration_source: 'Reception', is_demo: true },
    { id: 'tok-pd-005', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-pd', doctor_id: 'usr-doc-pd', patient_id: 'pat-19', token_number: 'PD-005', tracking_token: 'demo_track_pd005_0017', queue_status: 'In Consultation', priority: 'Standard', issued_at: minsAgo(40), called_at: minsAgo(11), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(8), completed_at: null, registration_source: 'Self-Service', is_demo: true },
    { id: 'tok-pd-006', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-pd', doctor_id: 'usr-doc-pd', patient_id: 'pat-20', token_number: 'PD-006', tracking_token: 'demo_track_pd006_0018', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(20), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Self-Service', is_demo: true },
    { id: 'tok-cd-002', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-cd', doctor_id: 'usr-doc-cd', patient_id: 'pat-21', token_number: 'CD-002', tracking_token: 'demo_track_cd002_0019', queue_status: 'Completed', priority: 'Standard', issued_at: minsAgo(72), called_at: minsAgo(60), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(58), completed_at: minsAgo(43), registration_source: 'Reception', is_demo: true },
    { id: 'tok-cd-003', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-cd', doctor_id: 'usr-doc-cd', patient_id: 'pat-22', token_number: 'CD-003', tracking_token: 'demo_track_cd003_0020', queue_status: 'In Consultation', priority: 'Standard', issued_at: minsAgo(38), called_at: minsAgo(15), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(13), completed_at: null, registration_source: 'Reception', is_demo: true },
    { id: 'tok-cd-004', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-cd', doctor_id: 'usr-doc-cd', patient_id: 'pat-23', token_number: 'CD-004', tracking_token: 'demo_track_cd004_0021', queue_status: 'Waiting', priority: 'Emergency', priority_note: 'Elevated BP follow-up', issued_at: minsAgo(16), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Self-Service', is_demo: true },
    { id: 'tok-lb-002', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-lab', doctor_id: null, patient_id: 'pat-24', token_number: 'LB-002', tracking_token: 'demo_track_lb002_0022', queue_status: 'Completed', priority: 'Standard', issued_at: minsAgo(55), called_at: minsAgo(47), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(45), completed_at: minsAgo(39), registration_source: 'Reception', is_demo: true },
    { id: 'tok-lb-003', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-lab', doctor_id: null, patient_id: 'pat-25', token_number: 'LB-003', tracking_token: 'demo_track_lb003_0023', queue_status: 'In Consultation', priority: 'Standard', issued_at: minsAgo(25), called_at: minsAgo(9), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(6), completed_at: null, registration_source: 'Self-Service', is_demo: true },
    { id: 'tok-lb-004', hospital_id: DEMO_HOSPITAL.id, department_id: 'dept-lab', doctor_id: null, patient_id: 'pat-26', token_number: 'LB-004', tracking_token: 'demo_track_lb004_0024', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(12), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Self-Service', is_demo: true },
  ];

  const appointments: DemoAppointmentRecord[] = [
    { id: 'apt-101', hospital_id: DEMO_HOSPITAL.id, patient_id: 'pat-01', department_id: 'dept-gm', doctor_id: 'usr-doc-gm', scheduled_at: minsAgo(90), status: 'Completed', reason: 'Blood pressure follow-up', notes: 'Prescription renewed', linked_token_id: 'tok-a-012', is_demo: true, created_at: minsAgo(180), updated_at: minsAgo(78) },
    { id: 'apt-102', hospital_id: DEMO_HOSPITAL.id, patient_id: 'pat-05', department_id: 'dept-gm', doctor_id: 'usr-doc-gm', scheduled_at: minsAgo(35), status: 'Checked In', reason: 'General annual checkup', linked_token_id: 'tok-a-014', is_demo: true, created_at: minsAgo(160), updated_at: minsAgo(44) },
    { id: 'apt-103', hospital_id: DEMO_HOSPITAL.id, patient_id: 'pat-07', department_id: 'dept-gm', doctor_id: 'usr-doc-gm2', scheduled_at: minsFromNow(25), status: 'Scheduled', reason: 'Dizziness assessment', is_demo: true, created_at: minsAgo(120), updated_at: minsAgo(120) },
    { id: 'apt-104', hospital_id: DEMO_HOSPITAL.id, patient_id: 'pat-12', department_id: 'dept-or', doctor_id: 'usr-doc-or', scheduled_at: minsFromNow(40), status: 'Scheduled', reason: 'Lower back pain review', is_demo: true, created_at: minsAgo(110), updated_at: minsAgo(110) },
    { id: 'apt-105', hospital_id: DEMO_HOSPITAL.id, patient_id: 'pat-13', department_id: 'dept-or', doctor_id: 'usr-doc-or', scheduled_at: minsFromNow(90), status: 'Scheduled', reason: 'Ankle X-ray follow-up', is_demo: true, created_at: minsAgo(100), updated_at: minsAgo(100) },
    { id: 'apt-106', hospital_id: DEMO_HOSPITAL.id, patient_id: 'pat-18', department_id: 'dept-pd', doctor_id: 'usr-doc-pd', scheduled_at: minsAgo(70), status: 'Completed', reason: 'Vaccination check', linked_token_id: 'tok-pd-004', is_demo: true, created_at: minsAgo(200), updated_at: minsAgo(50) },
    { id: 'apt-107', hospital_id: DEMO_HOSPITAL.id, patient_id: 'pat-20', department_id: 'dept-pd', doctor_id: 'usr-doc-pd', scheduled_at: minsFromNow(55), status: 'Checked In', reason: 'Mild fever & follow-up', linked_token_id: 'tok-pd-006', is_demo: true, created_at: minsAgo(140), updated_at: minsAgo(20) },
    { id: 'apt-108', hospital_id: DEMO_HOSPITAL.id, patient_id: 'pat-22', department_id: 'dept-cd', doctor_id: 'usr-doc-cd', scheduled_at: minsAgo(25), status: 'Checked In', reason: 'Lipid profile review', linked_token_id: 'tok-cd-003', is_demo: true, created_at: minsAgo(190), updated_at: minsAgo(38) },
    { id: 'apt-109', hospital_id: DEMO_HOSPITAL.id, patient_id: 'pat-23', department_id: 'dept-cd', doctor_id: 'usr-doc-cd', scheduled_at: minsFromNow(120), status: 'Scheduled', reason: 'Hypertension consult', is_demo: true, created_at: minsAgo(80), updated_at: minsAgo(80) },
    { id: 'apt-110', hospital_id: DEMO_HOSPITAL.id, patient_id: 'pat-04', department_id: 'dept-ent', doctor_id: 'usr-doc-ent', scheduled_at: minsFromNow(150), status: 'Scheduled', reason: 'Persistent sinus congestion', is_demo: true, created_at: minsAgo(90), updated_at: minsAgo(90) },
    { id: 'apt-111', hospital_id: DEMO_HOSPITAL.id, patient_id: 'pat-17', department_id: 'dept-rad', doctor_id: null, scheduled_at: minsAgo(15), status: 'Cancelled', reason: 'Rescheduled by patient', notes: 'Patient requested afternoon slot', is_demo: true, created_at: minsAgo(240), updated_at: minsAgo(55) },
    { id: 'apt-112', hospital_id: DEMO_HOSPITAL.id, patient_id: 'pat-26', department_id: 'dept-lab', doctor_id: null, scheduled_at: minsFromNow(30), status: 'Scheduled', reason: 'Thyroid screening panel', is_demo: true, created_at: minsAgo(60), updated_at: minsAgo(60) },
  ];

  const status_history: DemoHistoryRecord[] = [
    { id: 'hist-1', token_id: 'tok-a-014', previous_status: null, new_status: 'Waiting', changed_by_name: 'Self-Service Registration', changed_at: minsAgo(44) },
    { id: 'hist-2', token_id: 'tok-a-014', previous_status: 'Waiting', new_status: 'Called', changed_by_name: 'Dr. Arjun Mehta', changed_at: minsAgo(16) },
    { id: 'hist-3', token_id: 'tok-a-014', previous_status: 'Called', new_status: 'In Consultation', changed_by_name: 'Dr. Arjun Mehta', changed_at: minsAgo(12) },
    { id: 'hist-4', token_id: 'tok-a-015', previous_status: null, new_status: 'Waiting', changed_by_name: 'Self-Service Registration', changed_at: minsAgo(30) },
    { id: 'hist-5', token_id: 'tok-a-015', previous_status: 'Waiting', new_status: 'Called', changed_by_name: 'Dr. Arjun Mehta', note: '5-minute arrival grace period started', changed_at: minsAgo(1) },
    { id: 'hist-6', token_id: 'tok-a-016', previous_status: null, new_status: 'Waiting', changed_by_name: 'Priya Sharma (Reception)', changed_at: minsAgo(22) },
    { id: 'hist-7', token_id: 'tok-a-013', previous_status: 'Called', new_status: 'No Show', changed_by_name: 'System (Grace Timer)', note: 'Auto-marked No Show after 5-min grace period', changed_at: minsAgo(63) },
  ];

  const messages: DemoMessageRecord[] = [
    {
      id: 'msg-1',
      token_id: 'tok-a-015',
      patient_id: 'pat-06',
      doctor_id: 'usr-doc-gm',
      department_id: 'dept-gm',
      sender_id: 'usr-doc-gm',
      sender_role: 'Doctor',
      sender_name: 'Dr. Arjun Mehta',
      body: 'Your token A-015 has been called to Room 102. Are you available to proceed?',
      simulated: true,
      read_by_doctor: true,
      read_by_patient: false,
      created_at: minsAgo(1),
    },
    {
      id: 'msg-2',
      token_id: 'tok-a-015',
      patient_id: 'pat-06',
      doctor_id: 'usr-doc-gm',
      department_id: 'dept-gm',
      sender_id: 'usr-pat-06',
      sender_role: 'Patient',
      sender_name: 'Sunita Joshi (A-015)',
      body: 'Yes, I am near the pharmacy and walking towards Room 102 now.',
      simulated: true,
      read_by_doctor: false,
      read_by_patient: true,
      created_at: secsFromNow(-30),
    },
  ];

  const notifications: DemoNotification[] = [
    {
      id: 'notif-1',
      recipient_role: 'Patient',
      recipient_id: 'pat-06',
      department_id: 'dept-gm',
      token_id: 'tok-a-015',
      token_number: 'A-015',
      title: 'Token A-015 Called',
      body: 'Please proceed to Room 102 (General Medicine). Your 5-minute arrival grace timer is active.',
      kind: 'status',
      is_read: false,
      created_at: minsAgo(1),
    },
    {
      id: 'notif-2',
      recipient_role: 'Doctor',
      recipient_id: 'usr-doc-gm',
      department_id: 'dept-gm',
      token_id: 'tok-a-015',
      token_number: 'A-015',
      title: 'New message from Sunita Joshi (A-015)',
      body: 'Yes, I am near the pharmacy and walking towards Room 102 now.',
      kind: 'message',
      is_read: false,
      created_at: secsFromNow(-30),
    },
  ];

  const audit_logs: DemoAuditLogRecord[] = [
    { id: 'aud-1', actor_id: 'usr-admin-1', actor_name: 'Ananya Verma', actor_role: 'Admin', action: 'Initialized local IndexedDB demo store (5-min grace period)', entity_type: 'Settings', entity_id: 'queue-settings', created_at: minsAgo(120) },
    { id: 'aud-2', actor_id: 'usr-doc-gm', actor_name: 'Dr. Arjun Mehta', actor_role: 'Doctor', action: 'Completed consultation for token A-012', entity_type: 'QueueToken', entity_id: 'tok-a-012', created_at: minsAgo(78) },
    { id: 'aud-3', actor_id: 'sys', actor_name: 'System Grace Timer', actor_role: 'Admin', action: 'Auto-marked token A-013 as No Show after 5-minute grace expiry', entity_type: 'QueueToken', entity_id: 'tok-a-013', created_at: minsAgo(63) },
    { id: 'aud-4', actor_id: 'usr-doc-gm', actor_name: 'Dr. Arjun Mehta', actor_role: 'Doctor', action: 'Started consultation for token A-014', entity_type: 'QueueToken', entity_id: 'tok-a-014', created_at: minsAgo(12) },
    { id: 'aud-5', actor_id: 'usr-doc-gm', actor_name: 'Dr. Arjun Mehta', actor_role: 'Doctor', action: 'Called token A-015 (5-minute grace period started)', entity_type: 'QueueToken', entity_id: 'tok-a-015', created_at: minsAgo(1) },
  ];

  const locations: DemoLocationRecord[] = [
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
    { code: 'OR-01', name: 'Orthopaedics', category: 'Department', floor_number: 1, floor_label: 'First Floor', x: 185, y: 140, description: 'Room 210–212 · Bone, joint, mobility & Dermatology clinics.', is_accessible: true },
    { code: 'PD-01', name: 'Pediatrics', category: 'Department', floor_number: 1, floor_label: 'First Floor', x: 185, y: 375, description: 'Room 204–206 · Child Healthcare & Ophthalmology (Eye) wing.', is_accessible: true },
    { code: 'LFT-02', name: 'Main Lift (1F)', category: 'Transit', floor_number: 1, floor_label: 'First Floor', x: 455, y: 255, description: 'First floor elevator lobby serving Orthopaedics, Pediatrics & Radiology.', is_accessible: true },
    { code: 'STR-02', name: 'Central Stairs (1F)', category: 'Transit', floor_number: 1, floor_label: 'First Floor', x: 615, y: 255, description: 'First floor stairwell landing next to Radiology corridor.', is_accessible: false },
    { code: 'RAD-01', name: 'Radiology Suite', category: 'Diagnostics', floor_number: 1, floor_label: 'First Floor', x: 660, y: 130, description: 'Suite 218 · Imaging reception connecting X-Ray and Ultrasound.', is_accessible: true },
    { code: 'RAD-02', name: 'X-Ray Room', category: 'Diagnostics', floor_number: 1, floor_label: 'First Floor', x: 830, y: 130, description: 'Digital radiography room inside the east Radiology wing.', is_accessible: true },
    { code: 'RAD-03', name: 'Ultrasound Room', category: 'Diagnostics', floor_number: 1, floor_label: 'First Floor', x: 810, y: 375, description: 'Diagnostic ultrasound suite along the south imaging corridor.', is_accessible: true },
    { code: 'CD-01', name: 'Cardiology', category: 'Department', floor_number: 2, floor_label: 'Second Floor', x: 195, y: 145, description: 'Rooms 301–306 · Heart, ECG, GI & Neurology specialist wing.', is_accessible: true },
    { code: 'WRD-01', name: 'Hospital Wards', category: 'Ward', floor_number: 2, floor_label: 'Second Floor', x: 195, y: 375, description: 'Inpatient Wards A & B and Women’s Healthcare (Room 304).', is_accessible: true },
    { code: 'LFT-03', name: 'Main Lift (2F)', category: 'Transit', floor_number: 2, floor_label: 'Second Floor', x: 455, y: 255, description: 'Second floor elevator lobby for Cardiology, Labs & Wards.', is_accessible: true },
    { code: 'LAB-01', name: 'Laboratory', category: 'Diagnostics', floor_number: 2, floor_label: 'Second Floor', x: 665, y: 145, description: 'Room 308 · Diagnostic pathology and report pickup.', is_accessible: true },
    { code: 'BLD-01', name: 'Blood Collection', category: 'Diagnostics', floor_number: 2, floor_label: 'Second Floor', x: 800, y: 375, description: 'Sample collection counter connected to the Laboratory corridor.', is_accessible: true },
  ];

  const settings: DemoSettingsRecord = {
    key: 'queue_settings',
    grace_period_seconds: 300,
    default_extension_minutes: 5,
    auto_no_show_enabled: true,
    auto_advance_enabled: true,
    auto_demo_arrivals_enabled: false,
    demo_arrival_interval_seconds: 45,
    demo_max_waiting_per_dept: 5,
    demo_max_total_tokens: 45,
    demo_batch_size: 3,
    demo_mode: true,
    hospital_name: DEMO_HOSPITAL.name,
    hospital_address: DEMO_HOSPITAL.address,
    hospital_contact: DEMO_HOSPITAL.contact,
    token_prefix_mode: 'Department Code',
    allow_walk_in_self_service: true,
    seeded_at: new Date(nowMs).toISOString(),
    schema_version: DEMO_DB_SCHEMA_VERSION,
  };

  return {
    settings,
    accounts,
    departments,
    patients,
    tokens,
    appointments,
    status_history,
    messages,
    notifications,
    audit_logs,
    locations,
  };
}
