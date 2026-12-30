import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  MapPin,
  Search,
  Siren,
  Stethoscope,
  X,
} from 'lucide-react';
import {
  DOCTORS_DIRECTORY,
  MAP_LOCATIONS,
  getBuildingShort,
  getFloorCode,
  type MapLocation,
} from '../../data/hospitalMapData';

interface SearchResultItem {
  id: string;
  kind: 'location' | 'doctor';
  title: string;
  subtitle: string;
  badge: string;
  locationId: string;
  isEmergency?: boolean;
}

interface MapSearchBarProps {
  query: string;
  onQueryChange: (q: string) => void;
  onSelectLocation: (locationId: string) => void;
  onSelectDoctor?: (doctorName: string, locationId: string) => void;
  placeholder?: string;
}

export const MapSearchBar: React.FC<MapSearchBarProps> = ({
  query,
  onQueryChange,
  onSelectLocation,
  onSelectDoctor,
  placeholder = 'Search department, doctor, facility or room…',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo<SearchResultItem[]>(() => {
    const q = query.trim().toLowerCase();

    const locItems: SearchResultItem[] = MAP_LOCATIONS.filter((l) => {
      if (!q) return l.category === 'Department' || l.id === 'a-g-emergency' || l.id === 'a-1-lab' || l.id === 'a-g-pharmacy';
      const haystack = [
        l.name,
        l.shortName,
        l.roomNumber,
        l.code,
        l.category,
        getBuildingShort(l.buildingId),
        getFloorCode(l.floor),
        ...l.keywords,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    }).map((l: MapLocation) => ({
      id: `loc-${l.id}`,
      kind: 'location',
      title: l.name,
      subtitle: `${getBuildingShort(l.buildingId)} · Floor ${getFloorCode(l.floor)} · ${l.roomNumber}`,
      badge: l.category,
      locationId: l.id,
      isEmergency: l.category === 'Emergency',
    }));

    const docItems: SearchResultItem[] = q
      ? DOCTORS_DIRECTORY.filter((d) => {
          const haystack = [
            d.name,
            d.specialization,
            d.departmentName,
            d.roomNumber,
            getBuildingShort(d.buildingId),
          ]
            .join(' ')
            .toLowerCase();
          return haystack.includes(q);
        }).map((d) => ({
          id: `doc-${d.id}`,
          kind: 'doctor',
          title: d.name,
          subtitle: `${d.specialization} · ${d.departmentName} · Room ${d.roomNumber}`,
          badge: 'Doctor',
          locationId: d.locationId,
        }))
      : [];

    return [...docItems, ...locItems].slice(0, 10);
  }, [query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const chooseItem = (item: SearchResultItem) => {
    if (item.kind === 'doctor' && onSelectDoctor) {
      onSelectDoctor(item.title, item.locationId);
    } else {
      onSelectLocation(item.locationId);
    }
    onQueryChange(item.title);
    setIsOpen(false);
    inputRef.current?.blur();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setIsOpen(true);
      return;
    }
    if (e.key === 'Escape') {
      setIsOpen(false);
      return;
    }
    if (results.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = results[activeIndex] ?? results[0];
      if (target) chooseItem(target);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full min-w-[210px] sm:min-w-[250px] lg:max-w-[300px]">
      <div className="relative flex items-center">
        <Search
          className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          aria-controls="hospital-map-search-results"
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            onQueryChange(e.target.value);
            setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full rounded-xl border border-sky-200/90 bg-white py-2 pl-9 pr-8 text-[13px] text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              onQueryChange('');
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="absolute right-2 rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {isOpen && (
        <div
          id="hospital-map-search-results"
          role="listbox"
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 max-h-80 overflow-y-auto overscroll-contain rounded-2xl border border-sky-100 bg-white p-1.5 shadow-[0_16px_40px_rgba(15,43,92,0.14)]"
        >
          {results.length === 0 ? (
            <div className="px-3 py-5 text-center">
              <p className="text-[13px] font-medium text-slate-700">
                No matching rooms or doctors
              </p>
              <p className="mt-1 text-[11.5px] text-slate-400">
                Try Cardiology, Room 101, Lab, Pharmacy, or Block B.
              </p>
            </div>
          ) : (
            results.map((item, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => chooseItem(item)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                    isSelected ? 'bg-sky-50' : 'hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      item.isEmergency
                        ? 'bg-rose-50 text-rose-600'
                        : item.kind === 'doctor'
                          ? 'bg-indigo-50 text-indigo-600'
                          : 'bg-sky-50 text-blue-600'
                    }`}
                  >
                    {item.isEmergency ? (
                      <Siren className="h-4 w-4" />
                    ) : item.kind === 'doctor' ? (
                      <Stethoscope className="h-4 w-4" />
                    ) : item.badge === 'Department' ? (
                      <Building2 className="h-4 w-4" />
                    ) : (
                      <MapPin className="h-4 w-4" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] font-semibold text-slate-800">
                        {item.title}
                      </span>
                      <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        {item.badge}
                      </span>
                    </div>
                    <p className="truncate text-[11.5px] text-slate-500">
                      {item.subtitle}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
