import { useState, useEffect } from 'react';
import { ArrowLeft, CheckCircle2, Navigation, Printer } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { apiRequest, ApiError } from '../lib/api';
import { formatTime, formatWaitMins } from '../lib/format';
import type { Department, DoctorInfo, PatientRecord, QueueToken } from '../types';

interface RegisterTokenViewProps {
  departments: Department[];
  initialDepartmentId?: string | null;
  onTrackToken: (tokenNumber: string) => void;
  onNavigateToLocation: (locationCode: string) => void;
  onBackHome: () => void;
  onRefreshDepartments: () => void;
}

export function RegisterTokenView({
  departments,
  initialDepartmentId,
  onTrackToken,
  onNavigateToLocation,
  onBackHome,
  onRefreshDepartments,
}: RegisterTokenViewProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [phone, setPhone] = useState('');
  const [visitReason, setVisitReason] = useState('');
  const [selectedDeptId, setSelectedDeptId] = useState<string>(initialDepartmentId || '');
  const [doctors, setDoctors] = useState<DoctorInfo[]>([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('');
  const [patient, setPatient] = useState<PatientRecord | null>(null);
  const [issuedToken, setIssuedToken] = useState<QueueToken | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialDepartmentId) setSelectedDeptId(initialDepartmentId);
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

  const handleStep1Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (fullName.trim().length < 2) return setError('Please enter your full name.');
    const parsedAge = Number(age);
    if (!age || Number.isNaN(parsedAge) || parsedAge < 0 || parsedAge > 120) {
      return setError('Please enter a valid age between 0 and 120.');
    }
    if (phone.trim().length < 7) return setError('Please enter a valid contact phone number.');

    setSubmitting(true);
    try {
      const record = await apiRequest<PatientRecord>('/patients', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName.trim(),
          age: parsedAge,
          phone: phone.trim(),
          visit_reason: visitReason.trim() || undefined,
        }),
      });
      setPatient(record);
      setStep(2);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to register patient details.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGenerateToken = async () => {
    if (!patient || !selectedDeptId) {
      setError('Please select a department to continue.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const token = await apiRequest<QueueToken>('/queues/tokens', {
        method: 'POST',
        body: JSON.stringify({
          patient_id: patient.id,
          department_id: selectedDeptId,
          doctor_id: selectedDoctorId || null,
        }),
      });
      setIssuedToken(token);
      setStep(3);
      onRefreshDepartments();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to issue token. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const trackUrl =
    issuedToken && typeof window !== 'undefined'
      ? `${window.location.origin}/?token=${encodeURIComponent(issuedToken.token_number)}`
      : '';

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <button
        type="button"
        onClick={onBackHome}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#64748B] hover:text-[#123B66] mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Homepage
      </button>

      <div className="mb-8">
        <p className="text-xs font-semibold text-[#1769E0] mb-1">
          No Account Required · Demo Mode Sample Data
        </p>
        <h1 className="font-display text-3xl font-extrabold text-[#123B66]">
          Patient Registration &amp; Token Generation
        </h1>
        <p className="mt-2 text-sm text-[#64748B]">
          Only minimal information is collected to generate your unique department-wise token.
        </p>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-3 gap-4 mb-8 pb-6 border-b border-slate-200 text-sm">
        {[
          { num: 1, label: 'Patient Details' },
          { num: 2, label: 'Department & Doctor' },
          { num: 3, label: 'Digital Token' },
        ].map((item) => {
          const active = step === item.num;
          const done = step > item.num;
          return (
            <div key={item.num} className="flex items-center gap-2.5">
              <span
                className={`w-6 h-6 rounded-full font-mono text-xs font-semibold flex items-center justify-center shrink-0 ${
                  done
                    ? 'bg-[#16A36A] text-white'
                    : active
                      ? 'bg-[#1769E0] text-white'
                      : 'bg-slate-200 text-[#64748B]'
                }`}
              >
                {item.num}
              </span>
              <span className={`font-medium truncate ${active || done ? 'text-[#123B66]' : 'text-[#64748B]'}`}>
                {item.label}
              </span>
            </div>
          );
        })}
      </div>

      {error && (
        <div role="alert" className="mb-6 p-4 rounded-lg border border-[#DC4545]/30 bg-[#DC4545]/5 text-sm text-[#DC4545] font-medium">
          {error}
        </div>
      )}

      {step === 1 && (
        <form onSubmit={handleStep1Submit} className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
          <div className="grid sm:grid-cols-2 gap-5">
            <div className="sm:col-span-2">
              <label htmlFor="reg-name" className="block text-sm font-medium text-[#123B66] mb-1.5">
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
              <label htmlFor="reg-age" className="block text-sm font-medium text-[#123B66] mb-1.5">
                Age (years)
              </label>
              <input
                id="reg-age"
                type="number"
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
              <label htmlFor="reg-phone" className="block text-sm font-medium text-[#123B66] mb-1.5">
                Mobile Number
              </label>
              <input
                id="reg-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g., 555-0199"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="reg-reason" className="block text-sm font-medium text-[#123B66] mb-1.5">
                Basic Visit Information <span className="font-normal text-[#64748B]">(Optional)</span>
              </label>
              <input
                id="reg-reason"
                type="text"
                value={visitReason}
                onChange={(e) => setVisitReason(e.target.value)}
                placeholder="e.g., Fever check, routine follow-up"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
              />
            </div>
          </div>

          <p className="text-xs text-[#64748B]">
            Demo notice: Please enter fictional test details only. Do not enter real patient health data.
          </p>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Saving...' : 'Continue to Department Selection'}
            </button>
          </div>
        </form>
      )}

      {step === 2 && patient && (
        <div className="space-y-6">
          <div className="bg-[#EAF3FF]/65 border border-[#1769E0]/20 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-[#123B66]">
              Registering <strong>{patient.full_name}</strong> · Ref <span className="font-mono">{patient.patient_reference}</span>
            </span>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="text-xs font-semibold text-[#1769E0] hover:underline cursor-pointer"
            >
              Edit Details
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            {departments.map((dept) => {
              const selected = selectedDeptId === dept.id;
              return (
                <button
                  key={dept.id}
                  type="button"
                  onClick={() => {
                    setSelectedDeptId(dept.id);
                    setError(null);
                  }}
                  className={`text-left p-5 rounded-xl border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#EAF3FF] border-[#1769E0]'
                      : 'bg-white border-slate-200 hover:border-[#1769E0]/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-display text-base font-bold text-[#123B66]">{dept.name}</p>
                      <p className="text-xs text-[#64748B] mt-0.5">{dept.floor_room}</p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#1769E0]">{dept.code}</span>
                  </div>
                  <p className="mt-2.5 text-xs text-[#64748B] leading-relaxed">{dept.description}</p>
                  <div className="mt-4 pt-3 border-t border-slate-200/80 flex items-center justify-between text-xs text-[#172B4D] tabular-nums">
                    <span>Serving {dept.currently_serving ?? 'Ready'} · {dept.waiting_count ?? 0} waiting</span>
                    <span className="font-mono font-semibold text-[#123B66]">
                      {formatWaitMins(dept.estimated_wait_mins)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {selectedDeptId && doctors.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <label htmlFor="reg-doctor" className="block text-sm font-semibold text-[#123B66] mb-2">
                Preferred Doctor <span className="font-normal text-[#64748B]">(Optional)</span>
              </label>
              <select
                id="reg-doctor"
                value={selectedDoctorId}
                onChange={(e) => setSelectedDoctorId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
              >
                <option value="">First available doctor in department</option>
                {doctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.name} — {doc.designation} ({doc.room_label})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="px-4 py-2.5 text-sm font-medium text-[#64748B] hover:text-[#123B66] cursor-pointer"
            >
              Back
            </button>
            <button
              type="button"
              disabled={!selectedDeptId || submitting}
              onClick={handleGenerateToken}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Generating Token...' : 'Generate My Token'}
            </button>
          </div>
        </div>
      )}

      {step === 3 && issuedToken && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-10">
          <div className="flex items-center gap-2 text-[#16A36A] text-sm font-semibold mb-6">
            <CheckCircle2 className="w-5 h-5" />
            Token Confirmed
          </div>

          <div className="grid md:grid-cols-12 gap-8 items-center">
            <div className="md:col-span-8">
              <p className="text-xs font-medium text-[#64748B]">Your Department Token</p>
              <p className="font-mono text-6xl font-bold text-[#123B66] tracking-tight tabular-nums mt-1">
                {issuedToken.token_number}
              </p>
              <p className="mt-2 font-display text-xl font-bold text-[#172B4D]">
                {issuedToken.department_name}
              </p>
              <p className="text-sm text-[#64748B]">
                {issuedToken.floor_room}
                {issuedToken.doctor_name ? ` · ${issuedToken.doctor_name}` : ''}
              </p>

              <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-5 pt-5 border-t border-slate-200 text-sm">
                <div>
                  <p className="text-xs text-[#64748B]">Now Serving</p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#16A36A] tabular-nums">
                    {issuedToken.currently_serving ?? 'Ready'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Queue Position</p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#123B66] tabular-nums">
                    #{issuedToken.queue_position ?? 1}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Estimated Wait</p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#1769E0] tabular-nums">
                    {formatWaitMins(issuedToken.estimated_wait_mins)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Issued At</p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#123B66] tabular-nums">
                    {formatTime(issuedToken.issued_at)}
                  </p>
                </div>
              </div>
              <p className="mt-4 text-xs text-[#64748B]">
                Patient Reference: <span className="font-mono text-[#172B4D]">{issuedToken.patient_reference}</span> · Wait estimates are approximate.
              </p>
            </div>

            <div className="md:col-span-4 flex flex-col items-center p-5 rounded-xl bg-[#F8FAFC] border border-slate-200">
              <QRCodeSVG value={trackUrl} size={140} fgColor="#123B66" bgColor="#F8FAFC" />
              <p className="mt-3 text-xs text-[#64748B] text-center">
                Scan anytime to track queue updates
              </p>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 print:hidden">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#123B66] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Print Slip
              </button>
              {issuedToken.location_code && (
                <button
                  type="button"
                  onClick={() => onNavigateToLocation(issuedToken.location_code!)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#1769E0] border border-[#1769E0]/30 bg-[#EAF3FF]/50 rounded-lg hover:bg-[#EAF3FF] cursor-pointer"
                >
                  <Navigation className="w-4 h-4" />
                  Find Room on Map
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => onTrackToken(issuedToken.token_number)}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] cursor-pointer"
            >
              Track Live Queue
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
