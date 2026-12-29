import type { StoredDepartment, StoredPatient, StoredToken, TokenStatus } from './store.ts';

export const DEMO_MAX_WAITING_PER_DEPT = 5;
export const DEMO_MAX_TOTAL_TOKENS = 45;
export const DEMO_DEFAULT_BATCH_SIZE = 3;

const CLOSED_STATUSES = new Set<TokenStatus>(['Completed', 'Skipped', 'Cancelled', 'No Show']);

const FIRST_NAMES = [
  'Aarav',
  'Aditi',
  'Akhil',
  'Anjali',
  'Arjun',
  'Bhavna',
  'Chetan',
  'Divya',
  'Gaurav',
  'Ishita',
  'Karthik',
  'Kavya',
  'Kunal',
  'Madhuri',
  'Nikhil',
  'Nisha',
  'Pallavi',
  'Pranav',
  'Priyanka',
  'Rahul',
  'Ritu',
  'Rohan',
  'Sakshi',
  'Sameer',
  'Shreya',
  'Siddharth',
  'Sneha',
  'Suman',
  'Tanmay',
  'Varun',
];

const LAST_NAMES = [
  'Agarwal',
  'Bansal',
  'Bhatia',
  'Chauhan',
  'Deshmukh',
  'Goyal',
  'Jain',
  'Kulkarni',
  'Malhotra',
  'Mishra',
  'Nair',
  'Pandey',
  'Patel',
  'Reddy',
  'Saxena',
  'Sharma',
  'Shetty',
  'Singh',
  'Srivastava',
  'Verma',
];

const DEPT_REASONS: Record<string, string[]> = {
  'dept-gm': [
    'Seasonal fever and body ache',
    'Blood pressure follow-up check',
    'Fatigue and general checkup',
    'Mild sore throat and cough',
    'Routine prescription renewal',
  ],
  'dept-or': [
    'Knee discomfort during stairs',
    'Lower back stiffness review',
    'Shoulder pain assessment',
    'Ankle sprain follow-up',
  ],
  'dept-cd': [
    'Routine ECG follow-up',
    'Blood pressure monitoring review',
    'Lipid profile consultation',
  ],
  'dept-rad': [
    'Chest X-ray referral',
    'Ultrasound follow-up scan',
    'Joint imaging check',
  ],
  'dept-pd': [
    'Child vaccination checkup',
    'Mild cold and ear discomfort',
    'Routine growth review',
  ],
  'dept-lab': [
    'Fasting blood panel',
    'CBC follow-up test',
    'Thyroid screening sample',
  ],
  'dept-ent': [
    'Sinus congestion consultation',
    'Ear ringing follow-up',
    'Throat irritation check',
  ],
  'dept-eye': [
    'Vision screening checkup',
    'Dry eye irritation consult',
  ],
  'dept-derm': [
    'Allergic skin rash check',
    'Seasonal dryness consultation',
  ],
  'dept-dent': [
    'Routine dental checkup',
    'Mild tooth sensitivity',
  ],
};

const DEFAULT_REASONS = [
  'Scheduled OPD consultation',
  'Follow-up health review',
  'Routine outpatient checkup',
];

export type DemoPriorityCategory = 'Standard' | 'Priority' | 'Senior Citizen' | 'Maternity' | 'Pediatric';

export interface GeneratedDemoPatientDraft {
  full_name: string;
  age: number;
  phone: string;
  visit_reason: string;
  initial_message: string;
  priority_category: DemoPriorityCategory;
  department: StoredDepartment;
}

/**
 * Picks a fictional Indian name avoiding active duplicates when possible.
 */
export function pickFictionalDemoName(existingNames: Set<string>, seed?: number): string {
  const start =
    seed !== undefined
      ? Math.abs(Math.floor(seed))
      : Math.floor(Math.random() * FIRST_NAMES.length * LAST_NAMES.length);

  for (let i = 0; i < 40; i += 1) {
    const idx = start + i * 7;
    const first = FIRST_NAMES[idx % FIRST_NAMES.length];
    const last = LAST_NAMES[Math.floor(idx / FIRST_NAMES.length) % LAST_NAMES.length];
    const candidate = `${first} ${last}`;
    if (!existingNames.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  const fallbackFirst = FIRST_NAMES[start % FIRST_NAMES.length];
  const fallbackLast = LAST_NAMES[(start + 3) % LAST_NAMES.length];
  return `${fallbackFirst} ${fallbackLast}`;
}

/**
 * Chooses an active department that still has room below maxWaitingPerDept,
 * prioritizing core OPD departments with the lowest waiting count so queues stay lively.
 */
export function chooseDemoArrivalDepartment(
  allDepartments: StoredDepartment[],
  allTokens: StoredToken[],
  coreIds: string[] = ['dept-gm', 'dept-or', 'dept-pd', 'dept-cd', 'dept-rad', 'dept-lab'],
  maxWaitingPerDept = DEMO_MAX_WAITING_PER_DEPT,
  targetDepartmentId?: string | null,
): StoredDepartment | null {
  const activeDepts = allDepartments.filter((d) => d.is_active);
  if (activeDepts.length === 0) return null;

  const waitingByDept = new Map<string, number>();
  for (const t of allTokens) {
    if (t.queue_status === 'Waiting') {
      waitingByDept.set(t.department_id, (waitingByDept.get(t.department_id) ?? 0) + 1);
    }
  }

  if (targetDepartmentId) {
    const target = activeDepts.find((d) => d.id === targetDepartmentId);
    if (!target) return null;
    if ((waitingByDept.get(target.id) ?? 0) >= maxWaitingPerDept) return null;
    return target;
  }

  const eligible = activeDepts.filter(
    (d) => (waitingByDept.get(d.id) ?? 0) < maxWaitingPerDept,
  );
  if (eligible.length === 0) return null;

  const coreEligible = eligible.filter((d) => coreIds.includes(d.id));
  const pool = coreEligible.length > 0 ? coreEligible : eligible;

  pool.sort((a, b) => {
    const diff = (waitingByDept.get(a.id) ?? 0) - (waitingByDept.get(b.id) ?? 0);
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });

  // Slight random variety among departments tied for lowest waiting count
  const minCount = waitingByDept.get(pool[0].id) ?? 0;
  const tied = pool.filter((d) => (waitingByDept.get(d.id) ?? 0) <= minCount + 1);
  return tied[Math.floor(Math.random() * tied.length)] ?? pool[0];
}

function resolveDemoPriorityCategory(dept: StoredDepartment, age: number, counter: number): DemoPriorityCategory {
  if (dept.code === 'PD' || dept.id === 'dept-pd' || age <= 12) return 'Pediatric';
  if (age >= 65) return 'Senior Citizen';
  if (counter % 9 === 0) return 'Priority';
  return 'Standard';
}

export function buildDemoPatientDraft(
  allDepartments: StoredDepartment[],
  allTokens: StoredToken[],
  allPatients: StoredPatient[],
  counter: number,
  options?: {
    maxWaitingPerDept?: number;
    targetDepartmentId?: string | null;
    includeInitialMessage?: boolean;
  },
): GeneratedDemoPatientDraft | null {
  const maxWaiting = options?.maxWaitingPerDept ?? DEMO_MAX_WAITING_PER_DEPT;
  const dept = chooseDemoArrivalDepartment(
    allDepartments,
    allTokens,
    undefined,
    maxWaiting,
    options?.targetDepartmentId,
  );
  if (!dept) return null;

  const existingNames = new Set(
    allPatients.filter((p) => p.is_demo).slice(0, 80).map((p) => p.full_name.toLowerCase()),
  );
  const existingPhones = new Set(
    allPatients.map((p) => p.phone.replace(/\D/g, '')),
  );
  const full_name = pickFictionalDemoName(existingNames, counter * 13 + Math.floor(Math.random() * 50));
  const isPediatric = dept.code === 'PD' || dept.id === 'dept-pd';
  const age = isPediatric
    ? 3 + (counter % 10)
    : 22 + ((counter * 7 + Math.floor(Math.random() * 24)) % 52);

  let phone = '';
  for (let attempt = 0; attempt < 15; attempt += 1) {
    const num = 1000 + ((counter * 37 + attempt * 113 + Math.floor(Math.random() * 700)) % 8999);
    const candidate = `555-01${String(num).slice(0, 2)}${String(num).slice(2)}`;
    if (!existingPhones.has(candidate.replace(/\D/g, ''))) {
      phone = candidate;
      break;
    }
  }
  if (!phone) {
    phone = `555-${String(Date.now() % 10000).padStart(4, '0')}`;
  }

  const reasons = DEPT_REASONS[dept.id] ?? DEFAULT_REASONS;
  const visit_reason = reasons[(counter + Math.floor(Math.random() * reasons.length)) % reasons.length];
  const priority_category = resolveDemoPriorityCategory(dept, age, counter);
  const initial_message =
    options?.includeInitialMessage === false
      ? ''
      : `[DEMO] Initial complaint: ${visit_reason}.`;

  return {
    full_name,
    age,
    phone,
    visit_reason,
    initial_message,
    priority_category,
    department: dept,
  };
}

/**
 * Archives (removes from in-memory array) the oldest CLOSED DEMO tokens only when
 * total demo tokens exceed DEMO_MAX_TOTAL_TOKENS. Never touches real (is_demo === false)
 * patients or tokens, and never deletes active (Waiting/Called/In Consultation) tokens.
 */
export function pruneExcessClosedDemoRecords(
  allTokens: StoredToken[],
  allPatients: StoredPatient[],
  maxDemoTokens = DEMO_MAX_TOTAL_TOKENS,
): number {
  const demoTokens = allTokens.filter((t) => Boolean(t.is_demo));
  if (demoTokens.length <= maxDemoTokens) return 0;

  const overflow = demoTokens.length - maxDemoTokens;
  const archivable = demoTokens
    .filter((t) => CLOSED_STATUSES.has(t.queue_status))
    .sort(
      (a, b) =>
        new Date(a.completed_at ?? a.issued_at).getTime() -
        new Date(b.completed_at ?? b.issued_at).getTime(),
    )
    .slice(0, overflow);

  if (archivable.length === 0) return 0;

  const removeIds = new Set(archivable.map((t) => t.id));
  const candidatePatientIds = new Set(archivable.map((t) => t.patient_id));

  for (let i = allTokens.length - 1; i >= 0; i -= 1) {
    if (removeIds.has(allTokens[i].id)) {
      allTokens.splice(i, 1);
    }
  }

  // Only prune demo patients that no longer have any tokens referencing them
  const remainingTokenPatients = new Set(allTokens.map((t) => t.patient_id));
  for (let i = allPatients.length - 1; i >= 0; i -= 1) {
    const p = allPatients[i];
    if (
      p.is_demo === true &&
      candidatePatientIds.has(p.id) &&
      !remainingTokenPatients.has(p.id)
    ) {
      allPatients.splice(i, 1);
    }
  }

  return archivable.length;
}
