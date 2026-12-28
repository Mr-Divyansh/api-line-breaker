import React, { useRef, useState } from 'react';
import {
  Activity,
  Ambulance,
  ArrowRight,
  ArrowUpDown,
  BriefcaseMedical,
  Car,
  CheckCircle2,
  Droplets,
  FlaskConical,
  Hospital,
  Info,
  MapPin,
  Navigation,
  Phone,
  PhoneCall,
  Pill,
  ShieldAlert,
  Siren,
  UserRound,
  Users,
} from 'lucide-react';
import {
  getBuildingShort,
  getFloorLabel,
  getLocationById,
  type RoomVisualKind,
} from '../data/hospitalMapData';
import type { AppView } from '../lib/format';
import {
  EMERGENCY_CONTACTS,
  type EmergencyContactItem,
} from './emergency/emergencyContactsData';
import { EmergencyCallDialog } from './emergency/EmergencyCallDialog';
import { EmergencyMapPreview } from './emergency/EmergencyMapPreview';
import emergencyBayHero from '../assets/images/emergency_bay_photo_1798490491737.jpg';

interface EmergencyViewProps {
  onOpenRoute: (fromCode: string, toCode: string) => void;
  onNavigate?: (view: AppView) => void;
}

const ASSISTANCE_LOCATION_IDS = [
  'a-g-emergency',
  'a-g-reception',
  'a-g-registration',
  'a-g-parking',
  'a-g-waiting',
  'a-g-pharmacy',
  'a-1-lab',
  'a-2-bloodbank',
  'a-g-lift',
];

const EMERGENCY_STEPS = [
  {
    num: '01',
    title: 'Contact Emergency Services',
    text: 'For immediate emergencies, call 112 right away using your phone dialer.',
    icon: PhoneCall,
  },
  {
    num: '02',
    title: 'Share Your Location',
    text: 'Clearly communicate your location, landmark, and relevant details to emergency responders.',
    icon: MapPin,
  },
  {
    num: '03',
    title: 'Follow Professional Guidance',
    text: 'Follow instructions from qualified emergency responders and healthcare professionals.',
    icon: ShieldAlert,
  },
  {
    num: '04',
    title: 'Reach the Emergency Department',
    text: 'Use the designated emergency entrance (Block A, Ground Floor) when directed.',
    icon: Navigation,
  },
];

function getFacilityIcon(kind: RoomVisualKind) {
  switch (kind) {
    case 'emergency':
      return <Siren className="h-5 w-5 text-rose-600" />;
    case 'reception':
      return <UserRound className="h-5 w-5 text-blue-600" />;
    case 'registration':
      return <BriefcaseMedical className="h-5 w-5 text-blue-600" />;
    case 'parking':
      return <Car className="h-5 w-5 text-slate-700" />;
    case 'waiting':
      return <Users className="h-5 w-5 text-sky-700" />;
    case 'pharmacy':
      return <Pill className="h-5 w-5 text-emerald-600" />;
    case 'lab':
      return <FlaskConical className="h-5 w-5 text-indigo-600" />;
    case 'bloodbank':
      return <Droplets className="h-5 w-5 text-rose-600" />;
    case 'lift':
      return <ArrowUpDown className="h-5 w-5 text-blue-700" />;
    default:
      return <Hospital className="h-5 w-5 text-blue-600" />;
  }
}

export function EmergencyView({ onOpenRoute, onNavigate }: EmergencyViewProps) {
  const [dialogTarget, setDialogTarget] = useState<{
    name: string;
    phone: string;
  } | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const contactsRef = useRef<HTMLElement>(null);
  const facilitiesRef = useRef<HTMLElement>(null);
  const mapRef = useRef<HTMLElement>(null);

  const assistanceFacilities = ASSISTANCE_LOCATION_IDS.map((id) =>
    getLocationById(id),
  ).filter((item): item is NonNullable<typeof item> => Boolean(item));

  const openCallDialog = (name: string, phone: string) => {
    setDialogTarget({ name, phone });
  };

  const scrollToSection = (ref: React.RefObject<HTMLElement | null>) => {
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const openFacilityInMap = (locationCode: string) => {
    onOpenRoute('REC-01', locationCode);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#EAF3FF] via-[#F7FAFF] to-[#EEF4FC] text-slate-800">
      {/* ===================== 2. EMERGENCY HERO SECTION ===================== */}
      <section className="alb-emergency-hero relative overflow-hidden border-b border-rose-200/40 bg-gradient-to-br from-[#071D44] via-[#0F2B5B] to-[#132E5C] pb-20 pt-12 text-white sm:pb-20 sm:pt-14">
        {!heroImgFailed && (
          <img
            src={emergencyBayHero}
            alt="Modern hospital emergency department entrance and ambulance bay at blue hour dusk"
            loading="eager"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="alb-emergency-hero-img pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-[74%_48%] sm:object-[68%_46%]"
          />
        )}
        <div
          aria-hidden="true"
          className="alb-emergency-hero-scrim pointer-events-none absolute inset-0"
        />
        <div
          aria-hidden="true"
          className="alb-emergency-hero-bottom pointer-events-none absolute inset-x-0 bottom-0 h-20"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-20 h-72 w-72 rounded-full bg-rose-500/16 blur-3xl"
        />

        <div className="relative z-10 mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-7 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-rose-400/45 bg-[#071D44]/60 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-rose-100 backdrop-blur-sm">
                <Siren className="h-3.5 w-3.5 text-rose-300" />
                Emergency Assistance
              </span>
              <h1 className="mt-4 text-[32px] font-extrabold leading-[1.08] tracking-tight text-white text-balance sm:text-[46px]">
                Need Immediate <span className="text-rose-400">Help?</span>
              </h1>
              <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-sky-50/92 sm:text-[16px]">
                For immediate emergencies, contact emergency services. Find essential hospital emergency facilities and assistance information here.
              </p>

              {/* Prominent High-Contrast Primary & Secondary Actions */}
              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <button
                  type="button"
                  onClick={() =>
                    openCallDialog('National Emergency Services', '112')
                  }
                  className="inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-full bg-rose-600 px-6 sm:px-7 py-3.5 text-[14.5px] sm:text-[15px] font-extrabold tracking-wide text-white shadow-[0_12px_30px_rgba(225,29,72,0.44)] transition-colors hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rose-300/70 cursor-pointer"
                >
                  <PhoneCall className="h-5 w-5 shrink-0" />
                  CALL EMERGENCY — 112
                </button>

                <button
                  type="button"
                  onClick={() => onOpenRoute('REC-01', 'EMG-01')}
                  className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-white/35 bg-[#071D44]/45 px-5 sm:px-6 py-3.5 text-[13.5px] sm:text-[14px] font-bold text-white backdrop-blur-md transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cyan-300/50 cursor-pointer"
                >
                  <Navigation className="h-4 w-4 shrink-0 text-cyan-300" />
                  FIND EMERGENCY DEPARTMENT
                </button>
              </div>
            </div>

            {/* Honest Prototype Non-Dispatch Notice */}
            <div className="rounded-2xl border border-white/20 bg-[#071D44]/58 p-5 shadow-[0_14px_34px_rgba(7,16,32,0.34)] backdrop-blur-md lg:max-w-[330px]">
              <div className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-wider text-cyan-200">
                <Info className="h-4 w-4 shrink-0 text-cyan-300" />
                Important Notice
              </div>
              <p className="mt-2.5 text-[13px] leading-relaxed text-sky-50/92">
                This prototype does <strong>not</strong> place calls automatically or dispatch ambulances. Selecting Call 112 opens your device dialer only after you confirm.
              </p>
              <p className="mt-2.5 text-[11.5px] font-medium text-sky-200/85">
                No login required · Accessible 24/7
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ===================== 3. EMERGENCY QUICK ACTION CARDS ===================== */}
      <section className="relative z-20 mx-auto -mt-9 max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Card 1: Call Emergency */}
          <button
            type="button"
            onClick={() => openCallDialog('National Emergency Services', '112')}
            className="group flex flex-col justify-between rounded-2xl border border-rose-200 bg-white p-5 text-left shadow-[0_12px_30px_rgba(15,43,91,0.08)] transition-all hover:-translate-y-0.5 hover:border-rose-400 hover:shadow-[0_16px_34px_rgba(225,29,72,0.14)]"
          >
            <div>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                <Phone className="h-5 w-5" />
              </span>
              <h2 className="mt-4 text-[17px] font-extrabold text-[#0F2B5B]">
                Call 112
              </h2>
              <p className="mt-1 text-[13px] leading-relaxed text-slate-600">
                Contact India&apos;s emergency response services.
              </p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-bold text-rose-600 group-hover:gap-2 transition-all">
              Open Dialer
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>

          {/* Card 2: Find Emergency Department */}
          <button
            type="button"
            onClick={() => onOpenRoute('REC-01', 'EMG-01')}
            className="group flex flex-col justify-between rounded-2xl border border-sky-100 bg-white p-5 text-left shadow-[0_12px_30px_rgba(15,43,91,0.08)] transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-[0_16px_34px_rgba(22,119,242,0.12)]"
          >
            <div>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-100 text-blue-700">
                <MapPin className="h-5 w-5" />
              </span>
              <h2 className="mt-4 text-[17px] font-extrabold text-[#0F2B5B]">
                Find Emergency Department
              </h2>
              <p className="mt-1 text-[13px] leading-relaxed text-slate-600">
                Locate the hospital&apos;s emergency department.
              </p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-bold text-blue-700 group-hover:gap-2 transition-all">
              Open on Floor Map
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>

          {/* Card 3: Ambulance Information */}
          <button
            type="button"
            onClick={() => scrollToSection(contactsRef)}
            className="group flex flex-col justify-between rounded-2xl border border-sky-100 bg-white p-5 text-left shadow-[0_12px_30px_rgba(15,43,91,0.08)] transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-[0_16px_34px_rgba(22,119,242,0.12)]"
          >
            <div>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700">
                <Ambulance className="h-5 w-5" />
              </span>
              <h2 className="mt-4 text-[17px] font-extrabold text-[#0F2B5B]">
                Ambulance Information
              </h2>
              <p className="mt-1 text-[13px] leading-relaxed text-slate-600">
                View available verified ambulance contact information.
              </p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-bold text-cyan-700 group-hover:gap-2 transition-all">
              View Contacts
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>

          {/* Card 4: Hospital Assistance */}
          <button
            type="button"
            onClick={() => scrollToSection(facilitiesRef)}
            className="group flex flex-col justify-between rounded-2xl border border-sky-100 bg-white p-5 text-left shadow-[0_12px_30px_rgba(15,43,91,0.08)] transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-[0_16px_34px_rgba(22,119,242,0.12)]"
          >
            <div>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                <Hospital className="h-5 w-5" />
              </span>
              <h2 className="mt-4 text-[17px] font-extrabold text-[#0F2B5B]">
                Hospital Assistance
              </h2>
              <p className="mt-1 text-[13px] leading-relaxed text-slate-600">
                Find reception, registration and available assistance facilities.
              </p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-bold text-indigo-700 group-hover:gap-2 transition-all">
              Browse Facilities
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>
        </div>
      </section>

      {/* ===================== 4. HOSPITAL EMERGENCY LOCATION MAP PREVIEW ===================== */}
      <section
        ref={mapRef}
        className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 lg:px-8"
      >
        <EmergencyMapPreview onOpenRoute={onOpenRoute} />
      </section>

      {/* ===================== 5. EMERGENCY CONTACT DIRECTORY ===================== */}
      <section
        ref={contactsRef}
        id="emergency-contacts"
        className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8"
      >
        <div className="mb-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-rose-600">
            Verified Directory
          </p>
          <h2 className="mt-1 text-[28px] font-extrabold tracking-tight text-[#0F2B5B]">
            Important Emergency Contacts
          </h2>
          <p className="mt-1 text-[13.5px] text-slate-600">
            Quick access to verified emergency helplines and hospital desk availability. Unconfigured hospital phone numbers are never fabricated.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {EMERGENCY_CONTACTS.map((contact: EmergencyContactItem) => {
            const isPrimary = contact.phoneNumber === '112';
            return (
              <article
                key={contact.contactId}
                className={`flex flex-col justify-between rounded-2xl border p-5 shadow-[0_6px_20px_rgba(15,43,91,0.04)] ${
                  isPrimary
                    ? 'border-rose-200 bg-gradient-to-br from-rose-50/60 to-white'
                    : contact.isAvailable
                      ? 'border-sky-200/80 bg-white'
                      : 'border-slate-200 bg-slate-50/75'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      {contact.contactCategory}
                    </span>
                    {contact.isVerified ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="h-3 w-3" />
                        Verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[10.5px] font-bold text-slate-600">
                        Not Configured
                      </span>
                    )}
                  </div>

                  <h3 className="mt-2.5 text-[18px] font-extrabold text-[#0F2B5B]">
                    {contact.contactName}
                  </h3>
                  <p className="mt-1 text-[13px] leading-relaxed text-slate-600">
                    {contact.description}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <div>
                    <p
                      className={`font-mono text-[22px] font-extrabold leading-none ${
                        contact.isAvailable
                          ? isPrimary
                            ? 'text-rose-600'
                            : 'text-[#0F2B5B]'
                          : 'text-[14px] font-sans font-semibold text-slate-500'
                      }`}
                    >
                      {contact.phoneNumber ?? 'Phone unavailable'}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {contact.availabilityNote}
                    </p>
                  </div>

                  {contact.isAvailable && contact.phoneNumber ? (
                    <button
                      type="button"
                      onClick={() =>
                        openCallDialog(
                          contact.contactName,
                          contact.phoneNumber!,
                        )
                      }
                      className={`inline-flex shrink-0 items-center gap-2 rounded-full px-5 py-2.5 text-[12.5px] font-bold text-white transition-colors ${
                        isPrimary
                          ? 'bg-rose-600 hover:bg-rose-700'
                          : 'bg-[#0F2B5B] hover:bg-[#173d80]'
                      }`}
                    >
                      <PhoneCall className="h-3.5 w-3.5" />
                      Call {contact.phoneNumber}
                    </button>
                  ) : contact.fallbackLocationCode ? (
                    <button
                      type="button"
                      onClick={() =>
                        openFacilityInMap(contact.fallbackLocationCode!)
                      }
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-sky-200 bg-white px-4 py-2 text-[12px] font-semibold text-blue-700 transition-colors hover:bg-sky-50"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      Find Desk on Map
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* ===================== 6. EMERGENCY INSTRUCTIONS ===================== */}
      <section className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-sky-100 bg-white p-6 shadow-[0_10px_28px_rgba(15,43,91,0.05)] sm:p-8">
          <div className="mb-6">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-blue-600">
              Basic Guidance
            </p>
            <h2 className="mt-1 text-[26px] font-extrabold tracking-tight text-[#0F2B5B]">
              What Should You Do in an Emergency?
            </h2>
            <p className="mt-1 text-[13px] text-slate-600">
              General safety steps only — this information is not a substitute for professional emergency care.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {EMERGENCY_STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.num}
                  className="rounded-2xl border border-sky-100 bg-gradient-to-b from-sky-50/55 to-white p-5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[13px] font-extrabold text-blue-600">
                      {step.num}
                    </span>
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#0F2B5B] shadow-sm border border-sky-100">
                      <Icon className="h-4 w-4" />
                    </span>
                  </div>
                  <h3 className="mt-4 text-[15.5px] font-bold text-[#0F2B5B]">
                    {step.title}
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-slate-600">
                    {step.text}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ===================== 7. HOSPITAL ASSISTANCE FACILITIES ===================== */}
      <section
        ref={facilitiesRef}
        id="emergency-assistance-facilities"
        className="mx-auto max-w-[1200px] px-4 pb-12 pt-6 sm:px-6 lg:px-8"
      >
        <div className="mb-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-blue-600">
            Campus Support
          </p>
          <h2 className="mt-1 text-[28px] font-extrabold tracking-tight text-[#0F2B5B]">
            Hospital Assistance Facilities
          </h2>
          <p className="mt-1 text-[13.5px] text-slate-600">
            Shared directory connected directly to the interactive Find Place map.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {assistanceFacilities.map((fac) => {
            const isEmergency = fac.category === 'Emergency';
            return (
              <article
                key={fac.id}
                className={`flex flex-col justify-between rounded-2xl border p-5 transition-all hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(15,43,91,0.08)] ${
                  isEmergency
                    ? 'border-rose-200 bg-rose-50/45'
                    : 'border-sky-100 bg-white hover:border-blue-200'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                        isEmergency ? 'bg-rose-100' : 'bg-sky-50'
                      }`}
                    >
                      {getFacilityIcon(fac.kind)}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-slate-600">
                      {fac.roomNumber}
                    </span>
                  </div>
                  <h3 className="mt-3 text-[16px] font-bold text-[#0F2B5B]">
                    {fac.name}
                  </h3>
                  <p className="mt-0.5 text-[11.5px] font-semibold text-blue-700">
                    {getBuildingShort(fac.buildingId)} · {getFloorLabel(fac.floor)}
                  </p>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-600">
                    {fac.summary}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openFacilityInMap(fac.code)}
                  className={`mt-4 inline-flex items-center gap-1.5 self-start rounded-full px-4 py-1.5 text-[12px] font-bold transition-colors ${
                    isEmergency
                      ? 'bg-rose-600 text-white hover:bg-rose-700'
                      : 'bg-sky-50 text-blue-700 hover:bg-[#0F2B5B] hover:text-white'
                  }`}
                >
                  Find Location
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </article>
            );
          })}
        </div>
      </section>

      {/* ===================== 8. WEBSITE FOOTER ===================== */}
      <footer className="bg-[#06183A] py-10 text-slate-300">
        <div className="mx-auto flex max-w-[1200px] flex-col justify-between gap-8 px-4 sm:px-6 md:flex-row lg:px-8">
          <div className="max-w-sm">
            <div className="flex items-center gap-2 text-white">
              <Activity className="h-5 w-5 text-cyan-400" />
              <span className="text-[16px] font-bold">API Line Breaker</span>
            </div>
            <p className="mt-2.5 text-[12.5px] leading-relaxed text-slate-400">
              Smart Hospital Queue Management and Emergency Assistance prototype. This app is not a certified emergency dispatch platform.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 text-[12.5px] sm:grid-cols-3">
            <div>
              <p className="font-bold text-white">Quick Links</p>
              <ul className="mt-2.5 space-y-2 text-slate-400">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('home')}
                    className="hover:text-white"
                  >
                    Home
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('find-place')}
                    className="hover:text-white"
                  >
                    Find Place
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('track')}
                    className="hover:text-white"
                  >
                    Track Token
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <p className="font-bold text-white">Hospital</p>
              <ul className="mt-2.5 space-y-2 text-slate-400">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('register')}
                    className="hover:text-white"
                  >
                    Get a Token
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection(mapRef)}
                    className="hover:text-white"
                  >
                    Emergency Map
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('about')}
                    className="hover:text-white"
                  >
                    About
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('login')}
                    className="hover:text-white"
                  >
                    Staff Sign In
                  </button>
                </li>
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <p className="font-bold text-white">Emergency</p>
              <p className="mt-2.5 font-mono text-[16px] font-bold text-rose-400">
                112 (India)
              </p>
              <p className="mt-1 text-[11.5px] text-slate-400">
                Dial directly from any phone during urgent emergencies.
              </p>
            </div>
          </div>
        </div>
        <div className="mx-auto mt-8 max-w-[1200px] border-t border-white/10 px-4 pt-5 text-center text-[11.5px] text-slate-400 sm:px-6 lg:px-8">
          © {new Date().getFullYear()} API Line Breaker · Smart Hospital Prototype
        </div>
      </footer>

      {/* Shared Call Confirmation Dialog */}
      <EmergencyCallDialog
        open={Boolean(dialogTarget)}
        contactName={dialogTarget?.name ?? ''}
        phoneNumber={dialogTarget?.phone ?? '112'}
        onClose={() => setDialogTarget(null)}
      />
    </div>
  );
}
