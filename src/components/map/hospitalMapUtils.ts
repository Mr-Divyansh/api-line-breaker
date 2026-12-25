import type { HospitalLocation, LocationCategory, NavigationRouteResult } from '../../types';

export interface MapPoint {
  x: number;
  y: number;
  code: string;
}

export interface PolylineSample {
  x: number;
  y: number;
  angleDeg: number;
  segmentIndex: number;
}

export interface PolylineMetrics {
  points: MapPoint[];
  cumLengths: number[];
  totalLength: number;
}

export interface FloorRoomBlock {
  code?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rx?: number;
  fill: string;
  stroke: string;
  label?: string;
  sublabel?: string;
  labelColor?: string;
  accentBar?: string;
  kind?: 'room' | 'zone' | 'transit' | 'emergency' | 'courtyard' | 'entrance';
}

export interface FloorTransitionCallout {
  fromNode: HospitalLocation;
  toFloor: number;
  toFloorLabel: string;
  mode: 'lift' | 'stairs';
  direction: 'up' | 'down';
}

export type StepDirectionKind =
  | 'start'
  | 'arrive'
  | 'lift-up'
  | 'lift-down'
  | 'stairs-up'
  | 'stairs-down'
  | 'left'
  | 'right'
  | 'straight';

/**
 * Category color system aligned strictly with the Deep Navy / Blue / Cyan / Orange palette.
 * Red (#F52235) is reserved exclusively for Emergency locations and alerts.
 */
export function getCategoryStyle(category: LocationCategory): {
  color: string;
  bg: string;
  border: string;
  shortLabel: string;
} {
  switch (category) {
    case 'Emergency':
      return {
        color: '#F52235',
        bg: '#FEF2F2',
        border: '#FCA5A5',
        shortLabel: 'Emergency',
      };
    case 'Department':
      return {
        color: '#1677F2',
        bg: '#EBF4FF',
        border: '#BFDBFE',
        shortLabel: 'Department',
      };
    case 'Diagnostics':
      return {
        color: '#0284C7',
        bg: '#E0F2FE',
        border: '#BAE6FD',
        shortLabel: 'Diagnostics',
      };
    case 'Transit':
      return {
        color: '#102B56',
        bg: '#F1F5F9',
        border: '#CBD5E1',
        shortLabel: 'Transit',
      };
    case 'Entrance':
      return {
        color: '#0891B2',
        bg: '#ECFEFF',
        border: '#A5F3FC',
        shortLabel: 'Entrance',
      };
    case 'Ward':
      return {
        color: '#1E40AF',
        bg: '#EEF2FF',
        border: '#C7D2FE',
        shortLabel: 'Ward',
      };
    default:
      return {
        color: '#475569',
        bg: '#F8FAFC',
        border: '#CBD5E1',
        shortLabel: 'Amenity',
      };
  }
}

/**
 * Builds crisp architectural floor-plan zone blocks matching the exact seeded coordinates
 * in server/store.ts (960 x 560 virtual blueprint).
 */
export function getFloorArchitecture(floor: number): {
  rooms: FloorRoomBlock[];
  wingLabels: { x: number; y: number; text: string; color: string; align?: 'start' | 'middle' }[];
  courtyards: { x: number; y: number; w: number; h: number; label: string }[];
} {
  if (floor === 0) {
    return {
      rooms: [
        // Subtle wing zones
        { x: 46, y: 46, w: 300, h: 170, rx: 14, fill: '#F0F6FE', stroke: '#D5E5F8', kind: 'zone' },
        { x: 374, y: 46, w: 400, h: 128, rx: 14, fill: '#F4F8FD', stroke: '#D5E5F8', kind: 'zone' },
        { x: 374, y: 192, w: 306, h: 112, rx: 14, fill: '#F1F5F9', stroke: '#CBD5E1', kind: 'zone' },
        { x: 374, y: 334, w: 320, h: 162, rx: 14, fill: '#F8FAFC', stroke: '#DCE4EF', kind: 'zone' },
        { x: 734, y: 192, w: 184, h: 306, rx: 16, fill: '#FEF2F2', stroke: '#FECACA', kind: 'emergency' },
        { x: 46, y: 266, w: 300, h: 230, rx: 14, fill: '#ECFEFF', stroke: '#CBEFF5', kind: 'entrance' },

        // Architectural room footprints around real graph nodes
        { code: 'WSH-01', x: 64, y: 76, w: 112, h: 98, rx: 10, fill: '#FFFFFF', stroke: '#CBD5E1', accentBar: '#64748B', kind: 'room' },
        { code: 'REG-01', x: 204, y: 76, w: 128, h: 98, rx: 10, fill: '#FFFFFF', stroke: '#CBD5E1', accentBar: '#1677F2', kind: 'room' },
        { code: 'GM-01', x: 398, y: 66, w: 164, h: 94, rx: 10, fill: '#FFFFFF', stroke: '#BFDBFE', accentBar: '#1677F2', kind: 'room' },
        { code: 'PHM-01', x: 604, y: 66, w: 150, h: 94, rx: 10, fill: '#FFFFFF', stroke: '#BAE6FD', accentBar: '#0284C7', kind: 'room' },
        { code: 'LFT-01', x: 396, y: 208, w: 118, h: 78, rx: 10, fill: '#E8EEF6', stroke: '#94A3B8', accentBar: '#102B56', kind: 'transit' },
        { code: 'STR-01', x: 556, y: 208, w: 112, h: 78, rx: 10, fill: '#E8EEF6', stroke: '#94A3B8', accentBar: '#475569', kind: 'transit' },
        { code: 'REC-01', x: 204, y: 288, w: 128, h: 102, rx: 10, fill: '#FFFFFF', stroke: '#A5F3FC', accentBar: '#0891B2', kind: 'room' },
        { code: 'ENT-01', x: 62, y: 368, w: 114, h: 108, rx: 10, fill: '#FFFFFF', stroke: '#99F6E4', accentBar: '#0891B2', kind: 'room' },
        { code: 'WTA-01', x: 392, y: 356, w: 132, h: 118, rx: 10, fill: '#FFFFFF', stroke: '#CBD5E1', accentBar: '#64748B', kind: 'room' },
        { code: 'WTR-01', x: 560, y: 356, w: 118, h: 118, rx: 10, fill: '#FFFFFF', stroke: '#BAE6FD', accentBar: '#0284C7', kind: 'room' },
        { code: 'EMG-02', x: 754, y: 214, w: 144, h: 112, rx: 10, fill: '#FFFFFF', stroke: '#FCA5A5', accentBar: '#F52235', kind: 'emergency' },
        { code: 'EMG-01', x: 754, y: 368, w: 144, h: 110, rx: 10, fill: '#FFFFFF', stroke: '#FCA5A5', accentBar: '#F52235', kind: 'emergency' },
      ],
      wingLabels: [
        { x: 62, y: 64, text: 'WEST LOBBY & CHECK-IN', color: '#1677F2' },
        { x: 390, y: 61, text: 'NORTH OPD & PHARMACY', color: '#102B56' },
        { x: 527, y: 204, text: 'VERTICAL TRANSIT CORE', color: '#475569', align: 'middle' },
        { x: 534, y: 349, text: 'CENTRAL WAITING ATRIUM', color: '#475569', align: 'middle' },
        { x: 826, y: 206, text: '24/7 EMERGENCY WING', color: '#F52235', align: 'middle' },
        { x: 62, y: 280, text: 'MAIN ENTRY & HELP DESK', color: '#0891B2' },
      ],
      courtyards: [],
    };
  }

  if (floor === 1) {
    return {
      rooms: [
        { x: 52, y: 52, w: 284, h: 186, rx: 16, fill: '#F0F6FE', stroke: '#D5E5F8', kind: 'zone' },
        { x: 52, y: 286, w: 284, h: 202, rx: 16, fill: '#F0F6FE', stroke: '#D5E5F8', kind: 'zone' },
        { x: 374, y: 196, w: 304, h: 122, rx: 14, fill: '#F1F5F9', stroke: '#CBD5E1', kind: 'zone' },
        { x: 572, y: 52, w: 340, h: 174, rx: 16, fill: '#EBF7FD', stroke: '#C6E7F9', kind: 'zone' },
        { x: 646, y: 286, w: 266, h: 202, rx: 16, fill: '#EBF7FD', stroke: '#C6E7F9', kind: 'zone' },

        { code: 'OR-01', x: 82, y: 84, w: 210, h: 122, rx: 12, fill: '#FFFFFF', stroke: '#BFDBFE', accentBar: '#1677F2', kind: 'room' },
        { code: 'PD-01', x: 82, y: 318, w: 210, h: 128, rx: 12, fill: '#FFFFFF', stroke: '#BFDBFE', accentBar: '#1677F2', kind: 'room' },
        { code: 'LFT-02', x: 396, y: 214, w: 120, h: 86, rx: 10, fill: '#E8EEF6', stroke: '#94A3B8', accentBar: '#102B56', kind: 'transit' },
        { code: 'STR-02', x: 554, y: 214, w: 112, h: 86, rx: 10, fill: '#E8EEF6', stroke: '#94A3B8', accentBar: '#475569', kind: 'transit' },
        { code: 'RAD-01', x: 590, y: 82, w: 138, h: 114, rx: 12, fill: '#FFFFFF', stroke: '#BAE6FD', accentBar: '#0284C7', kind: 'room' },
        { code: 'RAD-02', x: 758, y: 82, w: 136, h: 114, rx: 12, fill: '#FFFFFF', stroke: '#BAE6FD', accentBar: '#0284C7', kind: 'room' },
        { code: 'RAD-03', x: 706, y: 318, w: 186, h: 126, rx: 12, fill: '#FFFFFF', stroke: '#BAE6FD', accentBar: '#0284C7', kind: 'room' },
      ],
      wingLabels: [
        { x: 70, y: 72, text: 'ORTHOPAEDICS & MOBILITY', color: '#1677F2' },
        { x: 70, y: 306, text: 'PEDIATRICS & EYE CARE', color: '#1677F2' },
        { x: 526, y: 209, text: 'FIRST FLOOR TRANSIT CORE', color: '#475569', align: 'middle' },
        { x: 590, y: 70, text: 'RADIOLOGY & X-RAY SUITE', color: '#0284C7' },
        { x: 666, y: 306, text: 'IMAGING & ULTRASOUND', color: '#0284C7' },
      ],
      courtyards: [
        { x: 404, y: 356, w: 196, h: 120, label: 'ATRIUM SKYLIGHT' },
      ],
    };
  }

  // Second Floor (2)
  return {
    rooms: [
      { x: 52, y: 56, w: 292, h: 188, rx: 16, fill: '#F0F6FE', stroke: '#D5E5F8', kind: 'zone' },
      { x: 52, y: 292, w: 292, h: 198, rx: 16, fill: '#EEF2FF', stroke: '#D4DCFB', kind: 'zone' },
      { x: 376, y: 198, w: 182, h: 118, rx: 14, fill: '#F1F5F9', stroke: '#CBD5E1', kind: 'zone' },
      { x: 586, y: 56, w: 320, h: 188, rx: 16, fill: '#EBF7FD', stroke: '#C6E7F9', kind: 'zone' },
      { x: 626, y: 292, w: 280, h: 198, rx: 16, fill: '#EBF7FD', stroke: '#C6E7F9', kind: 'zone' },

      { code: 'CD-01', x: 86, y: 90, w: 218, h: 122, rx: 12, fill: '#FFFFFF', stroke: '#BFDBFE', accentBar: '#1677F2', kind: 'room' },
      { code: 'WRD-01', x: 86, y: 322, w: 218, h: 128, rx: 12, fill: '#FFFFFF', stroke: '#C7D2FE', accentBar: '#1E40AF', kind: 'room' },
      { code: 'LFT-03', x: 396, y: 214, w: 126, h: 86, rx: 10, fill: '#E8EEF6', stroke: '#94A3B8', accentBar: '#102B56', kind: 'transit' },
      { code: 'LAB-01', x: 604, y: 90, w: 266, h: 122, rx: 12, fill: '#FFFFFF', stroke: '#BAE6FD', accentBar: '#0284C7', kind: 'room' },
      { code: 'BLD-01', x: 682, y: 322, w: 204, h: 126, rx: 12, fill: '#FFFFFF', stroke: '#BAE6FD', accentBar: '#0284C7', kind: 'room' },
    ],
    wingLabels: [
      { x: 70, y: 76, text: 'CARDIOLOGY & NEUROLOGY', color: '#1677F2' },
      { x: 70, y: 312, text: 'INPATIENT WARDS A & B', color: '#1E40AF' },
      { x: 467, y: 210, text: 'ELEVATOR LOBBY (2F)', color: '#475569', align: 'middle' },
      { x: 604, y: 76, text: 'DIAGNOSTIC LABORATORY', color: '#0284C7' },
      { x: 646, y: 312, text: 'SAMPLE COLLECTION', color: '#0284C7' },
    ],
    courtyards: [
      { x: 392, y: 356, w: 196, h: 120, label: 'QUIET GARDEN TERRACE' },
    ],
  };
}

/**
 * Extracts ordered contiguous route polylines for a specific floor from the real
 * backend route node_path. Ensures multi-floor routes animate cleanly corridor-by-corridor.
 */
export function getFloorRouteSegments(
  route: NavigationRouteResult | null,
  floor: number,
): MapPoint[][] {
  if (!route || route.node_path.length === 0) return [];
  const segments: MapPoint[][] = [];
  let current: MapPoint[] = [];

  for (const node of route.node_path) {
    if (node.floor_number === floor) {
      current.push({ x: node.x, y: node.y, code: node.code });
    } else if (current.length > 0) {
      segments.push(current);
      current = [];
    }
  }
  if (current.length > 0) {
    segments.push(current);
  }
  return segments;
}

/**
 * Detects if the route leaves `floor` via Lift or Stairs and returns the transition badge data.
 */
export function getFloorTransitionForFloor(
  route: NavigationRouteResult | null,
  floor: number,
): FloorTransitionCallout | null {
  if (!route || route.node_path.length < 2) return null;
  for (let i = 0; i < route.node_path.length - 1; i++) {
    const cur = route.node_path[i];
    const next = route.node_path[i + 1];
    if (cur.floor_number === floor && next.floor_number !== floor) {
      const isLift = cur.code.startsWith('LFT') || next.code.startsWith('LFT');
      return {
        fromNode: cur,
        toFloor: next.floor_number,
        toFloorLabel: next.floor_label,
        mode: isLift ? 'lift' : 'stairs',
        direction: next.floor_number > cur.floor_number ? 'up' : 'down',
      };
    }
  }
  return null;
}

/**
 * Generates an SVG path string with gentle quadratic corner rounding at interior bends.
 */
export function buildRoundedPolylinePath(points: MapPoint[], radius = 16): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2) {
    return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
  }

  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];

    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const len1 = Math.hypot(v1x, v1y);

    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len2 = Math.hypot(v2x, v2y);

    if (len1 < 1 || len2 < 1) {
      d += ` L ${curr.x} ${curr.y}`;
      continue;
    }

    const r = Math.min(radius, len1 * 0.42, len2 * 0.42);
    const p1x = curr.x - (v1x / len1) * r;
    const p1y = curr.y - (v1y / len1) * r;
    const p2x = curr.x + (v2x / len2) * r;
    const p2y = curr.y + (v2y / len2) * r;

    d += ` L ${p1x.toFixed(1)} ${p1y.toFixed(1)} Q ${curr.x} ${curr.y} ${p2x.toFixed(1)} ${p2y.toFixed(1)}`;
  }

  const last = points[points.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

/**
 * Computes exact cumulative arc lengths for a polyline (pure JS, safe across all browsers).
 */
export function buildPolylineMetrics(points: MapPoint[]): PolylineMetrics {
  const cumLengths: number[] = [0];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const seg = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    total += seg;
    cumLengths.push(total);
  }
  return { points, cumLengths, totalLength: total };
}

/**
 * Samples the exact position and tangent heading angle (degrees) at progress t in [0, 1].
 */
export function samplePolylineAt(metrics: PolylineMetrics, t: number): PolylineSample {
  const { points, cumLengths, totalLength } = metrics;
  if (points.length === 0) {
    return { x: 0, y: 0, angleDeg: 0, segmentIndex: 0 };
  }
  if (points.length === 1 || totalLength <= 0.001) {
    return { x: points[0].x, y: points[0].y, angleDeg: 0, segmentIndex: 0 };
  }

  const clampedT = Math.max(0, Math.min(1, t));
  const targetLen = clampedT * totalLength;

  for (let i = 1; i < cumLengths.length; i++) {
    if (targetLen <= cumLengths[i] || i === cumLengths.length - 1) {
      const segStart = cumLengths[i - 1];
      const segLen = Math.max(0.001, cumLengths[i] - segStart);
      const localT = Math.max(0, Math.min(1, (targetLen - segStart) / segLen));
      const a = points[i - 1];
      const b = points[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      return {
        x: a.x + dx * localT,
        y: a.y + dy * localT,
        angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
        segmentIndex: i - 1,
      };
    }
  }

  const last = points[points.length - 1];
  const prev = points[points.length - 2];
  return {
    x: last.x,
    y: last.y,
    angleDeg: (Math.atan2(last.y - prev.y, last.x - prev.x) * 180) / Math.PI,
    segmentIndex: points.length - 2,
  };
}

/**
 * Classifies each navigation step icon using actual route geometry and floor transitions.
 */
export function getStepDirectionKind(
  route: NavigationRouteResult,
  idx: number,
): StepDirectionKind {
  const step = route.steps[idx];
  if (!step) return 'straight';
  if (idx === 0) return 'start';
  if (idx === route.steps.length - 1) return 'arrive';

  const prev = route.node_path[idx - 1];
  const curr = route.node_path[idx];
  const next = route.node_path[idx + 1];

  if (prev && curr && curr.floor_number !== prev.floor_number) {
    const isLift = step.code.startsWith('LFT') || prev.code.startsWith('LFT');
    if (curr.floor_number > prev.floor_number) {
      return isLift ? 'lift-up' : 'stairs-up';
    }
    return isLift ? 'lift-down' : 'stairs-down';
  }

  if (step.is_floor_change) {
    const isLift = step.code.startsWith('LFT');
    if (next && curr && next.floor_number < curr.floor_number) {
      return isLift ? 'lift-down' : 'stairs-down';
    }
    return isLift ? 'lift-up' : 'stairs-up';
  }

  if (prev && curr && next && prev.floor_number === curr.floor_number && curr.floor_number === next.floor_number) {
    const ax = curr.x - prev.x;
    const ay = curr.y - prev.y;
    const bx = next.x - curr.x;
    const by = next.y - curr.y;
    const mag = Math.hypot(ax, ay) * Math.hypot(bx, by);
    if (mag > 0.01) {
      const cross = (ax * by - ay * bx) / mag;
      if (cross > 0.28) return 'right';
      if (cross < -0.28) return 'left';
    }
  }

  return 'straight';
}
