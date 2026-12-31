/**
 * Shared smart queue intelligence algorithms used by both the Express backend
 * and the browser Demo Mode engine so queue math stays 100% consistent.
 */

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

export interface PriorityRulesConfig {
  weights: Record<PriorityCategory, number>;
  /** Minutes after which a Standard/lower-priority waiting token starts gaining fairness priority */
  fairness_wait_threshold_mins: number;
  /** Fairness score gained per minute waited beyond the threshold */
  fairness_boost_per_min: number;
  /** Maximum fairness boost (never exceeds Emergency weight so critical cases stay first) */
  fairness_max_boost: number;
}

export const DEFAULT_PRIORITY_RULES: PriorityRulesConfig = {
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

export interface SmartQueueTokenInput {
  id: string;
  token_number: string;
  department_id: string;
  doctor_id?: string | null;
  queue_status: string;
  priority: 'Standard' | 'Emergency';
  priority_category?: PriorityCategory | PriorityPolicyCategory | null;
  issued_at: string;
  called_at?: string | null;
  consultation_started_at?: string | null;
  completed_at?: string | null;
}

export function resolvePriorityCategory(
  token: Pick<SmartQueueTokenInput, 'priority' | 'priority_category'>,
): PriorityCategory {
  if (token.priority === 'Emergency') return 'Emergency';
  if (token.priority_category && token.priority_category in DEFAULT_PRIORITY_RULES.weights) {
    return token.priority_category as PriorityCategory;
  }

  const policyCategoryMap: Record<PriorityPolicyCategory, PriorityCategory> = {
    standard: 'Standard',
    senior: 'Senior Citizen',
    pregnant: 'Maternity',
    accessibility: 'Priority',
    followup_urgent: 'Priority',
    emergency: 'Emergency',
  };
  if (token.priority_category && token.priority_category in policyCategoryMap) {
    return policyCategoryMap[token.priority_category as PriorityPolicyCategory];
  }
  return 'Standard';
}

export function getEffectivePriorityScore(
  token: Pick<SmartQueueTokenInput, 'priority' | 'priority_category' | 'issued_at'>,
  rules: PriorityRulesConfig = DEFAULT_PRIORITY_RULES,
  nowMs = Date.now(),
): number {
  const category = resolvePriorityCategory(token);
  const baseWeight = rules.weights[category] ?? 0;
  if (category === 'Emergency') return baseWeight + 1000;

  const waitedMins = Math.max(0, (nowMs - new Date(token.issued_at).getTime()) / 60_000);
  const overMins = Math.max(0, waitedMins - rules.fairness_wait_threshold_mins);
  const fairnessBoost = Math.min(rules.fairness_max_boost, overMins * rules.fairness_boost_per_min);
  return baseWeight + fairnessBoost;
}

/**
 * Sorts waiting tokens using configurable priority categories plus anti-starvation
 * fairness boosting for normal patients waiting longer than the configured threshold.
 */
export function sortTokensSmartPriority<T extends Pick<SmartQueueTokenInput, 'priority' | 'priority_category' | 'issued_at' | 'token_number'>>(
  list: T[],
  rules: PriorityRulesConfig = DEFAULT_PRIORITY_RULES,
  nowMs = Date.now(),
): T[] {
  return [...list].sort((a, b) => {
    const scoreA = getEffectivePriorityScore(a, rules, nowMs);
    const scoreB = getEffectivePriorityScore(b, rules, nowMs);
    if (scoreA !== scoreB) return scoreB - scoreA;
    const issuedDiff = new Date(a.issued_at).getTime() - new Date(b.issued_at).getTime();
    if (issuedDiff !== 0) return issuedDiff;
    return a.token_number.localeCompare(b.token_number);
  });
}

export type WaitConfidence = 'high' | 'moderate' | 'insufficient_history';

export interface SmartWaitEstimate {
  estimated_wait_mins: number;
  is_approximate: true;
  confidence: WaitConfidence;
  patients_ahead: number;
  effective_consult_mins: number;
  available_doctors: number;
  explanation: string;
}

/**
 * Estimates waiting time using patients ahead, blended historical consultation duration,
 * active/available doctor capacity in the department, and remaining time of current consult.
 */
export function estimateSmartWaitTime(params: {
  patientsAhead: number;
  defaultConsultMins: number;
  completedConsultDurationsMins: number[];
  availableDoctors: number;
  inConsultationElapsedMins?: number;
  hasCalledWaiting?: boolean;
}): SmartWaitEstimate {
  const patientsAhead = Math.max(0, Math.round(params.patientsAhead));
  const defaultMins = Math.max(2, params.defaultConsultMins || 8);
  const availableDoctors = Math.max(0, Math.round(params.availableDoctors));
  const samples = params.completedConsultDurationsMins.filter((n) => Number.isFinite(n) && n >= 1 && n <= 120);

  let effectiveConsultMins = defaultMins;
  let confidence: WaitConfidence = 'insufficient_history';

  if (samples.length >= 5) {
    const avgSample = samples.reduce((a, b) => a + b, 0) / samples.length;
    effectiveConsultMins = Math.round((avgSample * 0.7 + defaultMins * 0.3) * 10) / 10;
    confidence = 'high';
  } else if (samples.length >= 2) {
    const avgSample = samples.reduce((a, b) => a + b, 0) / samples.length;
    effectiveConsultMins = Math.round((avgSample * 0.45 + defaultMins * 0.55) * 10) / 10;
    confidence = 'moderate';
  }

  if (patientsAhead === 0 && !params.hasCalledWaiting) {
    return {
      estimated_wait_mins: 0,
      is_approximate: true,
      confidence,
      patients_ahead: 0,
      effective_consult_mins: effectiveConsultMins,
      available_doctors: availableDoctors,
      explanation: 'Next in line (approximate).',
    };
  }

  // When no doctor is currently marked available, conservatively assume 1 lane with a small pause note
  const effectiveParallelism = Math.max(1, availableDoctors);
  const baseAheadMins = (patientsAhead * effectiveConsultMins) / effectiveParallelism;
  const elapsedAdjustment =
    params.inConsultationElapsedMins && params.inConsultationElapsedMins > 0
      ? Math.min(effectiveConsultMins * 0.8, params.inConsultationElapsedMins)
      : 0;
  const pausedDelay = availableDoctors === 0 ? Math.round(effectiveConsultMins * 0.5) : 0;

  const totalMins = Math.max(
    1,
    Math.round(baseAheadMins - elapsedAdjustment / effectiveParallelism + pausedDelay),
  );

  const explanationParts = [
    `~${totalMins} min approx.`,
    `${patientsAhead} ahead`,
    `${effectiveParallelism} active doctor${effectiveParallelism > 1 ? 's' : ''}`,
    confidence === 'insufficient_history' ? 'using dept. default duration' : 'blended with recent consults',
  ];
  if (availableDoctors === 0) {
    explanationParts.push('doctor currently unavailable');
  }

  return {
    estimated_wait_mins: totalMins,
    is_approximate: true,
    confidence,
    patients_ahead: patientsAhead,
    effective_consult_mins: effectiveConsultMins,
    available_doctors: availableDoctors,
    explanation: explanationParts.join(' · '),
  };
}

export interface DoctorLoadCandidate {
  id: string;
  name: string;
  department_id: string | null;
  availability_status?: string;
  is_active: boolean;
}

export interface DoctorWorkloadRow {
  doctor_id: string;
  doctor_name: string;
  department_id: string | null;
  department_name: string;
  availability_status: string;
  waiting_count: number;
  called_count: number;
  in_consultation_count: number;
  completed_count: number;
  active_load: number;
  load_status: 'idle' | 'balanced' | 'busy' | 'unavailable';
}

export function isDoctorAvailableStatus(status?: string): boolean {
  return status === 'Available' || status === 'In Clinic' || !status;
}

/**
 * Selects the least-loaded active, available doctor strictly within the SAME department.
 * Never returns a doctor from another department.
 */
export function findBestReplacementDoctor(params: {
  departmentId: string;
  excludeDoctorId: string | null;
  doctors: DoctorLoadCandidate[];
  tokens: SmartQueueTokenInput[];
}): DoctorLoadCandidate | null {
  const activeStatuses = new Set(['Waiting', 'Called', 'In Consultation']);
  const candidates = params.doctors.filter(
    (d) =>
      d.is_active &&
      d.department_id === params.departmentId &&
      d.id !== params.excludeDoctorId &&
      isDoctorAvailableStatus(d.availability_status),
  );
  if (candidates.length === 0) return null;

  const scored = candidates.map((doc) => ({
    doc,
    load: params.tokens.filter(
      (t) =>
        t.department_id === params.departmentId &&
        t.doctor_id === doc.id &&
        activeStatuses.has(t.queue_status),
    ).length,
  }));
  scored.sort((a, b) => a.load - b.load || a.doc.name.localeCompare(b.doc.name));
  return scored[0]?.doc ?? null;
}

export function computeDoctorWorkloads(params: {
  doctors: DoctorLoadCandidate[];
  departments: { id: string; name: string }[];
  tokens: SmartQueueTokenInput[];
}): DoctorWorkloadRow[] {
  const deptNameById = new Map(params.departments.map((d) => [d.id, d.name]));
  return params.doctors.map((doc) => {
    const docTokens = params.tokens.filter(
      (t) => t.doctor_id === doc.id || (t.department_id === doc.department_id && !t.doctor_id),
    );
    const waiting_count = docTokens.filter((t) => t.queue_status === 'Waiting').length;
    const called_count = docTokens.filter((t) => t.queue_status === 'Called').length;
    const in_consultation_count = docTokens.filter((t) => t.queue_status === 'In Consultation').length;
    const completed_count = docTokens.filter((t) => t.queue_status === 'Completed').length;
    const active_load = waiting_count + called_count + in_consultation_count;
    const avail = isDoctorAvailableStatus(doc.availability_status) && doc.is_active;

    let load_status: DoctorWorkloadRow['load_status'] = 'balanced';
    if (!avail) load_status = 'unavailable';
    else if (active_load === 0) load_status = 'idle';
    else if (active_load >= 5) load_status = 'busy';

    return {
      doctor_id: doc.id,
      doctor_name: doc.name,
      department_id: doc.department_id,
      department_name: (doc.department_id && deptNameById.get(doc.department_id)) || 'Unassigned',
      availability_status: doc.availability_status || 'Available',
      waiting_count,
      called_count,
      in_consultation_count,
      completed_count,
      active_load,
      load_status,
    };
  });
}

export interface PeakHourBucket {
  hour_24: number;
  label: string;
  count: number;
  load_level: 'low' | 'moderate' | 'high' | 'peak';
}

export interface DepartmentPeakSummary {
  department_id: string;
  department_name: string;
  total_tokens: number;
  insufficient_data: boolean;
  peak_hour_label: string | null;
  peak_count: number;
  recommendation: string;
}

export interface PeakHourAnalysisResult {
  insufficient_data: boolean;
  total_analyzed: number;
  peak_window: string | null;
  hourly_buckets: PeakHourBucket[];
  departments: DepartmentPeakSummary[];
  insights: string[];
}

function formatHourLabel(hour24: number): string {
  const h = ((hour24 % 24) + 24) % 24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const display = h % 12 === 0 ? 12 : h % 12;
  return `${display}:00 ${suffix}`;
}

export function detectPeakHours(params: {
  tokens: Pick<SmartQueueTokenInput, 'department_id' | 'issued_at'>[];
  departments: { id: string; name: string }[];
  minSampleSize?: number;
}): PeakHourAnalysisResult {
  const minSample = params.minSampleSize ?? 6;
  const validTokens = params.tokens.filter((t) => !Number.isNaN(new Date(t.issued_at).getTime()));
  const insufficient_data = validTokens.length < minSample;

  const counts = new Map<number, number>();
  for (const t of validTokens) {
    const hour = new Date(t.issued_at).getHours();
    counts.set(hour, (counts.get(hour) ?? 0) + 1);
  }

  const maxCount = Math.max(1, ...Array.from(counts.values()));
  const hourly_buckets: PeakHourBucket[] = Array.from(counts.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([hour_24, count]) => {
      const ratio = count / maxCount;
      const load_level: PeakHourBucket['load_level'] =
        ratio >= 0.9 && count >= 2 ? 'peak' : ratio >= 0.65 ? 'high' : ratio >= 0.35 ? 'moderate' : 'low';
      return {
        hour_24,
        label: formatHourLabel(hour_24),
        count,
        load_level,
      };
    });

  const sortedByCount = [...hourly_buckets].sort((a, b) => b.count - a.count);
  const topBucket = sortedByCount[0] ?? null;
  const peak_window =
    !insufficient_data && topBucket
      ? `${formatHourLabel(topBucket.hour_24)} – ${formatHourLabel(topBucket.hour_24 + 1)}`
      : null;

  const deptSummaries: DepartmentPeakSummary[] = params.departments.map((dept) => {
    const dTokens = validTokens.filter((t) => t.department_id === dept.id);
    if (dTokens.length < 3) {
      return {
        department_id: dept.id,
        department_name: dept.name,
        total_tokens: dTokens.length,
        insufficient_data: true,
        peak_hour_label: null,
        peak_count: dTokens.length,
        recommendation: 'Collect at least 3 visits to detect peak arrival hours.',
      };
    }
    const dCounts = new Map<number, number>();
    for (const t of dTokens) {
      const hr = new Date(t.issued_at).getHours();
      dCounts.set(hr, (dCounts.get(hr) ?? 0) + 1);
    }
    const [peakHr, peakCnt] = Array.from(dCounts.entries()).sort((a, b) => b[1] - a[1])[0];
    const peakLabel = `${formatHourLabel(peakHr)} – ${formatHourLabel(peakHr + 1)}`;
    return {
      department_id: dept.id,
      department_name: dept.name,
      total_tokens: dTokens.length,
      insufficient_data: false,
      peak_hour_label: peakLabel,
      peak_count: peakCnt,
      recommendation: `Schedule extra support around ${peakLabel} (${peakCnt} visits).`,
    };
  });

  const insights: string[] = [];
  if (insufficient_data) {
    insights.push(
      `Only ${validTokens.length} timestamped token(s) recorded — collect at least ${minSample} for reliable peak-hour detection.`,
    );
  } else if (peak_window && topBucket) {
    insights.push(`Highest hospital-wide OPD volume observed during ${peak_window} (${topBucket.count} tokens).`);
    const busiestDept = [...deptSummaries]
      .filter((d) => !d.insufficient_data)
      .sort((a, b) => b.total_tokens - a.total_tokens)[0];
    if (busiestDept) {
      insights.push(`${busiestDept.department_name} leads demand with ${busiestDept.total_tokens} tokens (peak ${busiestDept.peak_hour_label}).`);
    }
  }

  return {
    insufficient_data,
    total_analyzed: validTokens.length,
    peak_window,
    hourly_buckets,
    departments: deptSummaries,
    insights,
  };
}
