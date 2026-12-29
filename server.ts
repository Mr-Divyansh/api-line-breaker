import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { z } from 'zod';
import { closeDatabase, getDatabaseStatus, initDatabase } from './server/db.ts';
import { computeIndoorRoute } from './server/navigationEngine.ts';
import {
  ACTIVE_STATUSES,
  AsyncMutex,
  canExtendStatus,
  evaluateGraceExpiryAndProgression,
  findActiveConsultationConflict,
  findDuplicateActiveTokenForPatient,
  sortWaitingTokens,
  validateStatusTransition,
} from './server/queueEngine.ts';
import {
  MIN_STAFF_PASSWORD_LENGTH,
  RateLimiter,
  SESSION_COOKIE_NAME,
  SESSION_TTL_MS,
  clearSessionCookie,
  createCorsMiddleware,
  generateTrackingCredential,
  getClientIp,
  hashPassword,
  hashTrackingCredential,
  isDemoStaffAccountAllowed,
  isStrongStaffPassword,
  isValidTrackingCredentialFormat,
  parseCookies,
  safeEqualHex,
  securityHeadersMiddleware,
  setSessionCookie,
  verifyCsrfForCookieAuth,
  verifyPassword,
} from './server/security.ts';
import {
  AccessRole,
  AppointmentStatus,
  AvailabilityStatus,
  DEMO_MODE_ENABLED,
  DEMO_STAFF_PASSWORD,
  HOSPITAL,
  StoredAppointment,
  StoredDepartment,
  StoredLocation,
  StoredToken,
  StoredUser,
  TokenStatus,
  UserRole,
  appointments,
  auditLogs,
  demoTrackingSlips,
  departments,
  getNextPatientReference,
  historicalHourlyFlow,
  historicalWeeklyFlow,
  hospitalFloors,
  hospitalLocations,
  navigationEdges,
  nextEntityId,
  nextId,
  normalizeTokenPrefixMode,
  patients,
  queueMessages,
  queueSettings,
  sessions,
  statusHistory,
  tokens,
  users,
} from './server/store.ts';
import {
  broadcastQueueEvent,
  getRealtimeClientCount,
  registerQueueSseClient,
} from './server/realtime.ts';
import {
  buildDemoPatientDraft,
  pruneExcessClosedDemoRecords,
} from './server/demoArrivals.ts';
import {
  isUuid,
  pgCreateSession,
  pgDeleteExpiredSessions,
  pgDeletePushSubscription,
  pgDeleteSession,
  pgGetSession,
  pgLoadAppointmentReminders,
  pgLoadAppointments,
  pgLoadAuditLogs,
  pgLoadDepartments,
  pgLoadNotificationPreferences,
  pgLoadNotifications,
  pgLoadPatients,
  pgLoadPriorityRules,
  pgLoadPushSubscriptions,
  pgLoadQueueEvents,
  pgLoadQueueMessages,
  pgLoadQueueSettings,
  pgLoadQueueTokens,
  pgLoadReassignments,
  pgLoadStaffUsers,
  pgMarkMessagesRead,
  pgPersistAppointment,
  pgPersistAppointmentReminder,
  pgPersistAppointmentStatus,
  pgPersistAudit,
  pgPersistDepartment,
  pgPersistNotification,
  pgPersistNotificationPreferences,
  pgPersistPatient,
  pgPersistPriorityRules,
  pgPersistPushSubscription,
  pgPersistQueueEvent,
  pgPersistQueueMessage,
  pgPersistQueueSettings,
  pgPersistQueueTokenInsert,
  pgPersistStaffAvailability,
  pgPersistStaffUser,
  pgPersistTokenStatus,
  pgReassignTokenTransactional,
  pgResolveActiveHospital,
} from './server/pgRepository.ts';
import {
  getSupabaseAuthPublicConfig,
  verifySupabaseAccessToken,
} from './server/supabaseAuth.ts';
import { selectDueAppointmentReminders } from './server/reminderScheduler.ts';
import {
  appointmentReminders,
  notificationPreferences,
  notifications,
  priorityRules,
  queueReassignments,
} from './server/store.ts';
import { validateEnvironment } from './server/envValidation.ts';
import {
  type DeliveryStatus,
  dispatchWebPushToUser,
  getPublicPushStatus,
  hashSubscriptionEndpoint,
  hydratePushSubscriptions,
  isPushAllowedByPreferences,
  isValidPushEndpoint,
  isValidPushKeys,
  listUserPushSubscriptions,
  removePushSubscription,
  savePushSubscription,
} from './server/pushService.ts';
import {
  computeDoctorWorkloads,
  detectPeakHours,
  estimateSmartWaitTime,
  findBestReplacementDoctor,
  type PriorityCategory,
  resolvePriorityCategory,
} from './src/lib/queueIntelligence.ts';

const PORT = process.env.NODE_ENV === 'production' ? Number(process.env.PORT) || 3000 : 3000;
const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(securityHeadersMiddleware);
app.use(createCorsMiddleware(process.env.ALLOWED_ORIGINS));
app.use(express.json({ limit: '100kb' }));

// =====================================================================
// CONCURRENCY & RATE LIMITERS
// =====================================================================
const queueMutex = new AsyncMutex();
const loginLimiter = new RateLimiter(12, 5 * 60_000);
const registerLimiter = new RateLimiter(25, 5 * 60_000);
const messageLimiter = new RateLimiter(25, 60_000);
const lookupLimiter = new RateLimiter(90, 60_000);

interface AuthedRequest extends Request {
  user?: StoredUser;
  sessionToken?: string;
  usedCookieAuth?: boolean;
}

function getAuthToken(req: Request): { token: string | null; fromCookie: boolean } {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    const bearer = auth.slice(7).trim();
    if (bearer) return { token: bearer, fromCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    return { token: cookieToken, fromCookie: true };
  }
  return { token: null, fromCookie: false };
}

// Defense-in-depth: refuse non-health API requests when production database is unavailable
app.use('/api/v1', (req, res, next) => {
  if (req.path === '/health') return next();
  if (getDatabaseStatus().mode === 'unavailable') {
    return res.status(503).json({
      success: false,
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message: 'Database service is unavailable. Production requests cannot use temporary in-memory storage.',
      },
    });
  }
  next();
});

async function attachUser(req: AuthedRequest, _res: Response, next: NextFunction) {
  const { token, fromCookie } = getAuthToken(req);
  if (token) {
    let sess = sessions.get(token);
    if (!sess && getDatabaseStatus().mode === 'postgres') {
      const dbSess = await pgGetSession(token);
      if (dbSess.ok && dbSess.data) {
        sess = {
          token,
          user_id: dbSess.data.user_id,
          created_at: new Date().toISOString(),
          expires_at: dbSess.data.expires_at,
        };
        sessions.set(token, sess);
      }
    }
    if (sess) {
      if (sess.expires_at > Date.now()) {
        const user = users.find((u) => u.id === sess.user_id && u.is_active);
        if (user) {
          req.user = user;
          req.sessionToken = token;
          req.usedCookieAuth = fromCookie;
        }
      } else {
        sessions.delete(token);
        if (getDatabaseStatus().mode === 'postgres') {
          void pgDeleteSession(token);
        }
      }
    }
  }
  next();
}

app.use(attachUser);

function apiError(res: Response, status: number, code: string, message: string) {
  return res.status(status).json({
    success: false,
    error: { code, message },
  });
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    return apiError(res, 401, 'UNAUTHORIZED', 'Please sign in to access this resource.');
  }
  if (!verifyCsrfForCookieAuth(req, Boolean(req.usedCookieAuth))) {
    return apiError(res, 403, 'CSRF_REJECTED', 'Cross-origin state-changing request rejected.');
  }
  next();
}

function requireRoles(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return apiError(res, 401, 'UNAUTHORIZED', 'Please sign in to access this resource.');
    }
    if (!verifyCsrfForCookieAuth(req, Boolean(req.usedCookieAuth))) {
      return apiError(res, 403, 'CSRF_REJECTED', 'Cross-origin state-changing request rejected.');
    }
    if (!roles.includes(req.user.role)) {
      return apiError(res, 403, 'FORBIDDEN', 'You do not have permission for this action.');
    }
    next();
  };
}

function recordAudit(
  actor: { id: string; name: string; role: UserRole },
  action: string,
  entityType: string,
  entityId: string,
) {
  const entry = {
    id: nextId('aud'),
    actor_id: actor.id,
    actor_name: actor.name,
    actor_role: actor.role,
    action,
    entity_type: entityType,
    entity_id: entityId,
    created_at: new Date().toISOString(),
  };
  auditLogs.unshift(entry);
  if (auditLogs.length > 500) auditLogs.length = 500;
  void pgPersistAudit(entry);
}

function applyGraceSweepSync() {
  const result = evaluateGraceExpiryAndProgression({
    tokens,
    gracePeriodSeconds: queueSettings.grace_period_seconds,
    autoNoShowEnabled: queueSettings.auto_no_show_enabled,
    autoAdvanceEnabled: queueSettings.auto_advance_enabled,
    priorityRules,
  });

  const nowIso = new Date().toISOString();
  for (const item of result.expiredTokens) {
    statusHistory.push({
      id: nextId('hist'),
      token_id: item.token.id,
      previous_status: item.previousStatus,
      new_status: 'No Show',
      changed_by_name: 'System (Grace Timer)',
      note: item.reason,
      changed_at: nowIso,
    });
    queueMessages.push({
      id: nextId('msg'),
      token_id: item.token.id,
      sender_role: 'System',
      sender_name: 'Queue System',
      body: `Token ${item.token.token_number} was marked No Show after the grace period expired. Please visit Reception to re-queue.`,
      simulated: true,
      created_at: nowIso,
    });
    recordAudit(
      { id: 'sys', name: 'System Grace Timer', role: 'Admin' },
      `Auto-marked token ${item.token.token_number} as No Show after grace period expired`,
      'QueueToken',
      item.token.id,
    );
    void pgPersistTokenStatus(item.token);
    broadcastQueueEvent({
      type: 'queue:updated',
      department_id: item.token.department_id,
      token_number: item.token.token_number,
      queue_status: item.token.queue_status,
      reason: 'grace_expired',
    });
  }

  for (const adv of result.autoCalledTokens) {
    const dept = departments.find((d) => d.id === adv.departmentId);
    statusHistory.push({
      id: nextId('hist'),
      token_id: adv.token.id,
      previous_status: adv.previousStatus,
      new_status: 'Called',
      changed_by_name: 'System (Auto-Advance)',
      note: `Automatically called after previous token expired (${queueSettings.grace_period_seconds}s grace timer started)`,
      changed_at: nowIso,
    });
    queueMessages.push({
      id: nextId('msg'),
      token_id: adv.token.id,
      sender_role: 'System',
      sender_name: 'Queue System',
      body: `Your token ${adv.token.token_number} has now been called to ${dept?.floor_room ?? 'your department'}. Please proceed or reply if on your way.`,
      simulated: true,
      created_at: nowIso,
    });
    recordAudit(
      { id: 'sys', name: 'System Auto-Advance', role: 'Admin' },
      `Auto-called next token ${adv.token.token_number} in ${dept?.name ?? adv.departmentId}`,
      'QueueToken',
      adv.token.id,
    );
    void pgPersistTokenStatus(adv.token);
    broadcastQueueEvent({
      type: 'queue:updated',
      department_id: adv.departmentId,
      token_number: adv.token.token_number,
      queue_status: adv.token.queue_status,
      reason: 'auto_advance',
    });
  }
}

setInterval(() => {
  void queueMutex.run(() => {
    applyGraceSweepSync();
  });
}, 3000);

function sanitizeUser(u: StoredUser) {
  const dept = u.department_id ? departments.find((d) => d.id === u.department_id) : null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    access_role: u.access_role,
    designation: u.designation,
    specialization: u.specialization ?? null,
    schedule_summary: u.schedule_summary ?? null,
    availability_status: u.availability_status,
    department_id: u.department_id,
    department_name: dept?.name ?? null,
    room_label: u.room_label ?? null,
    phone: u.phone ?? null,
    is_active: u.is_active,
    is_demo: u.is_demo,
  };
}

function getDeptSummary(dept: StoredDepartment) {
  const deptTokens = tokens.filter((t) => t.department_id === dept.id);
  const waiting = sortWaitingTokens(
    deptTokens.filter((t) => t.queue_status === 'Waiting'),
    priorityRules,
  );
  const inConsult = deptTokens.find((t) => t.queue_status === 'In Consultation');
  const called = deptTokens.find((t) => t.queue_status === 'Called');
  const completedToday = deptTokens.filter((t) => t.queue_status === 'Completed').length;
  const noShowToday = deptTokens.filter((t) => t.queue_status === 'No Show').length;
  const activeCount = deptTokens.filter((t) => ACTIVE_STATUSES.has(t.queue_status)).length;
  const doctorCount = users.filter((u) => u.role === 'Doctor' && u.is_active && u.department_id === dept.id).length;
  const serving = inConsult ?? called ?? null;
  const nextUp = inConsult ? (called ?? waiting[0] ?? null) : (waiting[0] ?? null);
  const estimatedWait = waiting.length * dept.avg_consultation_mins;

  return {
    id: dept.id,
    hospital_id: dept.hospital_id,
    name: dept.name,
    code: dept.code,
    floor_room: dept.floor_room,
    location_code: dept.location_code,
    description: dept.description,
    avg_consultation_mins: dept.avg_consultation_mins,
    is_active: dept.is_active,
    waiting_count: waiting.length,
    active_count: activeCount,
    completed_today: completedToday,
    no_show_today: noShowToday,
    doctor_count: doctorCount,
    currently_serving: serving?.token_number ?? null,
    next_token: nextUp?.token_number ?? null,
    estimated_wait_mins: estimatedWait,
    is_demo: dept.is_demo,
  };
}

function formatToken(token: StoredToken, includeStaffPatientDetails: boolean, includePrivateTrackingMeta = false) {
  const dept = departments.find((d) => d.id === token.department_id);
  const doc = token.doctor_id ? users.find((u) => u.id === token.doctor_id) : null;
  const patient = patients.find((p) => p.id === token.patient_id);
  const deptTokens = tokens.filter((t) => t.department_id === token.department_id);
  const waiting = sortWaitingTokens(
    deptTokens.filter((t) => t.queue_status === 'Waiting'),
    priorityRules,
  );
  const inConsult = deptTokens.find((t) => t.queue_status === 'In Consultation');
  const called = deptTokens.find((t) => t.queue_status === 'Called');
  const serving = inConsult ?? called ?? null;

  let queue_position: number | undefined;
  let patients_ahead: number | undefined;
  let estimated_wait_mins: number | undefined;
  let is_approximate_wait: boolean | undefined;
  let wait_confidence: 'high' | 'moderate' | 'insufficient_history' | undefined;
  let wait_explanation: string | undefined;

  if (token.queue_status === 'Waiting') {
    const idx = waiting.findIndex((t) => t.id === token.id);
    if (idx >= 0) {
      queue_position = idx + 1;
      patients_ahead = idx + (called ? 1 : 0);
      const completedDurations = deptTokens
        .filter((t) => t.queue_status === 'Completed' && t.consultation_started_at && t.completed_at)
        .map(
          (t) =>
            (new Date(t.completed_at!).getTime() - new Date(t.consultation_started_at!).getTime()) /
            60_000,
        );
      const availableDoctors = users.filter(
        (u) =>
          u.role === 'Doctor' &&
          u.department_id === token.department_id &&
          u.is_active &&
          (u.availability_status === 'Available' || u.availability_status === 'In Clinic' || !u.availability_status),
      ).length;
      const elapsed =
        inConsult?.consultation_started_at
          ? Math.max(0, (Date.now() - new Date(inConsult.consultation_started_at).getTime()) / 60_000)
          : 0;
      const estimate = estimateSmartWaitTime({
        patientsAhead: idx + (inConsult ? 1 : 0) + (called ? 1 : 0),
        defaultConsultMins: dept?.avg_consultation_mins ?? 8,
        completedConsultDurationsMins: completedDurations,
        availableDoctors,
        inConsultationElapsedMins: elapsed,
        hasCalledWaiting: Boolean(called),
      });
      estimated_wait_mins = estimate.estimated_wait_mins;
      is_approximate_wait = estimate.is_approximate;
      wait_confidence = estimate.confidence;
      wait_explanation = estimate.explanation;
    }
  } else if (token.queue_status === 'Called') {
    queue_position = 0;
    patients_ahead = 0;
    estimated_wait_mins = 2;
    is_approximate_wait = true;
    wait_confidence = 'moderate';
    wait_explanation = 'Token called — please proceed to the room (~2 min approx.).';
  } else if (token.queue_status === 'In Consultation') {
    queue_position = 0;
    patients_ahead = 0;
    estimated_wait_mins = 0;
    is_approximate_wait = true;
    wait_confidence = 'high';
    wait_explanation = 'Currently in consultation.';
  }

  const waitingCountInDept = waiting.length;
  const totalActiveInDept = deptTokens.filter((t) => ACTIVE_STATUSES.has(t.queue_status)).length;
  const avgConsultMins = dept?.avg_consultation_mins;
  const evaluatedAtIso = new Date().toISOString();

  return {
    id: token.id,
    hospital_id: token.hospital_id,
    department_id: token.department_id,
    department_name: dept?.name ?? 'Unknown Department',
    department_code: dept?.code ?? 'OP',
    floor_room: dept?.floor_room ?? '',
    room_label: doc?.room_label ?? null,
    location_code: dept?.location_code ?? 'REC-01',
    doctor_id: token.doctor_id,
    doctor_name: doc?.name ?? null,
    ...(includeStaffPatientDetails
      ? {
          patient_id: token.patient_id,
          patient_reference: patient?.patient_reference ?? 'PT-0000',
          patient_name: patient?.full_name ?? 'Walk-in Patient',
          patient_age: patient?.age,
          visit_reason: patient?.visit_reason,
          priority_note: token.priority_note,
          extended_by_name: token.extended_by_name,
        }
      : includePrivateTrackingMeta
        ? {
            patient_reference: patient?.patient_reference ?? 'PT-0000',
          }
        : {}),
    token_number: token.token_number,
    queue_status: token.queue_status,
    priority: token.priority,
    priority_category: resolvePriorityCategory(token),
    status_reason: includeStaffPatientDetails || includePrivateTrackingMeta ? (token.status_reason ?? null) : null,
    issued_at: token.issued_at,
    called_at: token.called_at,
    grace_expires_at: token.grace_expires_at,
    extension_minutes: token.extension_minutes,
    extension_reason: includeStaffPatientDetails || includePrivateTrackingMeta ? token.extension_reason : null,
    consultation_started_at: token.consultation_started_at,
    completed_at: token.completed_at,
    queue_position,
    patients_ahead,
    estimated_wait_mins,
    is_approximate_wait,
    wait_confidence,
    wait_explanation,
    currently_serving: serving?.token_number ?? null,
    total_active_in_dept: totalActiveInDept,
    waiting_count_in_dept: waitingCountInDept,
    avg_consultation_mins: avgConsultMins,
    queue_updated_at: evaluatedAtIso,
    ...(includeStaffPatientDetails
      ? (() => {
          const tMsgs = queueMessages
            .filter((m) => m.token_id === token.id)
            .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
          const latest = tMsgs[tMsgs.length - 1] ?? null;
          return {
            initial_message: token.initial_message ?? null,
            message_count: tMsgs.length,
            unread_for_doctor_count: tMsgs.filter(
              (m) => m.sender_role === 'Patient' && !m.read_by_doctor,
            ).length,
            latest_message_sender_role: latest?.sender_role ?? null,
            latest_message_preview: latest ? latest.body.slice(0, 140) : null,
            latest_message_at: latest?.created_at ?? null,
          };
        })()
      : includePrivateTrackingMeta
        ? (() => {
            const tMsgs = queueMessages
              .filter((m) => m.token_id === token.id)
              .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
            const latest = tMsgs[tMsgs.length - 1] ?? null;
            return {
              initial_message: token.initial_message ?? null,
              message_count: tMsgs.length,
              unread_for_patient_count: tMsgs.filter(
                (m) => m.sender_role !== 'Patient' && !m.read_by_patient,
              ).length,
              latest_message_sender_role: latest?.sender_role ?? null,
              latest_message_preview: latest ? latest.body.slice(0, 140) : null,
              latest_message_at: latest?.created_at ?? null,
            };
          })()
        : {}),
    is_demo_data: token.is_demo,
    is_demo: token.is_demo,
    registration_source: token.registration_source,
  };
}

function formatMessage(msg: (typeof queueMessages)[number]) {
  return {
    ...msg,
    delivery_status: 'saved_in_app' as const,
  };
}

/**
 * Enforces strict doctor-assignment authorization on ticket conversations:
 * - Admin & Receptionist may access hospital tickets.
 * - Doctors may access unassigned tickets in their own department, or tickets explicitly
 *   assigned to them. Another doctor's explicitly assigned ticket returns false (403).
 */
function canDoctorAccessToken(user: StoredUser, token: StoredToken): boolean {
  if (user.role === 'Admin' || user.role === 'Receptionist') return true;
  if (user.role !== 'Doctor') return false;
  if (user.department_id !== token.department_id) return false;
  if (token.doctor_id && token.doctor_id !== user.id) return false;
  return true;
}

/**
 * Enforces strict patient ownership using server-side authenticated user ID only.
 */
function isPatientOwnerOfToken(user: StoredUser, token: StoredToken): boolean {
  if (user.role !== 'Patient') return false;
  if (token.patient_user_id && token.patient_user_id === user.id) return true;
  const patient = patients.find((p) => p.id === token.patient_id);
  return Boolean(patient?.user_id && patient.user_id === user.id);
}

async function issueUserSessionCookie(req: Request, res: Response, user: StoredUser): Promise<boolean> {
  const sessionToken = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;
  if (getDatabaseStatus().mode === 'postgres') {
    const saved = await pgCreateSession(sessionToken, user.id, expiresAt);
    if (!saved.ok) return false;
  }
  sessions.set(sessionToken, {
    token: sessionToken,
    user_id: user.id,
    created_at: new Date().toISOString(),
    expires_at: expiresAt,
  });
  setSessionCookie(req, res, sessionToken, SESSION_TTL_MS);
  return true;
}

async function appendTokenMessage(params: {
  token: StoredToken;
  senderId?: string | null;
  clientMessageId?: string | null;
  senderRole: 'Patient' | 'Doctor' | 'Receptionist' | 'Admin' | 'System';
  senderName: string;
  body: string;
  simulated?: boolean;
}): Promise<{
  ok: true;
  message: (typeof queueMessages)[number];
  deduplicated: boolean;
} | { ok: false; error: string }> {
  const clientMsgId = params.clientMessageId?.trim() || null;
  if (clientMsgId) {
    const existing = queueMessages.find(
      (m) => m.token_id === params.token.id && m.client_message_id === clientMsgId,
    );
    if (existing) {
      return { ok: true, message: existing, deduplicated: true };
    }
  }

  const isPg = getDatabaseStatus().mode === 'postgres';
  const msg: (typeof queueMessages)[number] = {
    id: nextEntityId('msg', isPg),
    token_id: params.token.id,
    sender_id: params.senderId ?? null,
    client_message_id: clientMsgId,
    sender_role: params.senderRole,
    sender_name: params.senderName,
    body: params.body,
    simulated: params.simulated ?? !isPg,
    read_by_doctor: params.senderRole !== 'Patient',
    read_by_patient: params.senderRole === 'Patient',
    read_at: null,
    created_at: new Date().toISOString(),
  };

  if (isPg) {
    const saved = await pgPersistQueueMessage({
      id: msg.id,
      tokenId: msg.token_id,
      senderId: msg.sender_id,
      clientMessageId: msg.client_message_id,
      senderRole: msg.sender_role,
      senderName: msg.sender_name,
      body: msg.body,
      simulated: msg.simulated,
      readByDoctor: msg.read_by_doctor,
      readByPatient: msg.read_by_patient,
      createdAt: msg.created_at,
    });
    if (!saved.ok) {
      return { ok: false, error: saved.error || 'Failed to save message to database.' };
    }
    if (saved.data?.deduplicated && clientMsgId) {
      const match = queueMessages.find(
        (m) => m.token_id === params.token.id && m.client_message_id === clientMsgId,
      );
      if (match) return { ok: true, message: match, deduplicated: true };
    }
    if (saved.data?.id) msg.id = saved.data.id;
  }

  queueMessages.push(msg);
  return { ok: true, message: msg, deduplicated: false };
}

function notifyDoctorsForTokenMessage(token: StoredToken, title: string, body: string): void {
  const recipients = token.doctor_id
    ? users.filter((u) => u.id === token.doctor_id && u.is_active)
    : users.filter((u) => u.role === 'Doctor' && u.department_id === token.department_id && u.is_active);
  for (const doc of recipients) {
    void createAndDispatchNotification({
      recipientRole: 'Doctor',
      recipientId: doc.id,
      departmentId: token.department_id,
      tokenId: token.id,
      tokenNumber: token.token_number,
      title,
      body,
      kind: 'message',
      url: '/',
    });
  }
}

function findTokenByTrackingCredential(raw: string): StoredToken | null {
  if (!isValidTrackingCredentialFormat(raw)) return null;
  const candidateHash = hashTrackingCredential(raw);
  for (const t of tokens) {
    if (safeEqualHex(t.tracking_token_hash, candidateHash)) {
      return t;
    }
  }
  return null;
}

function computeAvgWaitMins(list: StoredToken[]): number {
  const waited = list.filter((t) => t.called_at);
  if (waited.length === 0) return 0;
  const totalMins = waited.reduce((acc, t) => {
    const diff = (new Date(t.called_at!).getTime() - new Date(t.issued_at).getTime()) / 60_000;
    return acc + Math.max(0, diff);
  }, 0);
  return Math.round(totalMins / waited.length);
}

function computeAvgConsultMins(list: StoredToken[]): number {
  const done = list.filter((t) => t.consultation_started_at && t.completed_at);
  if (done.length === 0) return 0;
  const totalMins = done.reduce((acc, t) => {
    const diff = (new Date(t.completed_at!).getTime() - new Date(t.consultation_started_at!).getTime()) / 60_000;
    return acc + Math.max(1, diff);
  }, 0);
  return Math.round(totalMins / done.length);
}

function issueTokenInternal(params: {
  dept: StoredDepartment;
  patientId: string;
  patientUserId?: string | null;
  initialMessage?: string | null;
  doctorId: string | null;
  priority: 'Standard' | 'Emergency';
  priorityCategory?: PriorityCategory;
  priorityNote?: string;
  source: 'Self-Service' | 'Reception';
  actorLabel: string;
  isDemo?: boolean;
}): { token: StoredToken; trackingTokenRaw: string } {
  params.dept.last_token_seq += 1;
  const tokenNumber = `${params.dept.code}-${String(params.dept.last_token_seq).padStart(3, '0')}`;
  const cred = generateTrackingCredential();
  const nowIso = new Date().toISOString();
  const resolvedCategory: PriorityCategory =
    params.priority === 'Emergency'
      ? 'Emergency'
      : (params.priorityCategory ?? 'Standard');

  const newToken: StoredToken = {
    id: nextEntityId('tok', getDatabaseStatus().mode === 'postgres'),
    hospital_id: HOSPITAL.id,
    department_id: params.dept.id,
    doctor_id: params.doctorId,
    patient_id: params.patientId,
    patient_user_id: params.patientUserId ?? null,
    initial_message: params.initialMessage?.trim() || null,
    token_number: tokenNumber,
    tracking_token_hash: cred.hash,
    queue_status: 'Waiting',
    priority: params.priority,
    priority_category: resolvedCategory,
    priority_note: params.priorityNote,
    issued_at: nowIso,
    called_at: null,
    grace_expires_at: null,
    extension_minutes: 0,
    extension_reason: null,
    extended_by_name: null,
    consultation_started_at: null,
    completed_at: null,
    registration_source: params.source,
    is_demo: Boolean(params.isDemo),
  };
  tokens.push(newToken);
  const histNote =
    params.priority === 'Emergency'
      ? params.priorityNote
        ? `Emergency priority assigned: ${params.priorityNote}`
        : 'Emergency priority assigned'
      : 'Token issued';
  statusHistory.push({
    id: nextId('hist'),
    token_id: newToken.id,
    previous_status: null,
    new_status: 'Waiting',
    changed_by_name: params.actorLabel,
    note: histNote,
    changed_at: nowIso,
  });
  if (getDatabaseStatus().mode === 'postgres' && isUuid(newToken.id)) {
    void pgPersistQueueEvent({
      tokenId: newToken.id,
      previousStatus: null,
      newStatus: 'Waiting',
      changedByLabel: params.actorLabel,
      note: histNote,
    });
  }

  return { token: newToken, trackingTokenRaw: cred.raw };
}

function isRuntimeDemoMode(): boolean {
  return (
    process.env.NODE_ENV !== 'production' &&
    DEMO_MODE_ENABLED &&
    getDatabaseStatus().mode !== 'postgres'
  );
}

/**
 * Controls demo-patient simulation (automatic arrivals + manual "+ Add More Patient Queue").
 * Unlike `isRuntimeDemoMode()`, this may remain active when connected to Supabase PostgreSQL
 * for hackathon demos so generated fake patients persist in the database.
 */
function isDemoSimulationEnabled(): boolean {
  if (process.env.ENABLE_DEMO_SIMULATION === 'false') return false;
  if (process.env.ENABLE_DEMO_SIMULATION === 'true') return true;
  if (process.env.NODE_ENV === 'production') {
    return process.env.ALLOW_DEMO_IN_PROD === 'true';
  }
  return DEMO_MODE_ENABLED;
}

let demoArrivalCounter = 0;
const recentDemoBatches = new Map<string, { ts: number; data: Record<string, unknown> }>();
const DEMO_BATCH_DEDUPE_MS = 30_000;

function cleanupExpiredDemoBatches(nowMs: number) {
  for (const [key, entry] of recentDemoBatches.entries()) {
    if (nowMs - entry.ts > DEMO_BATCH_DEDUPE_MS) {
      recentDemoBatches.delete(key);
    }
  }
}

function getNextDemoPatientReference(): string {
  let num = patients.filter((p) => p.is_demo).length + 1;
  const existingRefs = new Set(patients.map((p) => p.patient_reference));
  while (existingRefs.has(`DEMO-PT-${String(num).padStart(4, '0')}`)) {
    num += 1;
  }
  return `DEMO-PT-${String(num).padStart(4, '0')}`;
}

async function createDemoQueuePatient(options?: {
  targetDepartmentId?: string | null;
  preferredDoctorId?: string | null;
  actorLabel?: string;
}): Promise<{ ok: true; token: StoredToken; patientName: string; departmentName: string } | { ok: false; reason: string }> {
  const activeDemoCount = tokens.filter(
    (t) => t.is_demo && (t.queue_status === 'Waiting' || t.queue_status === 'Called' || t.queue_status === 'In Consultation'),
  ).length;
  const maxTotal = Math.max(5, queueSettings.demo_max_total_tokens || 45);
  if (activeDemoCount >= maxTotal) {
    return { ok: false, reason: `Maximum active demo queue size (${maxTotal}) reached.` };
  }

  const maxWaiting = Math.max(1, queueSettings.demo_max_waiting_per_dept || 5);
  demoArrivalCounter += 1;
  const draft = buildDemoPatientDraft(departments, tokens, patients, demoArrivalCounter, {
    maxWaitingPerDept: maxWaiting,
    targetDepartmentId: options?.targetDepartmentId ?? null,
    includeInitialMessage: true,
  });
  if (!draft) {
    return {
      ok: false,
      reason: options?.targetDepartmentId
        ? `Selected department is already at the waiting cap (${maxWaiting}).`
        : `All active departments are at the waiting cap (${maxWaiting}).`,
    };
  }

  const deptDoctors = users.filter(
    (u) => u.role === 'Doctor' && u.is_active && u.department_id === draft.department.id,
  );
  const preferredDoc = options?.preferredDoctorId
    ? deptDoctors.find((d) => d.id === options.preferredDoctorId)
    : null;
  const assignedDoc =
    preferredDoc ??
    (deptDoctors.length > 0 ? deptDoctors[demoArrivalCounter % deptDoctors.length] : null);

  const isPg = getDatabaseStatus().mode === 'postgres';
  const demoPatient = {
    id: nextEntityId('pat-demo', isPg),
    patient_reference: getNextDemoPatientReference(),
    full_name: draft.full_name,
    age: draft.age,
    phone: draft.phone,
    visit_reason: draft.visit_reason,
    created_at: new Date().toISOString(),
    is_demo: true,
  };

  if (isPg) {
    const savedPat = await pgPersistPatient(demoPatient);
    if (!savedPat) {
      return { ok: false, reason: 'Could not save demo patient to Supabase PostgreSQL.' };
    }
  } else {
    void pgPersistPatient(demoPatient);
  }
  patients.unshift(demoPatient);

  const { token } = issueTokenInternal({
    dept: draft.department,
    patientId: demoPatient.id,
    initialMessage: draft.initial_message || null,
    doctorId: assignedDoc?.id ?? null,
    priority: 'Standard',
    priorityCategory: draft.priority_category === 'Standard' ? 'Standard' : draft.priority_category,
    source: 'Self-Service',
    actorLabel: options?.actorLabel ?? 'Demo Arrival Simulator',
    isDemo: true,
  });

  if (isPg) {
    const savedTok = await pgPersistQueueTokenInsert({
      ...token,
      priority_weight: priorityRules.weights[resolvePriorityCategory(token)],
    });
    if (!savedTok) {
      const idx = tokens.findIndex((t) => t.id === token.id);
      if (idx >= 0) tokens.splice(idx, 1);
      const pIdx = patients.findIndex((p) => p.id === demoPatient.id);
      if (pIdx >= 0) patients.splice(pIdx, 1);
      return { ok: false, reason: 'Could not save demo token to Supabase PostgreSQL.' };
    }
  } else {
    void pgPersistQueueTokenInsert({
      ...token,
      priority_weight: priorityRules.weights[resolvePriorityCategory(token)],
    });
  }

  if (draft.initial_message) {
    await appendTokenMessage({
      token,
      senderId: null,
      clientMessageId: `demo-init-${token.id}`,
      senderRole: 'Patient',
      senderName: `${demoPatient.full_name} [DEMO] (${token.token_number})`,
      body: draft.initial_message,
      simulated: true,
    });
  }

  // Only prune in-memory closed demo records when NOT backed by persistent Postgres/Supabase
  if (!isPg) {
    pruneExcessClosedDemoRecords(tokens, patients, maxTotal);
  }

  broadcastQueueEvent({
    type: 'token:created',
    department_id: draft.department.id,
    token_number: token.token_number,
    queue_status: token.queue_status,
    entity_id: token.id,
    reason: 'demo_arrival',
    is_demo: true,
  });

  return {
    ok: true,
    token,
    patientName: demoPatient.full_name,
    departmentName: draft.department.name,
  };
}

const recentPublicSubmissions = new Map<string, number>();
const PUBLIC_DEDUPE_WINDOW_MS = 15_000;

function makePublicDedupeKey(fullName: string, phone: string, deptId: string): string {
  const normName = fullName.trim().toLowerCase().replace(/\s+/g, ' ');
  const normPhone = phone.replace(/\D/g, '').slice(-10) || phone.trim().toLowerCase();
  return `${normName}|${normPhone}|${deptId}`;
}

function cleanupExpiredDedupeKeys(nowMs: number) {
  for (const [k, ts] of recentPublicSubmissions.entries()) {
    if (nowMs - ts > PUBLIC_DEDUPE_WINDOW_MS) {
      recentPublicSubmissions.delete(k);
    }
  }
}

// =====================================================================
// HEALTH, REAL-TIME SSE & SETTINGS
// =====================================================================
app.get('/api/v1/health', (_req, res) => {
  const storage = getDatabaseStatus();
  const envReport = validateEnvironment();
  const pushStatus = getPublicPushStatus();
  const unhealthy = storage.mode === 'unavailable';
  res.status(unhealthy ? 503 : 200).json({
    success: !unhealthy,
    data: {
      status: unhealthy ? 'unavailable' : 'ok',
      demo_mode: isRuntimeDemoMode(),
      uptime_seconds: Math.round(process.uptime()),
      storage,
      environment: {
        node_env: envReport.node_env,
        valid: envReport.valid,
        warning_count: envReport.warnings.length,
        configured: envReport.configured,
      },
      push: {
        configured: pushStatus.configured,
        active_subscriptions: pushStatus.active_subscriptions,
      },
      reminders_count: appointmentReminders.length,
      realtime_clients: getRealtimeClientCount(),
      hospital: {
        ...HOSPITAL,
        name: queueSettings.hospital_name,
        address: queueSettings.hospital_address,
        contact: queueSettings.hospital_contact,
      },
    },
  });
});

// Non-PII Server-Sent Events stream for real-time queue dashboards & display screens
app.get('/api/v1/events/queue', (req, res) => {
  const deptId = req.query.department_id ? String(req.query.department_id).trim() : null;
  registerQueueSseClient(req, res, deptId || null);
});

function getLiveQueueSettings() {
  const demoActive = isDemoSimulationEnabled();
  return {
    ...queueSettings,
    demo_mode: demoActive,
    auto_demo_arrivals_enabled: demoActive ? queueSettings.auto_demo_arrivals_enabled : false,
  };
}

app.get('/api/v1/settings/queue', (_req, res) => {
  res.json({ success: true, data: getLiveQueueSettings() });
});

const patchSettingsSchema = z.object({
  grace_period_seconds: z.coerce.number().int().min(10).max(1800).optional(),
  default_extension_minutes: z.coerce.number().int().min(1).max(30).optional(),
  auto_no_show_enabled: z.boolean().optional(),
  auto_advance_enabled: z.boolean().optional(),
  auto_demo_arrivals_enabled: z.boolean().optional(),
  demo_arrival_interval_seconds: z.coerce.number().int().min(15).max(300).optional(),
  demo_max_waiting_per_dept: z.coerce.number().int().min(1).max(30).optional(),
  demo_max_total_tokens: z.coerce.number().int().min(5).max(200).optional(),
  demo_batch_size: z.coerce.number().int().min(1).max(10).optional(),
  hospital_name: z.string().trim().min(2).max(120).optional(),
  hospital_address: z.string().trim().min(4).max(200).optional(),
  hospital_contact: z.string().trim().min(4).max(60).optional(),
  token_prefix_mode: z.enum(['Department Code', 'Sequential']).optional(),
  allow_walk_in_self_service: z.boolean().optional(),
});

function persistCurrentQueueSettings() {
  return pgPersistQueueSettings(HOSPITAL.id, {
    grace_period_seconds: queueSettings.grace_period_seconds,
    default_extension_minutes: queueSettings.default_extension_minutes,
    auto_no_show_enabled: queueSettings.auto_no_show_enabled,
    auto_advance_enabled: queueSettings.auto_advance_enabled,
    auto_demo_arrivals_enabled: queueSettings.auto_demo_arrivals_enabled,
    demo_arrival_interval_seconds: queueSettings.demo_arrival_interval_seconds,
    demo_max_waiting_per_dept: queueSettings.demo_max_waiting_per_dept,
    demo_max_total_tokens: queueSettings.demo_max_total_tokens,
    demo_batch_size: queueSettings.demo_batch_size,
    hospital_name: queueSettings.hospital_name,
    hospital_address: queueSettings.hospital_address,
    hospital_contact: queueSettings.hospital_contact,
    token_prefix_mode: queueSettings.token_prefix_mode,
    allow_walk_in_self_service: queueSettings.allow_walk_in_self_service,
  });
}

function handleUpdateSettings(req: AuthedRequest, res: Response) {
  const parsed = patchSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'Invalid system configuration values.');
  }
  const d = parsed.data;
  if (d.grace_period_seconds !== undefined) queueSettings.grace_period_seconds = d.grace_period_seconds;
  if (d.default_extension_minutes !== undefined) queueSettings.default_extension_minutes = d.default_extension_minutes;
  if (d.auto_no_show_enabled !== undefined) queueSettings.auto_no_show_enabled = d.auto_no_show_enabled;
  if (d.auto_advance_enabled !== undefined) queueSettings.auto_advance_enabled = d.auto_advance_enabled;
  if (d.auto_demo_arrivals_enabled !== undefined) {
    queueSettings.auto_demo_arrivals_enabled = isDemoSimulationEnabled() ? d.auto_demo_arrivals_enabled : false;
  }
  if (d.demo_arrival_interval_seconds !== undefined) {
    queueSettings.demo_arrival_interval_seconds = d.demo_arrival_interval_seconds;
  }
  if (d.demo_max_waiting_per_dept !== undefined) {
    queueSettings.demo_max_waiting_per_dept = d.demo_max_waiting_per_dept;
  }
  if (d.demo_max_total_tokens !== undefined) {
    queueSettings.demo_max_total_tokens = d.demo_max_total_tokens;
  }
  if (d.demo_batch_size !== undefined) {
    queueSettings.demo_batch_size = d.demo_batch_size;
  }
  if (d.hospital_name !== undefined) {
    queueSettings.hospital_name = d.hospital_name;
    HOSPITAL.name = d.hospital_name;
  }
  if (d.hospital_address !== undefined) {
    queueSettings.hospital_address = d.hospital_address;
    HOSPITAL.address = d.hospital_address;
  }
  if (d.hospital_contact !== undefined) {
    queueSettings.hospital_contact = d.hospital_contact;
    HOSPITAL.contact = d.hospital_contact;
  }
  if (d.token_prefix_mode !== undefined) queueSettings.token_prefix_mode = d.token_prefix_mode;
  if (d.allow_walk_in_self_service !== undefined) {
    queueSettings.allow_walk_in_self_service = d.allow_walk_in_self_service;
  }
  void persistCurrentQueueSettings();
  recordAudit(
    req.user!,
    `Updated hospital settings (grace: ${queueSettings.grace_period_seconds}s, auto no-show: ${queueSettings.auto_no_show_enabled ? 'on' : 'off'}, self-service: ${queueSettings.allow_walk_in_self_service ? 'on' : 'off'}, demo arrivals: ${queueSettings.auto_demo_arrivals_enabled ? 'on' : 'off'})`,
    'Settings',
    'queue-settings',
  );
  broadcastQueueEvent({ type: 'settings:updated' });
  res.json({ success: true, data: getLiveQueueSettings() });
}

app.patch('/api/v1/settings/queue', requireRoles('Admin'), handleUpdateSettings);
app.get('/api/v1/admin/settings', requireRoles('Admin'), (_req, res) => {
  res.json({ success: true, data: getLiveQueueSettings() });
});
app.patch('/api/v1/admin/settings', requireRoles('Admin'), handleUpdateSettings);

// DEMO SIMULATION: allow Doctor/Admin to pause, resume, or tune automatic demo arrivals
const toggleDemoArrivalsSchema = z.object({
  enabled: z.boolean().optional(),
  demo_arrival_interval_seconds: z.coerce.number().int().min(15).max(300).optional(),
  demo_max_waiting_per_dept: z.coerce.number().int().min(1).max(30).optional(),
  demo_max_total_tokens: z.coerce.number().int().min(5).max(200).optional(),
  demo_batch_size: z.coerce.number().int().min(1).max(10).optional(),
});

app.post('/api/v1/demo/arrivals/toggle', requireRoles('Doctor', 'Admin'), async (req: AuthedRequest, res) => {
  if (!isDemoSimulationEnabled()) {
    return apiError(res, 403, 'DEMO_MODE_DISABLED', 'Demo patient simulation is disabled in this environment.');
  }
  const parsed = toggleDemoArrivalsSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'Invalid demo simulation settings.');
  }
  const next = parsed.data.enabled !== undefined ? parsed.data.enabled : queueSettings.auto_demo_arrivals_enabled;
  queueSettings.auto_demo_arrivals_enabled = next;
  if (parsed.data.demo_arrival_interval_seconds !== undefined) {
    queueSettings.demo_arrival_interval_seconds = parsed.data.demo_arrival_interval_seconds;
  }
  if (parsed.data.demo_max_waiting_per_dept !== undefined) {
    queueSettings.demo_max_waiting_per_dept = parsed.data.demo_max_waiting_per_dept;
  }
  if (parsed.data.demo_max_total_tokens !== undefined) {
    queueSettings.demo_max_total_tokens = parsed.data.demo_max_total_tokens;
  }
  if (parsed.data.demo_batch_size !== undefined) {
    queueSettings.demo_batch_size = parsed.data.demo_batch_size;
  }
  if (getDatabaseStatus().mode === 'postgres') {
    await persistCurrentQueueSettings();
  } else {
    void persistCurrentQueueSettings();
  }
  recordAudit(
    req.user!,
    `${next ? 'Enabled' : 'Paused'} demo patient arrivals (interval: ${queueSettings.demo_arrival_interval_seconds}s, max/dept: ${queueSettings.demo_max_waiting_per_dept}, batch: ${queueSettings.demo_batch_size})`,
    'Settings',
    'demo-arrivals',
  );
  broadcastQueueEvent({ type: 'settings:updated', reason: next ? 'demo_arrivals_resumed' : 'demo_arrivals_paused' });
  return res.json({
    success: true,
    data: {
      demo_mode: true,
      auto_demo_arrivals_enabled: queueSettings.auto_demo_arrivals_enabled,
      demo_arrival_interval_seconds: queueSettings.demo_arrival_interval_seconds,
      demo_max_waiting_per_dept: queueSettings.demo_max_waiting_per_dept,
      demo_max_total_tokens: queueSettings.demo_max_total_tokens,
      demo_batch_size: queueSettings.demo_batch_size,
    },
  });
});

// DEMO SIMULATION: "+ Add More Patient Queue" button (idempotent, persisted in Supabase/PG when connected)
const addDemoBatchSchema = z.object({
  count: z.coerce.number().int().min(1).max(10).optional(),
  department_id: z.string().trim().min(1).max(80).optional().nullable(),
  idempotency_key: z.string().trim().min(6).max(100).optional(),
});

app.post('/api/v1/demo/arrivals/add-batch', requireRoles('Doctor', 'Admin', 'Receptionist'), async (req: AuthedRequest, res) => {
  if (!isDemoSimulationEnabled()) {
    return apiError(res, 403, 'DEMO_MODE_DISABLED', 'Demo patient simulation is disabled in this environment.');
  }
  const parsed = addDemoBatchSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'Invalid batch request (count must be 1 to 10).');
  }

  const nowMs = Date.now();
  cleanupExpiredDemoBatches(nowMs);
  const idempotencyKey = parsed.data.idempotency_key
    ? `${req.user!.id}:${parsed.data.idempotency_key}`
    : null;
  if (idempotencyKey) {
    const cached = recentDemoBatches.get(idempotencyKey);
    if (cached) {
      return res.status(200).json({
        success: true,
        data: { ...cached.data, deduplicated: true },
      });
    }
  }

  const requestedCount = parsed.data.count ?? queueSettings.demo_batch_size ?? 3;
  const scopedDeptId =
    req.user!.role === 'Doctor'
      ? req.user!.department_id
      : parsed.data.department_id || null;

  const outcome = await queueMutex.run(async () => {
    applyGraceSweepSync();
    const created: ReturnType<typeof formatToken>[] = [];
    let stopReason: string | null = null;
    for (let i = 0; i < requestedCount; i += 1) {
      const result = await createDemoQueuePatient({
        targetDepartmentId: scopedDeptId,
        preferredDoctorId: req.user!.role === 'Doctor' ? req.user!.id : null,
        actorLabel: `${req.user!.name} (Demo Queue Batch)`,
      });
      if (!result.ok) {
        stopReason = result.reason;
        break;
      }
      created.push(formatToken(result.token, true));
    }
    if (created.length > 0) {
      recordAudit(
        req.user!,
        `Added ${created.length} demo patient(s) to queue (${created.map((t) => t.token_number).join(', ')})`,
        'QueueToken',
        created[0].id,
      );
    }
    return { created, stopReason };
  });

  if (outcome.created.length === 0) {
    return apiError(
      res,
      409,
      'QUEUE_AT_CAPACITY',
      outcome.stopReason || 'Unable to add demo patients right now because the queue is at its configured limit.',
    );
  }

  const payload = {
    added_count: outcome.created.length,
    requested_count: requestedCount,
    tokens: outcome.created,
    partial_reason: outcome.stopReason,
    deduplicated: false,
  };
  if (idempotencyKey) {
    recentDemoBatches.set(idempotencyKey, { ts: nowMs, data: payload });
  }
  return res.status(201).json({ success: true, data: payload });
});

// =====================================================================
// AUTHENTICATION (/api/v1/auth) — HttpOnly Cookies + Rate Limiting
// =====================================================================
const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(128),
});

app.post('/api/v1/auth/login', async (req, res) => {
  const ip = getClientIp(req);
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'Please enter a valid email and password.');
  }
  const email = parsed.data.email.toLowerCase();
  const limit = loginLimiter.check(`${ip}:${email}`);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSec));
    return apiError(
      res,
      429,
      'RATE_LIMITED',
      `Too many sign-in attempts. Please wait ${limit.retryAfterSec} seconds before trying again.`,
    );
  }

  const user = users.find((u) => u.email === email);
  if (
    !user ||
    !user.is_active ||
    !isDemoStaffAccountAllowed(Boolean(user.is_demo), process.env.NODE_ENV, getDatabaseStatus().mode) ||
    !verifyPassword(parsed.data.password, user.password_salt, user.password_hash)
  ) {
    return apiError(res, 401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  const sessionToken = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;
  if (getDatabaseStatus().mode === 'postgres') {
    const saved = await pgCreateSession(sessionToken, user.id, expiresAt);
    if (!saved.ok) {
      return apiError(res, 503, 'SESSION_STORE_ERROR', 'Unable to persist staff session. Please try again.');
    }
  }
  sessions.set(sessionToken, {
    token: sessionToken,
    user_id: user.id,
    created_at: new Date().toISOString(),
    expires_at: expiresAt,
  });

  setSessionCookie(req, res, sessionToken, SESSION_TTL_MS);
  recordAudit(user, 'Signed in to staff portal', 'Auth', user.id);

  // Also return token in response only for non-browser Bearer clients if needed;
  // frontend client stores session ONLY in the HttpOnly cookie (never localStorage).
  return res.json({
    success: true,
    data: {
      user: sanitizeUser(user),
      session_mode: 'cookie',
    },
  });
});

app.post('/api/v1/auth/logout', (req: AuthedRequest, res) => {
  if (req.sessionToken) {
    sessions.delete(req.sessionToken);
    if (getDatabaseStatus().mode === 'postgres') {
      void pgDeleteSession(req.sessionToken);
    }
  }
  clearSessionCookie(req, res);
  res.json({ success: true, data: { logged_out: true } });
});

app.get('/api/v1/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ success: true, data: sanitizeUser(req.user!) });
});

// Demo-only endpoint so preview reviewers can test labelled sandbox roles.
// Disabled automatically when NODE_ENV=production or PostgreSQL is connected.
app.get('/api/v1/public/demo-accounts', (_req, res) => {
  if (!DEMO_MODE_ENABLED || getDatabaseStatus().mode === 'postgres' || process.env.NODE_ENV === 'production') {
    return apiError(res, 404, 'NOT_FOUND', 'Demo accounts are disabled in this environment.');
  }
  res.json({
    success: true,
    data: {
      demo_mode: true,
      password: DEMO_STAFF_PASSWORD,
      accounts: [
        { label: 'Hospital Admin (Demo)', email: 'admin@hospital.demo', role: 'Admin', summary: 'Full access · Analytics · Staff · Settings · Appointments' },
        { label: 'Doctor — General Medicine', email: 'dr.mehta@hospital.demo', role: 'Doctor', summary: 'Assigned to General Medicine (Token A-015 active)' },
        { label: 'Doctor — Orthopaedics', email: 'dr.kulkarni@hospital.demo', role: 'Doctor', summary: 'Assigned to Orthopaedics (Token B-008)' },
        { label: 'Reception Desk', email: 'reception@hospital.demo', role: 'Receptionist', summary: 'Walk-in registration, appointments & slip handoff' },
        { label: 'Queue Manager (Demo)', email: 'queue.manager@hospital.demo', role: 'Receptionist', summary: 'Queue monitoring & check-in operations' },
        { label: 'Emergency Triage Staff', email: 'triage@hospital.demo', role: 'Receptionist', summary: 'Front-desk emergency coordination & check-in' },
      ],
    },
  });
});

// Demo-only endpoint returning sample opaque tracking links for preview testing
app.get('/api/v1/public/demo-slips', (_req, res) => {
  if (!isRuntimeDemoMode() || process.env.NODE_ENV === 'production') {
    return apiError(res, 404, 'NOT_FOUND', 'Demo slips are disabled in this environment.');
  }
  const slips = Array.from(demoTrackingSlips.entries()).map(([tokenNumber, trackingToken]) => ({
    token_number: tokenNumber,
    tracking_token: trackingToken,
  }));
  res.json({ success: true, data: slips });
});

// Demo-only endpoint listing synthetic patient portal accounts (no phone/address/tracking secrets)
app.get('/api/v1/public/demo-patients', (_req, res) => {
  if (!DEMO_MODE_ENABLED || getDatabaseStatus().mode === 'postgres' || process.env.NODE_ENV === 'production') {
    return apiError(res, 404, 'NOT_FOUND', 'Demo patient accounts are disabled in this environment.');
  }
  const demoPatients = [
    { id: 'usr-pat-06', name: 'Sunita Joshi', email: 'patient.sunita@hospital.demo', defaultToken: 'A-015' },
    { id: 'usr-pat-07', name: 'Deepak Das', email: 'patient.deepak@hospital.demo', defaultToken: 'A-016' },
    { id: 'usr-pat-12', name: 'Arvind Chawla', email: 'patient.arvind@hospital.demo', defaultToken: 'B-009' },
    { id: 'usr-pat-20', name: 'Kabir Shah', email: 'patient.kabir@hospital.demo', defaultToken: 'PD-006' },
    { id: 'usr-pat-23', name: 'Prakash Sen', email: 'patient.prakash@hospital.demo', defaultToken: 'CD-004' },
  ].map((entry) => {
    const tok = tokens
      .filter((t) => t.token_number === entry.defaultToken)
      .sort((a, b) => new Date(b.issued_at).getTime() - new Date(a.issued_at).getTime())[0];
    const dept = tok ? departments.find((d) => d.id === tok.department_id) : undefined;
    const doc = tok?.doctor_id ? users.find((u) => u.id === tok.doctor_id) : undefined;
    return {
      id: entry.id,
      name: entry.name,
      email: entry.email,
      token_number: tok?.token_number ?? entry.defaultToken,
      queue_status: tok?.queue_status ?? null,
      department_name: dept?.name ?? null,
      doctor_name: doc?.name ?? null,
    };
  });
  res.json({ success: true, data: demoPatients });
});

// =====================================================================
// SUPABASE AUTH PUBLIC CONFIG & JWT EXCHANGE (Separate Gmail Accounts)
// =====================================================================
app.get('/api/v1/auth/supabase/config', (_req, res) => {
  res.json({ success: true, data: getSupabaseAuthPublicConfig() });
});

const supabaseExchangeSchema = z.object({
  access_token: z.string().trim().min(20).max(4096),
});

app.post('/api/v1/auth/supabase/exchange', async (req, res) => {
  const ip = getClientIp(req);
  const limit = loginLimiter.check(`supabase:${ip}`);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSec));
    return apiError(res, 429, 'RATE_LIMITED', 'Too many sign-in attempts. Please wait a moment.');
  }
  const parsed = supabaseExchangeSchema.safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'A valid sign-in token is required.');
  }
  const verified = await verifySupabaseAccessToken(parsed.data.access_token);
  if (!verified.ok) {
    const status = verified.code === 'SUPABASE_NOT_CONFIGURED' ? 503 : 401;
    return apiError(res, status, verified.code, verified.error);
  }

  const { id: supaUserId, email, name } = verified.user;
  // Never trust any role or user ID sent by the client body.
  // Existing active Staff profile gets its server-stored role; everyone else is strictly a Patient.
  let user = users.find((u) => u.email.toLowerCase() === email && u.is_active);
  if (!user) {
    const nowIso = new Date().toISOString();
    const isPg = getDatabaseStatus().mode === 'postgres';
    user = {
      id: isPg && isUuid(supaUserId) ? supaUserId : nextEntityId('usr-pat', isPg),
      name,
      email,
      password_salt: '',
      password_hash: '',
      role: 'Patient',
      designation: 'Patient Account',
      department_id: null,
      is_active: true,
      is_demo: false,
      created_at: nowIso,
    };
    users.push(user);
  }

  if (user.role === 'Patient') {
    let patient = patients.find((p) => p.user_id === user!.id);
    if (!patient) {
      const isPg = getDatabaseStatus().mode === 'postgres';
      patient = {
        id: nextEntityId('pat', isPg),
        patient_reference: getNextPatientReference(),
        user_id: user.id,
        email: user.email,
        full_name: user.name,
        age: 30,
        phone: '+0 000 000 0000',
        created_at: new Date().toISOString(),
        is_demo: false,
      };
      patients.unshift(patient);
      if (isPg) await pgPersistPatient(patient);
      else void pgPersistPatient(patient);
    }
  }

  const ok = await issueUserSessionCookie(req, res, user);
  if (!ok) {
    return apiError(res, 503, 'SESSION_STORE_ERROR', 'Unable to persist session. Please try again.');
  }
  recordAudit(user, `Signed in via Supabase Auth (${verified.user.provider})`, 'Auth', user.id);
  return res.json({
    success: true,
    data: {
      user: sanitizeUser(user),
      session_mode: 'cookie',
    },
  });
});

// =====================================================================
// SERVER-SIDE PATIENT ACCOUNTS & PATIENT PORTAL (/api/v1/patient/*)
// =====================================================================
const patientRegisterAccountSchema = z.object({
  full_name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(120),
  password: z.string().min(8).max(128),
  age: z.coerce.number().int().min(0).max(120).optional(),
  phone: z.string().trim().min(7).max(24).optional(),
});

app.post('/api/v1/patient/register', async (req, res) => {
  const ip = getClientIp(req);
  const limit = registerLimiter.check(`patreg:${ip}`);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSec));
    return apiError(res, 429, 'RATE_LIMITED', 'Too many registration attempts. Please wait a moment.');
  }
  const parsed = patientRegisterAccountSchema.safeParse(req.body);
  if (!parsed.success) {
    return apiError(
      res,
      400,
      'VALIDATION_ERROR',
      'Please enter your name, a valid email address, and a password of at least 8 characters.',
    );
  }
  const email = parsed.data.email.toLowerCase();
  if (users.some((u) => u.email.toLowerCase() === email)) {
    return apiError(res, 409, 'EMAIL_EXISTS', 'An account with this email already exists.');
  }
  const { salt, hash } = hashPassword(parsed.data.password);
  const nowIso = new Date().toISOString();
  const isPg = getDatabaseStatus().mode === 'postgres';
  const newUser: StoredUser = {
    id: nextEntityId('usr-pat', isPg),
    name: parsed.data.full_name,
    email,
    password_salt: salt,
    password_hash: hash,
    role: 'Patient',
    designation: 'Patient Account',
    phone: parsed.data.phone ?? null,
    department_id: null,
    is_active: true,
    is_demo: false,
    created_at: nowIso,
  };
  users.push(newUser);

  const newPatient = {
    id: nextEntityId('pat', isPg),
    patient_reference: getNextPatientReference(),
    user_id: newUser.id,
    email,
    full_name: parsed.data.full_name,
    age: parsed.data.age ?? 30,
    phone: parsed.data.phone || '+0 000 000 0000',
    created_at: nowIso,
    is_demo: false,
  };
  patients.unshift(newPatient);
  if (isPg) await pgPersistPatient(newPatient);
  else void pgPersistPatient(newPatient);

  const ok = await issueUserSessionCookie(req, res, newUser);
  if (!ok) {
    return apiError(res, 503, 'SESSION_STORE_ERROR', 'Unable to persist patient session. Please try again.');
  }
  recordAudit(newUser, 'Created patient account', 'Patient', newPatient.id);
  return res.status(201).json({
    success: true,
    data: {
      user: sanitizeUser(newUser),
      patient: newPatient,
      session_mode: 'cookie',
    },
  });
});

app.post('/api/v1/patient/login', async (req, res) => {
  const ip = getClientIp(req);
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'Please enter a valid email and password.');
  }
  const email = parsed.data.email.toLowerCase();
  const limit = loginLimiter.check(`patlogin:${ip}:${email}`);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSec));
    return apiError(res, 429, 'RATE_LIMITED', 'Too many sign-in attempts. Please wait before trying again.');
  }
  const user = users.find((u) => u.email.toLowerCase() === email && u.role === 'Patient');
  if (!user || !user.is_active || !user.password_hash || !verifyPassword(parsed.data.password, user.password_salt, user.password_hash)) {
    return apiError(res, 401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }
  const ok = await issueUserSessionCookie(req, res, user);
  if (!ok) {
    return apiError(res, 503, 'SESSION_STORE_ERROR', 'Unable to persist patient session. Please try again.');
  }
  recordAudit(user, 'Signed in to patient portal', 'Auth', user.id);
  return res.json({
    success: true,
    data: {
      user: sanitizeUser(user),
      session_mode: 'cookie',
    },
  });
});

app.post('/api/v1/patient/demo-login', async (req, res) => {
  if (!isDemoStaffAccountAllowed(true, process.env.NODE_ENV, getDatabaseStatus().mode)) {
    return apiError(res, 404, 'NOT_FOUND', 'Demo patient accounts are disabled in this environment.');
  }
  const reqId = typeof req.body?.patient_user_id === 'string' ? req.body.patient_user_id.trim() : '';
  const reqEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const catalog = [
    { id: 'usr-pat-06', name: 'Sunita Joshi', email: 'patient.sunita@hospital.demo', defaultToken: 'A-015' },
    { id: 'usr-pat-07', name: 'Deepak Das', email: 'patient.deepak@hospital.demo', defaultToken: 'A-016' },
    { id: 'usr-pat-12', name: 'Arvind Chawla', email: 'patient.arvind@hospital.demo', defaultToken: 'B-009' },
    { id: 'usr-pat-20', name: 'Kabir Shah', email: 'patient.kabir@hospital.demo', defaultToken: 'PD-006' },
    { id: 'usr-pat-23', name: 'Prakash Sen', email: 'patient.prakash@hospital.demo', defaultToken: 'CD-004' },
  ];
  const entry = catalog.find((c) => (reqId && c.id === reqId) || (reqEmail && c.email === reqEmail)) ?? catalog[0];

  let user = users.find((u) => u.id === entry.id || u.email.toLowerCase() === entry.email);
  if (!user) {
    user = {
      id: entry.id,
      name: entry.name,
      email: entry.email,
      password_salt: '',
      password_hash: '',
      role: 'Patient',
      designation: 'Demo Patient Account',
      department_id: null,
      is_active: true,
      is_demo: true,
      created_at: new Date().toISOString(),
    };
    users.push(user);
  }
  const linkedTok = tokens.find((t) => t.token_number === entry.defaultToken);
  if (linkedTok) {
    linkedTok.patient_user_id = user.id;
    const pat = patients.find((p) => p.id === linkedTok.patient_id);
    if (pat) {
      pat.user_id = user.id;
      pat.email = user.email;
    }
  } else if (!patients.some((p) => p.user_id === user!.id)) {
    patients.unshift({
      id: nextEntityId('pat', false),
      patient_reference: getNextPatientReference(),
      user_id: user.id,
      email: user.email,
      full_name: user.name,
      age: 34,
      phone: '+91 90000 00000',
      created_at: new Date().toISOString(),
      is_demo: true,
    });
  }

  const ok = await issueUserSessionCookie(req, res, user);
  if (!ok) {
    return apiError(res, 503, 'SESSION_STORE_ERROR', 'Unable to start demo patient session.');
  }
  return res.json({
    success: true,
    data: {
      user: sanitizeUser(user),
      session_mode: 'cookie',
    },
  });
});

app.get('/api/v1/patient/portal', requireRoles('Patient'), (req: AuthedRequest, res) => {
  applyGraceSweepSync();
  const user = req.user!;
  const patient = patients.find((p) => p.user_id === user.id) ?? null;
  const ownTokens = tokens
    .filter((t) => t.patient_user_id === user.id || (patient && t.patient_id === patient.id))
    .sort((a, b) => new Date(b.issued_at).getTime() - new Date(a.issued_at).getTime());
  const ownTokenIds = new Set(ownTokens.map((t) => t.id));
  const ownAppointments = patient
    ? appointments
        .filter((a) => a.patient_id === patient.id)
        .sort((a, b) => new Date(b.scheduled_at).getTime() - new Date(a.scheduled_at).getTime())
        .map(formatAppointment)
    : [];
  const ownNotifications = notifications
    .filter(
      (n) =>
        n.recipient_id === user.id ||
        (patient && n.recipient_id === patient.id) ||
        (n.token_id && ownTokenIds.has(n.token_id) && n.recipient_role === 'Patient'),
    )
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 50);

  const messages_by_token: Record<string, ReturnType<typeof formatMessage>[]> = {};
  for (const t of ownTokens) {
    messages_by_token[t.id] = queueMessages
      .filter((m) => m.token_id === t.id)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
      .map(formatMessage);
  }

  return res.json({
    success: true,
    data: {
      patient: patient ?? {
        id: user.id,
        patient_reference: 'PT-ACCOUNT',
        user_id: user.id,
        email: user.email,
        full_name: user.name,
        age: 0,
        phone: user.phone ?? '',
        created_at: user.created_at,
        is_demo: Boolean(user.is_demo),
      },
      tokens: ownTokens.map((t) => formatToken(t, false, true)),
      appointments: ownAppointments,
      notifications: ownNotifications,
      messages_by_token,
    },
  });
});

app.post('/api/v1/patient/tokens/:id/messages', requireRoles('Patient'), async (req: AuthedRequest, res) => {
  const user = req.user!;
  const limit = messageLimiter.check(`patmsg:${user.id}`);
  if (!limit.allowed) {
    return apiError(res, 429, 'RATE_LIMITED', 'Please wait a moment before sending another message.');
  }
  const key = String(req.params.id ?? '').trim();
  const token = tokens.find((t) => t.id === key || t.token_number.toUpperCase() === key.toUpperCase());
  if (!token) return apiError(res, 404, 'TOKEN_NOT_FOUND', 'Ticket not found.');
  if (!isPatientOwnerOfToken(user, token)) {
    return apiError(res, 403, 'FORBIDDEN', 'You can only send messages on your own tickets.');
  }
  if (!ACTIVE_STATUSES.has(token.queue_status) && token.queue_status !== 'Skipped' && token.queue_status !== 'No Show') {
    return apiError(res, 409, 'TOKEN_CLOSED', 'Messaging is closed for completed or cancelled tickets.');
  }
  const parsed = postMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'Message must be between 1 and 280 characters.');
  }

  const saved = await appendTokenMessage({
    token,
    senderId: user.id,
    clientMessageId: parsed.data.client_message_id ?? null,
    senderRole: 'Patient',
    senderName: `${user.name} (${token.token_number})`,
    body: parsed.data.body,
  });
  if (!saved.ok) {
    return apiError(res, 503, 'DB_ERROR', saved.error);
  }
  if (!saved.deduplicated) {
    notifyDoctorsForTokenMessage(
      token,
      `New message on ${token.token_number}`,
      parsed.data.body.slice(0, 120),
    );
    broadcastQueueEvent({
      type: 'message:sent',
      department_id: token.department_id,
      token_number: token.token_number,
      queue_status: token.queue_status,
      entity_id: token.id,
      reason: 'patient_message',
    });
    broadcastQueueEvent({
      type: 'queue:updated',
      department_id: token.department_id,
      token_number: token.token_number,
      queue_status: token.queue_status,
      entity_id: token.id,
      reason: 'message_sent',
    });
  }
  return res.status(saved.deduplicated ? 200 : 201).json({
    success: true,
    data: formatMessage(saved.message),
  });
});

app.post('/api/v1/patient/tokens/:id/read', requireRoles('Patient'), (req: AuthedRequest, res) => {
  const user = req.user!;
  const key = String(req.params.id ?? '').trim();
  const token = tokens.find((t) => t.id === key || t.token_number.toUpperCase() === key.toUpperCase());
  if (!token) return apiError(res, 404, 'TOKEN_NOT_FOUND', 'Ticket not found.');
  if (!isPatientOwnerOfToken(user, token)) {
    return apiError(res, 403, 'FORBIDDEN', 'You can only update your own tickets.');
  }
  const nowIso = new Date().toISOString();
  let updated = 0;
  for (const m of queueMessages) {
    if (m.token_id === token.id && m.sender_role !== 'Patient' && !m.read_by_patient) {
      m.read_by_patient = true;
      m.read_at = m.read_at ?? nowIso;
      updated += 1;
    }
  }
  void pgMarkMessagesRead(token.id, 'Patient');
  if (updated > 0) {
    broadcastQueueEvent({
      type: 'message:read',
      department_id: token.department_id,
      token_number: token.token_number,
      queue_status: token.queue_status,
      entity_id: token.id,
      reason: 'patient_read',
    });
  }
  return res.json({ success: true, data: { updated } });
});

// =====================================================================
// DEPARTMENTS & DOCTORS (Public read-only, no PII)
// =====================================================================
app.get('/api/v1/departments', (_req, res) => {
  applyGraceSweepSync();
  const list = departments.filter((d) => d.is_active).map(getDeptSummary);
  res.json({ success: true, data: list });
});

app.get('/api/v1/departments/:id', (req, res) => {
  applyGraceSweepSync();
  const dept = departments.find((d) => d.id === req.params.id);
  if (!dept) return apiError(res, 404, 'NOT_FOUND', 'Department not found.');
  res.json({ success: true, data: getDeptSummary(dept) });
});

app.get('/api/v1/doctors', (req, res) => {
  const deptId = req.query.department_id ? String(req.query.department_id) : null;
  const list = users
    .filter((u) => u.role === 'Doctor' && u.is_active && (!deptId || u.department_id === deptId))
    .map((u) => {
      const dept = departments.find((d) => d.id === u.department_id);
      const docTokens = tokens.filter((t) => t.doctor_id === u.id || (t.department_id === u.department_id && !t.doctor_id));
      return {
        id: u.id,
        name: u.name,
        designation: u.designation,
        specialization: u.specialization ?? u.designation,
        schedule_summary: u.schedule_summary ?? 'Mon–Sat · 09:00 AM – 04:00 PM',
        availability_status: u.availability_status,
        department_id: u.department_id ?? '',
        department_name: dept?.name ?? 'General',
        room_label: u.room_label ?? dept?.floor_room ?? '',
        is_active: u.is_active,
        is_demo: u.is_demo,
        waiting_count: docTokens.filter((t) => t.queue_status === 'Waiting').length,
        active_count: docTokens.filter((t) => ACTIVE_STATUSES.has(t.queue_status)).length,
        appointments_count: appointments.filter((a) => a.doctor_id === u.id && a.status !== 'Cancelled').length,
      };
    });
  res.json({ success: true, data: list });
});

// =====================================================================
// PUBLIC PATIENT SELF-REGISTRATION (No Login Required + Opaque Credential)
// =====================================================================
const publicRegisterSchema = z.object({
  full_name: z.string().trim().min(2).max(100),
  age: z.coerce.number().int().min(0).max(120),
  phone: z.string().trim().min(7).max(24),
  visit_reason: z.string().trim().max(200).optional(),
  initial_message: z.string().trim().max(280).optional(),
  department_id: z.string().min(1),
  doctor_id: z.string().nullable().optional(),
});

app.post('/api/v1/public/register-token', async (req: AuthedRequest, res) => {
  const ip = getClientIp(req);
  const limit = registerLimiter.check(ip);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSec));
    return apiError(res, 429, 'RATE_LIMITED', 'Too many registrations from this device. Please wait a moment.');
  }

  const parsed = publicRegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    return apiError(
      res,
      400,
      'VALIDATION_ERROR',
      'Please enter your name, valid age (0–120), contact number, and department.',
    );
  }

  const authedPatientUser = req.user?.role === 'Patient' ? req.user : null;

  const result = await queueMutex.run(async () => {
    applyGraceSweepSync();
    if (!queueSettings.allow_walk_in_self_service) {
      return {
        ok: false as const,
        status: 403,
        code: 'SELF_SERVICE_PAUSED',
        message: 'Online self-service registration is currently paused. Please visit Reception.',
      };
    }
    const dept = departments.find((d) => d.id === parsed.data.department_id && d.is_active);
    if (!dept) {
      return { ok: false as const, status: 404, code: 'DEPARTMENT_NOT_FOUND', message: 'Selected department is not currently active.' };
    }

    // Guard against rapid duplicate form submissions without leaking existing patient slips.
    const nowMs = Date.now();
    cleanupExpiredDedupeKeys(nowMs);
    const dedupeKey = makePublicDedupeKey(parsed.data.full_name, parsed.data.phone, dept.id);
    const prevSubmitMs = recentPublicSubmissions.get(dedupeKey);
    if (prevSubmitMs && nowMs - prevSubmitMs < PUBLIC_DEDUPE_WINDOW_MS) {
      return {
        ok: false as const,
        status: 409,
        code: 'DUPLICATE_SUBMISSION',
        message: 'A registration with these details was just submitted. Please check your issued token slip before submitting again.',
      };
    }

    const validDoctor = parsed.data.doctor_id
      ? users.find((u) => u.id === parsed.data.doctor_id && u.role === 'Doctor' && u.is_active && u.department_id === dept.id)
      : null;

    // Authenticated Patient accounts reuse their own patient record; unauthenticated visitors
    // always get a brand-new record so existing patient data is never matched or leaked.
    let patientRecord = authedPatientUser
      ? patients.find((p) => p.user_id === authedPatientUser.id)
      : undefined;
    if (patientRecord) {
      patientRecord.full_name = parsed.data.full_name;
      patientRecord.age = parsed.data.age;
      patientRecord.phone = parsed.data.phone;
      if (parsed.data.visit_reason) patientRecord.visit_reason = parsed.data.visit_reason;
    } else {
      patientRecord = {
        id: nextEntityId('pat', getDatabaseStatus().mode === 'postgres'),
        patient_reference: getNextPatientReference(),
        user_id: authedPatientUser?.id ?? null,
        email: authedPatientUser?.email ?? null,
        full_name: parsed.data.full_name,
        age: parsed.data.age,
        phone: parsed.data.phone,
        visit_reason: parsed.data.visit_reason || undefined,
        created_at: new Date().toISOString(),
        is_demo: Boolean(authedPatientUser?.is_demo),
      };
      patients.unshift(patientRecord);
    }

    const initialMsg = parsed.data.initial_message?.trim() || null;
    const { token, trackingTokenRaw } = issueTokenInternal({
      dept,
      patientId: patientRecord.id,
      patientUserId: authedPatientUser?.id ?? null,
      initialMessage: initialMsg,
      doctorId: validDoctor?.id ?? null,
      priority: 'Standard',
      source: 'Self-Service',
      actorLabel: authedPatientUser ? authedPatientUser.name : 'Self-Service Registration',
      isDemo: Boolean(authedPatientUser?.is_demo),
    });
    recentPublicSubmissions.set(dedupeKey, nowMs);
    if (getDatabaseStatus().mode === 'postgres') {
      await pgPersistPatient(patientRecord);
      await pgPersistQueueTokenInsert({
        ...token,
        priority_weight: priorityRules.weights[resolvePriorityCategory(token)],
      });
    } else {
      void pgPersistPatient(patientRecord);
      void pgPersistQueueTokenInsert({
        ...token,
        priority_weight: priorityRules.weights[resolvePriorityCategory(token)],
      });
    }

    if (initialMsg) {
      await appendTokenMessage({
        token,
        senderId: authedPatientUser?.id ?? null,
        clientMessageId: `initial-${token.id}`,
        senderRole: 'Patient',
        senderName: authedPatientUser ? `${authedPatientUser.name} (${token.token_number})` : `Patient (${token.token_number})`,
        body: initialMsg,
      });
      notifyDoctorsForTokenMessage(
        token,
        `New ticket ${token.token_number}`,
        initialMsg.slice(0, 120),
      );
      broadcastQueueEvent({
        type: 'message:sent',
        department_id: dept.id,
        token_number: token.token_number,
        queue_status: token.queue_status,
        entity_id: token.id,
        reason: 'initial_message',
      });
    }

    broadcastQueueEvent({
      type: 'token:created',
      department_id: dept.id,
      token_number: token.token_number,
      queue_status: token.queue_status,
      entity_id: token.id,
      reason: 'patient_registered',
      is_demo: Boolean(authedPatientUser?.is_demo),
    });

    return { ok: true as const, token, trackingTokenRaw };
  });

  if (!result.ok) {
    return apiError(res, result.status, result.code, result.message);
  }

  return res.status(201).json({
    success: true,
    data: {
      token: formatToken(result.token, false, true),
      tracking_token: result.trackingTokenRaw,
      tracking_path: `/?track=${encodeURIComponent(result.trackingTokenRaw)}`,
    },
  });
});

// =====================================================================
// SECURE PATIENT TRACKING (Opaque High-Entropy Credential — No Login)
// =====================================================================
app.get('/api/v1/public/track/:trackingToken', (req, res) => {
  const limit = lookupLimiter.check(getClientIp(req));
  if (!limit.allowed) {
    return apiError(res, 429, 'RATE_LIMITED', 'Too many tracking requests. Please pause briefly.');
  }

  applyGraceSweepSync();
  const raw = String(req.params.trackingToken ?? '');
  const token = findTokenByTrackingCredential(raw);
  if (!token) {
    return apiError(res, 404, 'INVALID_TRACKING_TOKEN', 'Tracking link not found or expired.');
  }

  const history = statusHistory
    .filter((h) => h.token_id === token.id)
    .sort((a, b) => new Date(a.changed_at).getTime() - new Date(b.changed_at).getTime())
    .map((h) => ({
      id: h.id,
      token_id: h.token_id,
      previous_status: h.previous_status,
      new_status: h.new_status,
      // Omit individual staff personal names on patient-facing history
      changed_by_name: h.changed_by_name.startsWith('System') ? h.changed_by_name : 'Hospital Staff',
      note: h.note,
      changed_at: h.changed_at,
    }));

  const messages = queueMessages
    .filter((m) => m.token_id === token.id)
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
    .map(formatMessage);

  res.json({
    success: true,
    data: {
      token: formatToken(token, false, true),
      history,
      messages,
      grace_settings: {
        grace_period_seconds: queueSettings.grace_period_seconds,
        default_extension_minutes: queueSettings.default_extension_minutes,
        auto_no_show_enabled: queueSettings.auto_no_show_enabled,
        auto_advance_enabled: queueSettings.auto_advance_enabled,
        demo_mode: isRuntimeDemoMode(),
      },
    },
  });
});

const postMessageSchema = z.object({
  body: z.string().trim().min(1).max(280),
  client_message_id: z.string().trim().min(1).max(80).optional(),
});

app.get('/api/v1/public/track/:trackingToken/messages', (req, res) => {
  const limit = lookupLimiter.check(getClientIp(req));
  if (!limit.allowed) return apiError(res, 429, 'RATE_LIMITED', 'Too many requests.');
  const token = findTokenByTrackingCredential(String(req.params.trackingToken ?? ''));
  if (!token) return apiError(res, 404, 'INVALID_TRACKING_TOKEN', 'Tracking link not found.');
  const list = queueMessages
    .filter((m) => m.token_id === token.id)
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
    .map(formatMessage);
  res.json({ success: true, data: list });
});

app.post('/api/v1/public/track/:trackingToken/messages', async (req, res) => {
  const raw = String(req.params.trackingToken ?? '');
  const limit = messageLimiter.check(`${getClientIp(req)}:${raw.slice(0, 12)}`);
  if (!limit.allowed) {
    return apiError(res, 429, 'RATE_LIMITED', 'Please wait a moment before sending another message.');
  }
  const token = findTokenByTrackingCredential(raw);
  if (!token) {
    return apiError(res, 404, 'INVALID_TRACKING_TOKEN', 'Tracking link not found.');
  }
  if (!ACTIVE_STATUSES.has(token.queue_status) && token.queue_status !== 'Skipped' && token.queue_status !== 'No Show') {
    return apiError(res, 409, 'TOKEN_CLOSED', 'Messaging is closed for completed or cancelled tokens.');
  }
  const parsed = postMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'Message must be between 1 and 280 characters.');
  }

  const saved = await appendTokenMessage({
    token,
    senderId: token.patient_user_id ?? null,
    clientMessageId: parsed.data.client_message_id ?? null,
    senderRole: 'Patient',
    senderName: `Patient (${token.token_number})`,
    body: parsed.data.body,
  });
  if (!saved.ok) {
    return apiError(res, 503, 'DB_ERROR', saved.error);
  }
  if (!saved.deduplicated) {
    notifyDoctorsForTokenMessage(
      token,
      `New message on ${token.token_number}`,
      parsed.data.body.slice(0, 120),
    );
    broadcastQueueEvent({
      type: 'message:sent',
      department_id: token.department_id,
      token_number: token.token_number,
      queue_status: token.queue_status,
      entity_id: token.id,
      reason: 'patient_message',
    });
    broadcastQueueEvent({
      type: 'queue:updated',
      department_id: token.department_id,
      token_number: token.token_number,
      queue_status: token.queue_status,
      entity_id: token.id,
      reason: 'message_sent',
    });
  }
  res.status(saved.deduplicated ? 200 : 201).json({ success: true, data: formatMessage(saved.message) });
});

// Minimal public board lookup by token number (NO PII, NO messages, NO staff notes)
app.get('/api/v1/public/status/:tokenNumber', (req, res) => {
  const limit = lookupLimiter.check(getClientIp(req));
  if (!limit.allowed) return apiError(res, 429, 'RATE_LIMITED', 'Too many requests.');
  applyGraceSweepSync();
  const key = String(req.params.tokenNumber ?? '').trim().toUpperCase();
  const matches = tokens
    .filter((t) => t.token_number.toUpperCase() === key)
    .sort((a, b) => new Date(b.issued_at).getTime() - new Date(a.issued_at).getTime());
  const token = matches.find((t) => ACTIVE_STATUSES.has(t.queue_status)) ?? matches[0];
  if (!token) {
    return apiError(res, 404, 'TOKEN_NOT_FOUND', `No active token found matching "${key}".`);
  }
  res.json({
    success: true,
    data: {
      token: formatToken(token, false, false),
      privacy_mode: 'public-status-only',
    },
  });
});

// =====================================================================
// STAFF PATIENT REGISTRATION & SEARCH (Protected)
// =====================================================================
const patientCreateSchema = z.object({
  full_name: z.string().trim().min(2).max(100),
  age: z.coerce.number().int().min(0).max(120),
  phone: z.string().trim().min(7).max(24),
  visit_reason: z.string().trim().max(200).optional(),
});

app.post('/api/v1/patients', requireRoles('Receptionist', 'Doctor', 'Admin'), (req: AuthedRequest, res) => {
  const parsed = patientCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'Please enter a valid name, age (0–120), and phone number.');
  }
  const existing = patients.find(
    (p) =>
      p.phone.replace(/\D/g, '') === parsed.data.phone.replace(/\D/g, '') &&
      p.full_name.toLowerCase() === parsed.data.full_name.toLowerCase(),
  );
  if (existing) {
    if (parsed.data.visit_reason) existing.visit_reason = parsed.data.visit_reason;
    return res.status(200).json({ success: true, data: existing, reused: true });
  }
  const record = {
    id: nextEntityId('pat', getDatabaseStatus().mode === 'postgres'),
    patient_reference: getNextPatientReference(),
    full_name: parsed.data.full_name,
    age: parsed.data.age,
    phone: parsed.data.phone,
    visit_reason: parsed.data.visit_reason || undefined,
    created_at: new Date().toISOString(),
    is_demo: false,
  };
  patients.unshift(record);
  void pgPersistPatient(record);
  recordAudit(req.user!, `Registered walk-in patient ${record.patient_reference}`, 'Patient', record.id);
  res.status(201).json({ success: true, data: record });
});

app.get('/api/v1/patients/search', requireRoles('Receptionist', 'Doctor', 'Admin'), (req, res) => {
  const q = String(req.query.q ?? '').trim().toLowerCase();
  const list = q
    ? patients.filter(
        (p) =>
          p.full_name.toLowerCase().includes(q) ||
          p.patient_reference.toLowerCase().includes(q) ||
          p.phone.toLowerCase().includes(q),
      )
    : patients.slice(0, 20);
  res.json({ success: true, data: list.slice(0, 30) });
});

app.get('/api/v1/patients', requireRoles('Receptionist', 'Doctor', 'Admin'), (req, res) => {
  const q = String(req.query.q ?? '').trim().toLowerCase();
  const deptId = req.query.department_id ? String(req.query.department_id).trim() : '';
  const statusFilter = req.query.status ? String(req.query.status).trim() : '';
  const sourceFilter = req.query.source ? String(req.query.source).trim().toLowerCase() : 'all';

  const enriched = patients.map((p) => {
    const pTokens = tokens
      .filter((t) => t.patient_id === p.id)
      .sort((a, b) => new Date(b.issued_at).getTime() - new Date(a.issued_at).getTime());
    const latest = pTokens[0] ?? null;
    const dept = latest ? departments.find((d) => d.id === latest.department_id) : null;
    return {
      ...p,
      latest_token_number: latest?.token_number ?? null,
      latest_status: latest?.queue_status ?? null,
      latest_department_id: latest?.department_id ?? null,
      latest_department_name: dept?.name ?? null,
      total_visits: pTokens.length,
    };
  });

  const filtered = enriched.filter((p) => {
    if (sourceFilter === 'demo' && !p.is_demo) return false;
    if (sourceFilter === 'real' && p.is_demo) return false;
    if (deptId && p.latest_department_id !== deptId) return false;
    if (statusFilter && p.latest_status !== statusFilter) return false;
    if (q) {
      const hay = `${p.full_name} ${p.patient_reference} ${p.phone} ${p.latest_token_number ?? ''} ${p.visit_reason ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  res.json({ success: true, data: filtered });
});

app.get('/api/v1/patients/:id', requireRoles('Receptionist', 'Doctor', 'Admin'), (req, res) => {
  const patient = patients.find((p) => p.id === req.params.id);
  if (!patient) return apiError(res, 404, 'NOT_FOUND', 'Patient record not found.');
  const pTokens = tokens
    .filter((t) => t.patient_id === patient.id)
    .sort((a, b) => new Date(b.issued_at).getTime() - new Date(a.issued_at).getTime())
    .map((t) => formatToken(t, true));
  const pAppointments = appointments
    .filter((a) => a.patient_id === patient.id)
    .map((a) => {
      const dept = departments.find((d) => d.id === a.department_id);
      const doc = a.doctor_id ? users.find((u) => u.id === a.doctor_id) : null;
      return {
        ...a,
        department_name: dept?.name ?? 'Unknown',
        doctor_name: doc?.name ?? null,
      };
    });
  res.json({
    success: true,
    data: {
      patient,
      tokens: pTokens,
      appointments: pAppointments,
    },
  });
});

const patchPatientSchema = z.object({
  full_name: z.string().trim().min(2).max(100).optional(),
  age: z.coerce.number().int().min(0).max(120).optional(),
  phone: z.string().trim().min(7).max(24).optional(),
  visit_reason: z.string().trim().max(200).optional(),
});

app.patch('/api/v1/patients/:id', requireRoles('Receptionist', 'Admin'), (req: AuthedRequest, res) => {
  const patient = patients.find((p) => p.id === req.params.id);
  if (!patient) return apiError(res, 404, 'NOT_FOUND', 'Patient record not found.');
  const parsed = patchPatientSchema.safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'Please provide valid patient update values.');
  }
  if (parsed.data.full_name !== undefined) patient.full_name = parsed.data.full_name;
  if (parsed.data.age !== undefined) patient.age = parsed.data.age;
  if (parsed.data.phone !== undefined) patient.phone = parsed.data.phone;
  if (parsed.data.visit_reason !== undefined) patient.visit_reason = parsed.data.visit_reason || undefined;
  void pgPersistPatient(patient);
  recordAudit(req.user!, `Updated patient record ${patient.patient_reference}`, 'Patient', patient.id);
  res.json({ success: true, data: patient });
});

// =====================================================================
// STAFF QUEUE & TOKENS (/api/v1/queues & /api/v1/display)
// =====================================================================
const PRIORITY_CATEGORY_VALUES = [
  'Standard',
  'Priority',
  'Senior Citizen',
  'Maternity',
  'Pediatric',
  'Emergency',
] as const;

const generateTokenSchema = z.object({
  department_id: z.string().min(1),
  patient_id: z.string().min(1),
  doctor_id: z.string().nullable().optional(),
  priority: z.enum(['Standard', 'Emergency']).optional(),
  priority_category: z.enum(PRIORITY_CATEGORY_VALUES).optional(),
  priority_note: z.string().max(200).optional(),
  initial_message: z.string().trim().max(280).optional(),
});

app.post('/api/v1/queues/tokens', requireRoles('Receptionist', 'Doctor', 'Admin'), async (req: AuthedRequest, res) => {
  const parsed = generateTokenSchema.safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'Department and patient details are required.');
  }
  const user = req.user!;
  if (user.role === 'Doctor' && user.department_id !== parsed.data.department_id) {
    return apiError(res, 403, 'DEPARTMENT_FORBIDDEN', 'Doctors can only issue tokens for their assigned department.');
  }

  const out = await queueMutex.run(async () => {
    applyGraceSweepSync();
    const dept = departments.find((d) => d.id === parsed.data.department_id && d.is_active);
    if (!dept) return { ok: false as const, status: 404, code: 'DEPARTMENT_NOT_FOUND', message: 'Selected department is not currently active.' };
    const patient = patients.find((p) => p.id === parsed.data.patient_id);
    if (!patient) return { ok: false as const, status: 404, code: 'PATIENT_NOT_FOUND', message: 'Patient record was not found.' };

    const duplicate = tokens.find(
      (t) =>
        t.patient_id === patient.id &&
        t.department_id === dept.id &&
        ACTIVE_STATUSES.has(t.queue_status),
    );
    if (duplicate) {
      return {
        ok: false as const,
        status: 409,
        code: 'DUPLICATE_ACTIVE_TOKEN',
        message: `Patient already has an active token (${duplicate.token_number}) in ${dept.name}.`,
      };
    }

    let priority: 'Standard' | 'Emergency' = 'Standard';
    let priorityCategory: PriorityCategory = 'Standard';
    let priorityNote: string | undefined;
    const wantsEmergency =
      parsed.data.priority === 'Emergency' || parsed.data.priority_category === 'Emergency';
    if (wantsEmergency) {
      if (user.role !== 'Doctor' && user.role !== 'Admin') {
        return {
          ok: false as const,
          status: 403,
          code: 'EMERGENCY_AUTH_REQUIRED',
          message: 'Only doctors or administrators can assign emergency priority.',
        };
      }
      priority = 'Emergency';
      priorityCategory = 'Emergency';
      priorityNote = parsed.data.priority_note || 'Authorized triage escalation';
    } else if (parsed.data.priority_category) {
      priorityCategory = parsed.data.priority_category;
      priorityNote =
        priorityCategory !== 'Standard' ? parsed.data.priority_note || undefined : undefined;
    }

    const validDoctor = parsed.data.doctor_id
      ? users.find((u) => u.id === parsed.data.doctor_id && u.role === 'Doctor' && u.is_active && u.department_id === dept.id)
      : null;

    const initialMsg = parsed.data.initial_message?.trim() || null;
    const { token, trackingTokenRaw } = issueTokenInternal({
      dept,
      patientId: patient.id,
      patientUserId: patient.user_id ?? null,
      initialMessage: initialMsg,
      doctorId: validDoctor?.id ?? null,
      priority,
      priorityCategory,
      priorityNote,
      source: 'Reception',
      actorLabel: `${user.name} (${user.role})`,
      isDemo: false,
    });
    if (getDatabaseStatus().mode === 'postgres') {
      await pgPersistQueueTokenInsert({
        ...token,
        priority_weight: priorityRules.weights[resolvePriorityCategory(token)],
      });
    } else {
      void pgPersistQueueTokenInsert({
        ...token,
        priority_weight: priorityRules.weights[resolvePriorityCategory(token)],
      });
    }
    if (initialMsg) {
      await appendTokenMessage({
        token,
        senderId: user.id,
        clientMessageId: `initial-${token.id}`,
        senderRole: 'Patient',
        senderName: `${patient.full_name} (${token.token_number})`,
        body: initialMsg,
      });
      notifyDoctorsForTokenMessage(
        token,
        `New ticket ${token.token_number}`,
        initialMsg.slice(0, 120),
      );
      broadcastQueueEvent({
        type: 'message:sent',
        department_id: dept.id,
        token_number: token.token_number,
        queue_status: token.queue_status,
        entity_id: token.id,
        reason: 'initial_message',
      });
    }
    recordAudit(user, `Issued token ${token.token_number} for ${dept.name}`, 'QueueToken', token.id);
    broadcastQueueEvent({
      type: 'token:created',
      department_id: dept.id,
      token_number: token.token_number,
      queue_status: token.queue_status,
    });
    return { ok: true as const, token, trackingTokenRaw };
  });

  if (!out.ok) {
    return apiError(res, out.status, out.code, out.message);
  }

  res.status(201).json({
    success: true,
    data: {
      ...formatToken(out.token, true),
      tracking_token: out.trackingTokenRaw,
      tracking_path: `/?track=${encodeURIComponent(out.trackingTokenRaw)}`,
    },
  });
});

// Staff token messages (strictly authorized — prevents cross-doctor & cross-department access)
app.get('/api/v1/queues/tokens/:id/messages', requireRoles('Doctor', 'Receptionist', 'Admin'), (req: AuthedRequest, res) => {
  const key = String(req.params.id ?? '').trim();
  const token = tokens.find((t) => t.id === key || t.token_number.toUpperCase() === key.toUpperCase());
  if (!token) return apiError(res, 404, 'TOKEN_NOT_FOUND', 'Token not found.');
  const user = req.user!;
  if (!canDoctorAccessToken(user, token)) {
    return apiError(
      res,
      403,
      user.department_id !== token.department_id ? 'DEPARTMENT_FORBIDDEN' : 'DOCTOR_FORBIDDEN',
      user.department_id !== token.department_id
        ? 'Doctors can only access messages for their assigned department.'
        : 'This conversation is assigned to another doctor.',
    );
  }
  const list = queueMessages
    .filter((m) => m.token_id === token.id)
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
    .map(formatMessage);
  res.json({ success: true, data: list });
});

app.post('/api/v1/queues/tokens/:id/messages', requireRoles('Doctor', 'Receptionist', 'Admin'), async (req: AuthedRequest, res) => {
  const key = String(req.params.id ?? '').trim();
  const token = tokens.find((t) => t.id === key || t.token_number.toUpperCase() === key.toUpperCase());
  if (!token) return apiError(res, 404, 'TOKEN_NOT_FOUND', 'Token not found.');
  const user = req.user!;
  if (!canDoctorAccessToken(user, token)) {
    return apiError(
      res,
      403,
      user.department_id !== token.department_id ? 'DEPARTMENT_FORBIDDEN' : 'DOCTOR_FORBIDDEN',
      user.department_id !== token.department_id
        ? 'Doctors can only message patients in their assigned department.'
        : 'This conversation is assigned to another doctor.',
    );
  }
  const parsed = postMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'Message must be between 1 and 280 characters.');
  }

  const senderRole: 'Doctor' | 'Receptionist' | 'Admin' | 'System' =
    user.role === 'Patient' ? 'System' : user.role;
  const saved = await appendTokenMessage({
    token,
    senderId: user.id,
    clientMessageId: parsed.data.client_message_id ?? null,
    senderRole,
    senderName: user.name,
    body: parsed.data.body,
  });
  if (!saved.ok) {
    return apiError(res, 503, 'DB_ERROR', saved.error);
  }
  if (!saved.deduplicated) {
    recordAudit(user, `Saved in-app patient message for token ${token.token_number}`, 'QueueMessage', saved.message.id);
    if (token.patient_user_id || token.patient_id) {
      void createAndDispatchNotification({
        recipientRole: 'Patient',
        recipientId: token.patient_user_id ?? token.patient_id,
        departmentId: token.department_id,
        tokenId: token.id,
        tokenNumber: token.token_number,
        title: `Reply from ${user.name}`,
        body: parsed.data.body.slice(0, 120),
        kind: 'message',
        url: '/',
      });
    }
    broadcastQueueEvent({
      type: 'message:sent',
      department_id: token.department_id,
      token_number: token.token_number,
      queue_status: token.queue_status,
      entity_id: token.id,
      reason: 'staff_message',
    });
    broadcastQueueEvent({
      type: 'queue:updated',
      department_id: token.department_id,
      token_number: token.token_number,
      queue_status: token.queue_status,
      entity_id: token.id,
      reason: 'message_sent',
    });
  }
  res.status(saved.deduplicated ? 200 : 201).json({ success: true, data: formatMessage(saved.message) });
});

// Extend Waiting Allowance — fixes previous_status capture bug & enforces eligibility
const extendSchema = z.object({
  minutes: z.coerce.number().int().min(1).max(30),
  reason: z.string().trim().min(2).max(200),
});

app.post('/api/v1/queues/tokens/:id/extend', requireRoles('Doctor', 'Admin', 'Receptionist'), async (req: AuthedRequest, res) => {
  const parsed = extendSchema.safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'Provide extension minutes (1–30) and a brief reason.');
  }

  const out = await queueMutex.run(() => {
    applyGraceSweepSync();
    const token = tokens.find((t) => t.id === req.params.id);
    if (!token) return { ok: false as const, status: 404, code: 'TOKEN_NOT_FOUND', message: 'Token not found.' };
    const user = req.user!;
    if (user.role === 'Doctor' && user.department_id !== token.department_id) {
      return { ok: false as const, status: 403, code: 'DEPARTMENT_FORBIDDEN', message: 'Doctors can only manage tokens in their assigned department.' };
    }
    if (!canExtendStatus(token.queue_status)) {
      return {
        ok: false as const,
        status: 409,
        code: 'INVALID_EXTENSION_STATUS',
        message: `Waiting allowance cannot be extended when token is "${token.queue_status}". Only Called, Skipped, or No Show tokens are eligible.`,
      };
    }

    // Prevent duplicate active queue entry when extending a Skipped/No Show token back into Called
    if (token.queue_status === 'No Show' || token.queue_status === 'Skipped') {
      const duplicate = findDuplicateActiveTokenForPatient(tokens, token);
      if (duplicate) {
        return {
          ok: false as const,
          status: 409,
          code: 'DUPLICATE_ACTIVE_TOKEN',
          message: `Patient already has an active token (${duplicate.token_number}, status: ${duplicate.queue_status}) in this department.`,
        };
      }
    }

    // FIX: Capture previous status BEFORE modifying token.queue_status
    const previousStatus = token.queue_status;
    const nowIso = new Date().toISOString();
    const baseMs = token.grace_expires_at ? Math.max(Date.now(), new Date(token.grace_expires_at).getTime()) : Date.now();
    const nextExpiry = new Date(baseMs + parsed.data.minutes * 60_000).toISOString();

    token.grace_expires_at = nextExpiry;
    token.extension_minutes += parsed.data.minutes;
    token.extension_reason = parsed.data.reason;
    token.extended_by_name = user.name;
    if (token.queue_status === 'No Show' || token.queue_status === 'Skipped') {
      token.queue_status = 'Called';
      token.called_at = token.called_at ?? nowIso;
      token.completed_at = null;
      token.status_reason = `Re-called with +${parsed.data.minutes}m allowance: ${parsed.data.reason}`;
    }
    statusHistory.push({
      id: nextId('hist'),
      token_id: token.id,
      previous_status: previousStatus,
      new_status: token.queue_status,
      changed_by_name: `${user.name} (${user.role})`,
      note: `Waiting allowance extended by +${parsed.data.minutes} min: ${parsed.data.reason}`,
      changed_at: nowIso,
    });
    queueMessages.push({
      id: nextId('msg'),
      token_id: token.id,
      sender_role: user.role === 'Patient' ? 'System' : user.role,
      sender_name: user.name,
      body: `Your waiting allowance has been extended by +${parsed.data.minutes} min (${parsed.data.reason}).`,
      simulated: true,
      created_at: nowIso,
    });
    recordAudit(user, `Extended waiting allowance for token ${token.token_number} by +${parsed.data.minutes}m (${previousStatus} -> ${token.queue_status})`, 'QueueToken', token.id);
    void pgPersistTokenStatus({
      ...token,
      priority_weight: priorityRules.weights[resolvePriorityCategory(token)],
    });
    broadcastQueueEvent({
      type: 'queue:updated',
      department_id: token.department_id,
      token_number: token.token_number,
      queue_status: token.queue_status,
      reason: 'extended',
    });

    return { ok: true as const, token };
  });

  if (!out.ok) return apiError(res, out.status, out.code, out.message);
  res.json({ success: true, data: formatToken(out.token, true) });
});

app.get('/api/v1/queues/departments/:id', (req, res) => {
  applyGraceSweepSync();
  const dept = departments.find((d) => d.id === req.params.id);
  if (!dept) return apiError(res, 404, 'NOT_FOUND', 'Department not found.');
  const deptTokens = tokens.filter((t) => t.department_id === dept.id);
  const active = sortWaitingTokens(
    deptTokens.filter((t) => t.queue_status === 'Waiting'),
    priorityRules,
  );
  const called = deptTokens.filter((t) => t.queue_status === 'Called');
  const inConsult = deptTokens.filter((t) => t.queue_status === 'In Consultation');

  res.json({
    success: true,
    data: {
      department: getDeptSummary(dept),
      in_consultation: inConsult.map((t) => formatToken(t, false)),
      called: called.map((t) => formatToken(t, false)),
      waiting: active.map((t) => formatToken(t, false)),
    },
  });
});

app.get('/api/v1/display', (_req, res) => {
  applyGraceSweepSync();
  const cards = departments
    .filter((d) => d.is_active)
    .map((dept) => {
      const deptTokens = tokens.filter((t) => t.department_id === dept.id);
      const inConsult = deptTokens.find((t) => t.queue_status === 'In Consultation');
      const calledList = deptTokens.filter((t) => t.queue_status === 'Called');
      const waitingList = sortWaitingTokens(
        deptTokens.filter((t) => t.queue_status === 'Waiting'),
        priorityRules,
      );
      const serving = inConsult ?? calledList[0] ?? null;
      const nextTok = inConsult ? (calledList[0] ?? waitingList[0] ?? null) : (waitingList[0] ?? null);
      return {
        department_id: dept.id,
        department_name: dept.name,
        department_code: dept.code,
        floor_room: dept.floor_room,
        currently_serving: serving
          ? {
              token_number: serving.token_number,
              queue_status: serving.queue_status,
              priority: serving.priority,
            }
          : null,
        next_token: nextTok
          ? {
              token_number: nextTok.token_number,
              priority: nextTok.priority,
            }
          : null,
        called_tokens: calledList
          .filter((t) => t.id !== serving?.id)
          .map((t) => ({ token_number: t.token_number, priority: t.priority })),
        upcoming_tokens: waitingList
          .filter((t) => t.id !== nextTok?.id)
          .slice(0, 4)
          .map((t) => ({ token_number: t.token_number, priority: t.priority })),
        waiting_count: waitingList.length,
        estimated_wait_mins: waitingList.length * dept.avg_consultation_mins,
      };
    });

  res.json({
    success: true,
    data: {
      hospital_name: HOSPITAL.name,
      updated_at: new Date().toISOString(),
      departments: cards,
    },
  });
});

const statusUpdateSchema = z.object({
  queue_status: z.enum(['Waiting', 'Called', 'In Consultation', 'Completed', 'Skipped', 'Cancelled', 'No Show']).optional(),
  priority: z.enum(['Standard', 'Emergency']).optional(),
  priority_category: z.enum(PRIORITY_CATEGORY_VALUES).optional(),
  priority_note: z.string().max(200).optional(),
  note: z.string().max(200).optional(),
});

app.patch('/api/v1/queues/tokens/:id/status', requireRoles('Doctor', 'Admin'), async (req: AuthedRequest, res) => {
  const parsed = statusUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'Invalid status update payload.');
  }

  const out = await queueMutex.run(() => {
    applyGraceSweepSync();
    const token = tokens.find((t) => t.id === req.params.id);
    if (!token) return { ok: false as const, status: 404, code: 'TOKEN_NOT_FOUND', message: 'Token not found.' };
    const user = req.user!;
    if (user.role === 'Doctor' && user.department_id !== token.department_id) {
      return { ok: false as const, status: 403, code: 'DEPARTMENT_FORBIDDEN', message: 'Doctors can only manage tokens in their assigned department.' };
    }

    const nowIso = new Date().toISOString();
    const prevStatus = token.queue_status;

    if (parsed.data.queue_status && parsed.data.queue_status !== token.queue_status) {
      const check = validateStatusTransition(prevStatus, parsed.data.queue_status);
      if (!check.ok) {
        return { ok: false as const, status: 409, code: 'INVALID_STATE_TRANSITION', message: check.message };
      }

      if (parsed.data.queue_status === 'In Consultation') {
        const activeConflict = findActiveConsultationConflict(
          tokens,
          token,
          user.role === 'Doctor' ? user.id : token.doctor_id,
        );
        if (activeConflict) {
          return {
            ok: false as const,
            status: 409,
            code: 'ACTIVE_CONSULTATION_EXISTS',
            message: `Token ${activeConflict.token_number} is already in consultation. Complete or cancel it before starting ${token.token_number}.`,
          };
        }
      }
    } else if (parsed.data.queue_status && parsed.data.queue_status === token.queue_status) {
      return {
        ok: false as const,
        status: 409,
        code: parsed.data.queue_status === 'Cancelled' ? 'ALREADY_CANCELLED' : 'INVALID_STATE_TRANSITION',
        message: `Token ${token.token_number} is already marked "${token.queue_status}".`,
      };
    }

    if (
      (parsed.data.priority && parsed.data.priority !== token.priority) ||
      (parsed.data.priority_category &&
        parsed.data.priority_category !== resolvePriorityCategory(token))
    ) {
      if (!ACTIVE_STATUSES.has(token.queue_status)) {
        return { ok: false as const, status: 409, code: 'TOKEN_CLOSED', message: 'Priority can only be changed on active tokens.' };
      }
      const wantsEmergency =
        parsed.data.priority === 'Emergency' || parsed.data.priority_category === 'Emergency';
      if (wantsEmergency && user.role !== 'Doctor' && user.role !== 'Admin') {
        return {
          ok: false as const,
          status: 403,
          code: 'EMERGENCY_AUTH_REQUIRED',
          message: 'Only doctors or administrators can assign emergency priority.',
        };
      }
      if (wantsEmergency) {
        token.priority = 'Emergency';
        token.priority_category = 'Emergency';
        token.priority_note = parsed.data.priority_note?.trim() || undefined;
      } else {
        token.priority = 'Standard';
        token.priority_category = parsed.data.priority_category ?? 'Standard';
        token.priority_note =
          token.priority_category !== 'Standard'
            ? parsed.data.priority_note?.trim() || undefined
            : undefined;
      }
      recordAudit(
        user,
        `Set token ${token.token_number} priority to ${token.priority_category}${token.priority_note ? ` (${token.priority_note})` : ''}`,
        'QueueToken',
        token.id,
      );
    }

    if (parsed.data.queue_status && parsed.data.queue_status !== token.queue_status) {
      const nextStatus: TokenStatus = parsed.data.queue_status;
      token.queue_status = nextStatus;
      const cleanNote = parsed.data.note?.trim();
      if (cleanNote) {
        token.status_reason = cleanNote;
      } else if (nextStatus === 'Cancelled') {
        token.status_reason = `Cancelled by ${user.role}`;
      } else if (nextStatus === 'Called') {
        token.status_reason = `Called by ${user.role}`;
      }

      if (nextStatus === 'Called') {
        token.called_at = nowIso;
        token.grace_expires_at = new Date(Date.now() + queueSettings.grace_period_seconds * 1000).toISOString();
        token.extension_minutes = 0;
        token.extension_reason = null;
        token.extended_by_name = null;
        token.consultation_started_at = null;
        token.completed_at = null;
        queueMessages.push({
          id: nextId('msg'),
          token_id: token.id,
          sender_role: user.role === 'Patient' ? 'System' : user.role,
          sender_name: user.name,
          body: `Your token ${token.token_number} has been called. Please proceed within ${Math.round((queueSettings.grace_period_seconds / 60) * 10) / 10} minute(s) or reply if on your way.`,
          simulated: true,
          created_at: nowIso,
        });
      } else if (nextStatus === 'In Consultation') {
        if (!token.called_at) token.called_at = nowIso;
        if (user.role === 'Doctor') token.doctor_id = user.id;
        token.grace_expires_at = null;
        token.consultation_started_at = nowIso;
        token.completed_at = null;
        if (!cleanNote) token.status_reason = 'Consultation started';
      } else if (nextStatus === 'Completed' || nextStatus === 'Cancelled' || nextStatus === 'No Show' || nextStatus === 'Skipped') {
        token.grace_expires_at = null;
        token.completed_at = nowIso;
      } else if (nextStatus === 'Waiting') {
        token.grace_expires_at = null;
        token.completed_at = null;
      }

      statusHistory.push({
        id: nextId('hist'),
        token_id: token.id,
        previous_status: prevStatus,
        new_status: nextStatus,
        changed_by_name: `${user.name} (${user.role})`,
        note: cleanNote || token.status_reason || undefined,
        changed_at: nowIso,
      });
      recordAudit(
        user,
        `Updated token ${token.token_number} from ${prevStatus} to ${nextStatus}${cleanNote ? ` (${cleanNote})` : ''}`,
        'QueueToken',
        token.id,
      );
    }

    void pgPersistTokenStatus({
      ...token,
      priority_weight: priorityRules.weights[resolvePriorityCategory(token)],
    });
    broadcastQueueEvent({
      type: 'queue:updated',
      department_id: token.department_id,
      token_number: token.token_number,
      queue_status: token.queue_status,
      reason: 'status_updated',
    });

    return { ok: true as const, token };
  });

  if (!out.ok) return apiError(res, out.status, out.code, out.message);
  res.json({ success: true, data: formatToken(out.token, true) });
});

const requeueSchema = z.object({
  reason: z.string().trim().max(200).optional(),
  note: z.string().trim().max(200).optional(),
});

app.post('/api/v1/queues/tokens/:id/requeue', requireRoles('Doctor', 'Receptionist', 'Admin'), async (req: AuthedRequest, res) => {
  const parsed = requeueSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'Invalid re-queue reason.');
  }
  const requeueNote = parsed.data.reason || parsed.data.note || 'Returned to waiting queue';

  const out = await queueMutex.run(() => {
    applyGraceSweepSync();
    const token = tokens.find((t) => t.id === req.params.id);
    if (!token) return { ok: false as const, status: 404, code: 'TOKEN_NOT_FOUND', message: 'Token not found.' };
    const user = req.user!;
    if (user.role === 'Doctor' && user.department_id !== token.department_id) {
      return { ok: false as const, status: 403, code: 'DEPARTMENT_FORBIDDEN', message: 'Doctors can only re-queue tokens in their assigned department.' };
    }
    if (token.queue_status !== 'Skipped' && token.queue_status !== 'No Show') {
      return {
        ok: false as const,
        status: 409,
        code: 'INVALID_REQUEUE_STATUS',
        message: 'Only Skipped or No Show tokens can be returned to the Waiting queue. Completed and Cancelled records are preserved.',
      };
    }

    const duplicate = findDuplicateActiveTokenForPatient(tokens, token);
    if (duplicate) {
      return {
        ok: false as const,
        status: 409,
        code: 'DUPLICATE_ACTIVE_TOKEN',
        message: `Patient already has an active token (${duplicate.token_number}, status: ${duplicate.queue_status}) in this department.`,
      };
    }

    const prevStatus = token.queue_status;
    token.queue_status = 'Waiting';
    token.called_at = null;
    token.grace_expires_at = null;
    token.extension_minutes = 0;
    token.extension_reason = null;
    token.extended_by_name = null;
    token.consultation_started_at = null;
    token.completed_at = null;
    token.status_reason = requeueNote;

    const nowIso = new Date().toISOString();
    statusHistory.push({
      id: nextId('hist'),
      token_id: token.id,
      previous_status: prevStatus,
      new_status: 'Waiting',
      changed_by_name: `${user.name} (${user.role})`,
      note: requeueNote,
      changed_at: nowIso,
    });
    queueMessages.push({
      id: nextId('msg'),
      token_id: token.id,
      sender_role: user.role === 'Patient' ? 'System' : user.role,
      sender_name: user.name,
      body: `Your token ${token.token_number} has been placed back in the Waiting queue (${requeueNote}).`,
      simulated: true,
      created_at: nowIso,
    });
    recordAudit(user, `Re-queued token ${token.token_number} from ${prevStatus} to Waiting (${requeueNote})`, 'QueueToken', token.id);
    void pgPersistTokenStatus(token);
    broadcastQueueEvent({
      type: 'queue:updated',
      department_id: token.department_id,
      token_number: token.token_number,
      queue_status: token.queue_status,
      reason: 'requeued',
    });
    return { ok: true as const, token };
  });

  if (!out.ok) return apiError(res, out.status, out.code, out.message);
  res.json({ success: true, data: formatToken(out.token, true) });
});

app.post('/api/v1/queues/departments/:id/call-next', requireRoles('Doctor', 'Admin'), async (req: AuthedRequest, res) => {
  const out = await queueMutex.run(() => {
    applyGraceSweepSync();
    const user = req.user!;
    const dept = departments.find((d) => d.id === req.params.id);
    if (!dept) return { ok: false as const, status: 404, code: 'NOT_FOUND', message: 'Department not found.' };
    if (user.role === 'Doctor' && user.department_id !== dept.id) {
      return { ok: false as const, status: 403, code: 'DEPARTMENT_FORBIDDEN', message: 'You can only call patients in your assigned department.' };
    }

    const waiting = sortWaitingTokens(
      tokens.filter((t) => t.department_id === dept.id && t.queue_status === 'Waiting'),
      priorityRules,
    );
    if (waiting.length === 0) {
      return { ok: false as const, status: 409, code: 'QUEUE_EMPTY', message: `No waiting tokens in ${dept.name}.` };
    }

    const nextToken = waiting[0];
    const prevStatus = nextToken.queue_status;
    const nowIso = new Date().toISOString();
    nextToken.queue_status = 'Called';
    if (user.role === 'Doctor' && !nextToken.doctor_id) {
      nextToken.doctor_id = user.id;
    }
    nextToken.called_at = nowIso;
    nextToken.grace_expires_at = new Date(Date.now() + queueSettings.grace_period_seconds * 1000).toISOString();
    nextToken.extension_minutes = 0;
    nextToken.extension_reason = null;
    nextToken.extended_by_name = null;
    nextToken.consultation_started_at = null;
    nextToken.completed_at = null;
    nextToken.status_reason = `Called to ${dept.floor_room}`;

    statusHistory.push({
      id: nextId('hist'),
      token_id: nextToken.id,
      previous_status: prevStatus,
      new_status: 'Called',
      changed_by_name: `${user.name} (${user.role})`,
      note: `Called to ${dept.floor_room} (${queueSettings.grace_period_seconds}s grace timer started)`,
      changed_at: nowIso,
    });
    queueMessages.push({
      id: nextId('msg'),
      token_id: nextToken.id,
      sender_role: user.role === 'Patient' ? 'System' : user.role,
      sender_name: user.name,
      body: `Your token ${nextToken.token_number} has been called to ${dept.floor_room}. Are you available?`,
      simulated: true,
      created_at: nowIso,
    });
    recordAudit(user, `Called next token ${nextToken.token_number} in ${dept.name}`, 'QueueToken', nextToken.id);
    void pgPersistTokenStatus({
      ...nextToken,
      priority_weight: priorityRules.weights[resolvePriorityCategory(nextToken)],
    });
    void createAndDispatchNotification({
      recipientRole: 'Patient',
      recipientId: nextToken.patient_id,
      departmentId: dept.id,
      tokenId: nextToken.id,
      tokenNumber: nextToken.token_number,
      title: `Token ${nextToken.token_number} called`,
      body: `Please proceed to ${dept.floor_room} (${dept.name}).`,
      kind: 'status',
      url: `/track/${encodeURIComponent(nextToken.token_number)}`,
    });
    broadcastQueueEvent({
      type: 'queue:updated',
      department_id: dept.id,
      token_number: nextToken.token_number,
      queue_status: nextToken.queue_status,
      reason: 'call_next',
    });
    return { ok: true as const, token: nextToken };
  });

  if (!out.ok) return apiError(res, out.status, out.code, out.message);
  res.json({ success: true, data: formatToken(out.token, true) });
});

// =====================================================================
// INDOOR HOSPITAL NAVIGATION (/api/v1/navigation)
// =====================================================================
app.get('/api/v1/navigation/locations', (_req, res) => {
  res.json({
    success: true,
    data: {
      floors: hospitalFloors,
      locations: hospitalLocations,
      edges: navigationEdges,
      demo_map: true,
    },
  });
});

app.get('/api/v1/navigation/route', (req, res) => {
  const fromCode = String(req.query.from ?? '').trim().toUpperCase();
  const toCode = String(req.query.to ?? '').trim().toUpperCase();
  const accessibleOnly = req.query.accessible === 'true';

  const result = computeIndoorRoute({
    fromCode,
    toCode,
    locations: hospitalLocations,
    edges: navigationEdges,
    accessibleOnly,
  });

  if (!result.ok) {
    return apiError(res, 404, result.code, result.message);
  }
  res.json({ success: true, data: result.route });
});

// =====================================================================
// STAFF APIs (/api/v1/staff)
// =====================================================================
app.get('/api/v1/staff/me', requireRoles('Receptionist', 'Doctor', 'Admin'), (req: AuthedRequest, res) => {
  res.json({ success: true, data: sanitizeUser(req.user!) });
});

const selfAvailabilitySchema = z.object({
  availability_status: z.enum(['Available', 'In Clinic', 'On Break', 'Off Duty']),
});

app.patch('/api/v1/staff/me/availability', requireRoles('Receptionist', 'Doctor', 'Admin'), (req: AuthedRequest, res) => {
  const parsed = selfAvailabilitySchema.safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'Invalid availability status.');
  }
  const user = req.user!;
  user.availability_status = parsed.data.availability_status;
  void pgPersistStaffAvailability(user);
  recordAudit(user, `Set own availability status to ${user.availability_status}`, 'Staff', user.id);
  broadcastQueueEvent({ type: 'staff:updated', department_id: user.department_id });
  res.json({ success: true, data: sanitizeUser(user) });
});

app.get('/api/v1/staff/queues', requireRoles('Receptionist', 'Doctor', 'Admin'), async (req: AuthedRequest, res) => {
  const payload = await queueMutex.run(() => {
    applyGraceSweepSync();
    const user = req.user!;
    const requestedDeptId = req.query.department_id ? String(req.query.department_id) : null;
    const scopedDeptId = user.role === 'Doctor' ? user.department_id : requestedDeptId;

    const list = (scopedDeptId ? tokens.filter((t) => t.department_id === scopedDeptId) : tokens).filter((t) =>
      user.role === 'Doctor' ? !t.doctor_id || t.doctor_id === user.id : true,
    );
    const active = sortWaitingTokens(
      list.filter((t) => t.queue_status === 'Waiting'),
      priorityRules,
    );
    const called = list
      .filter((t) => t.queue_status === 'Called')
      .sort((a, b) => new Date(a.called_at ?? a.issued_at).getTime() - new Date(b.called_at ?? b.issued_at).getTime());
    const inConsultation = list
      .filter((t) => t.queue_status === 'In Consultation')
      .sort(
        (a, b) =>
          new Date(b.consultation_started_at ?? b.called_at ?? b.issued_at).getTime() -
          new Date(a.consultation_started_at ?? a.called_at ?? a.issued_at).getTime(),
      );
    const finished = list
      .filter((t) => ['Completed', 'Skipped', 'Cancelled', 'No Show'].includes(t.queue_status))
      .sort((a, b) => new Date(b.completed_at ?? b.issued_at).getTime() - new Date(a.completed_at ?? a.issued_at).getTime());

    const assignedDepartment = scopedDeptId ? departments.find((d) => d.id === scopedDeptId) : null;

    return {
      department: assignedDepartment ? getDeptSummary(assignedDepartment) : null,
      grace_settings: getLiveQueueSettings(),
      in_consultation: inConsultation.map((t) => formatToken(t, true)),
      called: called.map((t) => formatToken(t, true)),
      waiting: active.map((t) => formatToken(t, true)),
      completed: finished.map((t) => formatToken(t, true)),
    };
  });

  res.json({ success: true, data: payload });
});

// =====================================================================
// ADMIN APIs (/api/v1/admin)
// =====================================================================
app.get('/api/v1/admin/overview', requireRoles('Admin'), (_req, res) => {
  applyGraceSweepSync();
  const realPatients = patients.filter((p) => !p.is_demo).length;
  const demoPatients = patients.filter((p) => p.is_demo).length;
  const activeDoctors = users.filter((u) => u.role === 'Doctor' && u.is_active);
  res.json({
    success: true,
    data: {
      storage: getDatabaseStatus(),
      is_demo_data: getDatabaseStatus().mode !== 'postgres',
      total_patients: patients.length,
      demo_patients: demoPatients,
      real_patients: realPatients,
      total_doctors: activeDoctors.length,
      available_doctors: activeDoctors.filter((u) => u.availability_status === 'Available' || u.availability_status === 'In Clinic').length,
      total_staff: users.length,
      active_staff: users.filter((u) => u.is_active).length,
      active_departments: departments.filter((d) => d.is_active).length,
      total_departments: departments.length,
      active_tokens: tokens.filter((t) => ACTIVE_STATUSES.has(t.queue_status)).length,
      waiting_tokens: tokens.filter((t) => t.queue_status === 'Waiting').length,
      called_tokens: tokens.filter((t) => t.queue_status === 'Called').length,
      in_consultation_tokens: tokens.filter((t) => t.queue_status === 'In Consultation').length,
      completed_tokens: tokens.filter((t) => t.queue_status === 'Completed').length,
      skipped_tokens: tokens.filter((t) => t.queue_status === 'Skipped').length,
      no_show_tokens: tokens.filter((t) => t.queue_status === 'No Show').length,
      cancelled_tokens: tokens.filter((t) => t.queue_status === 'Cancelled').length,
      appointments_total: appointments.length,
      appointments_pending: appointments.filter((a) => a.status === 'Scheduled' || a.status === 'Checked In').length,
      avg_wait_mins: computeAvgWaitMins(tokens),
      avg_consultation_mins: computeAvgConsultMins(tokens),
      realtime_clients: getRealtimeClientCount(),
      recent_audits: auditLogs.slice(0, 12),
    },
  });
});

app.get('/api/v1/admin/queues', requireRoles('Admin', 'Receptionist'), (req, res) => {
  applyGraceSweepSync();
  const deptId = req.query.department_id ? String(req.query.department_id).trim() : '';
  const statusFilter = req.query.status ? String(req.query.status).trim() : '';
  const sourceFilter = req.query.source ? String(req.query.source).trim().toLowerCase() : 'all';
  const q = String(req.query.q ?? '').trim().toLowerCase();

  const list = tokens
    .map((t) => formatToken(t, true) as ReturnType<typeof formatToken> & { patient_name?: string; patient_reference?: string })
    .filter((t) => {
      if (deptId && t.department_id !== deptId) return false;
      if (statusFilter && t.queue_status !== statusFilter) return false;
      if (sourceFilter === 'demo' && !t.is_demo) return false;
      if (sourceFilter === 'real' && t.is_demo) return false;
      if (q) {
        const hay = `${t.token_number} ${t.patient_name ?? ''} ${t.patient_reference ?? ''} ${t.department_name} ${t.doctor_name ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => new Date(b.issued_at).getTime() - new Date(a.issued_at).getTime());

  res.json({ success: true, data: list });
});

app.get('/api/v1/admin/dashboard', requireRoles('Admin'), (_req, res) => {
  applyGraceSweepSync();
  res.json({
    success: true,
    data: {
      hospital: {
        ...HOSPITAL,
        name: queueSettings.hospital_name,
        address: queueSettings.hospital_address,
        contact: queueSettings.hospital_contact,
      },
      storage: getDatabaseStatus(),
      total_departments: departments.length,
      active_departments: departments.filter((d) => d.is_active).length,
      total_staff: users.length,
      active_staff: users.filter((u) => u.is_active).length,
      total_tokens: tokens.length,
      active_tokens: tokens.filter((t) => ACTIVE_STATUSES.has(t.queue_status)).length,
      recent_audits: auditLogs.slice(0, 12),
    },
  });
});

app.get('/api/v1/admin/doctors', requireRoles('Admin'), (_req, res) => {
  const list = users
    .filter((u) => u.role === 'Doctor')
    .map((u) => {
      const dept = departments.find((d) => d.id === u.department_id);
      const docTokens = tokens.filter((t) => t.doctor_id === u.id || (t.department_id === u.department_id && !t.doctor_id));
      return {
        ...sanitizeUser(u),
        user_id: u.id,
        department_name: dept?.name ?? 'Unassigned',
        waiting_count: docTokens.filter((t) => t.queue_status === 'Waiting').length,
        active_count: docTokens.filter((t) => ACTIVE_STATUSES.has(t.queue_status)).length,
        appointments_count: appointments.filter((a) => a.doctor_id === u.id && a.status !== 'Cancelled').length,
      };
    });
  res.json({ success: true, data: list });
});

const createDoctorSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(MIN_STAFF_PASSWORD_LENGTH).max(128),
  department_id: z.string().min(1),
  designation: z.string().trim().min(2).max(80),
  specialization: z.string().trim().min(2).max(100).optional(),
  schedule_summary: z.string().trim().max(120).optional(),
  room_label: z.string().trim().max(60).optional(),
  phone: z.string().trim().max(24).optional(),
  availability_status: z.enum(['Available', 'In Clinic', 'On Break', 'Off Duty']).optional(),
});

app.post('/api/v1/admin/doctors', requireRoles('Admin'), (req: AuthedRequest, res) => {
  const parsed = createDoctorSchema.safeParse(req.body);
  if (!parsed.success || !isStrongStaffPassword(parsed.data?.password ?? '')) {
    return apiError(
      res,
      400,
      'VALIDATION_ERROR',
      `Please provide valid doctor details (password must be at least ${MIN_STAFF_PASSWORD_LENGTH} characters).`,
    );
  }
  const email = parsed.data.email.toLowerCase();
  if (users.some((u) => u.email === email)) {
    return apiError(res, 409, 'EMAIL_EXISTS', 'An account with this email already exists.');
  }
  const dept = departments.find((d) => d.id === parsed.data.department_id);
  if (!dept) {
    return apiError(res, 404, 'DEPARTMENT_NOT_FOUND', 'Selected department does not exist.');
  }
  const { salt, hash } = hashPassword(parsed.data.password);
  const newDoc: StoredUser = {
    id: getDatabaseStatus().mode === 'postgres' ? crypto.randomUUID() : nextId('usr'),
    name: parsed.data.name,
    email,
    password_salt: salt,
    password_hash: hash,
    role: 'Doctor',
    access_role: 'Doctor',
    designation: parsed.data.designation,
    specialization: parsed.data.specialization || parsed.data.designation,
    schedule_summary: parsed.data.schedule_summary || 'Mon–Sat · 09:00 AM – 04:00 PM',
    availability_status: parsed.data.availability_status ?? 'Available',
    department_id: dept.id,
    room_label: parsed.data.room_label || dept.floor_room,
    phone: parsed.data.phone || undefined,
    is_active: true,
    created_at: new Date().toISOString(),
    is_demo: false,
  };
  users.push(newDoc);
  if (getDatabaseStatus().mode === 'postgres') {
    void pgPersistStaffUser(newDoc, HOSPITAL.id);
  }
  recordAudit(req.user!, `Added doctor ${newDoc.name} to ${dept.name}`, 'Doctor', newDoc.id);
  broadcastQueueEvent({ type: 'staff:updated', department_id: dept.id });
  res.status(201).json({ success: true, data: { ...sanitizeUser(newDoc), user_id: newDoc.id, created_at: newDoc.created_at } });
});

app.get('/api/v1/admin/staff', requireRoles('Admin'), (_req, res) => {
  const list = users.map((u) => ({
    ...sanitizeUser(u),
    user_id: u.id,
    created_at: u.created_at,
  }));
  res.json({ success: true, data: list });
});

const createStaffSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(MIN_STAFF_PASSWORD_LENGTH).max(128),
  role: z.enum(['Receptionist', 'Doctor', 'Admin']),
  access_role: z
    .enum([
      'Super Admin',
      'Hospital Admin',
      'Receptionist',
      'Doctor',
      'Queue Manager',
      'Emergency Staff',
    ])
    .optional(),
  designation: z.string().trim().min(2).max(80),
  specialization: z.string().trim().max(100).optional(),
  schedule_summary: z.string().trim().max(120).optional(),
  room_label: z.string().trim().max(60).optional(),
  phone: z.string().trim().max(24).optional(),
  department_id: z.string().nullable().optional(),
  availability_status: z.enum(['Available', 'In Clinic', 'On Break', 'Off Duty']).optional(),
});

app.post('/api/v1/admin/staff', requireRoles('Admin'), (req: AuthedRequest, res) => {
  const parsed = createStaffSchema.safeParse(req.body);
  if (!parsed.success || !isStrongStaffPassword(parsed.data?.password ?? '')) {
    return apiError(
      res,
      400,
      'VALIDATION_ERROR',
      `Please provide valid staff details (password must be at least ${MIN_STAFF_PASSWORD_LENGTH} characters).`,
    );
  }
  const email = parsed.data.email.toLowerCase();
  if (users.some((u) => u.email === email)) {
    return apiError(res, 409, 'EMAIL_EXISTS', 'A staff account with this email already exists.');
  }
  if (parsed.data.role === 'Doctor' && !parsed.data.department_id) {
    return apiError(res, 400, 'DEPARTMENT_REQUIRED', 'Doctors must be assigned to a department.');
  }
  if (parsed.data.department_id && !departments.some((d) => d.id === parsed.data.department_id)) {
    return apiError(res, 404, 'DEPARTMENT_NOT_FOUND', 'Selected department does not exist.');
  }
  const derivedAccessRole: AccessRole =
    parsed.data.access_role ??
    (parsed.data.role === 'Admin'
      ? 'Hospital Admin'
      : parsed.data.role === 'Doctor'
        ? 'Doctor'
        : 'Receptionist');
  const { salt, hash } = hashPassword(parsed.data.password);
  const newUser: StoredUser = {
    id: getDatabaseStatus().mode === 'postgres' ? crypto.randomUUID() : nextId('usr'),
    name: parsed.data.name,
    email,
    password_salt: salt,
    password_hash: hash,
    role: parsed.data.role,
    access_role: derivedAccessRole,
    designation: parsed.data.designation,
    specialization: parsed.data.specialization || undefined,
    schedule_summary: parsed.data.schedule_summary || undefined,
    room_label: parsed.data.room_label || undefined,
    phone: parsed.data.phone || undefined,
    availability_status: parsed.data.availability_status ?? 'Available',
    department_id: parsed.data.department_id || null,
    is_active: true,
    created_at: new Date().toISOString(),
    is_demo: false,
  };
  users.push(newUser);
  if (getDatabaseStatus().mode === 'postgres') {
    void pgPersistStaffUser(newUser, HOSPITAL.id);
  }
  recordAudit(req.user!, `Added staff account ${newUser.name} (${newUser.access_role})`, 'Staff', newUser.id);
  broadcastQueueEvent({ type: 'staff:updated', department_id: newUser.department_id });
  res.status(201).json({
    success: true,
    data: { ...sanitizeUser(newUser), user_id: newUser.id, created_at: newUser.created_at },
  });
});

const patchStaffSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  role: z.enum(['Receptionist', 'Doctor', 'Admin']).optional(),
  access_role: z
    .enum([
      'Super Admin',
      'Hospital Admin',
      'Receptionist',
      'Doctor',
      'Queue Manager',
      'Emergency Staff',
    ])
    .optional(),
  department_id: z.string().nullable().optional(),
  designation: z.string().trim().min(2).max(80).optional(),
  specialization: z.string().trim().max(100).nullable().optional(),
  schedule_summary: z.string().trim().max(120).nullable().optional(),
  room_label: z.string().trim().max(60).nullable().optional(),
  phone: z.string().trim().max(24).nullable().optional(),
  availability_status: z.enum(['Available', 'In Clinic', 'On Break', 'Off Duty']).optional(),
  is_active: z.boolean().optional(),
});

function handlePatchStaff(req: AuthedRequest, res: Response) {
  const target = users.find((u) => u.id === req.params.id);
  if (!target) return apiError(res, 404, 'NOT_FOUND', 'Staff record not found.');
  const parsed = patchStaffSchema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, 'VALIDATION_ERROR', 'Invalid staff update payload.');
  const d = parsed.data;
  if (d.name !== undefined) target.name = d.name;
  if (d.role !== undefined) target.role = d.role;
  if (d.access_role !== undefined) target.access_role = d.access_role;
  if (d.department_id !== undefined) target.department_id = d.department_id || null;
  if (d.designation !== undefined) target.designation = d.designation;
  if (d.specialization !== undefined) target.specialization = d.specialization || undefined;
  if (d.schedule_summary !== undefined) target.schedule_summary = d.schedule_summary || undefined;
  if (d.room_label !== undefined) target.room_label = d.room_label || undefined;
  if (d.phone !== undefined) target.phone = d.phone || undefined;
  if (d.availability_status !== undefined) target.availability_status = d.availability_status;
  if (d.is_active !== undefined) target.is_active = d.is_active;
  void pgPersistStaffAvailability(target);
  recordAudit(req.user!, `Updated staff record for ${target.name}`, 'Staff', target.id);
  broadcastQueueEvent({ type: 'staff:updated', department_id: target.department_id });
  res.json({
    success: true,
    data: { ...sanitizeUser(target), user_id: target.id, created_at: target.created_at },
  });
}

app.patch('/api/v1/admin/staff/:id', requireRoles('Admin'), handlePatchStaff);
app.patch('/api/v1/admin/doctors/:id', requireRoles('Admin'), handlePatchStaff);

app.get('/api/v1/admin/departments', requireRoles('Admin'), (_req, res) => {
  res.json({ success: true, data: departments.map(getDeptSummary) });
});

const createDeptSchema = z.object({
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().min(1).max(4).transform((s) => s.toUpperCase()),
  floor_room: z.string().trim().min(2).max(80),
  location_code: z.string().trim().min(2).max(16).optional(),
  description: z.string().trim().min(4).max(240),
  avg_consultation_mins: z.coerce.number().int().min(3).max(60),
});

app.post('/api/v1/admin/departments', requireRoles('Admin'), (req: AuthedRequest, res) => {
  const parsed = createDeptSchema.safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'Please fill out all department fields properly.');
  }
  if (departments.some((d) => d.code === parsed.data.code)) {
    return apiError(res, 409, 'CODE_EXISTS', `Department code "${parsed.data.code}" is already in use.`);
  }
  const dept: StoredDepartment = {
    id: nextEntityId('dept', getDatabaseStatus().mode === 'postgres'),
    hospital_id: HOSPITAL.id,
    name: parsed.data.name,
    code: parsed.data.code,
    floor_room: parsed.data.floor_room,
    location_code: parsed.data.location_code?.toUpperCase() || 'REC-01',
    description: parsed.data.description,
    avg_consultation_mins: parsed.data.avg_consultation_mins,
    is_active: true,
    last_token_seq: 0,
    is_demo: false,
  };
  departments.push(dept);
  void pgPersistDepartment(dept);
  recordAudit(req.user!, `Created department ${dept.name} (${dept.code})`, 'Department', dept.id);
  broadcastQueueEvent({ type: 'department:updated', department_id: dept.id });
  res.status(201).json({ success: true, data: getDeptSummary(dept) });
});

const patchDeptSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  code: z.string().trim().min(1).max(4).transform((s) => s.toUpperCase()).optional(),
  floor_room: z.string().trim().min(2).max(80).optional(),
  location_code: z.string().trim().min(2).max(16).optional(),
  description: z.string().trim().min(4).max(240).optional(),
  avg_consultation_mins: z.coerce.number().int().min(3).max(60).optional(),
  is_active: z.boolean().optional(),
});

app.patch('/api/v1/admin/departments/:id', requireRoles('Admin'), (req: AuthedRequest, res) => {
  const dept = departments.find((d) => d.id === req.params.id);
  if (!dept) return apiError(res, 404, 'NOT_FOUND', 'Department not found.');
  const parsed = patchDeptSchema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, 'VALIDATION_ERROR', 'Invalid department update values.');
  if (parsed.data.code && parsed.data.code !== dept.code && departments.some((d) => d.code === parsed.data.code)) {
    return apiError(res, 409, 'CODE_EXISTS', `Department code "${parsed.data.code}" is already in use.`);
  }
  if (parsed.data.name !== undefined) dept.name = parsed.data.name;
  if (parsed.data.code !== undefined) dept.code = parsed.data.code;
  if (parsed.data.floor_room !== undefined) dept.floor_room = parsed.data.floor_room;
  if (parsed.data.location_code !== undefined) dept.location_code = parsed.data.location_code.toUpperCase();
  if (parsed.data.description !== undefined) dept.description = parsed.data.description;
  if (parsed.data.avg_consultation_mins !== undefined) dept.avg_consultation_mins = parsed.data.avg_consultation_mins;
  if (parsed.data.is_active !== undefined) dept.is_active = parsed.data.is_active;
  void pgPersistDepartment(dept);
  recordAudit(req.user!, `Updated department ${dept.name}`, 'Department', dept.id);
  broadcastQueueEvent({ type: 'department:updated', department_id: dept.id });
  res.json({ success: true, data: getDeptSummary(dept) });
});

// =====================================================================
// APPOINTMENTS APIs (/api/v1/appointments)
// =====================================================================
function formatAppointment(apt: StoredAppointment) {
  const dept = departments.find((d) => d.id === apt.department_id);
  const doc = apt.doctor_id ? users.find((u) => u.id === apt.doctor_id) : null;
  const tok = apt.linked_token_id ? tokens.find((t) => t.id === apt.linked_token_id) : null;
  const pat = patients.find((p) => p.id === apt.patient_id);
  return {
    ...apt,
    patient_name: pat?.full_name ?? 'Walk-in Patient',
    patient_reference: pat?.patient_reference ?? 'PT-0000',
    patient_phone: pat?.phone ?? undefined,
    department_name: dept?.name ?? 'Unknown Department',
    doctor_name: doc?.name ?? null,
    linked_token_number: tok?.token_number ?? null,
  };
}

app.get('/api/v1/appointments', requireRoles('Receptionist', 'Doctor', 'Admin'), (req: AuthedRequest, res) => {
  const user = req.user!;
  const statusFilter = req.query.status ? String(req.query.status).trim() : '';
  const deptId = req.query.department_id ? String(req.query.department_id).trim() : '';
  const docId = req.query.doctor_id ? String(req.query.doctor_id).trim() : '';
  const q = String(req.query.q ?? '').trim().toLowerCase();

  const list = appointments
    .filter((a) => {
      if (user.role === 'Doctor' && a.department_id !== user.department_id) return false;
      if (deptId && a.department_id !== deptId) return false;
      if (docId && a.doctor_id !== docId) return false;
      if (statusFilter && a.status !== statusFilter) return false;
      if (q) {
        const pat = patients.find((p) => p.id === a.patient_id);
        const hay = `${pat?.full_name ?? ''} ${pat?.phone ?? ''} ${a.reason ?? ''} ${a.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .map(formatAppointment)
    .sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime());

  res.json({ success: true, data: list });
});

const createAppointmentSchema = z.object({
  patient_id: z.string().optional(),
  patient_name: z.string().trim().min(2).max(100),
  patient_phone: z.string().trim().max(24).optional(),
  age: z.coerce.number().int().min(0).max(120).optional(),
  department_id: z.string().min(1),
  doctor_id: z.string().nullable().optional(),
  scheduled_at: z.string().min(4),
  reason: z.string().trim().min(2).max(200),
  notes: z.string().trim().max(300).optional(),
});

app.post('/api/v1/appointments', requireRoles('Receptionist', 'Doctor', 'Admin'), (req: AuthedRequest, res) => {
  const parsed = createAppointmentSchema.safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'Please provide valid appointment details.');
  }
  const dept = departments.find((d) => d.id === parsed.data.department_id && d.is_active);
  if (!dept) return apiError(res, 404, 'DEPARTMENT_NOT_FOUND', 'Department not found or inactive.');
  if (req.user!.role === 'Doctor' && req.user!.department_id !== dept.id) {
    return apiError(res, 403, 'DEPARTMENT_FORBIDDEN', 'Doctors can only schedule appointments for their assigned department.');
  }

  let patientId = parsed.data.patient_id ?? '';
  if (!patientId || !patients.some((p) => p.id === patientId)) {
    const newPat = {
      id: nextEntityId('pat', getDatabaseStatus().mode === 'postgres'),
      patient_reference: getNextPatientReference(),
      full_name: parsed.data.patient_name,
      age: parsed.data.age ?? 32,
      phone: parsed.data.patient_phone || '+91 98000 00000',
      visit_reason: parsed.data.reason,
      created_at: new Date().toISOString(),
      is_demo: false,
    };
    patients.unshift(newPat);
    void pgPersistPatient(newPat);
    patientId = newPat.id;
  }

  const parsedDate = new Date(parsed.data.scheduled_at);
  const scheduledIso = Number.isNaN(parsedDate.getTime()) ? new Date().toISOString() : parsedDate.toISOString();
  const nowIso = new Date().toISOString();

  const apt: StoredAppointment = {
    id: nextId('apt'),
    hospital_id: HOSPITAL.id,
    patient_id: patientId,
    department_id: dept.id,
    doctor_id: parsed.data.doctor_id || null,
    scheduled_at: scheduledIso,
    reason: parsed.data.reason,
    status: 'Scheduled',
    notes: parsed.data.notes || undefined,
    linked_token_id: null,
    is_demo: false,
    created_at: nowIso,
    updated_at: nowIso,
  };
  appointments.unshift(apt);
  void pgPersistAppointment(apt);
  recordAudit(req.user!, `Scheduled appointment for ${parsed.data.patient_name} (${dept.name})`, 'Appointment', apt.id);
  broadcastQueueEvent({ type: 'appointment:updated', department_id: dept.id });
  res.status(201).json({ success: true, data: formatAppointment(apt) });
});

const patchAppointmentSchema = z.object({
  status: z.enum(['Scheduled', 'Checked In', 'Completed', 'Cancelled', 'No Show']).optional(),
  scheduled_at: z.string().optional(),
  notes: z.string().trim().max(300).optional(),
  check_in_token: z.boolean().optional(),
});

app.patch('/api/v1/appointments/:id', requireRoles('Receptionist', 'Doctor', 'Admin'), async (req: AuthedRequest, res) => {
  const apt = appointments.find((a) => a.id === req.params.id);
  if (!apt) return apiError(res, 404, 'NOT_FOUND', 'Appointment not found.');
  const user = req.user!;
  if (user.role === 'Doctor' && user.department_id !== apt.department_id) {
    return apiError(res, 403, 'DEPARTMENT_FORBIDDEN', 'Doctors can only update appointments in their assigned department.');
  }
  const parsed = patchAppointmentSchema.safeParse(req.body);
  if (!parsed.success) return apiError(res, 400, 'VALIDATION_ERROR', 'Invalid appointment update payload.');

  let issuedToken: ReturnType<typeof formatToken> | null = null;
  let trackingTokenRaw: string | null = null;

  await queueMutex.run(() => {
    if (parsed.data.status !== undefined) apt.status = parsed.data.status as AppointmentStatus;
    if (parsed.data.scheduled_at !== undefined) {
      const dt = new Date(parsed.data.scheduled_at);
      if (!Number.isNaN(dt.getTime())) apt.scheduled_at = dt.toISOString();
    }
    if (parsed.data.notes !== undefined) apt.notes = parsed.data.notes || undefined;

    if (parsed.data.check_in_token && !apt.linked_token_id) {
      const dept = departments.find((d) => d.id === apt.department_id);
      if (dept) {
        const resTok = issueTokenInternal({
          dept,
          patientId: apt.patient_id,
          doctorId: apt.doctor_id,
          priority: 'Standard',
          source: 'Reception',
          actorLabel: `${user.name} (Appointment Check-in)`,
          isDemo: apt.is_demo,
        });
        apt.linked_token_id = resTok.token.id;
        apt.status = 'Checked In';
        issuedToken = formatToken(resTok.token, true);
        trackingTokenRaw = resTok.trackingTokenRaw;
        void pgPersistQueueTokenInsert({
          ...resTok.token,
          priority_weight: priorityRules.weights[resolvePriorityCategory(resTok.token)],
        });
        broadcastQueueEvent({
          type: 'token:created',
          department_id: dept.id,
          token_number: resTok.token.token_number,
          queue_status: resTok.token.queue_status,
        });
      }
    }
  });

  void pgPersistAppointmentStatus(apt);
  recordAudit(user, `Updated appointment ${apt.id} (${apt.status})`, 'Appointment', apt.id);
  broadcastQueueEvent({ type: 'appointment:updated', department_id: apt.department_id });

  res.json({
    success: true,
    data: {
      ...formatAppointment(apt),
      ...(issuedToken ? { issued_token: issuedToken, tracking_token: trackingTokenRaw } : {}),
    },
  });
});

app.get('/api/v1/admin/locations', requireRoles('Admin'), (_req, res) => {
  res.json({ success: true, data: hospitalLocations });
});

const createLocationSchema = z.object({
  code: z.string().trim().min(3).max(10).transform((s) => s.toUpperCase()),
  name: z.string().trim().min(2).max(80),
  category: z.enum(['Entrance', 'Department', 'Diagnostics', 'Emergency', 'Amenity', 'Transit', 'Ward']),
  floor_number: z.coerce.number().int().min(0).max(2),
  description: z.string().trim().min(4).max(200),
});

app.post('/api/v1/admin/locations', requireRoles('Admin'), (req: AuthedRequest, res) => {
  const parsed = createLocationSchema.safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'Please enter valid facility details.');
  }
  if (hospitalLocations.some((l) => l.code === parsed.data.code)) {
    return apiError(res, 409, 'CODE_EXISTS', `Location code "${parsed.data.code}" already exists.`);
  }
  const floor = hospitalFloors.find((f) => f.floor_number === parsed.data.floor_number)!;
  const newLoc: StoredLocation = {
    code: parsed.data.code,
    name: parsed.data.name,
    category: parsed.data.category,
    floor_number: parsed.data.floor_number,
    floor_label: floor.label,
    x: 455,
    y: 485,
    description: parsed.data.description,
    is_accessible: true,
  };
  hospitalLocations.push(newLoc);
  const anchor = parsed.data.floor_number === 0 ? 'LFT-01' : parsed.data.floor_number === 1 ? 'LFT-02' : 'LFT-03';
  navigationEdges.push({
    from_code: anchor,
    to_code: newLoc.code,
    weight: 16,
    corridor_label: 'Added Facility Link',
  });
  recordAudit(req.user!, `Added hospital facility ${newLoc.name} (${newLoc.code})`, 'Location', newLoc.code);
  res.status(201).json({ success: true, data: newLoc });
});

app.get('/api/v1/admin/audit-logs', requireRoles('Admin'), (_req, res) => {
  res.json({ success: true, data: auditLogs.slice(0, 60) });
});

// =====================================================================
// ANALYTICS APIs (/api/v1/analytics)
// =====================================================================
app.get('/api/v1/analytics/overview', requireRoles('Admin', 'Doctor', 'Receptionist'), (req: AuthedRequest, res) => {
  applyGraceSweepSync();
  const scoped =
    req.user!.role === 'Doctor'
      ? tokens.filter((t) => t.department_id === req.user!.department_id)
      : tokens;

  const noShows = scoped.filter((t) => t.queue_status === 'No Show').length;
  const skipped = scoped.filter((t) => t.queue_status === 'Skipped').length;
  const cancelled = scoped.filter((t) => t.queue_status === 'Cancelled').length;

  res.json({
    success: true,
    data: {
      is_demo_data: getDatabaseStatus().mode !== 'postgres',
      total_registrations_today: scoped.length,
      active_tokens: scoped.filter((t) => ACTIVE_STATUSES.has(t.queue_status)).length,
      waiting_tokens: scoped.filter((t) => t.queue_status === 'Waiting').length,
      completed_consultations: scoped.filter((t) => t.queue_status === 'Completed').length,
      skipped_tokens: skipped,
      no_show_tokens: noShows,
      cancelled_or_no_show: noShows + cancelled,
      avg_wait_mins: computeAvgWaitMins(scoped),
      avg_consultation_mins: computeAvgConsultMins(scoped),
    },
  });
});

app.get('/api/v1/analytics/departments', requireRoles('Admin', 'Receptionist'), (_req, res) => {
  applyGraceSweepSync();
  const rows = departments.map((d) => {
    const dt = tokens.filter((t) => t.department_id === d.id);
    const noShows = dt.filter((t) => t.queue_status === 'No Show').length;
    const cancelled = dt.filter((t) => t.queue_status === 'Cancelled').length;
    return {
      department_id: d.id,
      department_name: d.name,
      department_code: d.code,
      total_registered: dt.length,
      active_tokens: dt.filter((t) => ACTIVE_STATUSES.has(t.queue_status)).length,
      waiting_tokens: dt.filter((t) => t.queue_status === 'Waiting').length,
      completed_consultations: dt.filter((t) => t.queue_status === 'Completed').length,
      no_show_tokens: noShows,
      cancelled_or_no_show: noShows + cancelled,
      avg_wait_mins: computeAvgWaitMins(dt),
      avg_consultation_mins: computeAvgConsultMins(dt) || d.avg_consultation_mins,
    };
  });
  res.json({ success: true, data: rows });
});

app.get('/api/v1/analytics/patient-flow', requireRoles('Admin', 'Receptionist', 'Doctor'), (_req, res) => {
  const liveTotal = tokens.length;
  const liveCompleted = tokens.filter((t) => t.queue_status === 'Completed').length;
  const hourly = [
    ...historicalHourlyFlow,
    {
      hour: 'Now',
      registrations: Math.max(8, liveTotal - 10),
      completed: Math.max(4, liveCompleted),
      avg_wait_mins: computeAvgWaitMins(tokens) || 12,
    },
  ];
  res.json({
    success: true,
    data: {
      is_demo_data: getDatabaseStatus().mode !== 'postgres',
      hourly,
      daily: historicalWeeklyFlow,
    },
  });
});

// =====================================================================
// P1 SMART QUEUE: WORKLOAD, PEAK HOURS, PRIORITY RULES & REASSIGNMENT
// =====================================================================
app.get('/api/v1/analytics/workload', requireRoles('Admin', 'Receptionist', 'Doctor'), (_req, res) => {
  applyGraceSweepSync();
  const doctors = users.filter((u) => u.role === 'Doctor');
  res.json({
    success: true,
    data: computeDoctorWorkloads({
      doctors,
      departments,
      tokens,
    }),
  });
});

app.get('/api/v1/analytics/peak-hours', requireRoles('Admin', 'Receptionist', 'Doctor'), (req: AuthedRequest, res) => {
  applyGraceSweepSync();
  const scopedDepts =
    req.user!.role === 'Doctor' && req.user!.department_id
      ? departments.filter((d) => d.id === req.user!.department_id)
      : departments;
  const deptIds = new Set(scopedDepts.map((d) => d.id));
  const scopedTokens = tokens.filter((t) => deptIds.has(t.department_id));
  res.json({
    success: true,
    data: detectPeakHours({
      tokens: scopedTokens,
      departments: scopedDepts,
    }),
  });
});

app.get('/api/v1/settings/priority-rules', requireRoles('Admin', 'Doctor', 'Receptionist'), (_req, res) => {
  res.json({ success: true, data: priorityRules });
});

const patchPriorityRulesSchema = z.object({
  fairness_wait_threshold_mins: z.coerce.number().int().min(5).max(360).optional(),
  fairness_boost_per_min: z.coerce.number().min(0).max(20).optional(),
  fairness_max_boost: z.coerce.number().int().min(0).max(500).optional(),
  weights: z
    .object({
      Emergency: z.coerce.number().int().min(50).max(500).optional(),
      Maternity: z.coerce.number().int().min(0).max(400).optional(),
      'Senior Citizen': z.coerce.number().int().min(0).max(400).optional(),
      Pediatric: z.coerce.number().int().min(0).max(400).optional(),
      Priority: z.coerce.number().int().min(0).max(400).optional(),
      Standard: z.coerce.number().int().min(0).max(100).optional(),
    })
    .optional(),
});

app.patch('/api/v1/settings/priority-rules', requireRoles('Admin'), (req: AuthedRequest, res) => {
  const parsed = patchPriorityRulesSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'Invalid priority rules configuration.');
  }
  const d = parsed.data;
  if (d.fairness_wait_threshold_mins !== undefined) {
    priorityRules.fairness_wait_threshold_mins = d.fairness_wait_threshold_mins;
  }
  if (d.fairness_boost_per_min !== undefined) {
    priorityRules.fairness_boost_per_min = d.fairness_boost_per_min;
  }
  if (d.fairness_max_boost !== undefined) {
    priorityRules.fairness_max_boost = d.fairness_max_boost;
  }
  if (d.weights) {
    Object.assign(priorityRules.weights, d.weights);
  }
  void pgPersistPriorityRules(HOSPITAL.id, priorityRules);
  recordAudit(req.user!, 'Updated configurable priority queue rules', 'Settings', 'priority-rules');
  broadcastQueueEvent({ type: 'settings:updated', reason: 'priority_rules_updated' });
  res.json({ success: true, data: priorityRules });
});

const reassignSchema = z.object({
  doctor_id: z.string().trim().min(1).nullable().optional(),
  reason: z.string().trim().min(2).max(200).optional(),
});

function executeReassignment(params: {
  actor: StoredUser;
  token: StoredToken;
  targetDoctorId: string | null;
  reason: string;
}) {
  const doctors = users.filter((u) => u.role === 'Doctor');
  const chosen = params.targetDoctorId
    ? doctors.find((d) => d.id === params.targetDoctorId && d.is_active)
    : findBestReplacementDoctor({
        departmentId: params.token.department_id,
        excludeDoctorId: params.token.doctor_id,
        doctors,
        tokens,
      });

  if (!chosen) {
    return {
      ok: false as const,
      status: 409,
      code: 'NO_AVAILABLE_DOCTOR',
      message: 'No available active doctor found in the same department.',
    };
  }
  if (chosen.department_id !== params.token.department_id) {
    return {
      ok: false as const,
      status: 409,
      code: 'CROSS_DEPARTMENT_FORBIDDEN',
      message: 'Reassignment must remain within the same department.',
    };
  }
  if (params.token.doctor_id === chosen.id) {
    return {
      ok: false as const,
      status: 409,
      code: 'DUPLICATE_ASSIGNMENT',
      message: 'Token is already assigned to this doctor.',
    };
  }

  const prevDoc = users.find((u) => u.id === params.token.doctor_id);
  const nowIso = new Date().toISOString();
  const prevDocId = params.token.doctor_id;
  params.token.doctor_id = chosen.id;

  const note = `${params.reason} (${prevDoc?.name ?? 'Unassigned'} → ${chosen.name})`;
  statusHistory.push({
    id: nextId('hist'),
    token_id: params.token.id,
    previous_status: params.token.queue_status,
    new_status: params.token.queue_status,
    changed_by_name: `${params.actor.name} (${params.actor.role})`,
    note,
    changed_at: nowIso,
  });

  const reassignmentRecord = {
    id: nextId('reas'),
    token_id: params.token.id,
    department_id: params.token.department_id,
    from_doctor_id: prevDocId,
    to_doctor_id: chosen.id,
    reason: params.reason,
    reassigned_by_id: params.actor.id,
    reassigned_by_name: params.actor.name,
    created_at: nowIso,
  };
  queueReassignments.unshift(reassignmentRecord);
  if (isUuid(params.token.id) && isUuid(chosen.id)) {
    void pgReassignTokenTransactional({
      reassignmentId: reassignmentRecord.id,
      tokenId: params.token.id,
      targetDoctorId: chosen.id,
      reason: params.reason,
      actorId: params.actor.id,
      actorName: params.actor.name,
      createdAt: nowIso,
    }).then((pgRes) => {
      if (!pgRes.ok && pgRes.code !== 'NO_POOL' && pgRes.code !== 'INVALID_UUID') {
        console.warn(`[PG Reassign] Rolled back (${pgRes.code}): ${pgRes.error}`);
      }
    });
  }

  void pgPersistTokenStatus({
    ...params.token,
    priority_weight: priorityRules.weights[resolvePriorityCategory(params.token)],
  });
  void createAndDispatchNotification({
    recipientRole: 'Patient',
    recipientId: params.token.patient_id,
    departmentId: params.token.department_id,
    tokenId: params.token.id,
    tokenNumber: params.token.token_number,
    title: `Token ${params.token.token_number} reassigned`,
    body: `Your consultation has been reassigned to ${chosen.name} in the same department.`,
    kind: 'reassignment',
    url: `/track/${encodeURIComponent(params.token.token_number)}`,
  });

  recordAudit(
    params.actor,
    `Reassigned token ${params.token.token_number} from ${prevDoc?.name ?? 'Unassigned'} to ${chosen.name}`,
    'QueueToken',
    params.token.id,
  );
  broadcastQueueEvent({
    type: 'queue:updated',
    department_id: params.token.department_id,
    token_number: params.token.token_number,
    queue_status: params.token.queue_status,
    reason: 'doctor_reassigned',
  });

  return { ok: true as const, token: params.token, assigned_doctor: chosen.name };
}

app.post('/api/v1/queues/tokens/:id/reassign', requireRoles('Doctor', 'Receptionist', 'Admin'), async (req: AuthedRequest, res) => {
  const parsed = reassignSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'Invalid reassignment request.');
  }
  const out = await queueMutex.run(() => {
    const token = tokens.find((t) => t.id === req.params.id);
    if (!token) return { ok: false as const, status: 404, code: 'TOKEN_NOT_FOUND', message: 'Token not found.' };
    if (!ACTIVE_STATUSES.has(token.queue_status)) {
      return { ok: false as const, status: 409, code: 'TOKEN_CLOSED', message: 'Only active tokens can be reassigned.' };
    }
    if (req.user!.role === 'Doctor' && req.user!.department_id !== token.department_id) {
      return { ok: false as const, status: 403, code: 'DEPARTMENT_FORBIDDEN', message: 'Doctors can only reassign within their assigned department.' };
    }
    return executeReassignment({
      actor: req.user!,
      token,
      targetDoctorId: parsed.data.doctor_id ?? null,
      reason: parsed.data.reason || 'Authorized queue reassignment',
    });
  });

  if (!out.ok) return apiError(res, out.status, out.code, out.message);
  res.json({ success: true, data: formatToken(out.token, true) });
});

app.post('/api/v1/queues/doctors/:id/reassign-unavailable', requireRoles('Admin', 'Receptionist'), async (req: AuthedRequest, res) => {
  const doc = users.find((u) => u.id === req.params.id && u.role === 'Doctor');
  if (!doc || !doc.department_id) {
    return apiError(res, 404, 'DOCTOR_NOT_FOUND', 'Doctor not found.');
  }
  const reason = typeof req.body?.reason === 'string' && req.body.reason.trim()
    ? req.body.reason.trim().slice(0, 180)
    : `Doctor ${doc.availability_status || 'unavailable'}`;

  const out = await queueMutex.run(() => {
    const candidates = tokens.filter(
      (t) =>
        t.doctor_id === doc.id &&
        t.department_id === doc.department_id &&
        (t.queue_status === 'Waiting' || t.queue_status === 'Called'),
    );
    const token_numbers: string[] = [];
    let skipped_count = 0;
    for (const tok of candidates) {
      const r = executeReassignment({
        actor: req.user!,
        token: tok,
        targetDoctorId: null,
        reason,
      });
      if (r.ok) token_numbers.push(tok.token_number);
      else skipped_count += 1;
    }
    return { reassigned_count: token_numbers.length, skipped_count, token_numbers };
  });

  res.json({ success: true, data: out });
});

// Message read receipts (staff-side — enforces strict doctor-assignment scoping)
app.post('/api/v1/queues/tokens/:id/messages/read', requireRoles('Doctor', 'Receptionist', 'Admin'), (req: AuthedRequest, res) => {
  const token = tokens.find((t) => t.id === req.params.id || t.token_number.toUpperCase() === String(req.params.id).toUpperCase());
  if (!token) return apiError(res, 404, 'TOKEN_NOT_FOUND', 'Token not found.');
  if (!canDoctorAccessToken(req.user!, token)) {
    return apiError(
      res,
      403,
      req.user!.department_id !== token.department_id ? 'DEPARTMENT_FORBIDDEN' : 'DOCTOR_FORBIDDEN',
      req.user!.department_id !== token.department_id
        ? 'Cannot access another department.'
        : 'This conversation is assigned to another doctor.',
    );
  }
  const nowIso = new Date().toISOString();
  let updated = 0;
  for (const m of queueMessages) {
    if (m.token_id === token.id && m.sender_role === 'Patient' && !m.read_by_doctor) {
      m.read_by_doctor = true;
      m.read_at = m.read_at ?? nowIso;
      updated += 1;
    }
  }
  void pgMarkMessagesRead(token.id, req.user!.role === 'Admin' ? 'Admin' : 'Doctor');
  if (updated > 0) {
    broadcastQueueEvent({
      type: 'message:read',
      department_id: token.department_id,
      token_number: token.token_number,
      queue_status: token.queue_status,
      entity_id: token.id,
      reason: 'staff_read',
    });
  }
  res.json({ success: true, data: { updated } });
});

// =====================================================================
// APPOINTMENT REMINDERS (Duplicate-safe, truthful delivery tracking)
// =====================================================================
app.get('/api/v1/appointments/reminders', requireRoles('Receptionist', 'Doctor', 'Admin'), (_req, res) => {
  res.json({ success: true, data: appointmentReminders.slice(0, 100) });
});

app.post('/api/v1/appointments/:id/remind', requireRoles('Receptionist', 'Doctor', 'Admin'), async (req: AuthedRequest, res) => {
  const appt = appointments.find((a) => a.id === req.params.id);
  if (!appt) return apiError(res, 404, 'NOT_FOUND', 'Appointment not found.');
  if (req.user!.role === 'Doctor' && req.user!.department_id && appt.department_id !== req.user!.department_id) {
    return apiError(res, 403, 'DEPARTMENT_FORBIDDEN', 'Doctors can only send reminders for appointments in their assigned department.');
  }
  if (appt.status === 'Cancelled' || appt.status === 'Completed') {
    return apiError(res, 409, 'APPOINTMENT_CLOSED', 'Reminders cannot be sent for closed appointments.');
  }

  const windowKey: '24h' | '2h' | '30m' | 'manual' =
    req.body?.reminder_window === '24h' ||
    req.body?.reminder_window === '2h' ||
    req.body?.reminder_window === '30m'
      ? req.body.reminder_window
      : 'manual';

  // Duplicate prevention per appointment + reminder window
  const existing = appointmentReminders.find(
    (r) => r.appointment_id === appt.id && r.reminder_window === windowKey,
  );
  if (existing && windowKey !== 'manual') {
    return apiError(res, 409, 'DUPLICATE_REMINDER', `Reminder for "${windowKey}" window already exists.`);
  }

  const nowIso = new Date().toISOString();
  const dept = departments.find((d) => d.id === appt.department_id);
  const notifResult = await createAndDispatchNotification({
    recipientRole: 'Patient',
    recipientId: appt.patient_id,
    departmentId: appt.department_id,
    tokenId: appt.linked_token_id ?? null,
    title: `Appointment Reminder (${dept?.name ?? 'OPD'})`,
    body: `Upcoming appointment scheduled for ${new Date(appt.scheduled_at).toLocaleString()}.`,
    kind: 'appointment',
    url: '/',
  });

  const reminder = {
    id: nextId('rem'),
    appointment_id: appt.id,
    reminder_window: windowKey,
    scheduled_for: appt.scheduled_at,
    delivery_status: notifResult.delivery_status,
    channel:
      notifResult.delivery_status === 'submitted_to_provider'
        ? ('web_push' as const)
        : ('in_app' as const),
    error_message:
      notifResult.delivery_status === 'submitted_to_provider'
        ? null
        : notifResult.error_message,
    sent_at: nowIso,
    created_at: nowIso,
  };
  appointmentReminders.unshift(reminder);
  void pgPersistAppointmentReminder(reminder);
  recordAudit(req.user!, `Queued ${windowKey} reminder for appointment ${appt.id}`, 'AppointmentReminder', reminder.id);

  res.status(201).json({ success: true, data: reminder });
});

// =====================================================================
// NOTIFICATIONS, PREFERENCES & WEB PUSH INFRASTRUCTURE
// =====================================================================
function getOrCreateUserPreferences(user: Pick<StoredUser, 'id' | 'role'>) {
  const existing = notificationPreferences.get(user.id);
  if (existing) return existing;
  const fresh = {
    user_id: user.id,
    user_role: user.role,
    enabled: true,
    queue_updates: true,
    messages: true,
    appointments: true,
    reassignments: true,
    browser_push_enabled: false,
    updated_at: new Date().toISOString(),
  };
  notificationPreferences.set(user.id, fresh);
  return fresh;
}

async function createAndDispatchNotification(params: {
  recipientRole: UserRole;
  recipientId: string | null;
  departmentId?: string | null;
  tokenId?: string | null;
  tokenNumber?: string | null;
  title: string;
  body: string;
  kind: 'message' | 'status' | 'appointment' | 'reassignment' | 'system';
  url?: string;
}): Promise<{ delivery_status: DeliveryStatus; error_message: string | null }> {
  const nowIso = new Date().toISOString();
  let delivery_status: DeliveryStatus = 'saved_in_app';
  let error_message: string | null = null;

  if (params.recipientId) {
    const prefs = notificationPreferences.get(params.recipientId) ?? null;
    const activeSubs = listUserPushSubscriptions(params.recipientId).filter((s) => s.status === 'active');
    if (prefs && isPushAllowedByPreferences(params.kind, prefs) && activeSubs.length > 0) {
      const results = await dispatchWebPushToUser({
        userId: params.recipientId,
        title: params.title,
        body: params.body,
        url: params.url ?? '/',
        kind: params.kind,
        preferences: prefs,
        onSubscriptionUpdated: (sub) => {
          void pgPersistPushSubscription({
            id: sub.id,
            user_id: sub.user_id,
            user_role: sub.user_role,
            endpoint_hash: sub.endpoint_hash,
            endpoint: sub.endpoint,
            p256dh: sub.keys.p256dh,
            auth: sub.keys.auth,
            status: sub.status,
            failure_count: sub.failure_count,
            last_error: sub.last_error,
            created_at: sub.created_at,
            updated_at: sub.updated_at,
          });
        },
      });
      if (results.some((r) => r.delivery_status === 'submitted_to_provider')) {
        delivery_status = 'submitted_to_provider';
      } else if (results.some((r) => r.delivery_status === 'provider_not_configured')) {
        delivery_status = 'provider_not_configured';
        error_message = 'VAPID credentials are not configured; saved in-app only.';
      } else if (results.some((r) => r.delivery_status === 'expired_subscription')) {
        delivery_status = 'expired_subscription';
        error_message = 'Browser push subscription expired; please re-enable notifications.';
      } else if (results.some((r) => r.delivery_status === 'failed')) {
        delivery_status = 'failed';
        error_message = results.find((r) => r.error)?.error ?? 'Web Push dispatch failed.';
      }
    }
  }

  const notif = {
    id: nextId('notif'),
    recipient_role: params.recipientRole,
    recipient_id: params.recipientId,
    department_id: params.departmentId ?? null,
    token_id: params.tokenId ?? null,
    token_number: params.tokenNumber ?? null,
    title: params.title,
    body: params.body,
    kind: params.kind,
    delivery_status,
    is_read: false,
    created_at: nowIso,
  };
  notifications.unshift(notif);
  void pgPersistNotification(notif);
  return { delivery_status, error_message };
}

function getScopedUserNotifications(user: StoredUser) {
  if (user.role === 'Patient') {
    return notifications.filter((n) => n.recipient_role === 'Patient' && n.recipient_id === user.id);
  }
  if (user.role === 'Doctor') {
    return notifications.filter(
      (n) =>
        n.recipient_role === 'Doctor' &&
        (n.recipient_id === user.id || n.department_id === user.department_id),
    );
  }
  return notifications;
}

app.get('/api/v1/notifications', requireAuth, (req: AuthedRequest, res) => {
  res.json({ success: true, data: getScopedUserNotifications(req.user!).slice(0, 100) });
});

app.post('/api/v1/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
  const nowIso = new Date().toISOString();
  let updated = 0;
  for (const n of getScopedUserNotifications(req.user!)) {
    if (!n.is_read) {
      n.is_read = true;
      n.read_at = nowIso;
      updated += 1;
      void pgPersistNotification(n);
    }
  }
  res.json({ success: true, data: { updated } });
});

app.post('/api/v1/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
  const target = getScopedUserNotifications(req.user!).find((n) => n.id === req.params.id);
  if (!target) return apiError(res, 404, 'NOT_FOUND', 'Notification not found.');
  target.is_read = true;
  target.read_at = new Date().toISOString();
  void pgPersistNotification(target);
  res.json({ success: true, data: target });
});

app.get('/api/v1/notifications/preferences', requireAuth, (req: AuthedRequest, res) => {
  res.json({ success: true, data: getOrCreateUserPreferences(req.user!) });
});

const patchPrefsSchema = z.object({
  enabled: z.boolean().optional(),
  queue_updates: z.boolean().optional(),
  messages: z.boolean().optional(),
  appointments: z.boolean().optional(),
  reassignments: z.boolean().optional(),
  browser_push_enabled: z.boolean().optional(),
});

app.patch('/api/v1/notifications/preferences', requireAuth, (req: AuthedRequest, res) => {
  const parsed = patchPrefsSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'Invalid notification preferences.');
  }
  const prefs = getOrCreateUserPreferences(req.user!);
  Object.assign(prefs, parsed.data, { updated_at: new Date().toISOString() });
  void pgPersistNotificationPreferences(prefs);
  res.json({ success: true, data: prefs });
});

app.get('/api/v1/push/public-key', (_req, res) => {
  const status = getPublicPushStatus();
  res.json({
    success: true,
    data: { configured: status.configured, public_key: status.public_key },
  });
});

app.get('/api/v1/push/status', requireAuth, (req: AuthedRequest, res) => {
  const status = getPublicPushStatus();
  const mine = listUserPushSubscriptions(req.user!.id);
  res.json({
    success: true,
    data: {
      ...status,
      user_subscription_count: mine.filter((s) => s.status === 'active').length,
    },
  });
});

const pushSubscribeSchema = z.object({
  endpoint: z.string().trim().min(10).max(2000),
  keys: z.object({
    p256dh: z.string().trim().min(10).max(300),
    auth: z.string().trim().min(6).max(150),
  }),
});

app.post('/api/v1/push/subscribe', requireAuth, (req: AuthedRequest, res) => {
  const parsed = pushSubscribeSchema.safeParse(req.body);
  if (!parsed.success) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'Invalid push subscription payload.');
  }
  if (!isValidPushEndpoint(parsed.data.endpoint)) {
    return apiError(res, 400, 'INVALID_ENDPOINT', 'Push subscription endpoint must be a valid public HTTPS URL.');
  }
  if (!isValidPushKeys(parsed.data.keys)) {
    return apiError(res, 400, 'INVALID_KEYS', 'Push subscription encryption keys are invalid.');
  }
  const saved = savePushSubscription({
    userId: req.user!.id,
    userRole: req.user!.role,
    endpoint: parsed.data.endpoint,
    keys: parsed.data.keys,
  });
  void pgPersistPushSubscription({
    id: saved.id,
    user_id: saved.user_id,
    user_role: saved.user_role,
    endpoint_hash: saved.endpoint_hash,
    endpoint: saved.endpoint,
    p256dh: saved.keys.p256dh,
    auth: saved.keys.auth,
    status: saved.status,
    failure_count: saved.failure_count,
    last_error: saved.last_error,
    created_at: saved.created_at,
    updated_at: saved.updated_at,
  });
  res.status(201).json({
    success: true,
    data: { id: saved.id, status: saved.status, created_at: saved.created_at },
  });
});

app.delete('/api/v1/push/subscribe', requireAuth, (req: AuthedRequest, res) => {
  const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
  if (!endpoint) {
    return apiError(res, 400, 'VALIDATION_ERROR', 'Subscription endpoint is required.');
  }
  const removed = removePushSubscription(req.user!.id, endpoint);
  void pgDeletePushSubscription(req.user!.id, hashSubscriptionEndpoint(endpoint));
  res.json({ success: true, data: { removed } });
});

app.use('/api', (_req, res) => {
  apiError(res, 404, 'API_NOT_FOUND', 'API endpoint not found.');
});

// Safe global error handler — never leaks stack traces or internals
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[API Error]', err.message);
  if (res.headersSent) return;
  if ('type' in err && (err as { type?: string }).type === 'entity.parse.failed') {
    return apiError(res, 400, 'INVALID_JSON', 'Malformed JSON request body.');
  }
  return apiError(res, 500, 'INTERNAL_ERROR', 'An unexpected error occurred. Please try again.');
});

// =====================================================================
// FRONTEND SERVING & SOCIAL SHARE METADATA INJECTION
// =====================================================================
const OG_LANDSCAPE_PATH = '/assets/aistudio/og-landscape.jpg';
const OG_SQUARE_PATH = '/assets/aistudio/og-square.jpg';

function resolveSafeOrigin(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Fall through to validated request headers
    }
  }
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const proto = forwardedProto === 'https' || forwardedProto === 'http' ? forwardedProto : req.protocol;
  const safeProto = proto === 'https' || proto === 'http' ? proto : 'https';
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim();
  if (/^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(rawHost)) {
    return `${safeProto}://${rawHost}`;
  }
  return '';
}

function escapeHtmlAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function injectSocialMeta(html: string, req: Request): string {
  const origin = resolveSafeOrigin(req);
  if (!origin) return html;

  const landscapeUrl = `${origin}${OG_LANDSCAPE_PATH}`;
  const squareUrl = `${origin}${OG_SQUARE_PATH}`;
  const safePath = req.path.startsWith('/') ? req.path : '/';
  const canonicalUrl = `${origin}${safePath}`;
  const preferSquare =
    req.query.card === 'square' ||
    req.query.preview === 'square' ||
    req.path === '/square';

  const primary = preferSquare
    ? {
        url: squareUrl,
        width: '1024',
        height: '1024',
        alt: 'API Line Breaker — Smart Hospital Queue Management square preview',
        twitterCard: 'summary',
      }
    : {
        url: landscapeUrl,
        width: '1200',
        height: '630',
        alt: "API Line Breaker — Break the Queue. Not the Patient's Time.",
        twitterCard: 'summary_large_image',
      };

  const secondary = preferSquare
    ? {
        url: landscapeUrl,
        width: '1200',
        height: '630',
        alt: "API Line Breaker — Break the Queue. Not the Patient's Time.",
      }
    : {
        url: squareUrl,
        width: '1024',
        height: '1024',
        alt: 'API Line Breaker — Smart Hospital Queue Management square preview',
      };

  const isHttps = origin.startsWith('https://');
  const ogBlock = [
    `<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`,
    `<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`,
    `<meta property="og:image" content="${escapeHtmlAttr(primary.url)}" />`,
    ...(isHttps ? [`<meta property="og:image:secure_url" content="${escapeHtmlAttr(primary.url)}" />`] : []),
    `<meta property="og:image:type" content="image/jpeg" />`,
    `<meta property="og:image:width" content="${primary.width}" />`,
    `<meta property="og:image:height" content="${primary.height}" />`,
    `<meta property="og:image:alt" content="${escapeHtmlAttr(primary.alt)}" />`,
    `<meta property="og:image" content="${escapeHtmlAttr(secondary.url)}" />`,
    ...(isHttps ? [`<meta property="og:image:secure_url" content="${escapeHtmlAttr(secondary.url)}" />`] : []),
    `<meta property="og:image:type" content="image/jpeg" />`,
    `<meta property="og:image:width" content="${secondary.width}" />`,
    `<meta property="og:image:height" content="${secondary.height}" />`,
    `<meta property="og:image:alt" content="${escapeHtmlAttr(secondary.alt)}" />`,
    `<meta name="twitter:card" content="${primary.twitterCard}" />`,
    `<meta name="twitter:image" content="${escapeHtmlAttr(primary.url)}" />`,
    `<meta name="twitter:image:alt" content="${escapeHtmlAttr(primary.alt)}" />`,
  ].join('\n    ');

  let updated = html
    .replace(/<meta\s+property="og:url"[^>]*>\s*/i, '')
    .replace(/<link\s+rel="canonical"[^>]*>\s*/i, '')
    .replace(/<meta\s+property="og:image(?::[^"]+)?"[^>]*>\s*/gi, '')
    .replace(/<meta\s+name="twitter:card"[^>]*>\s*/i, '')
    .replace(/<meta\s+name="twitter:image(?::[^"]+)?"[^>]*>\s*/gi, '');

  if (/<meta\s+property="og:description"[^>]*>/i.test(updated)) {
    updated = updated.replace(
      /<meta\s+property="og:description"[^>]*>/i,
      (match) => `${match}\n    ${ogBlock}`
    );
  } else {
    updated = updated.replace(/<\/head>/i, `    ${ogBlock}\n  </head>`);
  }

  updated = updated
    .replaceAll(`"${OG_LANDSCAPE_PATH}"`, JSON.stringify(landscapeUrl))
    .replaceAll(`"${OG_SQUARE_PATH}"`, JSON.stringify(squareUrl));

  return updated;
}

function isHtmlPageRequest(req: Request): boolean {
  if (req.method !== 'GET') return false;
  if (req.path.startsWith('/api')) return false;
  if (req.path.startsWith('/assets/')) return false;
  if (req.path.startsWith('/@')) return false;
  if (req.path.startsWith('/src/')) return false;
  if (req.path.startsWith('/node_modules/')) return false;
  if (path.extname(req.path)) return false;
  const accept = String(req.headers.accept || '');
  return accept.includes('text/html') || accept === '*/*' || accept === '';
}

async function hydrateRuntimeFromPostgres(): Promise<void> {
  const cleanedSessions = await pgDeleteExpiredSessions();
  const hospRes = await pgResolveActiveHospital();
  if (hospRes.ok && hospRes.data) {
    HOSPITAL.id = hospRes.data.id;
    if (hospRes.data.name) HOSPITAL.name = hospRes.data.name;
    if (hospRes.data.address) HOSPITAL.address = hospRes.data.address;
    if (hospRes.data.contact) HOSPITAL.contact = hospRes.data.contact;
  }
  const [
    deptRes,
    staffRes,
    patRes,
    tokRes,
    apptRes,
    settingsRes,
    rulesRes,
    notifRes,
    prefsRes,
    pushRes,
    remRes,
    auditRes,
    reassignRes,
    msgRes,
    eventRes,
  ] = await Promise.all([
    pgLoadDepartments(HOSPITAL.id),
    pgLoadStaffUsers(HOSPITAL.id),
    pgLoadPatients(),
    pgLoadQueueTokens(HOSPITAL.id),
    pgLoadAppointments(HOSPITAL.id),
    pgLoadQueueSettings(HOSPITAL.id),
    pgLoadPriorityRules(HOSPITAL.id),
    pgLoadNotifications(),
    pgLoadNotificationPreferences(),
    pgLoadPushSubscriptions(),
    pgLoadAppointmentReminders(),
    pgLoadAuditLogs(),
    pgLoadReassignments(),
    pgLoadQueueMessages(),
    pgLoadQueueEvents(),
  ]);

  if (deptRes.ok && deptRes.data) {
    departments.splice(0, departments.length, ...deptRes.data);
  }
  if (staffRes.ok && staffRes.data) {
    users.splice(0, users.length, ...staffRes.data);
  }
  if (patRes.ok && patRes.data) {
    patients.splice(0, patients.length, ...patRes.data);
  }
  if (tokRes.ok && tokRes.data) {
    tokens.splice(0, tokens.length, ...tokRes.data);
    // Restore per-department token sequence counters so post-restart tokens never collide at -001
    for (const dept of departments) {
      let maxSeq = 0;
      const prefix = `${dept.code}-`;
      for (const t of tokens) {
        if (t.department_id === dept.id && t.token_number.startsWith(prefix)) {
          const parsed = Number.parseInt(t.token_number.slice(prefix.length), 10);
          if (Number.isFinite(parsed) && parsed > maxSeq) maxSeq = parsed;
        }
      }
      dept.last_token_seq = maxSeq;
    }
  }
  if (apptRes.ok && apptRes.data) {
    appointments.splice(0, appointments.length, ...apptRes.data);
  }
  if (settingsRes.ok && settingsRes.data) {
    const s = settingsRes.data;
    if (typeof s.grace_period_seconds === 'number') queueSettings.grace_period_seconds = s.grace_period_seconds;
    if (typeof s.default_extension_minutes === 'number') queueSettings.default_extension_minutes = s.default_extension_minutes;
    if (typeof s.auto_no_show_enabled === 'boolean') queueSettings.auto_no_show_enabled = s.auto_no_show_enabled;
    if (typeof s.auto_advance_enabled === 'boolean') queueSettings.auto_advance_enabled = s.auto_advance_enabled;
    if (typeof s.auto_demo_arrivals_enabled === 'boolean') queueSettings.auto_demo_arrivals_enabled = s.auto_demo_arrivals_enabled;
    if (typeof s.demo_arrival_interval_seconds === 'number') queueSettings.demo_arrival_interval_seconds = s.demo_arrival_interval_seconds;
    if (typeof s.demo_max_waiting_per_dept === 'number') queueSettings.demo_max_waiting_per_dept = s.demo_max_waiting_per_dept;
    if (typeof s.demo_max_total_tokens === 'number') queueSettings.demo_max_total_tokens = s.demo_max_total_tokens;
    if (typeof s.demo_batch_size === 'number') queueSettings.demo_batch_size = s.demo_batch_size;
    if (typeof s.hospital_name === 'string' && s.hospital_name) {
      queueSettings.hospital_name = s.hospital_name;
      HOSPITAL.name = s.hospital_name;
    }
    if (typeof s.hospital_address === 'string' && s.hospital_address) {
      queueSettings.hospital_address = s.hospital_address;
      HOSPITAL.address = s.hospital_address;
    }
    if (typeof s.hospital_contact === 'string' && s.hospital_contact) {
      queueSettings.hospital_contact = s.hospital_contact;
      HOSPITAL.contact = s.hospital_contact;
    }
    if (s.token_prefix_mode !== undefined && s.token_prefix_mode !== null) {
      queueSettings.token_prefix_mode = normalizeTokenPrefixMode(s.token_prefix_mode);
    }
    if (typeof s.allow_walk_in_self_service === 'boolean') {
      queueSettings.allow_walk_in_self_service = s.allow_walk_in_self_service;
    }
  }
  if (rulesRes.ok && rulesRes.data) {
    const r = rulesRes.data;
    if (r.weights && typeof r.weights === 'object') {
      Object.assign(priorityRules.weights, r.weights);
    }
    if (typeof r.fairness_wait_threshold_mins === 'number') {
      priorityRules.fairness_wait_threshold_mins = r.fairness_wait_threshold_mins;
    }
    if (r.fairness_boost_per_min !== undefined) {
      const boost = Number(r.fairness_boost_per_min);
      if (Number.isFinite(boost)) priorityRules.fairness_boost_per_min = boost;
    }
    if (typeof r.fairness_max_boost === 'number') {
      priorityRules.fairness_max_boost = r.fairness_max_boost;
    }
  }
  if (notifRes.ok && notifRes.data) {
    notifications.splice(0, notifications.length, ...notifRes.data);
  }
  if (prefsRes.ok && prefsRes.data) {
    notificationPreferences.clear();
    for (const p of prefsRes.data) {
      notificationPreferences.set(p.user_id, p);
    }
  }
  const hydratedPush = pushRes.ok && pushRes.data ? hydratePushSubscriptions(pushRes.data) : 0;
  if (remRes.ok && remRes.data) {
    appointmentReminders.splice(0, appointmentReminders.length, ...remRes.data);
  }
  if (auditRes.ok && auditRes.data) {
    auditLogs.splice(0, auditLogs.length, ...auditRes.data);
  }
  if (reassignRes.ok && reassignRes.data) {
    queueReassignments.splice(0, queueReassignments.length, ...reassignRes.data);
  }
  if (msgRes.ok && msgRes.data) {
    queueMessages.splice(0, queueMessages.length, ...msgRes.data);
  }
  if (eventRes.ok && eventRes.data) {
    statusHistory.splice(0, statusHistory.length, ...eventRes.data);
  }
  console.log(
    `[Database] Restored state from PostgreSQL (departments=${departments.length}, staff=${users.length}, patients=${patients.length}, tokens=${tokens.length}, messages=${queueMessages.length}, events=${statusHistory.length}, appointments=${appointments.length}, notifications=${notifications.length}, prefs=${notificationPreferences.size}, pushSubs=${hydratedPush}, reminders=${appointmentReminders.length}, expiredSessionsCleaned=${cleanedSessions.data ?? 0}).`,
  );
}

async function processDueAppointmentReminders(): Promise<number> {
  const due = selectDueAppointmentReminders(appointments, appointmentReminders);
  let sent = 0;
  for (const item of due) {
    const dept = departments.find((d) => d.id === item.appointment.department_id);
    const notifResult = await createAndDispatchNotification({
      recipientRole: 'Patient',
      recipientId: item.appointment.patient_id,
      departmentId: item.appointment.department_id,
      tokenId: item.appointment.linked_token_id ?? null,
      title: `Appointment Reminder (${dept?.name ?? 'OPD'})`,
      body: `Reminder (${item.window}): appointment scheduled for ${new Date(item.appointment.scheduled_at).toLocaleString()}.`,
      kind: 'appointment',
      url: '/',
    });
    const nowIso = new Date().toISOString();
    const reminder = {
      id: nextId('rem'),
      appointment_id: item.appointment.id,
      reminder_window: item.window,
      scheduled_for: item.appointment.scheduled_at,
      delivery_status: notifResult.delivery_status,
      channel:
        notifResult.delivery_status === 'submitted_to_provider'
          ? ('web_push' as const)
          : ('in_app' as const),
      error_message:
        notifResult.delivery_status === 'submitted_to_provider'
          ? null
          : notifResult.error_message,
      sent_at: nowIso,
      created_at: nowIso,
    };
    appointmentReminders.unshift(reminder);
    void pgPersistAppointmentReminder(reminder);
    sent += 1;
  }
  return sent;
}

async function startServer() {
  const dbStatus = await initDatabase();
  console.log(`[Database] ${dbStatus.message}`);

  if (process.env.NODE_ENV === 'production' && dbStatus.mode !== 'postgres') {
    console.error(
      '[Database] Refusing to start in production without an active PostgreSQL connection.',
    );
    process.exit(1);
  }

  if (dbStatus.mode === 'postgres') {
    await hydrateRuntimeFromPostgres();
  }

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve('dist/index.html'));

  if (isProd) {
    const prodIndexHtml = fs.readFileSync(path.resolve('dist/index.html'), 'utf-8');
    app.use(express.static(path.resolve('dist'), { index: false }));
    app.use((req, res) => {
      const html = injectSocialMeta(prodIndexHtml, req);
      res.status(200).set('Content-Type', 'text/html; charset=utf-8').send(html);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(async (req, res, next) => {
      if (!isHtmlPageRequest(req)) {
        return next();
      }
      try {
        const rawHtml = fs.readFileSync(path.resolve('index.html'), 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        const withSocialMeta = injectSocialMeta(transformed, req);
        res.status(200).set('Content-Type', 'text/html; charset=utf-8').send(withSocialMeta);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  }

  // Periodic server-side grace-period sweep so expired Called tokens become No Show even with no active polling
  const graceSweepTimer = setInterval(() => {
    void queueMutex.run(() => {
      applyGraceSweepSync();
    });
  }, 2_000);
  graceSweepTimer.unref?.();

  // Automatic fictional demo patient arrivals (persisted to Supabase/PostgreSQL when connected; never auto-replies)
  let lastDemoArrivalMs = Date.now();
  const demoArrivalTimer = setInterval(() => {
    if (!isDemoSimulationEnabled() || !queueSettings.auto_demo_arrivals_enabled) {
      return;
    }
    const intervalMs = Math.max(15, queueSettings.demo_arrival_interval_seconds || 45) * 1000;
    if (Date.now() - lastDemoArrivalMs < intervalMs) {
      return;
    }
    lastDemoArrivalMs = Date.now();
    void queueMutex.run(async () => {
      if (!isDemoSimulationEnabled() || !queueSettings.auto_demo_arrivals_enabled) return;
      applyGraceSweepSync();
      await createDemoQueuePatient({ actorLabel: 'Demo Arrival Simulator' });
    });
  }, 5_000);
  demoArrivalTimer.unref?.();

  // Periodic duplicate-safe appointment reminder sweep (24h / 2h / 30m windows)
  const reminderTimer = setInterval(() => {
    void processDueAppointmentReminders().catch((err) => {
      console.warn('[Reminders] Sweep failed:', err instanceof Error ? err.message : String(err));
    });
  }, 60_000);
  reminderTimer.unref?.();

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`API Line Breaker server running on http://0.0.0.0:${PORT}`);
  });

  const cleanupTimers = () => {
    clearInterval(graceSweepTimer);
    clearInterval(demoArrivalTimer);
    clearInterval(reminderTimer);
    void closeDatabase().finally(() => {
      server.close();
    });
  };
  process.once('SIGTERM', cleanupTimers);
  process.once('SIGINT', cleanupTimers);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
