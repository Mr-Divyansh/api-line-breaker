import {
  commitLocalDemoMutation,
  DemoDbError,
  getCurrentDemoUser,
  getLocalDemoEngine,
  loginDemoAccount,
  readDemoSessionPointer,
  writeDemoSessionPointer,
} from './localDemoDb';
import type { LocalDemoEngine } from './localDemoDb';
import type { AuthUser, AvailabilityStatus, LocationCategory, PriorityCategory, TokenStatus, UserRole, AccessRole, AppointmentStatus } from '../types';

export interface DemoBridgeResult {
  handled: boolean;
  data?: unknown;
}

export const DEMO_ARRIVAL_ALLOWED_ROLES: ReadonlySet<UserRole> = new Set([
  'Doctor',
  'Admin',
  'Receptionist',
]);

export const DEMO_ARRIVAL_TOGGLE_ROLES: ReadonlySet<UserRole> = new Set([
  'Doctor',
  'Admin',
]);

const DEMO_BATCH_IDEMPOTENCY_TTL_MS = 30_000;
const DEMO_FIRST_NAMES = [
  'Aarav', 'Aditi', 'Akhil', 'Ananya', 'Anjali', 'Bhavna', 'Diya', 'Gaurav',
  'Ishita', 'Kabir', 'Karan', 'Kavya', 'Kunal', 'Meera', 'Neha', 'Nikhil',
  'Pallavi', 'Priya', 'Rohan', 'Sakshi', 'Sameer', 'Shreya', 'Sneha', 'Vikram',
];
const DEMO_LAST_NAMES = [
  'Bansal', 'Deshmukh', 'Joshi', 'Kulkarni', 'Malhotra', 'Nair', 'Patel',
  'Rao', 'Sharma', 'Shetty', 'Singh', 'Verma',
];
const DEMO_COMPLAINTS = [
  'Seasonal fever and body ache',
  'Blood pressure follow-up check',
  'Mild sore throat and cough',
  'Routine prescription renewal',
  'Follow-up health review',
];

interface CachedLocalDemoBatch {
  ts: number;
  data: {
    added_count: number;
    requested_count: number;
    tokens: unknown[];
    partial_reason: string | null;
    deduplicated: boolean;
  };
}

let localDemoArrivalCounter = 0;
const recentLocalDemoBatches = new Map<string, CachedLocalDemoBatch>();

export function resetLocalDemoBatchCache(): void {
  recentLocalDemoBatches.clear();
  localDemoArrivalCounter = 0;
}

function cleanupExpiredLocalDemoBatches(nowMs: number): void {
  for (const [key, entry] of recentLocalDemoBatches.entries()) {
    if (nowMs - entry.ts > DEMO_BATCH_IDEMPOTENCY_TTL_MS) {
      recentLocalDemoBatches.delete(key);
    }
  }
}

function nextUniqueDemoPatientRef(existingRefs: Set<string>): string {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    localDemoArrivalCounter += 1;
    const suffix = `${String(localDemoArrivalCounter).padStart(4, '0')}`;
    const candidate = `DEMO-PT-${suffix}`;
    if (!existingRefs.has(candidate)) {
      existingRefs.add(candidate);
      return candidate;
    }
  }
  const fallback = `DEMO-PT-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 9999)}`;
  existingRefs.add(fallback);
  return fallback;
}

function pickUniqueDemoName(existingNames: Set<string>): string {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const idx = localDemoArrivalCounter * 7 + attempt * 5;
    const first = DEMO_FIRST_NAMES[idx % DEMO_FIRST_NAMES.length];
    const last = DEMO_LAST_NAMES[Math.floor(idx / DEMO_FIRST_NAMES.length) % DEMO_LAST_NAMES.length];
    const candidate = `${first} ${last}`;
    if (!existingNames.has(candidate.toLowerCase())) {
      existingNames.add(candidate.toLowerCase());
      return candidate;
    }
  }
  const first = DEMO_FIRST_NAMES[localDemoArrivalCounter % DEMO_FIRST_NAMES.length];
  const last = DEMO_LAST_NAMES[(localDemoArrivalCounter + 3) % DEMO_LAST_NAMES.length];
  return `${first} ${last}`;
}

function pickUniqueDemoPhone(existingPhones: Set<string>): string {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const num = 1000 + ((localDemoArrivalCounter * 37 + attempt * 113) % 8999);
    const candidate = `555-01${String(num)}`;
    const normalized = candidate.replace(/\D/g, '');
    if (!existingPhones.has(normalized)) {
      existingPhones.add(normalized);
      return candidate;
    }
  }
  const fallback = `555-02${String(localDemoArrivalCounter % 10000).padStart(4, '0')}`;
  existingPhones.add(fallback.replace(/\D/g, ''));
  return fallback;
}

function parseIntInRange(value: unknown, min: number, max: number, label: string): number {
  const num = Number(value);
  if (!Number.isInteger(num) || num < min || num > max) {
    throw new DemoDbError(400, 'VALIDATION_ERROR', `Invalid ${label} (must be an integer between ${min} and ${max}).`);
  }
  return num;
}

export function executeLocalDemoToggleArrivals(
  engine: LocalDemoEngine,
  user: AuthUser,
  body: Record<string, unknown>,
) {
  if (!DEMO_ARRIVAL_TOGGLE_ROLES.has(user.role)) {
    throw new DemoDbError(403, 'FORBIDDEN', `Role "${user.role}" cannot modify demo arrival settings.`);
  }
  const patch: Record<string, unknown> = {};
  if (body.enabled !== undefined) {
    if (typeof body.enabled !== 'boolean') {
      throw new DemoDbError(400, 'VALIDATION_ERROR', 'Invalid demo simulation settings (enabled must be boolean).');
    }
    patch.auto_demo_arrivals_enabled = body.enabled;
  }
  if (body.demo_arrival_interval_seconds !== undefined) {
    patch.demo_arrival_interval_seconds = parseIntInRange(
      body.demo_arrival_interval_seconds,
      15,
      300,
      'demo_arrival_interval_seconds',
    );
  }
  if (body.demo_max_waiting_per_dept !== undefined) {
    patch.demo_max_waiting_per_dept = parseIntInRange(
      body.demo_max_waiting_per_dept,
      1,
      30,
      'demo_max_waiting_per_dept',
    );
  }
  if (body.demo_max_total_tokens !== undefined) {
    patch.demo_max_total_tokens = parseIntInRange(
      body.demo_max_total_tokens,
      5,
      200,
      'demo_max_total_tokens',
    );
  }
  if (body.demo_batch_size !== undefined) {
    patch.demo_batch_size = parseIntInRange(body.demo_batch_size, 1, 10, 'demo_batch_size');
  }
  const updated = engine.updateSettings(user, patch);
  return {
    demo_mode: true,
    auto_demo_arrivals_enabled: Boolean(updated.auto_demo_arrivals_enabled),
    demo_arrival_interval_seconds: updated.demo_arrival_interval_seconds ?? 45,
    demo_max_waiting_per_dept: updated.demo_max_waiting_per_dept ?? 5,
    demo_max_total_tokens: updated.demo_max_total_tokens ?? 45,
    demo_batch_size: updated.demo_batch_size ?? 3,
  };
}

export function executeLocalDemoAddBatch(
  engine: LocalDemoEngine,
  user: AuthUser,
  body: Record<string, unknown>,
  nowMs = Date.now(),
) {
  // Always enforce authoritative user.role (never trust role fields passed in body)
  if (!DEMO_ARRIVAL_ALLOWED_ROLES.has(user.role)) {
    throw new DemoDbError(
      403,
      'FORBIDDEN',
      `Role "${user.role}" cannot add demo patients to the queue.`,
    );
  }

  const settings = engine.getSettings();
  const requestedCount =
    body.count === undefined
      ? (settings.demo_batch_size ?? 3)
      : parseIntInRange(body.count, 1, 10, 'batch count');

  let rawIdemKey: string | null = null;
  if (body.idempotency_key !== undefined && body.idempotency_key !== null && body.idempotency_key !== '') {
    if (typeof body.idempotency_key !== 'string') {
      throw new DemoDbError(400, 'VALIDATION_ERROR', 'Invalid idempotency_key.');
    }
    const trimmed = body.idempotency_key.trim();
    if (trimmed.length < 6 || trimmed.length > 100) {
      throw new DemoDbError(400, 'VALIDATION_ERROR', 'Invalid idempotency_key length.');
    }
    rawIdemKey = trimmed;
  }

  let requestedDeptId: string | null = null;
  if (body.department_id !== undefined && body.department_id !== null && body.department_id !== '') {
    if (typeof body.department_id !== 'string' || body.department_id.trim().length > 80) {
      throw new DemoDbError(400, 'VALIDATION_ERROR', 'Invalid department_id.');
    }
    requestedDeptId = body.department_id.trim();
  }

  cleanupExpiredLocalDemoBatches(nowMs);
  const idempotencyKey = rawIdemKey ? `${user.id}:${rawIdemKey}` : null;
  if (idempotencyKey) {
    const cached = recentLocalDemoBatches.get(idempotencyKey);
    if (cached) {
      return { ...cached.data, deduplicated: true };
    }
  }

  const maxTotal = Math.max(5, settings.demo_max_total_tokens ?? 45);
  const maxWaiting = Math.max(1, settings.demo_max_waiting_per_dept ?? 5);
  const snap = engine.getSnapshot();
  const activeDepts = snap.departments.filter((d) => d.is_active);
  const targetDeptId =
    user.role === 'Doctor'
      ? (user.department_id ?? 'dept-gm')
      : requestedDeptId;

  const existingRefs = new Set(snap.patients.map((p) => p.patient_reference));
  const existingNames = new Set(
    snap.patients.filter((p) => p.is_demo).slice(-80).map((p) => p.full_name.toLowerCase()),
  );
  const existingPhones = new Set(
    snap.patients.map((p) => p.phone.replace(/\D/g, '')),
  );

  const created: unknown[] = [];
  let stopReason: string | null = null;

  for (let i = 0; i < requestedCount; i += 1) {
    const currentSnap = engine.getSnapshot();
    const activeDemoCount = currentSnap.tokens.filter(
      (t) =>
        t.is_demo &&
        (t.queue_status === 'Waiting' || t.queue_status === 'Called' || t.queue_status === 'In Consultation'),
    ).length;
    if (activeDemoCount >= maxTotal) {
      stopReason = `Maximum active demo queue size (${maxTotal}) reached.`;
      break;
    }

    const waitingByDept = new Map<string, number>();
    for (const tok of currentSnap.tokens) {
      if (tok.queue_status === 'Waiting') {
        waitingByDept.set(tok.department_id, (waitingByDept.get(tok.department_id) ?? 0) + 1);
      }
    }

    let chosenDept = targetDeptId
      ? activeDepts.find((d) => d.id === targetDeptId) ?? null
      : null;
    if (targetDeptId && !chosenDept) {
      stopReason = 'Selected department is not active.';
      break;
    }
    if (targetDeptId && chosenDept) {
      if ((waitingByDept.get(chosenDept.id) ?? 0) >= maxWaiting) {
        stopReason = `Selected department is already at the waiting cap (${maxWaiting}).`;
        break;
      }
    } else if (!targetDeptId) {
      const eligible = activeDepts
        .filter((d) => (waitingByDept.get(d.id) ?? 0) < maxWaiting)
        .sort(
          (a, b) =>
            (waitingByDept.get(a.id) ?? 0) - (waitingByDept.get(b.id) ?? 0) ||
            a.id.localeCompare(b.id),
        );
      if (eligible.length === 0) {
        stopReason = `All active departments are at the waiting cap (${maxWaiting}).`;
        break;
      }
      chosenDept = eligible[0];
    }

    if (!chosenDept) {
      stopReason = `All active departments are at the waiting cap (${maxWaiting}).`;
      break;
    }

    const patientRef = nextUniqueDemoPatientRef(existingRefs);
    const fullName = pickUniqueDemoName(existingNames);
    const phone = pickUniqueDemoPhone(existingPhones);
    const complaint = DEMO_COMPLAINTS[localDemoArrivalCounter % DEMO_COMPLAINTS.length];
    const age = chosenDept.code === 'PD' || chosenDept.id === 'dept-pd'
      ? 3 + (localDemoArrivalCounter % 10)
      : 24 + ((localDemoArrivalCounter * 7) % 46);

    const deptDoctors = currentSnap.accounts.filter(
      (a) => a.role === 'Doctor' && a.is_active && a.department_id === chosenDept!.id,
    );
    const assignedDoctorId =
      user.role === 'Doctor'
        ? user.id
        : (deptDoctors.length > 0 ? deptDoctors[localDemoArrivalCounter % deptDoctors.length].id : null);

    const res = engine.registerToken({
      full_name: fullName,
      age,
      phone,
      department_id: chosenDept.id,
      doctor_id: assignedDoctorId,
      visit_reason: complaint,
      priority: 'Standard',
      registration_source: 'Self-Service',
      patient_reference: patientRef,
    });
    engine.postPatientMessageByTracking(
      res.tracking_token,
      `[DEMO] Initial complaint: ${complaint}.`,
    );
    created.push(res.token);
  }

  if (created.length === 0) {
    throw new DemoDbError(
      409,
      'QUEUE_AT_CAPACITY',
      stopReason || 'Unable to add demo patients right now because the queue is at its configured limit.',
    );
  }

  const payload = {
    added_count: created.length,
    requested_count: requestedCount,
    tokens: created,
    partial_reason: stopReason,
    deduplicated: false,
  };
  if (idempotencyKey) {
    recentLocalDemoBatches.set(idempotencyKey, { ts: nowMs, data: payload });
  }
  return payload;
}

function parseJsonBody(body: BodyInit | null | undefined): Record<string, unknown> {
  if (typeof body !== 'string' || !body.trim()) return {};
  try {
    return JSON.parse(body) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function requireActiveDemoUser(): Promise<AuthUser> {
  const user = await getCurrentDemoUser();
  if (!user) {
    throw new DemoDbError(401, 'UNAUTHORIZED', 'Please sign in to continue.');
  }
  return user;
}

/**
 * Handles API requests against the shared browser-local IndexedDB store when running in Demo Mode.
 * Returns `{ handled: false }` for endpoints that should always hit the Express backend
 * (such as indoor route pathfinding, health checks, or real PostgreSQL mode).
 */
export async function handleDemoApiRequest(
  path: string,
  options: RequestInit = {},
): Promise<DemoBridgeResult> {
  const method = (options.method || 'GET').toUpperCase();
  const [rawPathname, rawQuery = ''] = path.split('?');
  const pathname = rawPathname.replace(/\/+$/, '') || '/';
  const query = new URLSearchParams(rawQuery);
  const body = parseJsonBody(options.body);

  // Public demo accounts & slips (keep server auth password display intact for staff)
  if (pathname === '/public/demo-slips' && method === 'GET') {
    const engine = await getLocalDemoEngine();
    return { handled: true, data: engine.getPublicDemoSlips() };
  }

  // Auth lifecycle — logout ONLY clears the session pointer, NEVER IndexedDB data
  if (pathname === '/auth/me' && method === 'GET') {
    const pointer = readDemoSessionPointer();
    if (!pointer) return { handled: false };
    const user = await getCurrentDemoUser();
    if (!user) return { handled: false };
    return { handled: true, data: user };
  }

  if (pathname === '/auth/logout' && method === 'POST') {
    // Only clear lightweight login session pointer — keep ALL IndexedDB demo data intact!
    writeDemoSessionPointer(null);
    return { handled: false }; // also let Express clear its HttpOnly cookie
  }

  // Departments & display screen
  if (pathname === '/departments' && method === 'GET') {
    const engine = await getLocalDemoEngine();
    return { handled: true, data: engine.listDepartments(false) };
  }
  if (pathname === '/display' && method === 'GET') {
    const engine = await getLocalDemoEngine();
    return {
      handled: true,
      data: {
        hospital_name: engine.getSnapshot().settings.hospital_name,
        departments: engine.getDisplayBoard(),
        updated_at: new Date().toISOString(),
      },
    };
  }

  // Public doctors list (non-PII, optionally filtered by department)
  if (pathname === '/doctors' && method === 'GET') {
    const engine = await getLocalDemoEngine();
    return { handled: true, data: engine.listPublicDoctors(query.get('department_id')) };
  }

  // Public self-service token registration (supports both /public/register-token and /public/tokens/register)
  if ((pathname === '/public/register-token' || pathname === '/public/tokens/register') && method === 'POST') {
    const res = await commitLocalDemoMutation('token:created', (engine) => {
      const current = engine.getSnapshot();
      const pointer = readDemoSessionPointer();
      const activeAcc = pointer ? current.accounts.find((a) => a.id === pointer.accountId) : null;
      const registered = engine.registerToken({
        full_name: String(body.full_name ?? ''),
        age: Number(body.age ?? 30),
        phone: String(body.phone ?? ''),
        department_id: String(body.department_id ?? ''),
        doctor_id: typeof body.doctor_id === 'string' && body.doctor_id.trim() ? body.doctor_id.trim() : undefined,
        visit_reason: typeof body.visit_reason === 'string' ? body.visit_reason : undefined,
        // Security: self-service patients can NEVER assign themselves Emergency/Priority status
        priority: 'Standard',
        registration_source: 'Self-Service',
        account_id: activeAcc?.role === 'Patient' ? activeAcc.id : null,
      });
      const initialMsg = typeof body.initial_message === 'string' ? body.initial_message.trim() : '';
      if (initialMsg) {
        engine.postPatientMessageByTracking(registered.tracking_token, initialMsg);
      }
      return registered;
    });
    return {
      handled: true,
      data: {
        token: res.token,
        tracking_token: res.tracking_token,
        tracking_path: `/track/${encodeURIComponent(res.tracking_token)}`,
        patient_reference: res.patient_reference,
      },
    };
  }

  // Public status lookup (privacy-safe minimal fields)
  const publicStatusMatch = pathname.match(/^\/public\/status\/([^/]+)$/);
  if (publicStatusMatch && method === 'GET') {
    const engine = await getLocalDemoEngine();
    return {
      handled: true,
      data: engine.lookupPublicStatus(decodeURIComponent(publicStatusMatch[1])),
    };
  }

  // Private tracking link read & messaging
  const trackMsgsMatch = pathname.match(/^\/public\/track\/([^/]+)\/messages$/);
  if (trackMsgsMatch) {
    const cred = decodeURIComponent(trackMsgsMatch[1]);
    if (method === 'GET') {
      const engine = await getLocalDemoEngine();
      return { handled: true, data: engine.trackByCredential(cred).messages };
    }
    if (method === 'POST') {
      const saved = await commitLocalDemoMutation('message:sent', (engine) =>
        engine.postPatientMessageByTracking(cred, String(body.body ?? '')),
      );
      return { handled: true, data: saved };
    }
  }

  const trackMatch = pathname.match(/^\/public\/track\/([^/]+)$/);
  if (trackMatch && method === 'GET') {
    const engine = await getLocalDemoEngine();
    return {
      handled: true,
      data: engine.trackByCredential(decodeURIComponent(trackMatch[1])),
    };
  }

  // Public demo portal discovery for explicitly enabled static Vercel builds.
  // Accounts and all subsequent activity remain inside this browser's IndexedDB demo store.
  if (pathname === '/public/demo-accounts' && method === 'GET') {
    const engine = await getLocalDemoEngine();
    const roleSummaries: Record<UserRole, string> = {
      Patient: 'Queue & Messages',
      Doctor: 'Call & Consult',
      Receptionist: 'Walk-in & Slip',
      Admin: 'Analytics & Logs',
    };
    const accounts = (['Patient', 'Doctor', 'Receptionist', 'Admin'] as UserRole[])
      .flatMap((role) => engine.listDemoAccountsByRole(role))
      .map((account) => ({
        label: account.role === 'Receptionist' ? 'Reception' : account.role,
        email: account.email,
        role: account.role,
        summary: roleSummaries[account.role],
      }));
    return {
      handled: true,
      data: { demo_mode: true, password: 'local-demo-entry', accounts },
    };
  }

  // Public demo patient accounts list
  if (pathname === '/public/demo-patients' && method === 'GET') {
    const engine = await getLocalDemoEngine();
    const snap = engine.getSnapshot();
    const list = engine.listDemoAccountsByRole('Patient').map((acc) => {
      const tok = snap.tokens
        .filter((t) => t.patient_id === acc.patient_id)
        .sort((a, b) => new Date(b.issued_at).getTime() - new Date(a.issued_at).getTime())[0];
      const dept = tok ? snap.departments.find((d) => d.id === tok.department_id) : undefined;
      const doc = tok ? snap.accounts.find((a) => a.id === tok.doctor_id) : undefined;
      return {
        id: acc.id,
        name: acc.name,
        email: acc.email,
        token_number: tok?.token_number ?? null,
        queue_status: tok?.queue_status ?? null,
        department_name: dept?.name ?? null,
        doctor_name: doc?.name ?? null,
      };
    });
    return { handled: true, data: list };
  }

  // Patient login (demo-local, no server cookie needed)
  if (pathname === '/patient/demo-login' && method === 'POST') {
    const user = await loginDemoAccount(String(body.email ?? ''));
    if (user.role !== 'Patient') {
      writeDemoSessionPointer(null);
      throw new DemoDbError(400, 'INVALID_ROLE', 'Please select a patient demo account.');
    }
    return { handled: true, data: { user } };
  }

  // Patient Portal endpoints (strictly own data only)
  if (pathname === '/patient/portal' && method === 'GET') {
    const user = await requireActiveDemoUser();
    const engine = await getLocalDemoEngine();
    return { handled: true, data: engine.getPatientPortalData(user) };
  }

  const patientMsgMatch = pathname.match(/^\/patient\/tokens\/([^/]+)\/messages$/);
  if (patientMsgMatch && method === 'POST') {
    const user = await requireActiveDemoUser();
    const saved = await commitLocalDemoMutation('message:sent', (engine) =>
      engine.sendPatientPortalMessage(user, decodeURIComponent(patientMsgMatch[1]), String(body.body ?? '')),
    );
    return { handled: true, data: saved };
  }

  const patientReadMatch = pathname.match(/^\/patient\/tokens\/([^/]+)\/read$/);
  if (patientReadMatch && method === 'POST') {
    const user = await requireActiveDemoUser();
    await commitLocalDemoMutation('message:read', (engine) =>
      engine.markPatientMessagesRead(user, decodeURIComponent(patientReadMatch[1])),
    );
    return { handled: true, data: { ok: true } };
  }

  // Demo notifications endpoint
  if (pathname === '/notifications' && method === 'GET') {
    const user = await requireActiveDemoUser();
    const engine = await getLocalDemoEngine();
    return { handled: true, data: engine.listNotifications(user) };
  }
  if (pathname === '/notifications/read-all' && method === 'POST') {
    const user = await requireActiveDemoUser();
    const count = await commitLocalDemoMutation('notifications:updated', (engine) =>
      engine.markAllNotificationsRead(user),
    );
    return { handled: true, data: { updated: count } };
  }
  const notifReadMatch = pathname.match(/^\/notifications\/([^/]+)\/read$/);
  if (notifReadMatch && method === 'POST') {
    const user = await requireActiveDemoUser();
    const ok = await commitLocalDemoMutation('notifications:updated', (engine) =>
      engine.markNotificationRead(user, decodeURIComponent(notifReadMatch[1])),
    );
    return { handled: true, data: { ok } };
  }

  // Staff / Doctor queue management
  if (pathname === '/staff/queues' && method === 'GET') {
    const user = await requireActiveDemoUser();
    const engine = await getLocalDemoEngine();
    return { handled: true, data: engine.getStaffQueues(user, query.get('department_id')) };
  }

  if (pathname === '/staff/me/availability' && method === 'PATCH') {
    const user = await requireActiveDemoUser();
    await commitLocalDemoMutation('staff:updated', (engine) =>
      engine.updateMyAvailability(user, body.availability_status as AvailabilityStatus),
    );
    return { handled: true, data: { ok: true } };
  }

  if (pathname === '/staff/tokens' && method === 'POST') {
    const user = await requireActiveDemoUser();
    if (user.role === 'Patient') {
      throw new DemoDbError(403, 'FORBIDDEN', 'Only reception or admin staff can register walk-ins.');
    }
    const wantsEmergency = body.priority === 'Emergency' || body.priority_category === 'Emergency';
    if (wantsEmergency && user.role !== 'Doctor' && user.role !== 'Admin') {
      throw new DemoDbError(
        403,
        'EMERGENCY_AUTH_REQUIRED',
        'Only doctors or administrators can assign emergency priority.',
      );
    }
    const res = await commitLocalDemoMutation('token:created', (engine) =>
      engine.registerToken({
        full_name: String(body.full_name ?? ''),
        age: Number(body.age ?? 30),
        phone: String(body.phone ?? ''),
        department_id: String(body.department_id ?? ''),
        visit_reason: typeof body.visit_reason === 'string' ? body.visit_reason : undefined,
        priority: wantsEmergency ? 'Emergency' : 'Standard',
        priority_category: wantsEmergency
          ? 'Emergency'
          : (typeof body.priority_category === 'string' ? (body.priority_category as PriorityCategory) : 'Standard'),
        priority_note: typeof body.priority_note === 'string' ? body.priority_note : undefined,
        registration_source: 'Reception',
      }),
    );
    return {
      handled: true,
      data: {
        ...res.token,
        patient_name: String(body.full_name ?? ''),
        patient_reference: res.patient_reference,
        tracking_token: res.tracking_token,
        tracking_path: `/track/${encodeURIComponent(res.tracking_token)}`,
      },
    };
  }

  // Reception / Staff token issuance for an existing or just-created patient record
  if (pathname === '/queues/tokens' && method === 'POST') {
    const user = await requireActiveDemoUser();
    const issued = await commitLocalDemoMutation('token:created', (engine) =>
      engine.issueTokenForPatient(user, {
        patient_id: String(body.patient_id ?? ''),
        department_id: String(body.department_id ?? ''),
        doctor_id: typeof body.doctor_id === 'string' && body.doctor_id.trim() ? body.doctor_id.trim() : undefined,
        priority: body.priority === 'Emergency' ? 'Emergency' : 'Standard',
        priority_category:
          typeof body.priority_category === 'string'
            ? (body.priority_category as PriorityCategory)
            : undefined,
        priority_note: typeof body.priority_note === 'string' ? body.priority_note : undefined,
      }),
    );
    return { handled: true, data: issued };
  }

  // Token messages (Doctor / Receptionist / Admin)
  const tokMsgMatch = pathname.match(/^\/queues\/tokens\/([^/]+)\/messages$/);
  if (tokMsgMatch) {
    const user = await requireActiveDemoUser();
    const tokenKey = decodeURIComponent(tokMsgMatch[1]);
    if (method === 'GET') {
      const list = await commitLocalDemoMutation('message:read', (engine) =>
        engine.getTokenMessagesForStaff(user, tokenKey),
      );
      return { handled: true, data: list };
    }
    if (method === 'POST') {
      const saved = await commitLocalDemoMutation('message:sent', (engine) =>
        engine.postTokenMessageForStaff(user, tokenKey, String(body.body ?? '')),
      );
      return { handled: true, data: saved };
    }
  }

  // Message read receipts (staff-side)
  const tokMsgReadMatch = pathname.match(/^\/queues\/tokens\/([^/]+)\/messages\/read$/);
  if (tokMsgReadMatch && method === 'POST') {
    const user = await requireActiveDemoUser();
    const list = await commitLocalDemoMutation('message:read', (engine) =>
      engine.getTokenMessagesForStaff(user, decodeURIComponent(tokMsgReadMatch[1])),
    );
    return { handled: true, data: { updated: list.length } };
  }

  // Token status / priority update
  const tokStatusMatch = pathname.match(/^\/queues\/tokens\/([^/]+)\/status$/);
  if (tokStatusMatch && method === 'PATCH') {
    const user = await requireActiveDemoUser();
    const updated = await commitLocalDemoMutation('queue:updated', (engine) =>
      engine.updateTokenStatus(user, decodeURIComponent(tokStatusMatch[1]), {
        queue_status: body.queue_status as TokenStatus | undefined,
        priority: body.priority as 'Standard' | 'Emergency' | undefined,
        priority_category:
          typeof body.priority_category === 'string'
            ? (body.priority_category as PriorityCategory)
            : undefined,
        priority_note: typeof body.priority_note === 'string' ? body.priority_note : undefined,
        note: typeof body.note === 'string' ? body.note : undefined,
      }),
    );
    return { handled: true, data: updated };
  }

  // Extend wait allowance
  const tokExtendMatch = pathname.match(/^\/queues\/tokens\/([^/]+)\/extend$/);
  if (tokExtendMatch && method === 'POST') {
    const user = await requireActiveDemoUser();
    const updated = await commitLocalDemoMutation('queue:updated', (engine) =>
      engine.extendToken(
        user,
        decodeURIComponent(tokExtendMatch[1]),
        Number(body.minutes ?? 5),
        String(body.reason ?? 'Patient on the way'),
      ),
    );
    return { handled: true, data: updated };
  }

  // Re-queue skipped / no-show token
  const tokRequeueMatch = pathname.match(/^\/queues\/tokens\/([^/]+)\/requeue$/);
  if (tokRequeueMatch && method === 'POST') {
    const user = await requireActiveDemoUser();
    const updated = await commitLocalDemoMutation('queue:updated', (engine) =>
      engine.requeueToken(
        user,
        decodeURIComponent(tokRequeueMatch[1]),
        typeof body.reason === 'string' ? body.reason : typeof body.note === 'string' ? body.note : undefined,
      ),
    );
    return { handled: true, data: updated };
  }

  // Call next token in department
  const callNextMatch = pathname.match(/^\/queues\/departments\/([^/]+)\/call-next$/);
  if (callNextMatch && method === 'POST') {
    const user = await requireActiveDemoUser();
    const called = await commitLocalDemoMutation('queue:updated', (engine) =>
      engine.callNext(user, decodeURIComponent(callNextMatch[1])),
    );
    return { handled: true, data: called };
  }

  // Settings (doctor grace preset / admin full settings)
  if (pathname === '/settings/queue' && method === 'PATCH') {
    const user = await requireActiveDemoUser();
    const updated = await commitLocalDemoMutation('settings:updated', (engine) =>
      engine.updateSettings(user, body),
    );
    return { handled: true, data: updated };
  }

  // Configurable smart priority rules
  if (pathname === '/settings/priority-rules') {
    const user = await requireActiveDemoUser();
    if (user.role === 'Patient') {
      throw new DemoDbError(403, 'FORBIDDEN', 'Staff access required.');
    }
    if (method === 'GET') {
      const engine = await getLocalDemoEngine();
      return { handled: true, data: engine.getPriorityRules() };
    }
    if (method === 'PATCH') {
      const updated = await commitLocalDemoMutation('settings:updated', (engine) =>
        engine.updatePriorityRules(user, body as {
          fairness_wait_threshold_mins?: number;
          fairness_boost_per_min?: number;
          fairness_max_boost?: number;
          weights?: Partial<Record<PriorityCategory, number>>;
        }),
      );
      return { handled: true, data: updated };
    }
  }

  // Demo arrivals toggle & tuning (handled locally with Doctor/Admin RBAC)
  if (pathname === '/demo/arrivals/toggle' && method === 'POST') {
    const user = await requireActiveDemoUser();
    const data = await commitLocalDemoMutation('settings:updated', (engine) =>
      executeLocalDemoToggleArrivals(engine, user, body),
    );
    return { handled: true, data };
  }

  // Demo arrivals manual batch addition ("+ Add More Patient Queue")
  if (pathname === '/demo/arrivals/add-batch' && method === 'POST') {
    const user = await requireActiveDemoUser();
    if (!DEMO_ARRIVAL_ALLOWED_ROLES.has(user.role)) {
      throw new DemoDbError(
        403,
        'FORBIDDEN',
        `Role "${user.role}" cannot add demo patients to the queue.`,
      );
    }
    const rawKey = typeof body.idempotency_key === 'string' ? body.idempotency_key.trim() : '';
    const nowMs = Date.now();
    cleanupExpiredLocalDemoBatches(nowMs);
    if (rawKey.length >= 6 && rawKey.length <= 100) {
      const cached = recentLocalDemoBatches.get(`${user.id}:${rawKey}`);
      if (cached) {
        return {
          handled: true,
          data: { ...cached.data, deduplicated: true },
        };
      }
    }
    const data = await commitLocalDemoMutation('token:created', (engine) =>
      executeLocalDemoAddBatch(engine, user, body, nowMs),
    );
    return { handled: true, data };
  }

  // Appointments
  if (pathname === '/appointments') {
    const user = await requireActiveDemoUser();
    if (method === 'GET') {
      const engine = await getLocalDemoEngine();
      return { handled: true, data: engine.listAppointments(user, query.get('status')) };
    }
    if (method === 'POST') {
      const created = await commitLocalDemoMutation('appointment:created', (engine) =>
        engine.createAppointment(user, {
          patient_name: String(body.patient_name ?? ''),
          patient_phone: typeof body.patient_phone === 'string' ? body.patient_phone : undefined,
          age: Number(body.age ?? 30),
          department_id: String(body.department_id ?? ''),
          doctor_id: typeof body.doctor_id === 'string' ? body.doctor_id : null,
          scheduled_at: String(body.scheduled_at ?? new Date().toISOString()),
          reason: String(body.reason ?? ''),
        }),
      );
      return { handled: true, data: created };
    }
  }

  const aptMatch = pathname.match(/^\/appointments\/([^/]+)$/);
  if (aptMatch && method === 'PATCH') {
    const user = await requireActiveDemoUser();
    const updated = await commitLocalDemoMutation('appointment:updated', (engine) =>
      engine.updateAppointment(user, decodeURIComponent(aptMatch[1]), {
        status: body.status as AppointmentStatus,
        check_in_token: Boolean(body.check_in_token),
      }),
    );
    return { handled: true, data: updated };
  }

  // Patients
  if (pathname === '/patients') {
    const user = await requireActiveDemoUser();
    if (method === 'GET') {
      const engine = await getLocalDemoEngine();
      return { handled: true, data: engine.listPatients(user) };
    }
    if (method === 'POST') {
      const created = await commitLocalDemoMutation('patient:created', (engine) =>
        engine.createWalkInPatient(user, {
          full_name: String(body.full_name ?? ''),
          age: Number(body.age ?? 30),
          phone: String(body.phone ?? ''),
          visit_reason: typeof body.visit_reason === 'string' ? body.visit_reason : undefined,
        }),
      );
      return { handled: true, data: created };
    }
  }
  if (pathname === '/patients/search' && method === 'GET') {
    const user = await requireActiveDemoUser();
    const engine = await getLocalDemoEngine();
    return { handled: true, data: engine.listPatients(user, query.get('q') ?? '') };
  }
  const patMatch = pathname.match(/^\/patients\/([^/]+)$/);
  if (patMatch) {
    const user = await requireActiveDemoUser();
    const patId = decodeURIComponent(patMatch[1]);
    if (method === 'GET') {
      const engine = await getLocalDemoEngine();
      return { handled: true, data: engine.getPatientDetail(user, patId) };
    }
    if (method === 'PATCH') {
      const updated = await commitLocalDemoMutation('patient:updated', (engine) =>
        engine.updatePatient(user, patId, {
          full_name: typeof body.full_name === 'string' ? body.full_name : undefined,
          age: body.age !== undefined ? Number(body.age) : undefined,
          phone: typeof body.phone === 'string' ? body.phone : undefined,
          visit_reason: typeof body.visit_reason === 'string' ? body.visit_reason : undefined,
        }),
      );
      return { handled: true, data: updated };
    }
  }

  // Admin Console & Analytics
  if (pathname === '/admin/overview' && method === 'GET') {
    const user = await requireActiveDemoUser();
    const engine = await getLocalDemoEngine();
    return { handled: true, data: engine.getAdminOverview(user) };
  }
  if (pathname === '/analytics/departments' && method === 'GET') {
    const user = await requireActiveDemoUser();
    const engine = await getLocalDemoEngine();
    return { handled: true, data: engine.getDepartmentAnalytics(user) };
  }
  if (pathname === '/analytics/patient-flow' && method === 'GET') {
    const user = await requireActiveDemoUser();
    const engine = await getLocalDemoEngine();
    return { handled: true, data: engine.getPatientFlowAnalytics(user) };
  }
  if (pathname === '/analytics/workload' && method === 'GET') {
    const user = await requireActiveDemoUser();
    const engine = await getLocalDemoEngine();
    return { handled: true, data: engine.getDoctorWorkloads(user) };
  }
  if (pathname === '/analytics/peak-hours' && method === 'GET') {
    const user = await requireActiveDemoUser();
    const engine = await getLocalDemoEngine();
    return { handled: true, data: engine.getPeakHourAnalysis(user) };
  }
  const reassignTokMatch = pathname.match(/^\/queues\/tokens\/([^/]+)\/reassign$/);
  if (reassignTokMatch && method === 'POST') {
    const user = await requireActiveDemoUser();
    const updated = await commitLocalDemoMutation('queue:updated', (engine) =>
      engine.reassignToken(
        user,
        decodeURIComponent(reassignTokMatch[1]),
        typeof body.doctor_id === 'string' && body.doctor_id.trim() ? body.doctor_id.trim() : null,
        typeof body.reason === 'string' && body.reason.trim() ? body.reason.trim() : undefined,
      ),
    );
    return { handled: true, data: updated };
  }
  const reassignDocMatch = pathname.match(/^\/queues\/doctors\/([^/]+)\/reassign-unavailable$/);
  if (reassignDocMatch && method === 'POST') {
    const user = await requireActiveDemoUser();
    const result = await commitLocalDemoMutation('queue:updated', (engine) =>
      engine.reassignUnavailableDoctorTokens(
        user,
        decodeURIComponent(reassignDocMatch[1]),
        typeof body.reason === 'string' && body.reason.trim() ? body.reason.trim() : undefined,
      ),
    );
    return { handled: true, data: result };
  }
  if (pathname === '/admin/queues' && method === 'GET') {
    const user = await requireActiveDemoUser();
    if (user.role !== 'Admin') throw new DemoDbError(403, 'FORBIDDEN', 'Admin access required.');
    const engine = await getLocalDemoEngine();
    const q = engine.getStaffQueues(user, null);
    return {
      handled: true,
      data: [...q.in_consultation, ...q.called, ...q.waiting, ...q.completed],
    };
  }
  if (pathname === '/admin/departments') {
    const user = await requireActiveDemoUser();
    if (method === 'GET') {
      const engine = await getLocalDemoEngine();
      return { handled: true, data: engine.listDepartments(true) };
    }
    if (method === 'POST') {
      const created = await commitLocalDemoMutation('dept:updated', (engine) =>
        engine.addDepartment(user, {
          name: String(body.name ?? ''),
          code: String(body.code ?? ''),
          floor_room: String(body.floor_room ?? ''),
          description: String(body.description ?? ''),
          avg_consultation_mins: Number(body.avg_consultation_mins ?? 10),
        }),
      );
      return { handled: true, data: created };
    }
  }
  const adminDeptMatch = pathname.match(/^\/admin\/departments\/([^/]+)$/);
  if (adminDeptMatch && method === 'PATCH') {
    const user = await requireActiveDemoUser();
    const updated = await commitLocalDemoMutation('dept:updated', (engine) =>
      engine.updateDepartment(user, decodeURIComponent(adminDeptMatch[1]), body),
    );
    return { handled: true, data: updated };
  }

  if (pathname === '/admin/doctors') {
    const user = await requireActiveDemoUser();
    if (method === 'GET') {
      const engine = await getLocalDemoEngine();
      return { handled: true, data: engine.listDoctors(user) };
    }
    if (method === 'POST') {
      const created = await commitLocalDemoMutation('staff:updated', (engine) =>
        engine.addStaffAccount(user, {
          name: String(body.name ?? ''),
          email: String(body.email ?? ''),
          role: 'Doctor',
          access_role: 'Doctor',
          designation: String(body.designation ?? 'Consultant'),
          specialization: typeof body.specialization === 'string' ? body.specialization : undefined,
          schedule_summary: typeof body.schedule_summary === 'string' ? body.schedule_summary : undefined,
          room_label: typeof body.room_label === 'string' ? body.room_label : undefined,
          department_id: String(body.department_id ?? 'dept-gm'),
        }),
      );
      return { handled: true, data: created };
    }
  }

  if (pathname === '/admin/staff') {
    const user = await requireActiveDemoUser();
    if (method === 'GET') {
      const engine = await getLocalDemoEngine();
      return { handled: true, data: engine.listStaff(user) };
    }
    if (method === 'POST') {
      const role = (body.role as UserRole) || 'Receptionist';
      const created = await commitLocalDemoMutation('staff:updated', (engine) =>
        engine.addStaffAccount(user, {
          name: String(body.name ?? ''),
          email: String(body.email ?? ''),
          role,
          access_role: body.access_role as AccessRole | undefined,
          designation: String(body.designation ?? role),
          department_id: role === 'Doctor' ? String(body.department_id ?? 'dept-gm') : null,
        }),
      );
      return { handled: true, data: created };
    }
  }
  const adminStaffMatch = pathname.match(/^\/admin\/staff\/([^/]+)$/);
  if (adminStaffMatch && method === 'PATCH') {
    const user = await requireActiveDemoUser();
    await commitLocalDemoMutation('staff:updated', (engine) =>
      engine.updateStaffAccount(user, decodeURIComponent(adminStaffMatch[1]), {
        availability_status: body.availability_status as AvailabilityStatus | undefined,
        is_active: typeof body.is_active === 'boolean' ? body.is_active : undefined,
      }),
    );
    return { handled: true, data: { ok: true } };
  }

  if (pathname === '/admin/locations') {
    const user = await requireActiveDemoUser();
    if (method === 'GET') {
      const engine = await getLocalDemoEngine();
      return { handled: true, data: engine.getSnapshot().locations };
    }
    if (method === 'POST') {
      const created = await commitLocalDemoMutation('location:updated', (engine) =>
        engine.addLocation(user, {
          code: String(body.code ?? ''),
          name: String(body.name ?? ''),
          category: (body.category as LocationCategory) || 'Amenity',
          floor_number: Number(body.floor_number ?? 0),
          description: String(body.description ?? ''),
        }),
      );
      return { handled: true, data: created };
    }
  }

  if (pathname === '/admin/settings') {
    const user = await requireActiveDemoUser();
    if (method === 'GET') {
      const engine = await getLocalDemoEngine();
      return { handled: true, data: engine.getSettings() };
    }
    if (method === 'PATCH') {
      const updated = await commitLocalDemoMutation('settings:updated', (engine) =>
        engine.updateSettings(user, body),
      );
      return { handled: true, data: updated };
    }
  }

  if (pathname === '/admin/audit-logs' && method === 'GET') {
    const user = await requireActiveDemoUser();
    if (user.role !== 'Admin') throw new DemoDbError(403, 'FORBIDDEN', 'Admin access required.');
    const engine = await getLocalDemoEngine();
    return { handled: true, data: engine.getSnapshot().audit_logs };
  }

  return { handled: false };
}
