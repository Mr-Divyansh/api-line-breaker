import { useState, useEffect, useRef } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Baby,
  Bone,
  Brain,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  Ear,
  Eye,
  HeartPulse,
  MapPin,
  Navigation,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Smile,
  Sparkles,
  Stethoscope,
  UserRound,
  Wind,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { apiRequest, ApiError, isLocalDemoModeActive, savePatientSlip } from '../lib/api';
import { formatTime, formatWaitMins } from '../lib/format';
import { buildTrackingUrl, downloadTicketPng } from '../lib/qrTicket';
import type { AuthUser, Department, DoctorInfo, QueueToken } from '../types';

interface ProblemCategory {
  id: string;
  label: string;
  hint: string;
  deptId?: string;
  isEmergency?: boolean;
  icon: typeof Stethoscope;
}

const PROBLEM_CATEGORIES: ProblemCategory[] = [
  { id: 'general', label: 'General Health', hint: 'Fever, fatigue, checkup', deptId: 'dept-gm', icon: Stethoscope },
  { id: 'bone', label: 'Bone & Joint Problems', hint: 'Pain, sprain, backache', deptId: 'dept-or', icon: Bone },
  { id: 'heart', label: 'Heart & Cardiac', hint: 'Chest follow-up, ECG, BP', deptId: 'dept-cd', icon: HeartPulse },
  { id: 'eye', label: 'Eye Problems', hint: 'Vision, redness, irritation', deptId: 'dept-eye', icon: Eye },
  { id: 'ent', label: 'ENT Problems', hint: 'Ear, nose, throat, sinus', deptId: 'dept-ent', icon: Ear },
  { id: 'skin', label: 'Skin Problems', hint: 'Rashes, allergies, care', deptId: 'dept-derm', icon: Sparkles },
  { id: 'dental', label: 'Dental Problems', hint: 'Toothache, gums, checkup', deptId: 'dept-dent', icon: Smile },
  { id: 'child', label: 'Child Healthcare', hint: 'Infants, kids, vaccines', deptId: 'dept-pd', icon: Baby },
  { id: 'women', label: "Women's Healthcare", hint: 'Prenatal & gynecology', deptId: 'dept-gyn', icon: UserRound },
  { id: 'stomach', label: 'Stomach & Digestive', hint: 'Acidity, digestion, pain', deptId: 'dept-gi', icon: Activity },
  { id: 'neuro', label: 'Neurology', hint: 'Headaches, dizziness, nerves', deptId: 'dept-neuro', icon: Brain },
  { id: 'resp', label: 'Respiratory Problems', hint: 'Cough, asthma, breathing', deptId: 'dept-resp', icon: Wind },
  { id: 'emergency', label: 'Emergency', hint: 'Urgent help — no queue', isEmergency: true, icon: AlertTriangle },
];

interface RegisterTokenResponse {
  token: QueueToken;
  tracking_token: string;
  tracking_path: string;
}

interface RegisterTokenViewProps {
  user?: AuthUser | null;
  departments: Department[];
  initialDepartmentId?: string | null;
  onTrackWithCredential: (trackingToken: string) => void;
  onNavigateToLocation: (locationCode: string) => void;
  onOpenEmergency: () => void;
  onBackHome: () => void;
  onRefreshDepartments: () => void;
}

export function RegisterTokenView({
  user = null,
  departments,
  initialDepartmentId,
  onTrackWithCredential,
  onNavigateToLocation,
  onOpenEmergency,
  onBackHome,
  onRefreshDepartments,
}: RegisterTokenViewProps) {
  const [step, setStep] = useState<1 | 2 | 3>(initialDepartmentId ? 2 : 1);
  const [selectedCategory, setSelectedCategory] = useState<ProblemCategory | null>(() =>
    initialDepartmentId ? PROBLEM_CATEGORIES.find((c) => c.deptId === initialDepartmentId) ?? null : null,
  );
  const [selectedDeptId, setSelectedDeptId] = useState<string>(initialDepartmentId || '');
  const [doctors, setDoctors] = useState<DoctorInfo[]>([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('');

  // Minimal registration fields
  const [fullName, setFullName] = useState(() => (user?.role === 'Patient' ? user.name : ''));
  const [age, setAge] = useState('');
  const [phone, setPhone] = useState(() => (user?.role === 'Patient' ? user.phone || '' : ''));
  const [visitReason, setVisitReason] = useState('');
  const [initialMessage, setInitialMessage] = useState('');

  const [issuedResult, setIssuedResult] = useState<RegisterTokenResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLocalDemo, setIsLocalDemo] = useState(false);
  const qrPlateRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    isLocalDemoModeActive()
      .then((flag) => {
        if (active) setIsLocalDemo(flag);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (initialDepartmentId) {
      setSelectedDeptId(initialDepartmentId);
      setSelectedCategory(PROBLEM_CATEGORIES.find((c) => c.deptId === initialDepartmentId) ?? null);
      setStep(2);
    }
  }, [initialDepartmentId]);

  useEffect(() => {
    if (!selectedDeptId) {
      setDoctors([]);
      setSelectedDoctorId('');
      return;
    }
    apiRequest<DoctorInfo[]>(`/doctors?department_id=${encodeURIComponent(selectedDeptId)}`)
      .then((list) => {
        setDoctors(list);
        setSelectedDoctorId('');
      })
      .catch(() => setDoctors([]));
  }, [selectedDeptId]);

  const selectedDept = departments.find((d) => d.id === selectedDeptId) ?? null;

  const handleSelectCategory = (cat: ProblemCategory) => {
    setError(null);
    if (cat.isEmergency) {
      onOpenEmergency();
      return;
    }
    setSelectedCategory(cat);
    const matchingDept =
      departments.find((d) => d.id === cat.deptId) ??
      departments.find((d) => d.id === 'dept-gm') ??
      departments[0];
    if (matchingDept) {
      setSelectedDeptId(matchingDept.id);
      setStep(2);
    }
  };

  const handleSubmitRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!selectedDeptId) return setError('Please select a care category first.');
    if (fullName.trim().length < 2) return setError('Please enter your full name.');
    const parsedAge = Number(age);
    if (!age || Number.isNaN(parsedAge) || parsedAge < 0 || parsedAge > 120) {
      return setError('Please enter a valid age between 0 and 120.');
    }
    if (phone.trim().length < 7) return setError('Please enter a valid mobile number.');

    setSubmitting(true);
    try {
      const res = await apiRequest<RegisterTokenResponse>('/public/register-token', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName.trim(),
          age: parsedAge,
          phone: phone.trim(),
          visit_reason: visitReason.trim() || selectedCategory?.label || undefined,
          initial_message: initialMessage.trim() || undefined,
          department_id: selectedDeptId,
          doctor_id: selectedDoctorId || null,
        }),
      });
      setIssuedResult(res);
      savePatientSlip({
        token_number: res.token.token_number,
        department_name: res.token.department_name,
        tracking_token: res.tracking_token,
        issued_at: res.token.issued_at,
      });
      setStep(3);
      onRefreshDepartments();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to generate your token. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const trackUrl = issuedResult ? buildTrackingUrl(issuedResult.tracking_token) : '';

  const handleDownloadTicket = async () => {
    if (!issuedResult || downloading) return;
    setDownloading(true);
    setDownloadError(null);
    try {
      await downloadTicketPng({
        tokenNumber: issuedResult.token.token_number,
        departmentName: issuedResult.token.department_name,
        floorRoom: issuedResult.token.floor_room,
        doctorName: issuedResult.token.doctor_name,
        status: issuedResult.token.queue_status,
        issuedLabel: `Issued ${formatTime(issuedResult.token.issued_at)}`,
        queueHint: `Est. ${formatWaitMins(issuedResult.token.estimated_wait_mins)}`,
        qrContainerEl: qrPlateRef.current,
      });
    } catch {
      setDownloadError('Could not save the PNG ticket. You can use Print Slip or take a screenshot instead.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-9">
      <button
        type="button"
        onClick={onBackHome}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#64748B] hover:text-[#123B66] mb-5 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Homepage
      </button>

      <div className="mb-7">
        <p className="text-xs font-semibold text-[#1769E0] mb-1">
          No Login Required · Private Tracking Link Generated Automatically
        </p>
        <h1 className="font-display text-3xl font-extrabold text-[#123B66]">
          Get My Token
        </h1>
        <p className="mt-1.5 text-sm text-[#64748B]">
          Select your visit reason, enter essential details, and receive a secure digital queue token right away.
        </p>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-3 gap-4 mb-7 pb-5 border-b border-slate-200 text-sm">
        {[
          { num: 1, label: 'Visit Reason' },
          { num: 2, label: 'Basic Details' },
          { num: 3, label: 'Your Token' },
        ].map((item) => {
          const active = step === item.num;
          const done = step > item.num;
          return (
            <button
              key={item.num}
              type="button"
              disabled={item.num === 3 || (item.num === 2 && !selectedDeptId)}
              onClick={() => {
                if (item.num < 3) setStep(item.num as 1 | 2);
              }}
              className="flex items-center gap-2.5 text-left disabled:cursor-default cursor-pointer"
            >
              <span
                className={`w-7 h-7 rounded-full font-mono text-xs font-semibold flex items-center justify-center shrink-0 transition-colors ${
                  done
                    ? 'bg-[#16A36A] text-white'
                    : active
                      ? 'bg-[#1769E0] text-white'
                      : 'bg-slate-200 text-[#64748B] dark:bg-[#16243A] dark:border dark:border-[#2B3B52] dark:text-[#B7C4D8]'
                }`}
              >
                {item.num}
              </span>
              <span className={`font-medium truncate ${active || done ? 'text-[#123B66]' : 'text-[#64748B]'}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>

      {error && (
        <div role="alert" className="mb-6 p-4 rounded-xl border border-[#DC4545]/30 bg-[#DC4545]/5 text-sm text-[#DC4545] font-medium">
          {error}
        </div>
      )}

      {/* STEP 1: Problem / Department Icon Grid */}
      {step === 1 && (
        <div className="alb-panel-enter space-y-6">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#123B66]">
              What problem are you experiencing today?
            </h2>
            <p className="mt-1 text-sm text-[#64748B]">
              Choose the closest outpatient category to direct you to the right department desk.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
            {PROBLEM_CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const isEmerg = Boolean(cat.isEmergency);
              const matchedDept = cat.deptId ? departments.find((d) => d.id === cat.deptId) : null;
              const isSelected = selectedCategory?.id === cat.id;

              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat)}
                  className={`group text-left p-4 rounded-xl border transition-all duration-150 flex flex-col justify-between cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1769E0] ${
                    isEmerg
                      ? 'bg-[#DC4545]/5 border-[#DC4545]/35 hover:bg-[#DC4545]/10 hover:border-[#DC4545]'
                      : isSelected
                        ? 'bg-[#EAF3FF] border-[#1769E0] shadow-sm'
                        : 'bg-white border-slate-200 hover:border-[#1769E0]/60 hover:bg-[#EAF3FF]/35 hover:-translate-y-0.5'
                  }`}
                >
                  <div>
                    <div
                      className={`w-10 h-10 rounded-lg flex items-center justify-center mb-3 transition-colors ${
                        isEmerg
                          ? 'bg-[#DC4545] text-white'
                          : isSelected
                            ? 'bg-[#1769E0] text-white'
                            : 'bg-[#EAF3FF] text-[#1769E0] group-hover:bg-[#1769E0] group-hover:text-white'
                      }`}
                    >
                      <Icon className="w-5 h-5" strokeWidth={1.75} />
                    </div>
                    <p className={`font-display text-sm font-bold leading-snug ${isEmerg ? 'text-[#DC4545]' : 'text-[#123B66]'}`}>
                      {cat.label}
                    </p>
                    <p className="text-xs text-[#64748B] mt-1">{cat.hint}</p>
                  </div>

                  {!isEmerg && matchedDept && (
                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] tabular-nums">
                      <span className="font-mono font-semibold text-[#1769E0]">{matchedDept.code}</span>
                      <span className="text-[#64748B]">
                        {matchedDept.waiting_count ?? 0} waiting · {formatWaitMins(matchedDept.estimated_wait_mins)}
                      </span>
                    </div>
                  )}
                  {isEmerg && (
                    <div className="mt-3 pt-2.5 border-t border-[#DC4545]/20 text-[11px] font-semibold text-[#DC4545]">
                      Go to Emergency Help →
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-start gap-3 p-4 rounded-xl bg-[#EAF3FF]/55 border border-[#1769E0]/20 text-xs text-[#123B66]">
            <ShieldAlert className="w-4 h-4 text-[#1769E0] shrink-0 mt-0.5" strokeWidth={1.75} />
            <p className="leading-relaxed">
              <strong>Not a medical diagnosis:</strong> These categories simply help route your visit to the appropriate outpatient counter. If you have chest pain, severe bleeding, difficulty breathing, or any urgent emergency, tap <strong>Emergency</strong> immediately instead of taking an OPD token.
            </p>
          </div>
        </div>
      )}

      {/* STEP 2: Essential Registration Form */}
      {step === 2 && (
        <form onSubmit={handleSubmitRegistration} className="alb-panel-enter space-y-6">
          <div className="bg-[#EAF3FF]/65 border border-[#1769E0]/20 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              {selectedCategory && (
                <div className="w-10 h-10 rounded-lg bg-[#1769E0] text-white flex items-center justify-center shrink-0">
                  <selectedCategory.icon className="w-5 h-5" strokeWidth={1.75} />
                </div>
              )}
              <div>
                <p className="text-xs font-semibold text-[#1769E0]">
                  Selected Department
                </p>
                <p className="font-display text-lg font-bold text-[#123B66]">
                  {selectedDept?.name || 'General Medicine'}
                  {selectedDept && (
                    <span className="ml-2 font-mono text-xs font-semibold text-[#64748B]">
                      ({selectedDept.code}) · {selectedDept.floor_room}
                    </span>
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="text-xs font-semibold text-[#1769E0] hover:underline cursor-pointer"
            >
              Change Category
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5 shadow-xs">
            <div className="grid sm:grid-cols-2 gap-5">
              <div className="sm:col-span-2">
                <label htmlFor="reg-name" className="block text-sm font-semibold text-[#123B66] mb-1.5">
                  Patient Full Name
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Asha Verma"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
                />
              </div>

              <div>
                <label htmlFor="reg-age" className="block text-sm font-semibold text-[#123B66] mb-1.5">
                  Age (years)
                </label>
                <input
                  id="reg-age"
                  type="number"
                  inputMode="numeric"
                  required
                  min={0}
                  max={120}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="e.g., 36"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
                />
              </div>

              <div>
                <label htmlFor="reg-phone" className="block text-sm font-semibold text-[#123B66] mb-1.5">
                  Mobile Number
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  inputMode="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g., 555-0199"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
                />
              </div>

              <div>
                <label htmlFor="reg-dept-override" className="block text-sm font-semibold text-[#123B66] mb-1.5">
                  Department Queue
                </label>
                <select
                  id="reg-dept-override"
                  value={selectedDeptId}
                  onChange={(e) => setSelectedDeptId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.waiting_count ?? 0} waiting · {formatWaitMins(d.estimated_wait_mins)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="reg-doctor" className="block text-sm font-semibold text-[#123B66] mb-1.5">
                  Preferred Doctor <span className="font-normal text-[#64748B]">(Optional)</span>
                </label>
                <select
                  id="reg-doctor"
                  value={selectedDoctorId}
                  onChange={(e) => setSelectedDoctorId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
                >
                  <option value="">First available doctor</option>
                  {doctors.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.name} ({doc.room_label})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="reg-reason" className="block text-sm font-semibold text-[#123B66] mb-1.5">
                  Short Visit Note <span className="font-normal text-[#64748B]">(Optional)</span>
                </label>
                <input
                  id="reg-reason"
                  type="text"
                  maxLength={200}
                  value={visitReason}
                  onChange={(e) => setVisitReason(e.target.value)}
                  placeholder="Optional brief note for the reception desk"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
                />
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="reg-initial-msg" className="block text-sm font-semibold text-[#123B66]">
                    Initial Message to Doctor <span className="font-normal text-[#64748B]">(Optional)</span>
                  </label>
                  <span className="text-[11px] font-mono text-[#64748B]">
                    {initialMessage.length}/280
                  </span>
                </div>
                <textarea
                  id="reg-initial-msg"
                  rows={2}
                  maxLength={280}
                  value={initialMessage}
                  onChange={(e) => setInitialMessage(e.target.value)}
                  placeholder="e.g., Hello Doctor, I need help with my appointment today."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1769E0] resize-none"
                />
                <p className="mt-1 text-[11px] text-[#64748B]">
                  Attached directly to your ticket conversation so your doctor sees it right away.
                </p>
              </div>
            </div>

            <p className="text-xs text-[#64748B]">
              Privacy notice: Your phone number, age, and visit note are never shown on public displays or public lookup endpoints. In Demo Mode, please enter fictional sample details only.
            </p>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="min-h-[44px] px-4 py-2.5 text-sm font-medium text-[#64748B] hover:text-[#123B66] cursor-pointer"
              >
                ← Back
              </button>
              <button
                type="submit"
                disabled={submitting || !selectedDeptId}
                className="min-h-[44px] px-6 py-2.5 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? 'Generating Token...' : 'Generate My Token'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* STEP 3: Confirmation Slip with Private Opaque Tracking Credential */}
      {step === 3 && issuedResult && (
        <div className="alb-panel-enter overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-[0_22px_60px_rgba(15,43,91,0.1)] dark:border-[#2B3B52] dark:bg-[#111C2E] dark:shadow-[0_24px_60px_rgba(4,9,18,0.5)]">
          {/* Verified ticket header strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-200/70 bg-gradient-to-r from-[#ECFDF5] via-[#F2FBF7] to-[#EFF6FF] px-6 py-4 dark:border-emerald-800/40 dark:from-[#0C2620] dark:via-[#0F2430] dark:to-[#11223E] sm:px-8">
            <div className="flex items-center gap-2.5 text-sm font-bold text-[#0F7D52] dark:text-[#34D399]">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/50">
                <CheckCircle2 className="h-4.5 w-4.5" strokeWidth={2.2} />
              </span>
              Token Confirmed — Private Tracking Slip Ready
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/90 bg-white/90 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.1em] text-[#0F2B5B] dark:border-[#2B3B52] dark:bg-[#0B1629] dark:text-[#7DD3FC]">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              {issuedResult.token.queue_status || 'Waiting'}
            </span>
          </div>

          {/* Boarding-pass split body */}
          <div className="grid md:grid-cols-12">
            {/* Left: Main Token Info */}
            <div className="p-6 sm:p-8 md:col-span-8 md:pr-9">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-[#7D90AB]">
                    Your Department Token
                  </p>
                  <p className="mt-1 font-mono text-[54px] font-extrabold leading-none tracking-tight text-[#0B224B] tabular-nums dark:text-white sm:text-[66px]">
                    {issuedResult.token.token_number}
                  </p>
                </div>
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-50 px-3 py-1.5 text-[11.5px] font-semibold text-slate-600 dark:border-[#2B3B52] dark:bg-[#0B1629] dark:text-[#9FB0C7]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#1769E0] dark:text-[#38BDF8]" />
                  No Login Needed
                </div>
              </div>

              {/* Department, Room & Doctor details */}
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2.5">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-[#1769E0] dark:bg-[#0D2144] dark:text-[#38BDF8]">
                    <Building2 className="h-4 w-4" />
                  </span>
                  <span className="font-display text-lg font-extrabold text-[#122646] dark:text-white">
                    {issuedResult.token.department_name}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13.5px] text-slate-600 dark:text-[#9FB0C7]">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-slate-400 dark:text-[#6E819D]" />
                    {issuedResult.token.floor_room}
                  </span>
                  {issuedResult.token.doctor_name && (
                    <span className="inline-flex items-center gap-1.5">
                      <Stethoscope className="h-3.5 w-3.5 text-slate-400 dark:text-[#6E819D]" />
                      {issuedResult.token.doctor_name}
                    </span>
                  )}
                </div>
              </div>

              {/* Metric stat tiles */}
              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-2xl border border-emerald-200/70 bg-emerald-50/55 px-3 py-3.5 dark:border-emerald-800/35 dark:bg-emerald-950/25">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-emerald-800/80 dark:text-emerald-300/80">
                    Now Serving
                  </p>
                  <p className="mt-1 whitespace-nowrap font-mono text-[17px] font-extrabold text-[#0F7D52] tabular-nums dark:text-[#34D399] sm:text-[18px]">
                    {issuedResult.token.currently_serving ?? 'Ready'}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/75 px-3 py-3.5 dark:border-[#2B3B52] dark:bg-[#0B1629]">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#7D90AB]">
                    Position
                  </p>
                  <p className="mt-1 whitespace-nowrap font-mono text-[17px] font-extrabold text-[#0F2B5B] tabular-nums dark:text-white sm:text-[18px]">
                    #{issuedResult.token.queue_position ?? 1}
                  </p>
                </div>
                <div className="rounded-2xl border border-sky-200/80 bg-sky-50/65 px-3 py-3.5 dark:border-[#1E3A5F] dark:bg-[#0D2144]">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-sky-800/80 dark:text-sky-300/80">
                    Est. Wait
                  </p>
                  <p className="mt-1 whitespace-nowrap font-mono text-[17px] font-extrabold text-[#1769E0] tabular-nums dark:text-[#38BDF8] sm:text-[18px]">
                    {formatWaitMins(issuedResult.token.estimated_wait_mins)}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/75 px-3 py-3.5 dark:border-[#2B3B52] dark:bg-[#0B1629]">
                  <p className="inline-flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#7D90AB]">
                    <Clock className="h-3 w-3 shrink-0" />
                    Issued
                  </p>
                  <p className="mt-1 whitespace-nowrap font-mono text-[15.5px] font-extrabold text-[#0F2B5B] tabular-nums dark:text-white sm:text-[16.5px]">
                    {formatTime(issuedResult.token.issued_at)}
                  </p>
                </div>
              </div>

              <p className="mt-4 text-[12.5px] leading-relaxed text-slate-500 dark:text-[#8B9BB2]">
                Keep this private QR slip to view live queue updates and send arrival messages — no login required.
              </p>

              {isLocalDemo && (
                <div className="mt-3 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-100">
                  <strong className="font-semibold">Local demo mode:</strong> Saved inside this browser only — connect a backend database for cross-device QR scanning.
                </div>
              )}
            </div>

            {/* Right: Perforated QR Ticket Stub */}
            <div className="relative flex flex-col items-center justify-center border-t-2 border-dashed border-slate-200 bg-gradient-to-b from-slate-50/70 to-sky-50/40 p-6 dark:border-[#2B3B52] dark:from-[#0C172B] dark:to-[#0A1324] md:col-span-4 md:border-l-2 md:border-t-0 md:p-7">
              <div
                ref={qrPlateRef}
                className="alb-qr-plate flex flex-col items-center rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_10px_28px_rgba(15,43,91,0.08)]"
              >
                <QRCodeSVG
                  value={trackUrl}
                  size={156}
                  fgColor="#0B1428"
                  bgColor="#FFFFFF"
                  level="M"
                />
                <p className="mt-2.5 font-mono text-sm font-extrabold tracking-wide text-[#0B1428] tabular-nums">
                  {issuedResult.token.token_number}
                </p>
              </div>
              <p className="mt-3 max-w-[200px] text-center text-[11.5px] leading-relaxed text-slate-500 dark:text-[#8B9BB2]">
                Scan anytime for live tracking — no personal info stored in QR
              </p>
            </div>
          </div>

          {downloadError && (
            <div
              role="alert"
              className="mx-6 mb-4 rounded-xl border border-amber-200 bg-amber-50/85 px-4 py-3 text-xs font-medium text-amber-900 print:hidden sm:mx-8"
            >
              {downloadError}
            </div>
          )}

          {/* Action Footer */}
          <div className="flex flex-col gap-3 border-t border-slate-200/80 bg-slate-50/60 px-6 py-4 print:hidden dark:border-[#2B3B52] dark:bg-[#0B1629]/70 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-8 sm:py-5">
            <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={() => void handleDownloadTicket()}
                disabled={downloading}
                className="col-span-2 sm:col-span-1 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0F2B5B] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#173d80] disabled:opacity-60 cursor-pointer"
              >
                <Download className="h-4 w-4" strokeWidth={1.85} />
                {downloading ? 'Saving...' : 'Download Ticket'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-[#123B66] transition-colors hover:bg-slate-50 dark:border-[#2B3B52] dark:bg-[#16243A] dark:text-[#E2E8F0] dark:hover:bg-[#1C2D45] cursor-pointer"
              >
                <Printer className="h-4 w-4" strokeWidth={1.75} />
                Print Slip
              </button>
              {issuedResult.token.location_code && (
                <button
                  type="button"
                  onClick={() => onNavigateToLocation(issuedResult.token.location_code!)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#1769E0]/30 bg-[#EAF3FF]/70 px-4 py-2.5 text-sm font-semibold text-[#1769E0] transition-colors hover:bg-[#EAF3FF] dark:border-[#38BDF8]/35 dark:bg-[#0D2144] dark:text-[#7DD3FC] dark:hover:bg-[#14305F] cursor-pointer"
                >
                  <Navigation className="h-4 w-4" strokeWidth={1.75} />
                  Find Room
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => onTrackWithCredential(issuedResult.tracking_token)}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1769E0] to-[#0F5CC4] px-6 py-2.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(23,105,224,0.26)] transition-all hover:from-[#1256BA] hover:to-[#0C4BA3] active:scale-[0.98] cursor-pointer sm:w-auto"
            >
              Track My Token Live →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
