import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Baby,
  Bone,
  Brain,
  Ear,
  Eye,
  HeartPulse,
  Scissors,
  Siren,
  Smile,
  Stethoscope,
  UserRound,
} from 'lucide-react';
import {
  DEPARTMENT_LOCATIONS,
  getBuildingShort,
  getFloorLabel,
  type MapLocation,
  type RoomVisualKind,
} from '../../data/hospitalMapData';

interface ExploreDepartmentsSectionProps {
  onViewLocation: (locationId: string) => void;
}

function getDeptIcon(kind: RoomVisualKind) {
  switch (kind) {
    case 'cardiology':
      return <HeartPulse className="h-5 w-5 text-rose-500" />;
    case 'orthopedics':
      return <Bone className="h-5 w-5 text-sky-600" />;
    case 'pediatrics':
      return <Baby className="h-5 w-5 text-emerald-600" />;
    case 'neurology':
      return <Brain className="h-5 w-5 text-indigo-600" />;
    case 'dermatology':
      return <Activity className="h-5 w-5 text-amber-600" />;
    case 'ent':
      return <Ear className="h-5 w-5 text-blue-600" />;
    case 'ophthalmology':
      return <Eye className="h-5 w-5 text-cyan-600" />;
    case 'gynecology':
      return <UserRound className="h-5 w-5 text-pink-600" />;
    case 'surgery':
      return <Scissors className="h-5 w-5 text-slate-600" />;
    case 'dentistry':
      return <Smile className="h-5 w-5 text-teal-600" />;
    case 'emergency':
      return <Siren className="h-5 w-5 text-rose-600" />;
    default:
      return <Stethoscope className="h-5 w-5 text-blue-600" />;
  }
}

const DepartmentThumb: React.FC<{ dept: MapLocation }> = ({ dept }) => {
  const [failed, setFailed] = useState(false);
  if (!dept.deptImageUrl || failed) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        {getDeptIcon(dept.kind)}
      </div>
    );
  }
  return (
    <img
      src={dept.deptImageUrl}
      alt={`${dept.shortName} department interior`}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-105"
    />
  );
};

export const ExploreDepartmentsSection: React.FC<ExploreDepartmentsSectionProps> = ({
  onViewLocation,
}) => {
  const [showAll, setShowAll] = useState(false);
  const featured = DEPARTMENT_LOCATIONS.slice(0, 4);
  const remaining = DEPARTMENT_LOCATIONS.slice(4);

  return (
    <section
      id="find-place-departments"
      className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6 lg:px-8"
    >
      <div className="rounded-3xl border border-sky-100/90 bg-gradient-to-br from-[#F4F8FF] via-white to-[#EEF5FF] p-5 shadow-[0_12px_36px_rgba(15,43,91,0.06)] dark:border-[#2B3B52] sm:p-7">
        {/* Top Row closely matching reference image */}
        <div className="flex flex-col gap-6 xl:flex-row xl:items-center">
          {/* Left Header Column */}
          <div className="shrink-0 xl:w-[225px]">
            <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-blue-600 dark:text-[#6EA8FF]">
              <span className="inline-block h-0.5 w-5 rounded-full bg-blue-600 dark:bg-[#55D6E8]" />
              Explore Departments
            </p>
            <h2 className="mt-2 text-[26px] font-extrabold leading-tight tracking-tight text-[#0F2B5B] dark:text-[#F3F6FC]">
              Our Departments
            </h2>
            <p className="mt-2 text-[13.5px] leading-relaxed text-slate-600 dark:text-[#B7C4D8]">
              Find the right department for your medical needs.
            </p>
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-white px-4 py-2 text-[12.5px] font-semibold text-blue-700 shadow-sm transition-all hover:border-blue-400 hover:bg-sky-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 cursor-pointer"
            >
              {showAll ? 'Show Featured Only' : 'View All Departments'}
              <ArrowRight className={`h-3.5 w-3.5 transition-transform ${showAll ? 'rotate-90' : ''}`} />
            </button>
          </div>

          {/* 4 Featured Photo Cards matching reference image */}
          <div className="grid flex-1 grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {featured.map((dept: MapLocation) => (
              <article
                key={dept.id}
                className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-sky-100 bg-white p-3 shadow-[0_4px_16px_rgba(15,43,91,0.04)] transition-all hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-[0_10px_26px_rgba(22,119,242,0.1)] dark:border-[#2B3B52] dark:bg-[#111C2E]"
              >
                <div className="flex items-start gap-3">
                  <div className="h-[74px] w-[74px] shrink-0 overflow-hidden rounded-xl bg-sky-50 dark:bg-[#16243A]">
                    <DepartmentThumb dept={dept} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-[14.5px] font-bold text-[#0F2B5B]">
                      {dept.shortName}
                    </h3>
                    <p className="mt-0.5 line-clamp-1 text-[11.5px] text-slate-500">
                      {dept.summary}
                    </p>
                    <p className="mt-1.5 text-[11px] font-semibold text-slate-600">
                      {getBuildingShort(dept.buildingId)} · {getFloorLabel(dept.floor)}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                  <span className="text-[11px] font-medium text-slate-400">
                    Room {dept.roomNumber}
                  </span>
                  <button
                    type="button"
                    onClick={() => onViewLocation(dept.id)}
                    className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-3 py-1 text-[11.5px] font-semibold text-blue-700 transition-colors hover:bg-blue-600 hover:text-white"
                  >
                    View Location
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>

        {/* Full 12-Department Directory Grid */}
        {showAll && (
          <div className="mt-6 grid grid-cols-1 gap-3 border-t border-sky-100 pt-6 sm:grid-cols-2 lg:grid-cols-4">
            {remaining.map((dept) => (
              <article
                key={dept.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-4 transition-all hover:border-blue-200 hover:shadow-md ${
                  dept.category === 'Emergency'
                    ? 'border-rose-200 bg-rose-50/30'
                    : 'border-sky-100'
                }`}
              >
                <div>
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        dept.category === 'Emergency' ? 'bg-rose-100' : 'bg-sky-50'
                      }`}
                    >
                      {getDeptIcon(dept.kind)}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-[14.5px] font-bold text-[#0F2B5B]">
                        {dept.shortName}
                      </h3>
                      <p className="text-[11.5px] font-medium text-slate-500">
                        {getBuildingShort(dept.buildingId)} · {getFloorLabel(dept.floor)} · {dept.roomNumber}
                      </p>
                    </div>
                  </div>
                  <p className="mt-2.5 text-[12px] leading-relaxed text-slate-600">
                    {dept.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onViewLocation(dept.id)}
                  className={`mt-3.5 inline-flex w-full items-center justify-center gap-1 rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                    dept.category === 'Emergency'
                      ? 'bg-rose-600 text-white hover:bg-rose-700'
                      : 'bg-sky-50 text-blue-700 hover:bg-blue-600 hover:text-white'
                  }`}
                >
                  View Location
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
