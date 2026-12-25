import React, { useState } from 'react';
import {
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Footprints,
  MapPin,
  Pill,
  RotateCcw,
  Siren,
  Users,
} from 'lucide-react';

interface MapLegendBarProps {
  onResetMap: () => void;
}

const LEGEND_ITEMS = [
  { id: 'you', label: 'You', icon: MapPin, color: 'text-blue-600' },
  { id: 'dest', label: 'Destination', icon: MapPin, color: 'text-rose-500' },
  { id: 'lab', label: 'Lab', icon: FlaskConical, color: 'text-blue-600' },
  { id: 'pharmacy', label: 'Pharmacy', icon: Pill, color: 'text-blue-600' },
  { id: 'facilities', label: 'Facilities', icon: Users, color: 'text-sky-700' },
  { id: 'emergency', label: 'Emergency', icon: Siren, color: 'text-rose-600' },
  { id: 'lift', label: 'Lift', icon: ArrowUpDown, color: 'text-blue-700' },
  { id: 'stairs', label: 'Stairs', icon: Footprints, color: 'text-slate-600' },
];

export const MapLegendBar: React.FC<MapLegendBarProps> = ({ onResetMap }) => {
  const [expandedMobile, setExpandedMobile] = useState(false);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sky-100/90 pt-3">
      {/* Desktop inline legend */}
      <div className="hidden flex-wrap items-center gap-x-4 gap-y-2 md:flex">
        <span className="text-[12px] font-bold text-[#0F2B5B]">Map Legend:</span>
        {LEGEND_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <span
              key={item.id}
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-slate-600"
            >
              <Icon className={`h-3.5 w-3.5 ${item.color}`} />
              {item.label}
            </span>
          );
        })}
        <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-slate-600">
          <span className="inline-block h-0.5 w-5 border-t-2 border-dashed border-blue-600" />
          Route
        </span>
      </div>

      {/* Mobile collapsible legend trigger */}
      <div className="flex-1 md:hidden">
        <button
          type="button"
          onClick={() => setExpandedMobile((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50/70 px-3 py-1.5 text-[12px] font-semibold text-[#0F2B5B]"
        >
          Map Legend
          {expandedMobile ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>
        {expandedMobile && (
          <div className="mt-2.5 flex flex-wrap gap-x-3.5 gap-y-2 rounded-xl border border-sky-100 bg-slate-50/80 p-3">
            {LEGEND_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <span
                  key={item.id}
                  className="inline-flex items-center gap-1 text-[11.5px] font-medium text-slate-600"
                >
                  <Icon className={`h-3.5 w-3.5 ${item.color}`} />
                  {item.label}
                </span>
              );
            })}
            <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-slate-600">
              <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-blue-600" />
              Route
            </span>
          </div>
        )}
      </div>

      {/* Right-aligned Reset Map button matching reference image */}
      <button
        type="button"
        onClick={onResetMap}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-sky-200 bg-white px-3.5 py-1.5 text-[12px] font-semibold text-[#0F2B5B] shadow-sm transition-colors hover:border-blue-300 hover:bg-sky-50"
      >
        <RotateCcw className="h-3.5 w-3.5 text-blue-600" />
        Reset Map
      </button>
    </div>
  );
};
