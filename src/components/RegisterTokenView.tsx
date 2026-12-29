import { useState, useEffect, useRef } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Baby,
  Bone,
  Brain,
  CheckCircle2,
  Download,
  Ear,
  Eye,
  HeartPulse,
  Navigation,
  Printer,
  ShieldAlert,
  Smile,
  Sparkles,
  Stethoscope,
  UserRound,
  Wind,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { apiRequest, ApiError, savePatientSlip } from '../lib/api';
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
  const qrPlateRef = useRef<HTMLDivElement | null>(null);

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
        <div className="alb-panel-enter bg-white border border-slate-200 rounded-xl p-6 sm:p-10 shadow-xs">
          <div className="flex items-center gap-2 text-[#16A36A] text-sm font-semibold mb-6">
            <CheckCircle2 className="w-5 h-5" strokeWidth={1.75} />
            Token Confirmed — Private Tracking Slip Ready
          </div>

          <div className="grid md:grid-cols-12 gap-8 items-center">
            <div className="md:col-span-8">
              <p className="text-xs font-medium text-[#64748B]">Your Department Token</p>
              <p className="font-mono text-5xl sm:text-6xl font-bold text-[#123B66] tracking-tight tabular-nums mt-1">
                {issuedResult.token.token_number}
              </p>
              <p className="mt-2 font-display text-xl font-bold text-[#172B4D]">
                {issuedResult.token.department_name}
              </p>
              <p className="text-sm text-[#64748B]">
                {issuedResult.token.floor_room}
                {issuedResult.token.doctor_name ? ` · ${issuedResult.token.doctor_name}` : ''}
              </p>

              <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-5 pt-5 border-t border-slate-200 text-sm">
                <div>
                  <p className="text-xs text-[#64748B]">Now Serving</p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#16A36A] tabular-nums">
                    {issuedResult.token.currently_serving ?? 'Ready'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Queue Position</p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#123B66] tabular-nums">
                    #{issuedResult.token.queue_position ?? 1}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Estimated Wait</p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#1769E0] tabular-nums">
                    {formatWaitMins(issuedResult.token.estimated_wait_mins)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Issued At</p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#123B66] tabular-nums">
                    {formatTime(issuedResult.token.issued_at)}
                  </p>
                </div>
              </div>
              <p className="mt-4 text-xs text-[#64748B]">
                Keep this private QR slip to view live updates and send arrival messages — no login required.
              </p>
            </div>

            <div
              ref={qrPlateRef}
              className="md:col-span-4 flex flex-col items-center p-5 rounded-xl bg-white border border-slate-200 alb-qr-plate"
            >
              <QRCodeSVG value={trackUrl} size={156} fgColor="#0B1428" bgColor="#FFFFFF" />
              <p className="mt-2 font-mono text-sm font-bold text-[#0B1428] tabular-nums">
                {issuedResult.token.token_number}
              </p>
              <p className="mt-1 text-xs text-slate-600 text-center">
                Scan anytime with your phone camera for private live tracking
              </p>
            </div>
          </div>

          {downloadError && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs font-medium text-amber-900 print:hidden"
            >
              {downloadError}
            </div>
          )}

          <div className="mt-8 pt-6 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 print:hidden">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleDownloadTicket()}
                disabled={downloading}
                className="inline-flex min-h-[44px] items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F2B5B] rounded-lg hover:bg-[#173d80] disabled:opacity-60 cursor-pointer"
              >
                <Download className="w-4 h-4" strokeWidth={1.75} />
                {downloading ? 'Saving...' : 'Download Ticket'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[44px] items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#123B66] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Printer className="w-4 h-4" strokeWidth={1.75} />
                Print Slip
              </button>
              {issuedResult.token.location_code && (
                <button
                  type="button"
                  onClick={() => onNavigateToLocation(issuedResult.token.location_code!)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#1769E0] border border-[#1769E0]/30 bg-[#EAF3FF]/50 rounded-lg hover:bg-[#EAF3FF] cursor-pointer"
                >
                  <Navigation className="w-4 h-4" strokeWidth={1.75} />
                  Find Room on Map
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => onTrackWithCredential(issuedResult.tracking_token)}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] cursor-pointer"
            >
              Track My Token Live →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
