import React, { useMemo, useState } from 'react';
import { ArrowRight, Clock, MapPin, Search, Stethoscope } from 'lucide-react';
import {
  DOCTORS_DIRECTORY,
  getBuildingShort,
  getFloorLabel,
} from '../../data/hospitalMapData';

interface FindDoctorsSectionProps {
  onViewLocation: (locationId: string) => void;
}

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
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-blue-600">
            <Stethoscope className="h-3.5 w-3.5" />
            Specialist Directory
          </p>
          <h2 className="mt-1.5 text-[28px] font-extrabold tracking-tight text-[#0F2B5B]">
            Find Doctors
          </h2>
          <p className="mt-1 text-[13.5px] text-slate-600">
            Locate OPD specialists and jump directly to their consultation room on the floor map.{' '}
            <span className="font-medium text-slate-400">
              (Prototype sample directory)
            </span>
          </p>
        </div>

        {/* Search + Filters */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search doctor or room…"
              className="w-full rounded-xl border border-sky-200 bg-white py-2 pl-9 pr-3 text-[13px] text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none sm:w-[205px]"
            />
          </div>
          <select
            aria-label="Filter by specialization"
            value={selectedSpec}
            onChange={(e) => setSelectedSpec(e.target.value)}
            className="rounded-xl border border-sky-200 bg-white px-3 py-2 text-[13px] font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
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
            className="rounded-xl border border-sky-200 bg-white px-3 py-2 text-[13px] font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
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
        <div className="rounded-2xl border border-sky-100 bg-white p-10 text-center">
          <p className="text-[14px] font-semibold text-slate-700">
            No doctors match your current filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setSelectedSpec('All');
              setSelectedDept('All');
            }}
            className="mt-3 rounded-full bg-sky-50 px-4 py-1.5 text-[12.5px] font-semibold text-blue-700 hover:bg-sky-100"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((doc) => (
            <article
              key={doc.id}
              className="flex flex-col justify-between rounded-2xl border border-sky-100 bg-white p-4 shadow-[0_4px_14px_rgba(15,43,91,0.03)] transition-all hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-[0_10px_24px_rgba(22,119,242,0.09)]"
            >
              <div>
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${doc.avatarTone} text-[13.5px] font-bold text-white shadow-sm`}
                  >
                    {doc.initials}
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate text-[14.5px] font-bold text-[#0F2B5B]">
                      {doc.name}
                    </h3>
                    <p className="truncate text-[12px] font-medium text-blue-600">
                      {doc.specialization}
                    </p>
                  </div>
                </div>

                <div className="mt-3.5 space-y-1.5 border-t border-slate-100 pt-3 text-[12px] text-slate-600">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">
                      {doc.departmentName} · {getBuildingShort(doc.buildingId)} ·{' '}
                      {getFloorLabel(doc.floor)} (Room {doc.roomNumber})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">{doc.scheduleLabel}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onViewLocation(doc.locationId)}
                className="mt-4 inline-flex w-full items-center justify-center gap-1 rounded-full bg-sky-50 px-3 py-2 text-[12px] font-semibold text-blue-700 transition-colors hover:bg-[#0F2B5B] hover:text-white"
              >
                View Location
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
