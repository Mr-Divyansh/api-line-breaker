import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Clock,
  MapPin,
  Navigation,
  Siren,
} from 'lucide-react';
import {
  calculateIndoorRoute,
  getBuildingShort,
  getFloorLabel,
  getLocationById,
  type BuildingId,
  type FloorNumber,
  type MapLocation,
} from '../../data/hospitalMapData';
import { HospitalMapSvg } from '../map/HospitalMapSvg';

interface EmergencyMapPreviewProps {
  onOpenRoute: (fromCode: string, toCode: string) => void;
}

const EMERGENCY_DEST_ID = 'a-g-emergency';
const START_OPTIONS = [
  { id: 'a-g-reception', code: 'REC-01', label: 'Main Entrance / Reception' },
  { id: 'a-g-parking', code: 'PRK-01', label: 'South Parking Lot' },
  { id: 'a-g-lift', code: 'LFT-A0', label: 'Central Lift A' },
];

export const EmergencyMapPreview: React.FC<EmergencyMapPreviewProps> = ({
  onOpenRoute,
}) => {
  const emergencyLoc = getLocationById(EMERGENCY_DEST_ID);
  const [startId, setStartId] = useState<string>('a-g-reception');
  const [activeBuilding, setActiveBuilding] = useState<BuildingId>(
    emergencyLoc?.buildingId ?? 'block-a',
  );
  const [activeFloor, setActiveFloor] = useState<FloorNumber>(
    emergencyLoc?.floor ?? 0,
  );
  const [resetTrigger, setResetTrigger] = useState(0);

  const route = useMemo(() => {
    if (!emergencyLoc) return null;
    return calculateIndoorRoute(startId, emergencyLoc.id, {
      accessibleOnly: true,
    });
  }, [startId, emergencyLoc]);

  const activeStartOption =
    START_OPTIONS.find((s) => s.id === startId) ?? START_OPTIONS[0];

  if (!emergencyLoc) {
    return (
      <div className="rounded-3xl border border-rose-200 bg-white p-8 text-center">
        <Siren className="mx-auto h-8 w-8 text-rose-500" />
        <p className="mt-3 text-[15px] font-bold text-[#0F2B5B]">
          Emergency department location has not been configured yet.
        </p>
      </div>
    );
  }

  const handleRoomSelect = (loc: MapLocation) => {
    onOpenRoute(activeStartOption.code, loc.code);
  };

  return (
    <div className="overflow-hidden rounded-3xl border border-sky-100 bg-white p-4 shadow-[0_14px_40px_rgba(15,43,91,0.08)] sm:p-6">
      <div className="mb-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-rose-600">
            <Siren className="h-3.5 w-3.5" />
            Shared Indoor Floor Map
          </p>
          <h2 className="mt-1 text-[22px] font-extrabold text-[#0F2B5B] sm:text-[26px]">
            Emergency Department Location
          </h2>
          <p className="mt-1 text-[13px] text-slate-600">
            {getBuildingShort(emergencyLoc.buildingId)} ·{' '}
            {getFloorLabel(emergencyLoc.floor)} · Room{' '}
            <strong className="text-[#0F2B5B]">{emergencyLoc.roomNumber}</strong>{' '}
            (Step-free route highlighted from {activeStartOption.label})
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <select
            aria-label="Choose starting point to Emergency Room"
            value={startId}
            onChange={(e) => {
              setStartId(e.target.value);
              setActiveBuilding(emergencyLoc.buildingId);
              setActiveFloor(emergencyLoc.floor);
            }}
            className="rounded-xl border border-sky-200 bg-sky-50/50 px-3 py-2 text-[12.5px] font-semibold text-[#0F2B5B] focus:border-blue-500 focus:bg-white focus:outline-none"
          >
            {START_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                From: {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => onOpenRoute(activeStartOption.code, emergencyLoc.code)}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-rose-600 px-5 py-2.5 text-[12.5px] font-bold text-white shadow-sm transition-colors hover:bg-rose-700"
          >
            <Navigation className="h-3.5 w-3.5" />
            Find Emergency Department
          </button>
        </div>
      </div>

      {/* Directly reuses the Find Place HospitalMapSvg component (ZERO duplicate maps) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_290px]">
        <div className="min-h-[360px] lg:min-h-[430px]">
          <HospitalMapSvg
            activeBuilding={activeBuilding}
            activeFloor={activeFloor}
            filterMode="all"
            selectedStartId={startId}
            selectedDestId={emergencyLoc.id}
            route={route}
            showAllLabels
            onSelectRoom={handleRoomSelect}
            onJumpFloor={(b, f) => {
              setActiveBuilding(b);
              setActiveFloor(f);
            }}
            resetTrigger={resetTrigger}
            fitRouteTrigger={0}
          />
        </div>

        {/* Route Summary & Key Emergency Waypoints Panel */}
        <aside className="flex flex-col justify-between gap-4 rounded-2xl border border-rose-100 bg-gradient-to-b from-rose-50/45 via-white to-sky-50/40 p-4">
          <div className="space-y-4">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wide text-rose-700">
                Room {emergencyLoc.roomNumber} · Prototype Map
              </span>
              <h3 className="mt-2 text-[17px] font-extrabold text-[#0F2B5B]">
                {emergencyLoc.name}
              </h3>
              <p className="mt-1 text-[12.5px] leading-relaxed text-slate-600">
                {emergencyLoc.description}
              </p>
            </div>

            <div className="space-y-2 border-y border-slate-100 py-3 text-[12.5px] text-slate-700">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-blue-600" />
                <span>
                  {getBuildingShort(emergencyLoc.buildingId)} ·{' '}
                  {getFloorLabel(emergencyLoc.floor)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-rose-600" />
                <span>Direct step-free corridor access</span>
              </div>
              {route && (
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-cyan-600" />
                  <span>
                    Approx. <strong>{route.estimatedWalkMins} min</strong> (~
                    {route.totalDistanceM} m indoor walk)
                  </span>
                </div>
              )}
            </div>

            {route && (
              <div>
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">
                  Quick Route Steps
                </p>
                <ol className="space-y-1.5 text-[12px] text-slate-700">
                  {route.steps.slice(0, 4).map((step) => (
                    <li key={step.index} className="flex items-start gap-2">
                      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-sky-100 text-[10px] font-bold text-blue-700">
                        {step.index}
                      </span>
                      <span>{step.textEn}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => onOpenRoute(activeStartOption.code, emergencyLoc.code)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#0F2B5B] px-4 py-2.5 text-[12.5px] font-bold text-white transition-colors hover:bg-[#173d80]"
            >
              Open Full Interactive Map
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveBuilding(emergencyLoc.buildingId);
                setActiveFloor(emergencyLoc.floor);
                setResetTrigger((n) => n + 1);
              }}
              className="w-full rounded-full border border-sky-200 bg-white py-2 text-[12px] font-semibold text-slate-600 transition-colors hover:bg-sky-50"
            >
              Recenter on Emergency Room
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
