import React, { useMemo, useState } from 'react';
import { ArrowRight, Clock, MapPin, Search, Stethoscope } from 'lucide-react';
import {
  DOCTORS_DIRECTORY,
  getBuildingShort,
  getFloorLabel,
  type DoctorProfile,
} from '../../data/hospitalMapData';

interface FindDoctorsSectionProps {
  onViewLocation: (locationId: string) => void;
}

const DoctorAvatar: React.FC<{ doctor: DoctorProfile }> = ({ doctor }) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (!doctor.photoUrl || imgFailed) {
    return (
      <div
        role="img"
        aria-label={`${doctor.name}, ${doctor.specialization}`}
        className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${doctor.avatarTone} text-[14px] font-bold text-white shadow-sm ring-1 ring-sky-200/80 dark:ring-[#2B3B52]`}
      >
        {doctor.initials}
      </div>
    );
  }

  return (
    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl bg-sky-100 ring-1 ring-sky-200/90 shadow-[0_3px_10px_rgba(15,43,91,0.08)] dark:bg-[#16243A] dark:ring-[#2B3B52]">
      <img
        src={doctor.photoUrl}
        alt={`Representative portrait for ${doctor.name}, ${doctor.specialization}`}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="h-full w-full object-cover object-top transition-transform duration-300 ease-out group-hover:scale-105"
      />
    </div>
  );
};

export const FindDoctorsSection: React.FC<FindDoctorsSectionProps> = ({
  onViewLocation,
}) => {
  const [search, setSearch] = useState('');
  const [selectedSpec, setSelectedSpec] = useState('All');
  const [selectedDept, setSelectedDept] = useState('All');

  const specializations = useMemo(
    () => [
      'All',
      ...Array.from(new Set(DOCTORS_DIRECTORY.map((d) => d.specialization))).sort(),
    ],
    [],
  );

  const departments = useMemo(
    () => [
      'All',
      ...Array.from(new Set(DOCTORS_DIRECTORY.map((d) => d.departmentName))).sort(),
    ],
    [],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return DOCTORS_DIRECTORY.filter((d) => {
      if (selectedSpec !== 'All' && d.specialization !== selectedSpec) return false;
      if (selectedDept !== 'All' && d.departmentName !== selectedDept) return false;
      if (!q) return true;
      return `${d.name} ${d.specialization} ${d.departmentName} ${d.roomNumber}`
        .toLowerCase()
        .includes(q);
    });
  }, [search, selectedSpec, selectedDept]);

  return (
    <section
      id="find-place-doctors"
      className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8"
    >
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-blue-600 dark:text-[#6EA8FF]">
            <Stethoscope className="h-3.5 w-3.5" />
            Specialist Directory
          </p>
          <h2 className="mt-1.5 text-[28px] font-extrabold tracking-tight text-[#0F2B5B] dark:text-[#F3F6FC]">
            Find Doctors
          </h2>
          <p className="mt-1 text-[13.5px] text-slate-600 dark:text-[#B7C4D8]">
            Locate OPD specialists and jump directly to their consultation room on the floor map.
            <span className="mt-0.5 block text-[12px] font-medium text-slate-500 dark:text-[#8B9BB2]">
              Sample prototype directory · representative portraits
            </span>
          </p>
        </div>

        {/* Search + Filters */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative">
            <label htmlFor="doctor-directory-search" className="sr-only">
              Search doctor, specialty, or room
            </label>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="doctor-directory-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search doctor or room…"
              className="w-full rounded-xl border border-sky-200 bg-white py-2 pl-9 pr-3 text-[13px] text-slate-800 placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30 dark:border-[#2B3B52] dark:bg-[#16243A] dark:text-[#F3F6FC] sm:w-[205px]"
            />
          </div>
          <select
            aria-label="Filter by specialization"
            value={selectedSpec}
            onChange={(e) => setSelectedSpec(e.target.value)}
            className="rounded-xl border border-sky-200 bg-white px-3 py-2 text-[13px] font-medium text-slate-700 transition-colors focus:border-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30 dark:border-[#2B3B52] dark:bg-[#16243A] dark:text-[#F3F6FC]"
          >
            {specializations.map((spec) => (
              <option key={spec} value={spec}>
                {spec === 'All' ? 'All Specializations' : spec}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by department"
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
            className="rounded-xl border border-sky-200 bg-white px-3 py-2 text-[13px] font-medium text-slate-700 transition-colors focus:border-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30 dark:border-[#2B3B52] dark:bg-[#16243A] dark:text-[#F3F6FC]"
          >
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept === 'All' ? 'All Departments' : dept}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-sky-100 bg-white p-10 text-center dark:border-[#2B3B52] dark:bg-[#111C2E]">
          <p className="text-[14px] font-semibold text-slate-700 dark:text-[#B7C4D8]">
            No doctors match your current filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setSelectedSpec('All');
              setSelectedDept('All');
            }}
            className="mt-3 rounded-full bg-sky-50 px-4 py-1.5 text-[12.5px] font-semibold text-blue-700 transition-colors hover:bg-sky-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 dark:bg-[#183B68] dark:text-[#6EA8FF] dark:hover:bg-[#1D6FF2] dark:hover:text-white cursor-pointer"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((doc, idx) => (
            <article
              key={doc.id}
              style={{ animationDelay: `${Math.min(idx * 40, 320)}ms` }}
              className="alb-card-stagger group flex flex-col justify-between rounded-2xl border border-sky-100 bg-white p-4 shadow-[0_4px_14px_rgba(15,43,91,0.03)] transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-[0_12px_26px_rgba(22,119,242,0.1)] dark:border-[#2B3B52] dark:bg-[#111C2E] dark:hover:border-[#6EA8FF]/50"
            >
              <div>
                <div className="flex items-center gap-3.5">
                  <DoctorAvatar doctor={doc} />
                  <div className="min-w-0">
                    <h3 className="truncate text-[14.5px] font-bold text-[#0F2B5B] dark:text-[#F3F6FC]">
                      {doc.name}
                    </h3>
                    <p className="truncate text-[12px] font-semibold text-blue-600 dark:text-[#55D6E8]">
                      {doc.specialization}
                    </p>
                  </div>
                </div>

                <div className="mt-3.5 space-y-1.5 border-t border-slate-100 pt-3 text-[12px] text-slate-600 dark:border-[#2B3B52]/80 dark:text-[#B7C4D8]">
                  <div className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-[#8B9BB2]" />
                    <span className="leading-snug">
                      {doc.departmentName} · {getBuildingShort(doc.buildingId)} ·{' '}
                      {getFloorLabel(doc.floor)} (Room {doc.roomNumber})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-[#8B9BB2]" />
                    <span className="truncate">{doc.scheduleLabel}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onViewLocation(doc.locationId)}
                className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-sky-50 px-3 py-2 text-[12px] font-semibold text-blue-700 transition-all duration-150 hover:bg-[#0F2B5B] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 dark:bg-[#183B68] dark:text-[#6EA8FF] dark:hover:bg-[#1D6FF2] dark:hover:text-white cursor-pointer"
              >
                <span>View Location</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
