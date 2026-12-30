/**
 * Smart Estimated Waiting Time (Smart ETA) engine.
 * Pure, deterministic, explainable queue-wait estimator shared by the Express backend
 * and the browser-local demo engine. Never uses opaque AI guesswork.
 */

export type EtaConfidence = 'high' | 'medium' | 'low';
export type EtaMethod = 'historical_blended' | 'configured_default';

export interface EtaBreakdown {
  estimated_wait_mins: number;
  min_wait_mins: number;
  max_wait_mins: number;
  patients_ahead: number;
  effective_avg_mins: number;
  active_doctors: number;
  sample_count: number;
  confidence: EtaConfidence;
  method: EtaMethod;
  explanation: string;
  updated_at: string;
}

export interface EtaTokenSample {
  queue_status: string;
  consultation_started_at?: string | null;
  completed_at?: string | null;
  called_at?: string | null;
  issued_at?: string | null;
}

const MIN_SAMPLE_MINS = 2;
const MAX_SAMPLE_MINS = 60;
const MIN_BLENDED_PACE = 3;
const MAX_BLENDED_PACE = 45;

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/**
 * Computes observed recent average consultation duration from completed visits,
 * clamping outliers so a forgotten open consultation never skews everyone's ETA.
 */
export function computeObservedConsultationPace(
  deptTokens: EtaTokenSample[],
  configuredAvgMins: number,
): { effectiveAvgMins: number; sampleCount: number; method: EtaMethod; confidence: EtaConfidence } {
  const safeConfigured = clamp(Math.round(configuredAvgMins || 8), 3, 45);
  const durations: number[] = [];

  for (const t of deptTokens) {
    if (t.queue_status !== 'Completed') continue;
    if (!t.consultation_started_at || !t.completed_at) continue;
    const startMs = new Date(t.consultation_started_at).getTime();
    const endMs = new Date(t.completed_at).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) continue;
    const mins = (endMs - startMs) / 60_000;
    if (mins >= 0.5 && mins <= 180) {
      durations.push(clamp(mins, MIN_SAMPLE_MINS, MAX_SAMPLE_MINS));
    }
  }

  const sampleCount = durations.length;
  if (sampleCount < 2) {
    return {
      effectiveAvgMins: safeConfigured,
      sampleCount,
      method: 'configured_default',
      confidence: 'low',
    };
  }

  // Weight recent observations with configured baseline (shrinkage) for stability
  const recentAvg = durations.reduce((sum, d) => sum + d, 0) / sampleCount;
  const recentWeight = Math.min(0.8, sampleCount / (sampleCount + 3));
  const blended = recentAvg * recentWeight + safeConfigured * (1 - recentWeight);
  const effectiveAvgMins = Math.round(clamp(blended, MIN_BLENDED_PACE, MAX_BLENDED_PACE) * 10) / 10;

  return {
    effectiveAvgMins,
    sampleCount,
    method: 'historical_blended',
    confidence: sampleCount >= 6 ? 'high' : 'medium',
  };
}

export interface CalculateSmartEtaParams {
  tokenStatus: string;
  waitingIndex: number; // 0-based index among Waiting tokens; -1 if not Waiting
  deptTokens: EtaTokenSample[];
  configuredAvgMins: number;
  activeDoctorsCount: number;
  inConsultToken?: EtaTokenSample | null;
  calledCount?: number;
  nowMs?: number;
}

/**
 * Estimates wait time and range for a single token in a department queue.
 */
export function calculateSmartEta(params: CalculateSmartEtaParams): EtaBreakdown {
  const nowMs = params.nowMs ?? Date.now();
  const updatedAt = new Date(nowMs).toISOString();
  const activeDoctors = Math.max(1, Math.floor(params.activeDoctorsCount || 1));
  const { effectiveAvgMins, sampleCount, method, confidence } = computeObservedConsultationPace(
    params.deptTokens,
    params.configuredAvgMins,
  );

  // Already in consultation or terminal
  if (params.tokenStatus === 'In Consultation' || params.tokenStatus === 'Completed' || params.tokenStatus === 'Cancelled') {
    return {
      estimated_wait_mins: 0,
      min_wait_mins: 0,
      max_wait_mins: 0,
      patients_ahead: 0,
      effective_avg_mins: effectiveAvgMins,
      active_doctors: activeDoctors,
      sample_count: sampleCount,
      confidence,
      method,
      explanation:
        params.tokenStatus === 'In Consultation'
          ? 'Consultation is currently underway.'
          : 'No active wait remaining for this token.',
      updated_at: updatedAt,
    };
  }

  // Called — patient should head to the room now
  if (params.tokenStatus === 'Called') {
    return {
      estimated_wait_mins: 2,
      min_wait_mins: 0,
      max_wait_mins: 3,
      patients_ahead: 0,
      effective_avg_mins: effectiveAvgMins,
      active_doctors: activeDoctors,
      sample_count: sampleCount,
      confidence: 'high',
      method,
      explanation: 'Your token has been called — please proceed to your consultation room now.',
      updated_at: updatedAt,
    };
  }

  const waitingAhead = Math.max(0, params.waitingIndex);
  const calledCount = Math.max(0, params.calledCount ?? 0);
  const patientsAhead = waitingAhead + calledCount;

  // Remaining time for an ongoing consultation
  let ongoingRemainingMins = 0;
  if (params.inConsultToken?.consultation_started_at) {
    const startMs = new Date(params.inConsultToken.consultation_started_at).getTime();
    if (Number.isFinite(startMs)) {
      const elapsedMins = Math.max(0, (nowMs - startMs) / 60_000);
      ongoingRemainingMins = clamp(effectiveAvgMins - elapsedMins, 1, effectiveAvgMins);
    } else {
      ongoingRemainingMins = effectiveAvgMins * 0.5;
    }
  } else if (params.inConsultToken) {
    ongoingRemainingMins = effectiveAvgMins * 0.5;
  }

  // Small arrival buffer per currently Called patient
  const calledBufferMins = calledCount * Math.min(3, effectiveAvgMins * 0.35);

  // Full waiting patients ahead divided by active doctor capacity
  const rawWait = (waitingAhead * effectiveAvgMins + calledBufferMins + ongoingRemainingMins) / activeDoctors;
  const estimated = Math.max(waitingAhead === 0 && !params.inConsultToken && calledCount === 0 ? 1 : 2, Math.round(rawWait));

  // Confidence band widens when fewer historical visits exist
  const spreadRatio = confidence === 'high' ? 0.2 : confidence === 'medium' ? 0.32 : 0.42;
  const spread = Math.max(2, Math.round(estimated * spreadRatio));
  const minWait = Math.max(0, estimated - spread);
  const maxWait = estimated + spread;

  const paceNote =
    method === 'historical_blended'
      ? `${effectiveAvgMins}m recent avg (${sampleCount} visits)`
      : `${effectiveAvgMins}m dept baseline`;

  const explanation =
    patientsAhead === 0 && !params.inConsultToken
      ? `You are next in line · ${activeDoctors} active ${activeDoctors === 1 ? 'doctor' : 'doctors'} · ${paceNote}.`
      : `Based on ${patientsAhead} ahead, ${activeDoctors} active ${activeDoctors === 1 ? 'doctor' : 'doctors'}, and ${paceNote}.`;

  return {
    estimated_wait_mins: estimated,
    min_wait_mins: minWait,
    max_wait_mins: maxWait,
    patients_ahead: patientsAhead,
    effective_avg_mins: effectiveAvgMins,
    active_doctors: activeDoctors,
    sample_count: sampleCount,
    confidence,
    method,
    explanation,
    updated_at: updatedAt,
  };
}

/**
 * Computes department-wide ETA preview for a newly arriving Standard walk-in patient.
 */
export function calculateDepartmentPreviewEta(params: {
  waitingCount: number;
  deptTokens: EtaTokenSample[];
  configuredAvgMins: number;
  activeDoctorsCount: number;
  inConsultToken?: EtaTokenSample | null;
  calledCount?: number;
  nowMs?: number;
}): EtaBreakdown {
  return calculateSmartEta({
    tokenStatus: 'Waiting',
    waitingIndex: Math.max(0, params.waitingCount),
    deptTokens: params.deptTokens,
    configuredAvgMins: params.configuredAvgMins,
    activeDoctorsCount: params.activeDoctorsCount,
    inConsultToken: params.inConsultToken,
    calledCount: params.calledCount,
    nowMs: params.nowMs,
  });
}
