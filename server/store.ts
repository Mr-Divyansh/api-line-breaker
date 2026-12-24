import crypto from 'crypto';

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

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  password_salt: string;
  password_hash: string;
  role: UserRole;
  designation: string;
  department_id: string | null;
  room_label?: string;
  is_active: boolean;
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
  last_token_seq: number;
}

export interface StoredPatient {
  id: string;
  patient_reference: string;
  full_name: string;
  age: number;
  phone: string;
  visit_reason?: string;
  created_at: string;
}

export interface StoredToken {
  id: string;
  hospital_id: string;
  department_id: string;
  doctor_id: string | null;
  patient_id: string;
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
  registration_source: 'Self-Service' | 'Reception';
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
  sender_role: 'Patient' | 'Doctor' | 'Receptionist' | 'Admin' | 'System';
  sender_name: string;
  body: string;
  simulated: boolean;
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
}

export interface SessionEntry {
  token: string;
  user_id: string;
  created_at: string;
  expires_at: number;
}

export const queueSettings = {
  grace_period_seconds: 300, // 5 minutes default
  default_extension_minutes: 5,
  auto_no_show_enabled: true,
  demo_mode: true,
};

export function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash };
}

export function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export const HOSPITAL = {
  id: 'hosp-city-opd',
  name: 'City General Hospital — OPD Block',
  address: '140 Civic Health Avenue, Sector 4',
  contact: '+1 (555) 014-8200',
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
): StoredUser {
  const { salt, hash } = hashPassword(password);
  return {
    id,
    name,
    email: email.toLowerCase(),
    password_salt: salt,
    password_hash: hash,
    role,
    designation,
    department_id,
    room_label,
    is_active: true,
    created_at: minsAgo(60 * 24 * 14),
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
    last_token_seq: 17,
  },
  {
    id: 'dept-or',
    hospital_id: HOSPITAL.id,
    name: 'Orthopaedics',
    code: 'B',
    floor_room: '1st Floor · Room 210',
    location_code: 'OR-01',
    description: 'Joint pain, fractures, mobility assessments, and bone care.',
    avg_consultation_mins: 12,
    is_active: true,
    last_token_seq: 10,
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
];

export const users: StoredUser[] = [
  makeUser('usr-rec-1', 'Priya Sharma', 'reception@hospital.demo', 'demo123', 'Receptionist', 'Senior Front Desk Officer', null, 'REC-01'),
  makeUser('usr-doc-gm', 'Dr. Arjun Mehta', 'dr.mehta@hospital.demo', 'demo123', 'Doctor', 'Consultant Physician', 'dept-gm', 'Room 102'),
  makeUser('usr-doc-gm2', 'Dr. Meera Iyer', 'dr.iyer@hospital.demo', 'demo123', 'Doctor', 'Senior Resident (Medicine)', 'dept-gm', 'Room 103'),
  makeUser('usr-doc-or', 'Dr. Rohan Kulkarni', 'dr.kulkarni@hospital.demo', 'demo123', 'Doctor', 'Orthopaedic Surgeon', 'dept-or', 'Room 210'),
  makeUser('usr-doc-pd', 'Dr. Kavita Nair', 'dr.nair@hospital.demo', 'demo123', 'Doctor', 'Pediatric Specialist', 'dept-pd', 'Room 204'),
  makeUser('usr-doc-cd', 'Dr. Vikram Rao', 'dr.rao@hospital.demo', 'demo123', 'Doctor', 'Consultant Cardiologist', 'dept-cd', 'Room 301'),
  makeUser('usr-admin-1', 'Ananya Verma', 'admin@hospital.demo', 'demo123', 'Admin', 'Hospital Operations Administrator', null, 'Admin Block'),
];

export const patients: StoredPatient[] = [
  { id: 'pat-01', patient_reference: 'PT-2041', full_name: 'Ramesh Iyer', age: 54, phone: '555-0101', visit_reason: 'Follow-up blood pressure check', created_at: minsAgo(95) },
  { id: 'pat-02', patient_reference: 'PT-2042', full_name: 'Meena Patel', age: 41, phone: '555-0102', visit_reason: 'Seasonal fever and fatigue', created_at: minsAgo(82) },
  { id: 'pat-03', patient_reference: 'PT-2043', full_name: 'Suresh Rao', age: 62, phone: '555-0103', visit_reason: 'Routine medication renewal', created_at: minsAgo(74) },
  { id: 'pat-04', patient_reference: 'PT-2044', full_name: 'Neha Gupta', age: 29, phone: '555-0104', visit_reason: 'Persistent cough', created_at: minsAgo(64) },
  { id: 'pat-05', patient_reference: 'PT-2045', full_name: 'Vikram Singh', age: 47, phone: '555-0105', visit_reason: 'General checkup', created_at: minsAgo(44) },
  { id: 'pat-06', patient_reference: 'PT-2046', full_name: 'Sunita Joshi', age: 36, phone: '555-0106', visit_reason: 'Wellness consultation', created_at: minsAgo(30) },
  { id: 'pat-07', patient_reference: 'PT-2047', full_name: 'Deepak Das', age: 58, phone: '555-0107', visit_reason: 'Dizziness episodes', created_at: minsAgo(22) },
  { id: 'pat-08', patient_reference: 'PT-2048', full_name: 'Kiran Desai', age: 33, phone: '555-0108', visit_reason: 'Annual physical', created_at: minsAgo(15) },
  { id: 'pat-09', patient_reference: 'PT-2049', full_name: 'Harish Kumar', age: 49, phone: '555-0109', visit_reason: 'Migraine follow-up', created_at: minsAgo(8) },
  // Orthopaedics
  { id: 'pat-10', patient_reference: 'PT-2050', full_name: 'Rajesh Nair', age: 52, phone: '555-0110', visit_reason: 'Knee stiffness', created_at: minsAgo(70) },
  { id: 'pat-11', patient_reference: 'PT-2051', full_name: 'Pooja Bhat', age: 31, phone: '555-0111', visit_reason: 'Wrist sprain', created_at: minsAgo(42) },
  { id: 'pat-12', patient_reference: 'PT-2052', full_name: 'Arvind Chawla', age: 60, phone: '555-0112', visit_reason: 'Lower back pain', created_at: minsAgo(24) },
  { id: 'pat-13', patient_reference: 'PT-2053', full_name: 'Gaurav Malik', age: 28, phone: '555-0113', visit_reason: 'Ankle X-ray review', created_at: minsAgo(11) },
  // Radiology
  { id: 'pat-14', patient_reference: 'PT-2054', full_name: 'Amit Saxena', age: 35, phone: '555-0114', visit_reason: 'Chest X-Ray referral', created_at: minsAgo(62) },
  { id: 'pat-15', patient_reference: 'PT-2055', full_name: 'Rekha Pillai', age: 42, phone: '555-0115', visit_reason: 'Knee X-Ray', created_at: minsAgo(36) },
  { id: 'pat-16', patient_reference: 'PT-2056', full_name: 'Manish Tiwari', age: 38, phone: '555-0116', visit_reason: 'Abdominal ultrasound', created_at: minsAgo(19) },
  { id: 'pat-17', patient_reference: 'PT-2057', full_name: 'Farah Khan', age: 27, phone: '555-0117', visit_reason: 'Follow-up imaging', created_at: minsAgo(10) },
  // Pediatrics
  { id: 'pat-18', patient_reference: 'PT-2058', full_name: 'Aarav Menon', age: 6, phone: '555-0118', visit_reason: 'Vaccination check', created_at: minsAgo(75) },
  { id: 'pat-19', patient_reference: 'PT-2059', full_name: 'Diya Kapoor', age: 4, phone: '555-0119', visit_reason: 'Earache and cold', created_at: minsAgo(40) },
  { id: 'pat-20', patient_reference: 'PT-2060', full_name: 'Kabir Shah', age: 8, phone: '555-0120', visit_reason: 'Mild fever', created_at: minsAgo(20) },
  // Cardiology
  { id: 'pat-21', patient_reference: 'PT-2061', full_name: 'Devendra Bose', age: 65, phone: '555-0121', visit_reason: 'ECG follow-up', created_at: minsAgo(72) },
  { id: 'pat-22', patient_reference: 'PT-2062', full_name: 'Lata Menon', age: 59, phone: '555-0122', visit_reason: 'Lipid profile review', created_at: minsAgo(38) },
  { id: 'pat-23', patient_reference: 'PT-2063', full_name: 'Prakash Sen', age: 57, phone: '555-0123', visit_reason: 'Hypertension consult', created_at: minsAgo(16) },
  // Laboratory
  { id: 'pat-24', patient_reference: 'PT-2064', full_name: 'Savitri Devi', age: 66, phone: '555-0124', visit_reason: 'Fasting blood test', created_at: minsAgo(55) },
  { id: 'pat-25', patient_reference: 'PT-2065', full_name: 'Tanvi Arora', age: 23, phone: '555-0125', visit_reason: 'CBC panel', created_at: minsAgo(25) },
  { id: 'pat-26', patient_reference: 'PT-2066', full_name: 'Vivek Chopra', age: 51, phone: '555-0126', visit_reason: 'Thyroid screen', created_at: minsAgo(12) },
];

export const tokens: StoredToken[] = [
  // General Medicine (A-012 .. A-017)
  { id: 'tok-a-012', hospital_id: HOSPITAL.id, department_id: 'dept-gm', doctor_id: 'usr-doc-gm', patient_id: 'pat-01', token_number: 'A-012', queue_status: 'Completed', priority: 'Standard', issued_at: minsAgo(95), called_at: minsAgo(88), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(86), completed_at: minsAgo(78), registration_source: 'Reception' },
  { id: 'tok-a-013', hospital_id: HOSPITAL.id, department_id: 'dept-gm', doctor_id: 'usr-doc-gm', patient_id: 'pat-02', token_number: 'A-013', queue_status: 'No Show', priority: 'Standard', status_reason: 'Did not arrive within 5-minute grace period', issued_at: minsAgo(82), called_at: minsAgo(68), grace_expires_at: minsAgo(63), extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: minsAgo(63), registration_source: 'Self-Service' },
  { id: 'tok-a-014', hospital_id: HOSPITAL.id, department_id: 'dept-gm', doctor_id: 'usr-doc-gm', patient_id: 'pat-05', token_number: 'A-014', queue_status: 'In Consultation', priority: 'Standard', issued_at: minsAgo(44), called_at: minsAgo(16), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(12), completed_at: null, registration_source: 'Self-Service' },
  { id: 'tok-a-015', hospital_id: HOSPITAL.id, department_id: 'dept-gm', doctor_id: 'usr-doc-gm', patient_id: 'pat-06', token_number: 'A-015', queue_status: 'Called', priority: 'Standard', issued_at: minsAgo(30), called_at: minsAgo(1), grace_expires_at: secsFromNow(240), extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Self-Service' },
  { id: 'tok-a-016', hospital_id: HOSPITAL.id, department_id: 'dept-gm', doctor_id: 'usr-doc-gm', patient_id: 'pat-07', token_number: 'A-016', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(22), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Reception' },
  { id: 'tok-a-017', hospital_id: HOSPITAL.id, department_id: 'dept-gm', doctor_id: 'usr-doc-gm2', patient_id: 'pat-08', token_number: 'A-017', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(15), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Self-Service' },
  // Orthopaedics (B-007 .. B-010)
  { id: 'tok-b-007', hospital_id: HOSPITAL.id, department_id: 'dept-or', doctor_id: 'usr-doc-or', patient_id: 'pat-10', token_number: 'B-007', queue_status: 'Completed', priority: 'Standard', issued_at: minsAgo(70), called_at: minsAgo(58), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(55), completed_at: minsAgo(42), registration_source: 'Reception' },
  { id: 'tok-b-008', hospital_id: HOSPITAL.id, department_id: 'dept-or', doctor_id: 'usr-doc-or', patient_id: 'pat-11', token_number: 'B-008', queue_status: 'In Consultation', priority: 'Standard', issued_at: minsAgo(42), called_at: minsAgo(18), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(14), completed_at: null, registration_source: 'Self-Service' },
  { id: 'tok-b-009', hospital_id: HOSPITAL.id, department_id: 'dept-or', doctor_id: 'usr-doc-or', patient_id: 'pat-12', token_number: 'B-009', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(24), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Reception' },
  { id: 'tok-b-010', hospital_id: HOSPITAL.id, department_id: 'dept-or', doctor_id: 'usr-doc-or', patient_id: 'pat-13', token_number: 'B-010', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(11), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Self-Service' },
  // Radiology (C-002 .. C-005)
  { id: 'tok-c-002', hospital_id: HOSPITAL.id, department_id: 'dept-rad', doctor_id: null, patient_id: 'pat-14', token_number: 'C-002', queue_status: 'Completed', priority: 'Standard', issued_at: minsAgo(62), called_at: minsAgo(52), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(50), completed_at: minsAgo(38), registration_source: 'Reception' },
  { id: 'tok-c-003', hospital_id: HOSPITAL.id, department_id: 'dept-rad', doctor_id: null, patient_id: 'pat-15', token_number: 'C-003', queue_status: 'In Consultation', priority: 'Standard', issued_at: minsAgo(36), called_at: minsAgo(14), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(11), completed_at: null, registration_source: 'Self-Service' },
  { id: 'tok-c-004', hospital_id: HOSPITAL.id, department_id: 'dept-rad', doctor_id: null, patient_id: 'pat-16', token_number: 'C-004', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(19), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Self-Service' },
  { id: 'tok-c-005', hospital_id: HOSPITAL.id, department_id: 'dept-rad', doctor_id: null, patient_id: 'pat-17', token_number: 'C-005', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(10), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Reception' },
  // Pediatrics
  { id: 'tok-pd-004', hospital_id: HOSPITAL.id, department_id: 'dept-pd', doctor_id: 'usr-doc-pd', patient_id: 'pat-18', token_number: 'PD-004', queue_status: 'Completed', priority: 'Standard', issued_at: minsAgo(75), called_at: minsAgo(64), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(61), completed_at: minsAgo(50), registration_source: 'Reception' },
  { id: 'tok-pd-005', hospital_id: HOSPITAL.id, department_id: 'dept-pd', doctor_id: 'usr-doc-pd', patient_id: 'pat-19', token_number: 'PD-005', queue_status: 'In Consultation', priority: 'Standard', issued_at: minsAgo(40), called_at: minsAgo(11), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(8), completed_at: null, registration_source: 'Self-Service' },
  { id: 'tok-pd-006', hospital_id: HOSPITAL.id, department_id: 'dept-pd', doctor_id: 'usr-doc-pd', patient_id: 'pat-20', token_number: 'PD-006', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(20), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Self-Service' },
  // Cardiology
  { id: 'tok-cd-002', hospital_id: HOSPITAL.id, department_id: 'dept-cd', doctor_id: 'usr-doc-cd', patient_id: 'pat-21', token_number: 'CD-002', queue_status: 'Completed', priority: 'Standard', issued_at: minsAgo(72), called_at: minsAgo(60), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(58), completed_at: minsAgo(43), registration_source: 'Reception' },
  { id: 'tok-cd-003', hospital_id: HOSPITAL.id, department_id: 'dept-cd', doctor_id: 'usr-doc-cd', patient_id: 'pat-22', token_number: 'CD-003', queue_status: 'In Consultation', priority: 'Standard', issued_at: minsAgo(38), called_at: minsAgo(15), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(13), completed_at: null, registration_source: 'Reception' },
  { id: 'tok-cd-004', hospital_id: HOSPITAL.id, department_id: 'dept-cd', doctor_id: 'usr-doc-cd', patient_id: 'pat-23', token_number: 'CD-004', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(16), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Self-Service' },
  // Laboratory
  { id: 'tok-lb-002', hospital_id: HOSPITAL.id, department_id: 'dept-lab', doctor_id: null, patient_id: 'pat-24', token_number: 'LB-002', queue_status: 'Completed', priority: 'Standard', issued_at: minsAgo(55), called_at: minsAgo(47), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(45), completed_at: minsAgo(39), registration_source: 'Reception' },
  { id: 'tok-lb-003', hospital_id: HOSPITAL.id, department_id: 'dept-lab', doctor_id: null, patient_id: 'pat-25', token_number: 'LB-003', queue_status: 'In Consultation', priority: 'Standard', issued_at: minsAgo(25), called_at: minsAgo(9), grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: minsAgo(6), completed_at: null, registration_source: 'Self-Service' },
  { id: 'tok-lb-004', hospital_id: HOSPITAL.id, department_id: 'dept-lab', doctor_id: null, patient_id: 'pat-26', token_number: 'LB-004', queue_status: 'Waiting', priority: 'Standard', issued_at: minsAgo(12), called_at: null, grace_expires_at: null, extension_minutes: 0, extension_reason: null, extended_by_name: null, consultation_started_at: null, completed_at: null, registration_source: 'Self-Service' },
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
// INDOOR HOSPITAL NAVIGATION GRAPH (Simulated Demo Floor Map)
// =====================================================================
export const hospitalFloors: StoredFloor[] = [
  { floor_number: 0, label: 'Ground Floor', wing_summary: 'Main Entrance, Reception, General Medicine, Emergency, Pharmacy & Lift' },
  { floor_number: 1, label: 'First Floor', wing_summary: 'Orthopaedics, Pediatrics, Radiology, X-Ray & Ultrasound Suite' },
  { floor_number: 2, label: 'Second Floor', wing_summary: 'Cardiology, Laboratory, Blood Collection & Inpatient Wards' },
];

export const hospitalLocations: StoredLocation[] = [
  // Ground Floor (0) — coordinates in SVG viewBox 0..760 x 0..380
  { code: 'ENT-01', name: 'Main Entrance', category: 'Entrance', floor_number: 0, floor_label: 'Ground Floor', x: 90, y: 310, description: 'Primary OPD visitor entry with wheelchair ramp and QR check-in stand.', is_accessible: true },
  { code: 'REC-01', name: 'Reception', category: 'Amenity', floor_number: 0, floor_label: 'Ground Floor', x: 250, y: 245, description: 'Central helpdesk for patient guidance and walk-in assistance.', is_accessible: true },
  { code: 'REG-01', name: 'Registration Counter', category: 'Amenity', floor_number: 0, floor_label: 'Ground Floor', x: 250, y: 120, description: 'Assisted OPD registration and printed token slip desk.', is_accessible: true },
  { code: 'WTA-01', name: 'Waiting Area', category: 'Amenity', floor_number: 0, floor_label: 'Ground Floor', x: 400, y: 285, description: 'Seated central waiting hall with live public queue display screens.', is_accessible: true },
  { code: 'GM-01', name: 'General Medicine', category: 'Department', floor_number: 0, floor_label: 'Ground Floor', x: 430, y: 115, description: 'Room 102–103 · Adult primary consultations and follow-ups.', is_accessible: true },
  { code: 'PHM-01', name: 'Pharmacy', category: 'Amenity', floor_number: 0, floor_label: 'Ground Floor', x: 610, y: 115, description: 'Outpatient medicine dispensing counter near east corridor.', is_accessible: true },
  { code: 'WSH-01', name: 'Toilets / Washrooms', category: 'Amenity', floor_number: 0, floor_label: 'Ground Floor', x: 115, y: 115, description: 'Accessible restrooms near the west lobby corridor.', is_accessible: true },
  { code: 'WTR-01', name: 'Drinking Water', category: 'Amenity', floor_number: 0, floor_label: 'Ground Floor', x: 540, y: 245, description: 'Filtered drinking water station adjacent to the Waiting Area.', is_accessible: true },
  { code: 'LFT-01', name: 'Lift (Ground Floor)', category: 'Transit', floor_number: 0, floor_label: 'Ground Floor', x: 390, y: 195, description: 'Main elevator bank connecting Ground, First, and Second floors.', is_accessible: true },
  { code: 'STR-01', name: 'Stairs (Ground Floor)', category: 'Transit', floor_number: 0, floor_label: 'Ground Floor', x: 510, y: 195, description: 'Central stairwell adjacent to the elevator lobby.', is_accessible: false },
  { code: 'EMG-01', name: 'Emergency Entrance', category: 'Emergency', floor_number: 0, floor_label: 'Ground Floor', x: 680, y: 310, description: '24/7 ambulance bay and urgent walk-in entry (no OPD token needed).', is_accessible: true },
  { code: 'EMG-02', name: 'Emergency Department', category: 'Emergency', floor_number: 0, floor_label: 'Ground Floor', x: 655, y: 215, description: 'Urgent triage and emergency medical stabilization wing.', is_accessible: true },

  // First Floor (1)
  { code: 'LFT-02', name: 'Lift (First Floor)', category: 'Transit', floor_number: 1, floor_label: 'First Floor', x: 390, y: 195, description: 'Elevator lobby for Orthopaedics, Pediatrics, and Radiology.', is_accessible: true },
  { code: 'STR-02', name: 'Stairs (First Floor)', category: 'Transit', floor_number: 1, floor_label: 'First Floor', x: 510, y: 195, description: 'First floor stairwell landing.', is_accessible: false },
  { code: 'OR-01', name: 'Orthopaedics', category: 'Department', floor_number: 1, floor_label: 'First Floor', x: 170, y: 120, description: 'Room 210 · Bone, joint, and mobility clinic.', is_accessible: true },
  { code: 'PD-01', name: 'Pediatrics', category: 'Department', floor_number: 1, floor_label: 'First Floor', x: 170, y: 270, description: 'Room 204 · Children and adolescent outpatient care.', is_accessible: true },
  { code: 'RAD-01', name: 'Radiology', category: 'Diagnostics', floor_number: 1, floor_label: 'First Floor', x: 560, y: 120, description: 'Suite 218 · Imaging reception connecting X-Ray and Ultrasound.', is_accessible: true },
  { code: 'RAD-02', name: 'X-Ray Room', category: 'Diagnostics', floor_number: 1, floor_label: 'First Floor', x: 675, y: 115, description: 'Digital radiography room inside the Radiology wing.', is_accessible: true },
  { code: 'RAD-03', name: 'Ultrasound Room', category: 'Diagnostics', floor_number: 1, floor_label: 'First Floor', x: 655, y: 270, description: 'Diagnostic ultrasound suite near east imaging corridor.', is_accessible: true },

  // Second Floor (2)
  { code: 'LFT-03', name: 'Lift (Second Floor)', category: 'Transit', floor_number: 2, floor_label: 'Second Floor', x: 390, y: 195, description: 'Elevator lobby for Cardiology, Laboratory, and Wards.', is_accessible: true },
  { code: 'CD-01', name: 'Cardiology', category: 'Department', floor_number: 2, floor_label: 'Second Floor', x: 185, y: 135, description: 'Room 301 · Heart screening and ECG consultation desk.', is_accessible: true },
  { code: 'LAB-01', name: 'Laboratory', category: 'Diagnostics', floor_number: 2, floor_label: 'Second Floor', x: 565, y: 135, description: 'Room 308 · Diagnostic pathology and report pickup.', is_accessible: true },
  { code: 'BLD-01', name: 'Blood Collection Room', category: 'Diagnostics', floor_number: 2, floor_label: 'Second Floor', x: 665, y: 245, description: 'Sample collection counter next to the Laboratory.', is_accessible: true },
  { code: 'WRD-01', name: 'Hospital Wards', category: 'Ward', floor_number: 2, floor_label: 'Second Floor', x: 205, y: 280, description: 'General inpatient wards A & B (visitor hours posted at desk).', is_accessible: true },
];

export const navigationEdges: StoredEdge[] = [
  // Ground floor corridor graph
  { from_code: 'ENT-01', to_code: 'REC-01', weight: 18 },
  { from_code: 'REC-01', to_code: 'REG-01', weight: 14 },
  { from_code: 'REC-01', to_code: 'WSH-01', weight: 18 },
  { from_code: 'REC-01', to_code: 'WTA-01', weight: 16 },
  { from_code: 'REC-01', to_code: 'LFT-01', weight: 15 },
  { from_code: 'REG-01', to_code: 'GM-01', weight: 18 },
  { from_code: 'REG-01', to_code: 'LFT-01', weight: 16 },
  { from_code: 'GM-01', to_code: 'LFT-01', weight: 10 },
  { from_code: 'GM-01', to_code: 'PHM-01', weight: 18 },
  { from_code: 'LFT-01', to_code: 'STR-01', weight: 10 },
  { from_code: 'LFT-01', to_code: 'WTA-01', weight: 12 },
  { from_code: 'WTA-01', to_code: 'WTR-01', weight: 14 },
  { from_code: 'STR-01', to_code: 'PHM-01', weight: 14 },
  { from_code: 'STR-01', to_code: 'WTR-01', weight: 10 },
  { from_code: 'WTR-01', to_code: 'EMG-02', weight: 16 },
  { from_code: 'EMG-02', to_code: 'EMG-01', weight: 12 },
  { from_code: 'PHM-01', to_code: 'EMG-02', weight: 14 },

  // Vertical connections (Lift & Stairs)
  { from_code: 'LFT-01', to_code: 'LFT-02', weight: 12, is_vertical: true },
  { from_code: 'LFT-02', to_code: 'LFT-03', weight: 12, is_vertical: true },
  { from_code: 'STR-01', to_code: 'STR-02', weight: 16, is_vertical: true },

  // First floor
  { from_code: 'LFT-02', to_code: 'OR-01', weight: 20 },
  { from_code: 'LFT-02', to_code: 'PD-01', weight: 22 },
  { from_code: 'LFT-02', to_code: 'STR-02', weight: 10 },
  { from_code: 'LFT-02', to_code: 'RAD-01', weight: 18 },
  { from_code: 'STR-02', to_code: 'RAD-01', weight: 12 },
  { from_code: 'RAD-01', to_code: 'RAD-02', weight: 12 },
  { from_code: 'RAD-01', to_code: 'RAD-03', weight: 16 },

  // Second floor
  { from_code: 'LFT-03', to_code: 'CD-01', weight: 20 },
  { from_code: 'LFT-03', to_code: 'WRD-01', weight: 20 },
  { from_code: 'LFT-03', to_code: 'LAB-01', weight: 18 },
  { from_code: 'LAB-01', to_code: 'BLD-01', weight: 14 },
];

export const sessions = new Map<string, SessionEntry>();

let idCounter = 600;
export function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${idCounter}`;
}

export function getNextPatientReference(): string {
  const num = 2070 + Math.max(0, patients.length - 26);
  return `PT-${num}`;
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
