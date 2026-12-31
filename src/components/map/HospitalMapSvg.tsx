import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Ambulance,
  ArrowUpDown,
  Baby,
  Bone,
  Brain,
  BriefcaseMedical,
  Car,
  Cross,
  Droplets,
  Ear,
  Eye,
  FlaskConical,
  HeartPulse,
  HelpCircle,
  Maximize2,
  Minus,
  Pill,
  Plus,
  Radiation,
  Receipt,
  RotateCcw,
  Scissors,
  Smile,
  Stethoscope,
  UserRound,
  Users,
  Footprints,
  ArrowRight,
  Compass,
} from 'lucide-react';
import {
  BRIDGE_PORTALS,
  DOCTORS_DIRECTORY,
  MAP_VIEWBOX,
  getBuildingShort,
  getCorridorsForFloor,
  getFloorCode,
  getLocationsForFloor,
  type BuildingId,
  type CalculatedRoute,
  type FloorNumber,
  type MapFilterMode,
  type MapLocation,
  type RoomVisualKind,
} from '../../data/hospitalMapData';

interface HospitalMapSvgProps {
  activeBuilding: BuildingId;
  activeFloor: FloorNumber;
  filterMode: MapFilterMode;
  selectedStartId: string;
  selectedDestId: string | null;
  route: CalculatedRoute | null;
  showAllLabels: boolean;
  onSelectRoom: (location: MapLocation) => void;
  onJumpFloor: (buildingId: BuildingId, floor: FloorNumber) => void;
  resetTrigger: number;
  fitRouteTrigger: number;
}

function getRoomIcon(kind: RoomVisualKind, className: string) {
  switch (kind) {
    case 'cardiology':
      return <HeartPulse className={className} />;
    case 'general':
      return <Stethoscope className={className} />;
    case 'orthopedics':
    case 'rehab':
      return <Bone className={className} />;
    case 'pediatrics':
      return <Baby className={className} />;
    case 'neurology':
      return <Brain className={className} />;
    case 'dermatology':
      return <Activity className={className} />;
    case 'ent':
      return <Ear className={className} />;
    case 'ophthalmology':
      return <Eye className={className} />;
    case 'gynecology':
      return <UserRound className={className} />;
    case 'surgery':
      return <Scissors className={className} />;
    case 'dentistry':
      return <Smile className={className} />;
    case 'emergency':
      return <Ambulance className={className} />;
    case 'reception':
      return <UserRound className={className} />;
    case 'registration':
      return <BriefcaseMedical className={className} />;
    case 'pharmacy':
      return <Pill className={className} />;
    case 'lab':
      return <FlaskConical className={className} />;
    case 'radiology':
      return <Radiation className={className} />;
    case 'billing':
      return <Receipt className={className} />;
    case 'waiting':
      return <Users className={className} />;
    case 'washroom':
      return <Cross className={className} />;
    case 'bloodbank':
      return <Droplets className={className} />;
    case 'lift':
      return <ArrowUpDown className={className} />;
    case 'stairs':
      return <Footprints className={className} />;
    case 'parking':
      return <Car className={className} />;
    case 'desk':
    default:
      return <HelpCircle className={className} />;
  }
}

function getRoomIconColor(loc: MapLocation, isDest: boolean): string {
  if (isDest || loc.category === 'Emergency') return 'text-rose-600';
  if (loc.kind === 'radiology') return 'text-amber-600';
  if (loc.kind === 'lab' || loc.kind === 'pharmacy' || loc.kind === 'lift')
    return 'text-blue-600';
  if (loc.kind === 'bloodbank') return 'text-red-600';
  if (loc.kind === 'stairs') return 'text-slate-600';
  if (loc.category === 'Department') return 'text-sky-700';
  return 'text-blue-700';
}

function locationMatchesFilter(
  loc: MapLocation,
  filterMode: MapFilterMode,
  doctorLocIds: Set<string>,
): boolean {
  if (filterMode === 'all') return true;
  if (filterMode === 'departments') return loc.category === 'Department' || loc.category === 'Emergency';
  if (filterMode === 'facilities') return loc.category === 'Facility' || loc.category === 'Entrance' || loc.category === 'Transit';
  if (filterMode === 'emergency') return loc.category === 'Emergency';
  if (filterMode === 'doctors') return doctorLocIds.has(loc.id);
  return true;
}

export const HospitalMapSvg: React.FC<HospitalMapSvgProps> = ({
  activeBuilding,
  activeFloor,
  filterMode,
  selectedStartId,
  selectedDestId,
  route,
  showAllLabels,
  onSelectRoom,
  onJumpFloor,
  resetTrigger,
  fitRouteTrigger,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const viewportRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    moved: false,
  });

  const doctorLocIds = useMemo(
    () => new Set(DOCTORS_DIRECTORY.map((d) => d.locationId)),
    [],
  );

  const floorLocations = useMemo(
    () => getLocationsForFloor(activeBuilding, activeFloor),
    [activeBuilding, activeFloor],
  );

  const corridors = useMemo(
    () => getCorridorsForFloor(activeBuilding, activeFloor),
    [activeBuilding, activeFloor],
  );

  const floorBridges = useMemo(
    () =>
      BRIDGE_PORTALS.filter(
        (b) => b.buildingId === activeBuilding && b.floor === activeFloor,
      ),
    [activeBuilding, activeFloor],
  );

  // Route segments belonging to the currently visible building + floor
  const floorRouteSegments = useMemo(() => {
    if (!route) return [];
    return route.segments.filter(
      (seg) =>
        seg.buildingId === activeBuilding && seg.floor === activeFloor,
    );
  }, [route, activeBuilding, activeFloor]);

  // Determine start & end markers on this floor
  const startLocOnFloor = floorLocations.find((l) => l.id === selectedStartId) ?? null;
  const destLocOnFloor = floorLocations.find((l) => l.id === selectedDestId) ?? null;

  // If the route passes through this floor via Lift / Stairs / Bridge, show a crisp handoff badge
  const transitionEntryOnFloor = useMemo(() => {
    if (!route || startLocOnFloor) return null;
    if (floorRouteSegments.length === 0) return null;
    const firstPt = floorRouteSegments[0].points[0];
    if (!firstPt) return null;
    const isBridgeEntry = firstPt.x < 80 || firstPt.x > 880;
    const fromFloor = route.from.floor;
    const fromBuilding = route.from.buildingId;
    return {
      x: firstPt.x,
      y: firstPt.y,
      label: isBridgeEntry
        ? `From ${getBuildingShort(fromBuilding)}`
        : `From ${getFloorCode(fromFloor)}`,
    };
  }, [route, startLocOnFloor, floorRouteSegments]);

  const transitionExitOnFloor = useMemo(() => {
    if (!route || destLocOnFloor) return null;
    if (floorRouteSegments.length === 0) return null;
    const lastSeg = floorRouteSegments[floorRouteSegments.length - 1];
    const lastPt = lastSeg.points[lastSeg.points.length - 1];
    if (!lastPt) return null;
    const isBridgeExit = lastPt.x < 80 || lastPt.x > 880;
    if (isBridgeExit) {
      return {
        x: lastPt.x,
        y: lastPt.y,
        label: `Cross to ${getBuildingShort(route.to.buildingId)}`,
        targetBuilding: route.to.buildingId,
        targetFloor: activeFloor,
      };
    }
    return {
      x: lastPt.x,
      y: lastPt.y,
      label: `Go to Floor ${getFloorCode(route.to.floor)}`,
      targetBuilding: activeBuilding,
      targetFloor: route.to.floor,
    };
  }, [route, destLocOnFloor, floorRouteSegments, activeBuilding, activeFloor]);

  const clampZoom = (z: number) => Math.max(0.85, Math.min(2.2, Number(z.toFixed(2))));

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleFitRoute = () => {
    if (floorRouteSegments.length === 0) {
      handleResetView();
      return;
    }
    const pts = floorRouteSegments.flatMap((s) => s.points);
    const minX = Math.min(...pts.map((p) => p.x));
    const maxX = Math.max(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y));
    const maxY = Math.max(...pts.map((p) => p.y));
    const boxW = Math.max(240, maxX - minX + 180);
    const boxH = Math.max(180, maxY - minY + 140);
    const fitZ = clampZoom(Math.min(MAP_VIEWBOX.width / boxW, MAP_VIEWBOX.height / boxH, 1.55));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const dx = ((MAP_VIEWBOX.width / 2 - cx) / MAP_VIEWBOX.width) * 100;
    const dy = ((MAP_VIEWBOX.height / 2 - cy) / MAP_VIEWBOX.height) * 100;
    setZoom(fitZ);
    setPan({ x: dx * 3.2, y: dy * 2.2 });
  };

  useEffect(() => {
    handleResetView();
  }, [resetTrigger]);

  useEffect(() => {
    if (fitRouteTrigger > 0) handleFitRoute();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitRouteTrigger]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, [data-map-control]')) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y,
      moved: false,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 4) dragRef.current.moved = true;
    const maxPan = 280 * zoom;
    setPan({
      x: Math.max(-maxPan, Math.min(maxPan, dragRef.current.originX + dx)),
      y: Math.max(-maxPan * 0.75, Math.min(maxPan * 0.75, dragRef.current.originY + dy)),
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
    setIsDragging(false);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaY) < 4) return;
    // Allow page scroll smoothly unless user holds Ctrl/Meta or is actively zoomed
    if (!e.ctrlKey && !e.metaKey && zoom <= 1.01 && e.deltaY > 0) return;
    if (e.ctrlKey || e.metaKey || zoom > 1.01) {
      e.preventDefault();
      setZoom((prev) => clampZoom(prev + (e.deltaY < 0 ? 0.14 : -0.14)));
    }
  };

  const buildPolylineString = (pts: Array<{ x: number; y: number }>) =>
    pts.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div
      ref={viewportRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onWheel={handleWheel}
      className={`relative h-full min-h-[380px] w-full select-none overflow-hidden rounded-2xl border border-sky-100 dark:border-[#2B3B52] bg-[var(--map-canvas-bg)] lg:min-h-[470px] ${
        isDragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
    >
      {/* Subtle Blueprint Grid Background */}
      <div
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          backgroundImage:
            'radial-gradient(var(--map-dot-color) 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      />

      {/* Building & Floor Context Chip */}
      <div
        data-map-control
        className="pointer-events-none absolute left-3 top-3 z-20 flex flex-wrap items-center gap-1.5"
      >
        <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/90 dark:border-[#2B3B52] bg-white/[0.96] dark:bg-[#111C2E]/[0.96] px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-[#F3F6FC] shadow-sm">
          <Compass className="h-3 w-3 text-blue-600 dark:text-[#55D6E8]" />
          {getBuildingShort(activeBuilding)} · Floor {getFloorCode(activeFloor)}
        </span>
        {route && route.usesBridge && (
          <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 dark:border-[#55D6E8]/40 bg-sky-50 dark:bg-[#183B68] px-2.5 py-1 text-[10.5px] font-semibold text-blue-700 dark:text-[#55D6E8] shadow-sm">
            Skyway route active
          </span>
        )}
      </div>

      {/* Interactive SVG Floor Plan */}
      <div
        className="flex h-full w-full items-center justify-center p-2 sm:p-3 transition-transform duration-150 ease-out"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: 'center center',
        }}
      >
        <svg
          viewBox={`0 0 ${MAP_VIEWBOX.width} ${MAP_VIEWBOX.height}`}
          className="h-auto max-h-full w-full"
          role="group"
          aria-label={`Interactive indoor floor map for ${getBuildingShort(activeBuilding)}, Floor ${getFloorCode(activeFloor)}. Use Tab to select rooms or bridges.`}
        >
          <defs>
            <linearGradient id="destRoomFill" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" style={{ stopColor: 'var(--map-room-dest-top)' }} />
              <stop offset="100%" style={{ stopColor: 'var(--map-room-dest-bot)' }} />
            </linearGradient>
            <linearGradient id="emergencyFill" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" style={{ stopColor: 'var(--map-room-emg-top)' }} />
              <stop offset="100%" style={{ stopColor: 'var(--map-room-emg-bot)' }} />
            </linearGradient>
            <linearGradient id="roomFillBlue" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" style={{ stopColor: 'var(--map-room-top)' }} />
              <stop offset="100%" style={{ stopColor: 'var(--map-room-bot)' }} />
            </linearGradient>
            <linearGradient id="roomFillWarm" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" style={{ stopColor: 'var(--map-room-warm-top)' }} />
              <stop offset="100%" style={{ stopColor: 'var(--map-room-warm-bot)' }} />
            </linearGradient>
          </defs>

          {/* Outer Hospital Building Shell */}
          <rect
            x="24"
            y="22"
            width="912"
            height="492"
            rx="18"
            style={{ fill: 'var(--map-shell-fill)', stroke: 'var(--map-shell-stroke)' }}
            strokeWidth="2.5"
          />

          {/* Soft Interior Floor Plate */}
          <rect
            x="38"
            y="34"
            width="884"
            height="468"
            rx="14"
            style={{ fill: 'var(--map-floor-plate)' }}
          />

          {/* Walkable Corridor Grid */}
          {corridors.map((c, idx) => (
            <g key={`corridor-${idx}`}>
              <rect
                x={c.x}
                y={c.y}
                width={c.w}
                height={c.h}
                rx={c.isBridge ? 6 : 8}
                style={{
                  fill: c.isBridge ? 'var(--map-bridge-fill)' : 'var(--map-corridor-fill)',
                  stroke: c.isBridge ? 'var(--map-bridge-stroke)' : 'var(--map-corridor-stroke)',
                }}
                strokeWidth={c.isBridge ? 2 : 1.5}
                strokeDasharray={c.isBridge ? '5 3' : undefined}
              />
            </g>
          ))}

          {/* Subtle Corridor Center Guide Lines */}
          <line x1="76" y1="220" x2="884" y2="220" style={{ stroke: 'var(--map-guide-line)' }} strokeWidth="2" />
          <line x1="76" y1="382" x2="884" y2="382" style={{ stroke: 'var(--map-guide-line)' }} strokeWidth="2" />
          <line x1="282" y1="62" x2="282" y2="496" style={{ stroke: 'var(--map-guide-line)' }} strokeWidth="2" />
          <line x1="590" y1="62" x2="590" y2="496" style={{ stroke: 'var(--map-guide-line)' }} strokeWidth="2" />

          {/* Bridge Portal Labels (Click to cross to other building) */}
          {floorBridges.map((bridge) => (
            <g
              key={`${bridge.buildingId}-${bridge.floor}-bridge`}
              role="button"
              tabIndex={0}
              aria-label={`${bridge.label} — switch to ${getBuildingShort(bridge.targetBuildingId)} floor ${getFloorCode(bridge.targetFloor)}`}
              className="cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1677F2]"
              onClick={() => onJumpFloor(bridge.targetBuildingId, bridge.targetFloor)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onJumpFloor(bridge.targetBuildingId, bridge.targetFloor);
                }
              }}
            >
              <rect
                x={bridge.side === 'right' ? 792 : 44}
                y={208}
                width={116}
                height={24}
                rx={12}
                fill="#1D4ED8"
              />
              <text
                x={bridge.side === 'right' ? 850 : 102}
                y={223.5}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="10.2"
                fontWeight="700"
              >
                {bridge.label}
              </text>
            </g>
          ))}

          {/* Room Cards & Interactive Hit Areas */}
          {floorLocations.map((loc) => {
            const isDest = loc.id === selectedDestId;
            const isStart = loc.id === selectedStartId;
            const isHovered = loc.id === hoveredId;
            const matches = locationMatchesFilter(loc, filterMode, doctorLocIds);
            const isEmergency = loc.category === 'Emergency';
            const isLift = loc.kind === 'lift';
            const isParking = Boolean(loc.isExterior);

            const roomFill = isDest
              ? 'url(#destRoomFill)'
              : isEmergency
                ? 'url(#emergencyFill)'
                : loc.kind === 'radiology'
                  ? 'url(#roomFillWarm)'
                  : isParking
                    ? 'var(--map-room-parking)'
                    : 'url(#roomFillBlue)';

            const strokeColor = isDest
              ? '#F43F5E'
              : isStart
                ? 'var(--map-route-stroke)'
                : isEmergency
                  ? '#FB7185'
                  : isHovered
                    ? '#6EA8FF'
                    : 'var(--map-room-stroke)';

            const showCompact = loc.rect.w < 130 || loc.rect.h < 42;
            const iconColorClass = getRoomIconColor(loc, isDest);
            const opacityClass = matches || isDest || isStart ? 1 : 0.34;

            return (
              <g
                key={loc.id}
                role="button"
                tabIndex={0}
                aria-label={`${loc.name}, Room ${loc.roomNumber}`}
                onMouseEnter={() => setHoveredId(loc.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => {
                  if (dragRef.current.moved) return;
                  onSelectRoom(loc);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectRoom(loc);
                  }
                }}
                style={{ opacity: opacityClass, transition: 'opacity 180ms ease' }}
                className="cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1677F2]"
              >
                {/* Doorway bridge notch linking room straight to corridor */}
                {!isParking && (
                  <rect
                    x={loc.rect.doorX - 14}
                    y={loc.rect.doorSide === 'bottom' ? loc.rect.y + loc.rect.h - 2 : loc.rect.y - 20}
                    width={28}
                    height={22}
                    style={{ fill: 'var(--map-door-notch)' }}
                    opacity="0.92"
                  />
                )}

                {/* Room Shape */}
                <rect
                  x={loc.rect.x}
                  y={loc.rect.y}
                  width={loc.rect.w}
                  height={loc.rect.h}
                  rx={isParking ? 9 : 13}
                  fill={roomFill}
                  stroke={strokeColor}
                  strokeWidth={isDest || isStart ? 2.5 : isHovered ? 2 : 1.5}
                  strokeDasharray={isParking ? '5 3' : undefined}
                />

                {/* Room Icon + Name */}
                {isParking ? (
                  <g>
                    <foreignObject
                      x={loc.rect.x + 12}
                      y={loc.rect.y + 7}
                      width={20}
                      height={20}
                    >
                      <div className="flex h-full w-full items-center justify-center">
                        {getRoomIcon(loc.kind, `h-4 w-4 ${iconColorClass}`)}
                      </div>
                    </foreignObject>
                    <text
                      x={loc.rect.labelX + 8}
                      y={loc.rect.labelY + 4}
                      textAnchor="middle"
                      style={{ fill: 'var(--map-room-text)' }}
                      fontSize="12"
                      fontWeight="700"
                    >
                      {loc.shortName}
                    </text>
                  </g>
                ) : (
                  <g>
                    {/* Crisp rounded icon chip inside room */}
                    <rect
                      x={loc.rect.labelX - (showCompact ? 13 : 17)}
                      y={loc.rect.labelY - (loc.rect.h >= 100 ? 34 : 26)}
                      width={showCompact ? 26 : 34}
                      height={showCompact ? 26 : 34}
                      rx={8}
                      style={{
                        fill:
                          isDest || isEmergency
                            ? 'var(--map-chip-bg)'
                            : isLift
                              ? 'var(--map-chip-lift)'
                              : 'var(--map-chip-bg)',
                      }}
                    />
                    <foreignObject
                      x={loc.rect.labelX - (showCompact ? 13 : 17)}
                      y={loc.rect.labelY - (loc.rect.h >= 100 ? 34 : 26)}
                      width={showCompact ? 26 : 34}
                      height={showCompact ? 26 : 34}
                    >
                      <div className="flex h-full w-full items-center justify-center">
                        {getRoomIcon(
                          loc.kind,
                          `${showCompact ? 'h-3.5 w-3.5' : 'h-[18px] w-[18px]'} ${iconColorClass}`,
                        )}
                      </div>
                    </foreignObject>

                    <text
                      x={loc.rect.labelX}
                      y={loc.rect.labelY + (loc.rect.h >= 100 ? 22 : 23)}
                      textAnchor="middle"
                      style={{
                        fill: isDest || isEmergency ? 'var(--map-room-emg-text)' : 'var(--map-room-text)',
                      }}
                      fontSize={showCompact ? '11.5' : '14'}
                      fontWeight="700"
                    >
                      {loc.shortName}
                    </text>

                    {(showAllLabels || isDest || isHovered || loc.rect.h >= 100) && !showCompact && (
                      <text
                        x={loc.rect.labelX}
                        y={loc.rect.labelY + (loc.rect.h >= 100 ? 39 : 36)}
                        textAnchor="middle"
                        style={{
                          fill: isDest || isEmergency ? 'var(--map-room-emg-sub)' : 'var(--map-room-subtext)',
                        }}
                        fontSize="10.5"
                        fontWeight="600"
                      >
                        {loc.roomNumber}
                      </text>
                    )}
                  </g>
                )}
              </g>
            );
          })}

          {/* Animated Shortest-Path Route (Strictly inside corridors — electric cyan #55D6E8 in Dark Mode) */}
          {floorRouteSegments.map((seg, idx) => (
            <g key={`route-seg-${idx}`}>
              {/* Soft outer halo so dashed route pops crisply against corridors */}
              <polyline
                points={buildPolylineString(seg.points)}
                fill="none"
                style={{ stroke: 'var(--map-route-halo)' }}
                strokeWidth="10"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity="0.92"
              />
              <polyline
                points={buildPolylineString(seg.points)}
                fill="none"
                style={{ stroke: 'var(--map-route-stroke)' }}
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="11 8"
                className="alb-route-flow"
              />
            </g>
          ))}

          {/* Multi-floor Entry Indicator (when route starts on another floor/block) */}
          {transitionEntryOnFloor && (
            <g
              className="cursor-pointer"
              onClick={() => {
                if (route) onJumpFloor(route.from.buildingId, route.from.floor);
              }}
            >
              <circle
                cx={transitionEntryOnFloor.x}
                cy={transitionEntryOnFloor.y}
                r="9"
                fill="#1677F2"
                stroke="#FFFFFF"
                strokeWidth="3"
              />
              <rect
                x={Math.min(770, Math.max(20, transitionEntryOnFloor.x - 48))}
                y={transitionEntryOnFloor.y + 13}
                width="96"
                height="24"
                rx="12"
                fill="#1677F2"
              />
              <text
                x={Math.min(818, Math.max(68, transitionEntryOnFloor.x))}
                y={transitionEntryOnFloor.y + 29}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="10.5"
                fontWeight="700"
              >
                {transitionEntryOnFloor.label}
              </text>
            </g>
          )}

          {/* Multi-floor Exit Jump Chip (when route continues to another floor/block) */}
          {transitionExitOnFloor && (
            <g
              className="cursor-pointer"
              onClick={() =>
                onJumpFloor(
                  transitionExitOnFloor.targetBuilding,
                  transitionExitOnFloor.targetFloor,
                )
              }
            >
              <circle
                cx={transitionExitOnFloor.x}
                cy={transitionExitOnFloor.y}
                r="9"
                fill="#0F2B5B"
                stroke="#FFFFFF"
                strokeWidth="3"
              />
              <rect
                x={Math.min(762, Math.max(20, transitionExitOnFloor.x - 60))}
                y={transitionExitOnFloor.y - 38}
                width="120"
                height="26"
                rx="13"
                fill="#0F2B5B"
              />
              <text
                x={Math.min(822, Math.max(80, transitionExitOnFloor.x))}
                y={transitionExitOnFloor.y - 21}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="10.5"
                fontWeight="700"
              >
                {transitionExitOnFloor.label} →
              </text>
            </g>
          )}

          {/* Blue "You" Starting-Point Marker (Manual selection — no fake GPS) */}
          {startLocOnFloor && (() => {
            const startX = startLocOnFloor.isExterior ? 147 : startLocOnFloor.rect.doorX;
            const startY = startLocOnFloor.isExterior ? 514 : startLocOnFloor.rect.labelY - 6;
            const labelLeft = startX > MAP_VIEWBOX.width - 110;
            const badgeX = labelLeft ? -66 : 18;
            return (
              <g
                transform={`translate(${startX}, ${startY})`}
                className="pointer-events-none"
              >
                <path
                  d="M0,0 C-9,-11 -14,-18 -14,-25 A14,14 0 1,1 14,-25 C14,-18 9,-11 0,0 Z"
                  fill="#1677F2"
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                />
                <circle cx="0" cy="-25" r="5" fill="#FFFFFF" />
                <rect
                  x={badgeX}
                  y="-36"
                  width="48"
                  height="22"
                  rx="11"
                  fill="#1677F2"
                />
                <text
                  x={badgeX + 24}
                  y="-21"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="11.5"
                  fontWeight="700"
                >
                  You
                </text>
              </g>
            );
          })()}

          {/* Red Destination Teardrop Pin + Floating Callout Card (clamped inside viewBox) */}
          {destLocOnFloor && destLocOnFloor.id !== selectedStartId && (() => {
            const isTopRow = destLocOnFloor.rect.y < 100;
            const pinX = isTopRow
              ? destLocOnFloor.rect.x + destLocOnFloor.rect.w / 2
              : destLocOnFloor.rect.doorX;
            const pinY = isTopRow
              ? Math.max(46, destLocOnFloor.rect.y + 8)
              : destLocOnFloor.rect.labelY - 22;
            const cardW = 152;
            const cardH = 40;
            const placeLeft = pinX > 650;
            const rawAbsCardX = placeLeft ? pinX - cardW - 18 : pinX + 18;
            const clampedAbsCardX = Math.max(30, Math.min(MAP_VIEWBOX.width - cardW - 30, rawAbsCardX));
            const rawAbsCardY = pinY + (isTopRow ? -38 : -42);
            const clampedAbsCardY = Math.max(28, Math.min(MAP_VIEWBOX.height - cardH - 30, rawAbsCardY));
            const cardX = clampedAbsCardX - pinX;
            const cardY = clampedAbsCardY - pinY;

            return (
              <g
                transform={`translate(${pinX}, ${pinY})`}
                className="pointer-events-none"
              >
                <g transform={isTopRow ? 'scale(0.86)' : undefined}>
                  <path
                    d="M0,0 C-10,-12 -15,-20 -15,-27 A15,15 0 1,1 15,-27 C15,-20 10,-12 0,0 Z"
                    fill="#F43F5E"
                    stroke="#FFFFFF"
                    strokeWidth="2.5"
                  />
                  <circle cx="0" cy="-27" r="5.5" fill="#FFFFFF" />
                </g>
                <rect
                  x={cardX}
                  y={cardY}
                  width={cardW}
                  height={cardH}
                  rx="11"
                  style={{ fill: 'var(--map-callout-bg)', stroke: 'var(--map-callout-stroke)' }}
                  strokeWidth="1.2"
                />
                <text
                  x={cardX + cardW / 2}
                  y={cardY + 17}
                  textAnchor="middle"
                  style={{ fill: 'var(--map-callout-title)' }}
                  fontSize="11.5"
                  fontWeight="700"
                >
                  {destLocOnFloor.shortName}
                </text>
                <text
                  x={cardX + cardW / 2}
                  y={cardY + 31}
                  textAnchor="middle"
                  style={{ fill: 'var(--map-callout-sub)' }}
                  fontSize="10"
                  fontWeight="600"
                >
                  Room {destLocOnFloor.roomNumber}
                </text>
              </g>
            );
          })()}
        </svg>
      </div>

      {/* Multi-floor cross-link prompt overlay when destination is on a different floor */}
      {route && !destLocOnFloor && !transitionExitOnFloor && (
        <div
          data-map-control
          className="absolute bottom-3 left-3 z-20 flex items-center gap-2 rounded-xl border border-rose-200 dark:border-rose-500/40 bg-white/[0.97] dark:bg-[#1C2D45] px-3 py-2 text-[12px] shadow-md"
        >
          <span className="font-medium text-slate-700 dark:text-[#F3F6FC]">
            Destination is in{' '}
            <strong className="text-rose-600 dark:text-[#FF7777]">
              {getBuildingShort(route.to.buildingId)} · Floor {getFloorCode(route.to.floor)}
            </strong>
          </span>
          <button
            type="button"
            onClick={() => onJumpFloor(route.to.buildingId, route.to.floor)}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-rose-700 cursor-pointer"
          >
            Open
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Floating Right-Side Zoom & Focus Controls (crisp, touch-friendly, zero blur lag) */}
      <div
        data-map-control
        className="absolute bottom-3 right-3 z-20 flex flex-col items-center gap-1.5 sm:bottom-4 sm:right-3"
      >
        <div className="flex flex-col overflow-hidden rounded-2xl border border-sky-100 dark:border-[#2B3B52] bg-white/[0.97] dark:bg-[#111C2E] shadow-[0_6px_18px_rgba(15,43,92,0.12)]">
          <button
            type="button"
            disabled={zoom >= 2.2}
            onClick={() => setZoom((z) => clampZoom(z + 0.18))}
            aria-label="Zoom in"
            title="Zoom in"
            className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center text-slate-700 dark:text-[#F3F6FC] transition-colors hover:bg-sky-50 dark:hover:bg-[#1C2D45] hover:text-blue-700 dark:hover:text-[#55D6E8] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <Plus className="h-4 w-4" />
          </button>
          <div className="mx-2 h-px bg-slate-100 dark:bg-[#2B3B52]" />
          <span
            aria-live="polite"
            className="py-1 text-center font-mono text-[9.5px] font-bold text-slate-500 dark:text-[#8B9BB2] select-none"
          >
            {Math.round(zoom * 100)}%
          </span>
          <div className="mx-2 h-px bg-slate-100 dark:bg-[#2B3B52]" />
          <button
            type="button"
            disabled={zoom <= 0.85}
            onClick={() => setZoom((z) => clampZoom(z - 0.18))}
            aria-label="Zoom out"
            title="Zoom out"
            className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center text-slate-700 dark:text-[#F3F6FC] transition-colors hover:bg-sky-50 dark:hover:bg-[#1C2D45] hover:text-blue-700 dark:hover:text-[#55D6E8] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <Minus className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleFitRoute}
          aria-label="Focus on route"
          title="Focus on route"
          className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-2xl border border-sky-100 dark:border-[#2B3B52] bg-white/[0.97] dark:bg-[#111C2E] text-slate-700 dark:text-[#F3F6FC] shadow-[0_6px_18px_rgba(15,43,92,0.12)] transition-colors hover:bg-sky-50 dark:hover:bg-[#1C2D45] hover:text-blue-700 dark:hover:text-[#55D6E8] cursor-pointer"
        >
          <Maximize2 className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={handleResetView}
          aria-label="Reset map zoom and pan"
          title="Reset view"
          className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-2xl border border-sky-100 dark:border-[#2B3B52] bg-white/[0.97] dark:bg-[#111C2E] text-slate-700 dark:text-[#F3F6FC] shadow-[0_6px_18px_rgba(15,43,92,0.12)] transition-colors hover:bg-sky-50 dark:hover:bg-[#1C2D45] hover:text-blue-700 dark:hover:text-[#55D6E8] cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
