import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Loader2, RotateCcw, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import {
  DEFAULT_PRIORITY_RULES,
  type PriorityCategory,
  type PriorityRulesConfig,
} from '../lib/queueIntelligence';

const CATEGORY_META: {
  key: PriorityCategory;
  label: string;
  description: string;
  min: number;
  max: number;
  badgeClass: string;
}[] = [
  {
    key: 'Emergency',
    label: 'Emergency',
    description: 'Critical triage cases always served first (Doctor/Admin only).',
    min: 50,
    max: 500,
    badgeClass: 'bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-300',
  },
  {
    key: 'Maternity',
    label: 'Maternity',
    description: 'Expectant mothers requiring prioritized outpatient seating and care.',
    min: 0,
    max: 400,
    badgeClass: 'bg-pink-100 text-pink-800 dark:bg-pink-950/70 dark:text-pink-300',
  },
  {
    key: 'Senior Citizen',
    label: 'Senior Citizen',
    description: 'Elderly patients given priority over standard walk-ins.',
    min: 0,
    max: 400,
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
  },
  {
    key: 'Pediatric',
    label: 'Pediatric',
    description: 'Infants and young children requiring reduced waiting exposure.',
    min: 0,
    max: 400,
    badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300',
  },
  {
    key: 'Priority',
    label: 'Priority',
    description: 'General clinician-approved priority follow-ups and mobility cases.',
    min: 0,
    max: 400,
    badgeClass: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300',
  },
  {
    key: 'Standard',
    label: 'Standard',
    description: 'Baseline FIFO queue protected by anti-starvation fairness boosting.',
    min: 0,
    max: 100,
    badgeClass: 'bg-slate-100 text-slate-700 dark:bg-[#0E192A] dark:text-[#CBD5E1]',
  },
];

export interface PriorityRulesValidationError {
  field: string;
  message: string;
}

export function validatePriorityRulesDraft(
  weights: Record<PriorityCategory, string>,
  fairnessThreshold: string,
  fairnessBoostPerMin: string,
  fairnessMaxBoost: string,
): { ok: true; value: PriorityRulesConfig } | { ok: false; errors: PriorityRulesValidationError[] } {
  const errors: PriorityRulesValidationError[] = [];
  const parsedWeights = { ...DEFAULT_PRIORITY_RULES.weights };

  for (const meta of CATEGORY_META) {
    const raw = weights[meta.key];
    const num = Number(raw);
    if (raw === '' || !Number.isFinite(num) || !Number.isInteger(num) || num < meta.min || num > meta.max) {
      errors.push({
        field: meta.key,
        message: `${meta.label} weight must be a whole number between ${meta.min} and ${meta.max}.`,
      });
    } else {
      parsedWeights[meta.key] = num;
    }
  }

  const thresholdNum = Number(fairnessThreshold);
  if (
    fairnessThreshold === '' ||
    !Number.isFinite(thresholdNum) ||
    !Number.isInteger(thresholdNum) ||
    thresholdNum < 5 ||
    thresholdNum > 360
  ) {
    errors.push({
      field: 'fairness_wait_threshold_mins',
      message: 'Fairness wait threshold must be a whole number between 5 and 360 minutes.',
    });
  }

  const boostNum = Number(fairnessBoostPerMin);
  if (fairnessBoostPerMin === '' || !Number.isFinite(boostNum) || boostNum < 0 || boostNum > 20) {
    errors.push({
      field: 'fairness_boost_per_min',
      message: 'Fairness boost per minute must be between 0 and 20.',
    });
  }

  const maxBoostNum = Number(fairnessMaxBoost);
  if (
    fairnessMaxBoost === '' ||
    !Number.isFinite(maxBoostNum) ||
    !Number.isInteger(maxBoostNum) ||
    maxBoostNum < 0 ||
    maxBoostNum > 500
  ) {
    errors.push({
      field: 'fairness_max_boost',
      message: 'Maximum fairness boost must be a whole number between 0 and 500.',
    });
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      weights: parsedWeights,
      fairness_wait_threshold_mins: thresholdNum,
      fairness_boost_per_min: Math.round(boostNum * 100) / 100,
      fairness_max_boost: maxBoostNum,
    },
  };
}

function weightsToStrings(rules: PriorityRulesConfig): Record<PriorityCategory, string> {
  return {
    Emergency: String(rules.weights.Emergency),
    Maternity: String(rules.weights.Maternity),
    'Senior Citizen': String(rules.weights['Senior Citizen']),
    Pediatric: String(rules.weights.Pediatric),
    Priority: String(rules.weights.Priority),
    Standard: String(rules.weights.Standard),
  };
}

export function AdminPriorityRulesPanel() {
  const inputCls =
    'w-full px-3 py-2 text-sm border border-slate-300 dark:border-[#2B3B52] rounded-lg bg-white dark:bg-[#0E192A] text-[#172B4D] dark:text-[#F3F6FC] focus:outline-none focus:ring-2 focus:ring-[#1769E0] tabular-nums';

  const [weights, setWeights] = useState<Record<PriorityCategory, string>>(() =>
    weightsToStrings(DEFAULT_PRIORITY_RULES),
  );
  const [threshold, setThreshold] = useState(String(DEFAULT_PRIORITY_RULES.fairness_wait_threshold_mins));
  const [boostPerMin, setBoostPerMin] = useState(String(DEFAULT_PRIORITY_RULES.fairness_boost_per_min));
  const [maxBoost, setMaxBoost] = useState(String(DEFAULT_PRIORITY_RULES.fairness_max_boost));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const applyConfig = useCallback((cfg: PriorityRulesConfig) => {
    setWeights(weightsToStrings(cfg));
    setThreshold(String(cfg.fairness_wait_threshold_mins));
    setBoostPerMin(String(cfg.fairness_boost_per_min));
    setMaxBoost(String(cfg.fairness_max_boost));
  }, []);

  const loadRules = useCallback(async () => {
    setLoading(true);
    setNotice(null);
    try {
      const cfg = await apiRequest<PriorityRulesConfig>('/settings/priority-rules');
      applyConfig(cfg);
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to load priority queue rules.',
      });
    } finally {
      setLoading(false);
    }
  }, [applyConfig]);

  useEffect(() => {
    void loadRules();
  }, [loadRules]);

  const persistRules = async (payload: PriorityRulesConfig, successText: string) => {
    setSaving(true);
    setNotice(null);
    try {
      const updated = await apiRequest<PriorityRulesConfig>('/settings/priority-rules', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      applyConfig(updated);
      setConfirmingReset(false);
      setNotice({ type: 'ok', text: successText });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Could not save priority rules.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const validation = validatePriorityRulesDraft(weights, threshold, boostPerMin, maxBoost);
    if (!validation.ok) {
      setNotice({ type: 'err', text: validation.errors[0].message });
      return;
    }
    await persistRules(
      validation.value,
      'Priority queue weights and fairness thresholds saved and applied immediately.',
    );
  };

  const handleConfirmReset = async () => {
    await persistRules(
      DEFAULT_PRIORITY_RULES,
      'Priority rules reset to hospital defaults.',
    );
  };

  const highestNonEmergency = Math.max(
    Number(weights.Maternity) || 0,
    Number(weights['Senior Citizen']) || 0,
    Number(weights.Pediatric) || 0,
    Number(weights.Priority) || 0,
    Number(weights.Standard) || 0,
  );
  const emergencyBelowOther = (Number(weights.Emergency) || 0) <= highestNonEmergency;

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] rounded-xl p-6 max-w-2xl space-y-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#123B66] dark:text-[#F3F6FC] flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5 text-[#1769E0]" />
            Smart Priority Rules &amp; Fairness
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#9FB0C7] mt-1">
            Configure queue category weights and anti-starvation thresholds. Admin role required; changes apply immediately to Call Next and live queue sorting.
          </p>
        </div>
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-[#EAF3FF] dark:bg-[#1769E0]/15 text-[#123B66] dark:text-[#BFDBFE]">
          <ShieldCheck className="w-3.5 h-3.5" />
          Admin only
        </span>
      </div>

      {notice && (
        <div
          role={notice.type === 'err' ? 'alert' : 'status'}
          className={`flex items-start gap-2 rounded-lg px-3.5 py-2.5 text-xs font-medium border ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
              : 'bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200 border-red-200 dark:border-red-800'
          }`}
        >
          {notice.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {loading ? (
        <div className="py-8 flex items-center justify-center gap-2 text-xs text-[#64748B] dark:text-[#9FB0C7]">
          <Loader2 className="w-4 h-4 animate-spin text-[#1769E0]" />
          Loading priority rules...
        </div>
      ) : (
        <>
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-[#9FB0C7]">
              Priority Category Weights
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-[#24344C] border border-slate-200 dark:border-[#2B3B52] rounded-xl overflow-hidden">
              {CATEGORY_META.map((cat) => (
                <div
                  key={cat.key}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-white dark:bg-[#131F33]"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded ${cat.badgeClass}`}>
                        {cat.label}
                      </span>
                      <span className="text-[11px] font-mono text-[#64748B] dark:text-[#9FB0C7]">
                        range {cat.min}–{cat.max}
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B] dark:text-[#9FB0C7]">{cat.description}</p>
                  </div>
                  <div className="w-full sm:w-28 shrink-0">
                    <label htmlFor={`pr-${cat.key}`} className="sr-only">
                      {cat.label} weight
                    </label>
                    <input
                      id={`pr-${cat.key}`}
                      type="number"
                      min={cat.min}
                      max={cat.max}
                      step={1}
                      required
                      value={weights[cat.key]}
                      onChange={(e) => setWeights((prev) => ({ ...prev, [cat.key]: e.target.value }))}
                      className={inputCls}
                    />
                  </div>
                </div>
              ))}
            </div>
            {emergencyBelowOther && (
              <p className="text-xs text-[#B45309] dark:text-[#FCD34D]">
                Note: Emergency cases still always take precedence in queue ordering regardless of base weight.
              </p>
            )}
          </div>

          <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-[#2B3B52]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-[#9FB0C7]">
              Fairness / Anti-Starvation Thresholds
            </h3>
            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="pr-threshold" className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">
                  Wait Threshold (mins)
                </label>
                <input
                  id="pr-threshold"
                  type="number"
                  min={5}
                  max={360}
                  step={1}
                  required
                  value={threshold}
                  onChange={(e) => setThreshold(e.target.value)}
                  className={inputCls}
                />
                <p className="text-[11px] text-[#64748B] dark:text-[#9FB0C7] mt-1">5–360 mins</p>
              </div>
              <div>
                <label htmlFor="pr-boost" className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">
                  Boost / Minute
                </label>
                <input
                  id="pr-boost"
                  type="number"
                  min={0}
                  max={20}
                  step={0.1}
                  required
                  value={boostPerMin}
                  onChange={(e) => setBoostPerMin(e.target.value)}
                  className={inputCls}
                />
                <p className="text-[11px] text-[#64748B] dark:text-[#9FB0C7] mt-1">0–20 pts/min</p>
              </div>
              <div>
                <label htmlFor="pr-max-boost" className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">
                  Max Fairness Boost
                </label>
                <input
                  id="pr-max-boost"
                  type="number"
                  min={0}
                  max={500}
                  step={1}
                  required
                  value={maxBoost}
                  onChange={(e) => setMaxBoost(e.target.value)}
                  className={inputCls}
                />
                <p className="text-[11px] text-[#64748B] dark:text-[#9FB0C7] mt-1">0–500 pts cap</p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] disabled:opacity-60 cursor-pointer"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Priority Rules
            </button>

            {confirmingReset ? (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs">
                <span className="font-semibold text-amber-900 dark:text-amber-200">
                  Reset all weights to default?
                </span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleConfirmReset()}
                  className="px-2.5 py-1 rounded bg-amber-600 text-white font-semibold hover:bg-amber-700 disabled:opacity-60 cursor-pointer"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmingReset(false)}
                  className="px-2.5 py-1 rounded border border-slate-300 dark:border-[#2B3B52] text-[#172B4D] dark:text-[#E2EEFF] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmingReset(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] border border-slate-300 dark:border-[#2B3B52] rounded-lg hover:bg-slate-50 dark:hover:bg-[#1B2B45] disabled:opacity-60 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset to Defaults
              </button>
            )}
          </div>
        </>
      )}
    </form>
  );
}
