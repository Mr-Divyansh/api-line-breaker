import { useState } from 'react';
import {
  AlertTriangle,
  Ambulance,
  ArrowRight,
  Clock,
  Info,
  MapPin,
  Navigation,
  PhoneCall,
  ShieldAlert,
  X,
} from 'lucide-react';

interface EmergencyViewProps {
  onOpenRoute: (fromCode: string, toCode: string) => void;
}

const WARNING_SIGNS = [
  'Severe chest pain, pressure, or pain spreading to arm or jaw',
  'Difficulty breathing, shortness of breath, or choking',
  'Sudden numbness, weakness, confusion, or trouble speaking',
  'Heavy bleeding, deep trauma, burns, or suspected fracture',
  'Seizures, fainting, or loss of consciousness',
  'Severe allergic reaction (swelling of face, lips, or throat)',
];

export function EmergencyView({ onOpenRoute }: EmergencyViewProps) {
  const [confirmCallOpen, setConfirmCallOpen] = useState(false);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Urgent Header Banner */}
      <section className="bg-[#DC4545] text-white rounded-2xl p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider bg-white/15 px-3 py-1 rounded-md">
              <AlertTriangle className="w-4 h-4" />
              Urgent Care — No OPD Token Required
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
              Need Immediate Emergency Help?
            </h1>
            <p className="text-sm sm:text-base text-white/90 leading-relaxed">
              Do not wait in an outpatient queue. Proceed directly to the 24/7 Emergency Department on the Ground Floor or call emergency services immediately.
            </p>
          </div>

          <div className="flex flex-col gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmCallOpen(true)}
              className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 text-base font-bold text-[#DC4545] bg-white rounded-xl hover:bg-red-50 transition-colors cursor-pointer"
            >
              <PhoneCall className="w-5 h-5" />
              Call 112 (Emergency)
            </button>
            <button
              type="button"
              onClick={() => onOpenRoute('ENT-01', 'EMG-02')}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#123B66] rounded-xl hover:bg-[#0D2A4A] transition-colors cursor-pointer"
            >
              <Navigation className="w-4 h-4" />
              Route to Emergency Dept
            </button>
          </div>
        </div>
      </section>

      {/* Honest Non-Dispatch Notice */}
      <div className="flex items-start gap-3 p-4 rounded-xl bg-[#EAF3FF] border border-[#1769E0]/25 text-sm text-[#123B66]">
        <Info className="w-5 h-5 text-[#1769E0] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Important notice:</strong> API Line Breaker does <strong>not</strong> provide medical diagnosis and does <strong>not</strong> automatically contact ambulances or dispatch emergency responders. Calling 112 opens your device&apos;s phone dialer only after you confirm below.
        </p>
      </div>

      {/* Quick Indoor Emergency Routes */}
      <section className="grid md:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-[#DC4545] font-display font-bold text-lg">
              <ShieldAlert className="w-5 h-5" />
              Emergency Department (24/7 Triage)
            </div>
            <p className="text-sm text-[#64748B] leading-relaxed">
              Located on the Ground Floor East Wing (<span className="font-mono text-[#123B66]">EMG-02</span>). Direct wheelchair-accessible corridor from the Main Entrance with urgent stabilization rooms.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#64748B]">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#1769E0]" />
                Ground Floor · East Wing
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#16A36A]" />
                Open 24 Hours
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenRoute('ENT-01', 'EMG-02')}
            className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] transition-colors cursor-pointer"
          >
            Open Indoor Route from Main Entrance
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-[#123B66] font-display font-bold text-lg">
              <Ambulance className="w-5 h-5 text-[#DC4545]" />
              Emergency &amp; Ambulance Entrance
            </div>
            <p className="text-sm text-[#64748B] leading-relaxed">
              Direct ambulance drop-off bay and urgent walk-in entry (<span className="font-mono text-[#123B66]">EMG-01</span>) on the Ground Floor south-east side. Skip regular OPD registration completely.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#64748B]">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#1769E0]" />
                Ground Floor · Ambulance Bay
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Navigation className="w-3.5 h-3.5 text-[#16A36A]" />
                Step-Free Entry
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenRoute('ENT-01', 'EMG-01')}
            className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 text-sm font-semibold text-[#123B66] bg-[#EAF3FF] border border-[#1769E0]/25 rounded-lg hover:bg-[#1769E0]/15 transition-colors cursor-pointer"
          >
            Guide Me to Ambulance Entrance
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Warning Signs Checklist */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7">
        <h2 className="font-display text-xl font-bold text-[#123B66]">
          When to Seek Immediate Emergency Care
        </h2>
        <p className="text-sm text-[#64748B] mt-1">
          If you or someone with you experiences any of the following, ask nearby hospital staff for immediate assistance or call 112:
        </p>
        <ul className="mt-5 grid sm:grid-cols-2 gap-3.5">
          {WARNING_SIGNS.map((item) => (
            <li
              key={item}
              className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#F8FAFC] border border-slate-200 text-sm text-[#172B4D]"
            >
              <AlertTriangle className="w-4 h-4 text-[#DC4545] shrink-0 mt-0.5" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Hospital Desk Contact Numbers (Sample / Demo Info) */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-display font-bold text-[#123B66]">
            Demo Hospital Helpdesk &amp; Emergency Contacts
          </h3>
          <p className="text-xs text-[#64748B] mt-1">
            National emergency number 112 (India). Helpdesk details below are fictional demo placeholders.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-sm font-mono tabular-nums">
          <div className="px-4 py-2 rounded-lg bg-[#F8FAFC] border border-slate-200">
            <span className="font-sans text-[11px] block text-[#64748B]">Emergency Helpline</span>
            <strong className="text-[#DC4545]">112</strong>
          </div>
          <div className="px-4 py-2 rounded-lg bg-[#F8FAFC] border border-slate-200">
            <span className="font-sans text-[11px] block text-[#64748B]">OPD Helpdesk (Demo)</span>
            <strong className="text-[#123B66]">Ext. 100</strong>
          </div>
        </div>
      </section>

      {/* Explicit Confirmation Modal before dialing tel:112 */}
      {confirmCallOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#123B66]/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm emergency call to 112"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-[#DC4545]">
                <PhoneCall className="w-5 h-5 shrink-0" />
                <h2 className="font-display text-lg font-bold text-[#123B66]">
                  Confirm Call to 112
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setConfirmCallOpen(false)}
                aria-label="Close confirmation dialog"
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[#172B4D] leading-relaxed">
              This will open your device&apos;s phone dialer to call <strong>112</strong> (emergency services). Please confirm only if you intend to place a real emergency call.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmCallOpen(false)}
                className="px-4 py-2 text-sm font-medium text-[#64748B] hover:text-[#123B66] cursor-pointer"
              >
                Cancel
              </button>
              <a
                href="tel:112"
                onClick={() => setConfirmCallOpen(false)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-[#DC4545] rounded-lg hover:bg-red-700 transition-colors"
              >
                <PhoneCall className="w-4 h-4" />
                Open Dialer (112)
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
