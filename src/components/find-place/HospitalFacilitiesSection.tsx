import React from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  BriefcaseMedical,
  Car,
  Cross,
  Droplets,
  FlaskConical,
  Footprints,
  Pill,
  Radiation,
  Receipt,
  Siren,
  UserRound,
  Users,
} from 'lucide-react';
import {
  FACILITY_LOCATIONS,
  getBuildingShort,
  getFloorLabel,
  type RoomVisualKind,
} from '../../data/hospitalMapData';

interface HospitalFacilitiesSectionProps {
  onViewLocation: (locationId: string) => void;
}

function getFacilityIcon(kind: RoomVisualKind) {
  switch (kind) {
    case 'reception':
      return <UserRound className="h-4 w-4 text-blue-600" />;
    case 'registration':
      return <BriefcaseMedical className="h-4 w-4 text-blue-600" />;
    case 'pharmacy':
      return <Pill className="h-4 w-4 text-emerald-600" />;
    case 'lab':
      return <FlaskConical className="h-4 w-4 text-indigo-600" />;
    case 'radiology':
      return <Radiation className="h-4 w-4 text-amber-600" />;
    case 'billing':
      return <Receipt className="h-4 w-4 text-slate-600" />;
    case 'waiting':
      return <Users className="h-4 w-4 text-sky-700" />;
    case 'washroom':
      return <Cross className="h-4 w-4 text-cyan-700" />;
    case 'bloodbank':
      return <Droplets className="h-4 w-4 text-rose-600" />;
    case 'lift':
      return <ArrowUpDown className="h-4 w-4 text-blue-700" />;
    case 'stairs':
      return <Footprints className="h-4 w-4 text-slate-600" />;
    case 'parking':
      return <Car className="h-4 w-4 text-slate-700" />;
    case 'emergency':
      return <Siren className="h-4 w-4 text-rose-600" />;
    default:
      return <BriefcaseMedical className="h-4 w-4 text-blue-600" />;
  }
}

export const HospitalFacilitiesSection: React.FC<HospitalFacilitiesSectionProps> = ({
  onViewLocation,
}) => {
  return (
    <section
      id="find-place-facilities"
      className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8"
    >
      <div className="mb-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-blue-600">
          Visitor Amenities
        </p>
        <h2 className="mt-1.5 text-[28px] font-extrabold tracking-tight text-[#0F2B5B]">
          Hospital Facilities
        </h2>
        <p className="mt-1 text-[13.5px] text-slate-600">
          Essential counters, diagnostics, elevators, restrooms, and emergency access points mapped across the campus.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {FACILITY_LOCATIONS.map((fac) => {
          const isEmergency = fac.category === 'Emergency';
          return (
            <article
              key={fac.id}
              className={`group flex flex-col justify-between rounded-2xl border p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_22px_rgba(15,43,91,0.08)] ${
                isEmergency
                  ? 'border-rose-200 bg-rose-50/45 dark:border-[#FF7777]/35 dark:bg-[#2A1622]'
                  : 'border-sky-100 bg-white hover:border-blue-200 dark:border-[#2B3B52] dark:bg-[#111C2E] dark:hover:border-[#6EA8FF]/45'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2.5">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      isEmergency ? 'bg-rose-100' : 'bg-sky-50'
                    }`}
                  >
                    {getFacilityIcon(fac.kind)}
                  </div>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-slate-600 tabular-nums dark:bg-[#16243A] dark:text-[#B7C4D8]">
                    {fac.roomNumber}
                  </span>
                </div>
                <h3 className="mt-3 text-[14.5px] font-bold text-[#0F2B5B] dark:text-[#F3F6FC]">
                  {fac.name}
                </h3>
                <p className="mt-0.5 text-[11.5px] font-semibold text-blue-600 dark:text-[#55D6E8]">
                  {getBuildingShort(fac.buildingId)} · {getFloorLabel(fac.floor)}
                </p>
                <p className="mt-1.5 text-[12px] leading-relaxed text-slate-600 dark:text-[#B7C4D8]">
                  {fac.summary}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onViewLocation(fac.id)}
                className={`mt-3.5 inline-flex items-center gap-1 self-start text-[12px] font-semibold transition-colors cursor-pointer ${
                  isEmergency
                    ? 'text-rose-700 hover:text-rose-800 dark:text-[#FF7777]'
                    : 'text-blue-700 hover:text-[#0F2B5B] dark:text-[#6EA8FF] dark:hover:text-[#F3F6FC]'
                }`}
              >
                Find Location
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
};
