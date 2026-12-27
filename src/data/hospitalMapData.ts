import generalMedicineImg from '../assets/images/dept_general_medicine_1798231567837.jpg';
import orthopedicsImg from '../assets/images/dept_orthopedics_1798231566733.jpg';
import pediatricsImg from '../assets/images/dept_pediatrics_1798231567767.jpg';
import neurologyImg from '../assets/images/dept_neurology_1798231567446.jpg';
import docPortraitM1 from '../assets/images/doctor_portrait_m1_1798367116217.jpg';
import docPortraitF1 from '../assets/images/doctor_portrait_f1_1798367115617.jpg';
import docPortraitM2 from '../assets/images/doctor_portrait_m2_1798367118493.jpg';
import docPortraitF2 from '../assets/images/doctor_portrait_f2_1798367118102.jpg';
import docPortraitM3 from '../assets/images/doctor_portrait_m3_1798367117965.jpg';
import docPortraitF3 from '../assets/images/doctor_portrait_f3_1798367119509.jpg';

export type BuildingId = 'block-a' | 'block-b';
export type FloorNumber = 0 | 1 | 2;
export type MapLocationCategory =
  | 'Department'
  | 'Facility'
  | 'Emergency'
  | 'Transit'
  | 'Entrance';

export type MapFilterMode =
  | 'all'
  | 'departments'
  | 'facilities'
  | 'emergency'
  | 'doctors';

export type RoomVisualKind =
  | 'general'
  | 'cardiology'
  | 'orthopedics'
  | 'pediatrics'
  | 'neurology'
  | 'dermatology'
  | 'ent'
  | 'ophthalmology'
  | 'gynecology'
  | 'surgery'
  | 'dentistry'
  | 'emergency'
  | 'reception'
  | 'registration'
  | 'pharmacy'
  | 'lab'
  | 'radiology'
  | 'billing'
  | 'waiting'
  | 'washroom'
  | 'bloodbank'
  | 'lift'
  | 'stairs'
  | 'parking'
  | 'rehab'
  | 'desk';

export interface HospitalBuilding {
  id: BuildingId;
  shortLabel: string;
  name: string;
  subtitle: string;
}

export interface RoomRect {
  x: number;
  y: number;
  w: number;
  h: number;
  labelX: number;
  labelY: number;
  doorX: number;
  doorY: number;
  doorSide: 'top' | 'bottom' | 'left' | 'right';
}

export interface MapLocation {
  id: string;
  code: string;
  name: string;
  shortName: string;
  category: MapLocationCategory;
  kind: RoomVisualKind;
  buildingId: BuildingId;
  floor: FloorNumber;
  roomNumber: string;
  description: string;
  summary: string;
  isFeaturedDept?: boolean;
  deptImageUrl?: string;
  rect: RoomRect;
  accessible: boolean;
  isExterior?: boolean;
  /** Optional nav anchor when the room is outside the main corridor grid */
  entryNodeId: string;
  /** Search keywords */
  keywords: string[];
  /** True for key starting-point landmarks shown in manual start dropdown */
  isCommonStart?: boolean;
}

export interface DoctorProfile {
  id: string;
  name: string;
  initials: string;
  specialization: string;
  departmentId: string;
  departmentName: string;
  locationId: string;
  buildingId: BuildingId;
  floor: FloorNumber;
  roomNumber: string;
  scheduleLabel: string;
  avatarTone: string;
  photoUrl?: string;
}

export interface CorridorRect {
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
  isBridge?: boolean;
}

export interface FloorBridgePortal {
  buildingId: BuildingId;
  floor: FloorNumber;
  side: 'left' | 'right';
  x: number;
  y: number;
  label: string;
  targetBuildingId: BuildingId;
  targetFloor: FloorNumber;
}

export interface NavNode {
  id: string;
  buildingId: BuildingId;
  floor: FloorNumber;
  x: number;
  y: number;
  kind: 'corridor' | 'door' | 'location' | 'lift' | 'stairs' | 'bridge';
  locationId?: string;
  label?: string;
}

export interface NavEdge {
  from: string;
  to: string;
  distanceM: number;
  mode: 'walk' | 'lift' | 'stairs' | 'bridge';
  accessible: boolean;
}

export interface RouteStep {
  index: number;
  buildingId: BuildingId;
  floor: FloorNumber;
  kind: 'start' | 'walk' | 'turn-left' | 'turn-right' | 'lift' | 'stairs' | 'bridge' | 'arrive';
  distanceM: number;
  textEn: string;
  textHi: string;
  fromNodeId: string;
  toNodeId: string;
}

export interface CalculatedRoute {
  from: MapLocation;
  to: MapLocation;
  accessibleOnly: boolean;
  nodeIds: string[];
  nodes: NavNode[];
  segments: Array<{
    buildingId: BuildingId;
    floor: FloorNumber;
    points: Array<{ x: number; y: number }>;
    mode: NavEdge['mode'];
  }>;
  floorsVisited: Array<{ buildingId: BuildingId; floor: FloorNumber }>;
  totalDistanceM: number;
  estimatedWalkMins: number;
  usesLift: boolean;
  usesStairs: boolean;
  usesBridge: boolean;
  floorChanges: number;
  buildingChanges: number;
  steps: RouteStep[];
}

export const MAP_VIEWBOX = { width: 960, height: 560 };

export const BUILDINGS: HospitalBuilding[] = [
  {
    id: 'block-a',
    shortLabel: 'Block A',
    name: 'Block A — Main Wing',
    subtitle: 'OPD, Diagnostics, Emergency & Blood Bank',
  },
  {
    id: 'block-b',
    shortLabel: 'Block B',
    name: 'Block B — Specialty Wing',
    subtitle: 'Pediatrics, Orthopedics, Gynecology & Rehab',
  },
];

export const FLOOR_META: Record<
  FloorNumber,
  { code: string; shortLabel: string; label: string }
> = {
  0: { code: 'G', shortLabel: 'Ground', label: 'Ground Floor' },
  1: { code: '01', shortLabel: 'First Floor', label: 'First Floor' },
  2: { code: '02', shortLabel: 'Second Floor', label: 'Second Floor' },
};

export const DEFAULT_START_ID = 'a-g-reception';
export const DEFAULT_DEST_ID = 'a-1-cardiology';

export function getBuildingShort(buildingId: BuildingId): string {
  return buildingId === 'block-a' ? 'Block A' : 'Block B';
}

export function getFloorLabel(floor: FloorNumber): string {
  return FLOOR_META[floor].label;
}

export function getFloorCode(floor: FloorNumber): string {
  return FLOOR_META[floor].code;
}

/**
 * Shared corridor geometry (identical orthogonal blueprint for crisp readability)
 * Horizontal corridors:
 *   H1 center y = 220 (band y: 194..246)
 *   H2 center y = 382 (band y: 356..408)
 * Vertical corridors:
 *   V1 center x = 282 (band x: 256..308)
 *   V2 center x = 590 (band x: 564..616)
 */
const BASE_CORRIDORS: CorridorRect[] = [
  { x: 56, y: 194, w: 848, h: 52 },
  { x: 56, y: 356, w: 848, h: 52 },
  { x: 256, y: 46, w: 52, h: 468 },
  { x: 564, y: 46, w: 52, h: 468 },
];

export function getCorridorsForFloor(
  buildingId: BuildingId,
  floor: FloorNumber,
): CorridorRect[] {
  const corridors = [...BASE_CORRIDORS];
  // Skyway bridge connects Block A (right edge) <-> Block B (left edge) on G and 01
  if (floor === 0 || floor === 1) {
    if (buildingId === 'block-a') {
      corridors.push({
        x: 904,
        y: 194,
        w: 52,
        h: 52,
        label: 'To Block B',
        isBridge: true,
      });
    } else {
      corridors.push({
        x: 4,
        y: 194,
        w: 52,
        h: 52,
        label: 'To Block A',
        isBridge: true,
      });
    }
  }
  return corridors;
}

export const BRIDGE_PORTALS: FloorBridgePortal[] = [
  {
    buildingId: 'block-a',
    floor: 0,
    side: 'right',
    x: 922,
    y: 220,
    label: 'Skyway → Block B (G)',
    targetBuildingId: 'block-b',
    targetFloor: 0,
  },
  {
    buildingId: 'block-b',
    floor: 0,
    side: 'left',
    x: 38,
    y: 220,
    label: 'Skyway ← Block A (G)',
    targetBuildingId: 'block-a',
    targetFloor: 0,
  },
  {
    buildingId: 'block-a',
    floor: 1,
    side: 'right',
    x: 922,
    y: 220,
    label: 'Skyway → Block B (01)',
    targetBuildingId: 'block-b',
    targetFloor: 1,
  },
  {
    buildingId: 'block-b',
    floor: 1,
    side: 'left',
    x: 38,
    y: 220,
    label: 'Skyway ← Block A (01)',
    targetBuildingId: 'block-a',
    targetFloor: 1,
  },
];

// Reusable non-overlapping room slots matching the airy reference floor blueprint
const SLOTS = {
  TL: { x: 56, y: 46, w: 182, h: 130, labelX: 147, labelY: 112, doorX: 147, doorY: 176, doorSide: 'bottom' as const },
  TM: { x: 326, y: 46, w: 220, h: 130, labelX: 436, labelY: 112, doorX: 436, doorY: 176, doorSide: 'bottom' as const },
  TR: { x: 634, y: 46, w: 254, h: 130, labelX: 761, labelY: 112, doorX: 742, doorY: 176, doorSide: 'bottom' as const },
  ML: { x: 56, y: 264, w: 182, h: 74, labelX: 147, labelY: 301, doorX: 147, doorY: 264, doorSide: 'top' as const },
  MM: { x: 326, y: 264, w: 220, h: 74, labelX: 436, labelY: 301, doorX: 436, doorY: 264, doorSide: 'top' as const },
  MR1: { x: 634, y: 264, w: 120, h: 74, labelX: 694, labelY: 301, doorX: 694, doorY: 264, doorSide: 'top' as const },
  MR2: { x: 774, y: 264, w: 114, h: 74, labelX: 831, labelY: 301, doorX: 831, doorY: 264, doorSide: 'top' as const },
  BL: { x: 56, y: 426, w: 182, h: 88, labelX: 147, labelY: 470, doorX: 147, doorY: 426, doorSide: 'top' as const },
  BM: { x: 326, y: 426, w: 220, h: 88, labelX: 436, labelY: 470, doorX: 436, doorY: 426, doorSide: 'top' as const },
  BR: { x: 634, y: 426, w: 254, h: 88, labelX: 761, labelY: 470, doorX: 742, doorY: 426, doorSide: 'top' as const },
  // Exterior bay near South-West entrance for Parking Area
  PARKING: { x: 56, y: 522, w: 182, h: 34, labelX: 147, labelY: 539, doorX: 282, doorY: 514, doorSide: 'right' as const },
};

export const MAP_LOCATIONS: MapLocation[] = [
  // ===================== BLOCK A — GROUND FLOOR (0) =====================
  {
    id: 'a-g-pharmacy',
    code: 'PHM-01',
    name: 'Pharmacy',
    shortName: 'Pharmacy',
    category: 'Facility',
    kind: 'pharmacy',
    buildingId: 'block-a',
    floor: 0,
    roomNumber: 'G-01',
    description: '24-hour outpatient prescription counter and essential medicines.',
    summary: 'Medicines & prescriptions',
    rect: SLOTS.TL,
    accessible: true,
    entryNodeId: 'a-0-h1-147',
    keywords: ['pharmacy', 'medicine', 'medical', 'chemist', 'tablets', 'prescription'],
  },
  {
    id: 'a-g-genmed',
    code: 'GM-01',
    name: 'General Medicine Department',
    shortName: 'General Medicine',
    category: 'Department',
    kind: 'general',
    buildingId: 'block-a',
    floor: 0,
    roomNumber: 'G-02',
    description: 'Primary adult consultations, fever clinic, blood pressure and routine checkups.',
    summary: 'General health care',
    isFeaturedDept: true,
    deptImageUrl: generalMedicineImg,
    rect: SLOTS.TM,
    accessible: true,
    entryNodeId: 'a-0-h1-436',
    keywords: ['general', 'medicine', 'physician', 'fever', 'opd', 'checkup', 'gp'],
  },
  {
    id: 'a-g-registration',
    code: 'REG-01',
    name: 'Registration Counter',
    shortName: 'Registration',
    category: 'Facility',
    kind: 'registration',
    buildingId: 'block-a',
    floor: 0,
    roomNumber: 'G-03',
    description: 'Walk-in OPD token registration, patient slip printing, and QR check-in assistance.',
    summary: 'Token & OPD check-in',
    rect: SLOTS.TR,
    accessible: true,
    entryNodeId: 'a-0-h1-742',
    keywords: ['registration', 'register', 'token', 'opd', 'slip', 'check in', 'counter'],
  },
  {
    id: 'a-g-billing',
    code: 'BIL-01',
    name: 'Billing Counter',
    shortName: 'Billing',
    category: 'Facility',
    kind: 'billing',
    buildingId: 'block-a',
    floor: 0,
    roomNumber: 'G-04',
    description: 'OPD consultation fees, lab payment desk, and insurance receipt support.',
    summary: 'Payments & receipts',
    rect: SLOTS.ML,
    accessible: true,
    entryNodeId: 'a-0-h1-147',
    keywords: ['billing', 'payment', 'cash', 'upi', 'invoice', 'insurance', 'counter'],
  },
  {
    id: 'a-g-waiting',
    code: 'WTA-01',
    name: 'Waiting Area (Main)',
    shortName: 'Waiting Area',
    category: 'Facility',
    kind: 'waiting',
    buildingId: 'block-a',
    floor: 0,
    roomNumber: 'G-05',
    description: 'Main ground-floor seating hall with queue display screen and drinking water.',
    summary: 'Seating & queue display',
    rect: SLOTS.MM,
    accessible: true,
    entryNodeId: 'a-0-h1-436',
    keywords: ['waiting', 'seating', 'hall', 'lounge', 'chairs', 'water'],
  },
  {
    id: 'a-g-lift',
    code: 'LFT-A0',
    name: 'Lift A (Ground Floor)',
    shortName: 'Lift A',
    category: 'Transit',
    kind: 'lift',
    buildingId: 'block-a',
    floor: 0,
    roomNumber: 'Lift A',
    description: 'Wheelchair-accessible central elevator connecting Ground, First, and Second Floors in Block A.',
    summary: 'Accessible elevator (G–02)',
    rect: SLOTS.MR1,
    accessible: true,
    entryNodeId: 'a-0-h1-694',
    keywords: ['lift', 'elevator', 'wheelchair', 'accessible', 'block a'],
  },
  {
    id: 'a-g-stairs',
    code: 'STR-A0',
    name: 'Stairs A (Ground Floor)',
    shortName: 'Stairs A',
    category: 'Transit',
    kind: 'stairs',
    buildingId: 'block-a',
    floor: 0,
    roomNumber: 'Stairs A',
    description: 'Main stairwell connecting Ground, First, and Second Floors in Block A.',
    summary: 'Staircase (G–02)',
    rect: SLOTS.MR2,
    accessible: false,
    entryNodeId: 'a-0-h1-831',
    keywords: ['stairs', 'staircase', 'steps', 'block a'],
  },
  {
    id: 'a-g-washrooms',
    code: 'WSH-01',
    name: 'Washrooms (Block A)',
    shortName: 'Washrooms',
    category: 'Facility',
    kind: 'washroom',
    buildingId: 'block-a',
    floor: 0,
    roomNumber: 'G-06',
    description: 'Clean public restrooms with wheelchair-accessible stall near the South corridor.',
    summary: 'Restrooms & accessible stall',
    rect: SLOTS.BL,
    accessible: true,
    entryNodeId: 'a-0-h2-147',
    keywords: ['washroom', 'restroom', 'toilet', 'bathroom', 'wc'],
  },
  {
    id: 'a-g-reception',
    code: 'REC-01',
    name: 'Reception & Main Entrance',
    shortName: 'Reception',
    category: 'Entrance',
    kind: 'reception',
    buildingId: 'block-a',
    floor: 0,
    roomNumber: 'Main Lobby',
    description: 'Primary hospital entrance, visitor help desk, and wheelchair pickup point.',
    summary: 'Main lobby & help desk',
    rect: SLOTS.BM,
    accessible: true,
    isCommonStart: true,
    entryNodeId: 'a-0-h2-436',
    keywords: ['reception', 'entrance', 'main entrance', 'lobby', 'help desk', 'info', 'start'],
  },
  {
    id: 'a-g-emergency',
    code: 'EMG-01',
    name: 'Emergency Room',
    shortName: 'Emergency',
    category: 'Emergency',
    kind: 'emergency',
    buildingId: 'block-a',
    floor: 0,
    roomNumber: 'ER-01',
    description: '24/7 urgent triage, trauma care, ambulance arrival bay, and rapid stabilization.',
    summary: '24/7 emergency & triage',
    rect: SLOTS.BR,
    accessible: true,
    isCommonStart: true,
    entryNodeId: 'a-0-h2-742',
    keywords: ['emergency', 'er', 'trauma', 'urgent', 'ambulance', 'casualty', '112'],
  },
  {
    id: 'a-g-parking',
    code: 'PRK-01',
    name: 'Parking Area',
    shortName: 'Parking Area',
    category: 'Facility',
    kind: 'parking',
    buildingId: 'block-a',
    floor: 0,
    roomNumber: 'South Lot',
    description: 'Visitor car and two-wheeler parking located outside the South-West hospital entrance.',
    summary: 'Visitor & accessible parking',
    rect: SLOTS.PARKING,
    accessible: true,
    isExterior: true,
    isCommonStart: true,
    entryNodeId: 'a-0-h2-282',
    keywords: ['parking', 'car', 'bike', 'vehicle', 'lot', 'outside'],
  },

  // ===================== BLOCK A — FIRST FLOOR (1) =====================
  {
    id: 'a-1-lab',
    code: 'LAB-01',
    name: 'Pathology Laboratory',
    shortName: 'Laboratory',
    category: 'Facility',
    kind: 'lab',
    buildingId: 'block-a',
    floor: 1,
    roomNumber: '102',
    description: 'Blood collection, urine analysis, diagnostic panels, and report pickup counter.',
    summary: 'Blood tests & pathology',
    rect: SLOTS.TL,
    accessible: true,
    entryNodeId: 'a-1-h1-147',
    keywords: ['lab', 'laboratory', 'blood test', 'pathology', 'sample', 'report'],
  },
  {
    id: 'a-1-radiology',
    code: 'RAD-01',
    name: 'Radiology & Imaging',
    shortName: 'Radiology',
    category: 'Facility',
    kind: 'radiology',
    buildingId: 'block-a',
    floor: 1,
    roomNumber: '103',
    description: 'Digital X-Ray, ultrasound, CT scan, and diagnostic imaging desk.',
    summary: 'X-Ray, CT & ultrasound',
    rect: SLOTS.TM,
    accessible: true,
    entryNodeId: 'a-1-h1-436',
    keywords: ['radiology', 'xray', 'x-ray', 'scan', 'ct', 'mri', 'ultrasound', 'imaging'],
  },
  {
    id: 'a-1-cardiology',
    code: 'CD-01',
    name: 'Cardiology Department',
    shortName: 'Cardiology',
    category: 'Department',
    kind: 'cardiology',
    buildingId: 'block-a',
    floor: 1,
    roomNumber: '101',
    description: 'Heart care & treatment, ECG testing, echocardiography, and specialist consultations.',
    summary: 'Heart care & treatment',
    rect: SLOTS.TR,
    accessible: true,
    entryNodeId: 'a-1-h1-742',
    keywords: ['cardiology', 'heart', 'ecg', 'echo', 'chest', 'cardiac', '101'],
  },
  {
    id: 'a-1-ent',
    code: 'ENT-D1',
    name: 'ENT Department',
    shortName: 'ENT',
    category: 'Department',
    kind: 'ent',
    buildingId: 'block-a',
    floor: 1,
    roomNumber: '104',
    description: 'Ear, nose, throat consultations, sinus evaluation, and basic hearing checks.',
    summary: 'Ear, nose & throat care',
    rect: SLOTS.ML,
    accessible: true,
    entryNodeId: 'a-1-h1-147',
    keywords: ['ent', 'ear', 'nose', 'throat', 'sinus', 'hearing'],
  },
  {
    id: 'a-1-waiting',
    code: 'WTA-02',
    name: 'Waiting Area (1st Floor)',
    shortName: 'Waiting Area',
    category: 'Facility',
    kind: 'waiting',
    buildingId: 'block-a',
    floor: 1,
    roomNumber: '105',
    description: 'Quiet seating lounge serving Cardiology, Lab, and Radiology visitors.',
    summary: '1st floor seating hall',
    rect: SLOTS.MM,
    accessible: true,
    entryNodeId: 'a-1-h1-436',
    keywords: ['waiting', 'lounge', 'seating', 'first floor'],
  },
  {
    id: 'a-1-lift',
    code: 'LFT-A1',
    name: 'Lift A (First Floor)',
    shortName: 'Lift A',
    category: 'Transit',
    kind: 'lift',
    buildingId: 'block-a',
    floor: 1,
    roomNumber: 'Lift A',
    description: 'Wheelchair-accessible central elevator on First Floor, Block A.',
    summary: 'Accessible elevator (G–02)',
    rect: SLOTS.MR1,
    accessible: true,
    isCommonStart: true,
    entryNodeId: 'a-1-h1-694',
    keywords: ['lift', 'elevator', 'first floor', 'block a'],
  },
  {
    id: 'a-1-stairs',
    code: 'STR-A1',
    name: 'Stairs A (First Floor)',
    shortName: 'Stairs A',
    category: 'Transit',
    kind: 'stairs',
    buildingId: 'block-a',
    floor: 1,
    roomNumber: 'Stairs A',
    description: 'Central staircase connecting First Floor to Ground and Second Floors.',
    summary: 'Staircase (G–02)',
    rect: SLOTS.MR2,
    accessible: false,
    entryNodeId: 'a-1-h1-831',
    keywords: ['stairs', 'staircase', 'first floor'],
  },
  {
    id: 'a-1-ophthalmology',
    code: 'OPH-01',
    name: 'Ophthalmology Department',
    shortName: 'Ophthalmology',
    category: 'Department',
    kind: 'ophthalmology',
    buildingId: 'block-a',
    floor: 1,
    roomNumber: '106',
    description: 'Eye examination, vision testing, cataract clinic, and retina consultation.',
    summary: 'Eye & vision care',
    rect: SLOTS.BL,
    accessible: true,
    entryNodeId: 'a-1-h2-147',
    keywords: ['ophthalmology', 'eye', 'vision', 'glasses', 'cataract', 'retina'],
  },
  {
    id: 'a-1-helpdesk',
    code: 'HLP-01',
    name: 'Diagnostics Desk',
    shortName: 'Diagnostics Desk',
    category: 'Facility',
    kind: 'desk',
    buildingId: 'block-a',
    floor: 1,
    roomNumber: '107',
    description: 'Printed lab report pickup, imaging appointment desk, and skyway guidance.',
    summary: 'Reports & guidance desk',
    rect: SLOTS.BM,
    accessible: true,
    entryNodeId: 'a-1-h2-436',
    keywords: ['desk', 'diagnostics', 'report', 'help', 'info'],
  },
  {
    id: 'a-1-ecg',
    code: 'ECG-01',
    name: 'ECG & Cardiac Testing',
    shortName: 'Cardiac Testing',
    category: 'Facility',
    kind: 'cardiology',
    buildingId: 'block-a',
    floor: 1,
    roomNumber: '108',
    description: 'Resting ECG, treadmill stress test, and Holter monitoring room.',
    summary: 'ECG & stress test room',
    rect: SLOTS.BR,
    accessible: true,
    entryNodeId: 'a-1-h2-742',
    keywords: ['ecg', 'cardiac', 'stress test', 'heart test'],
  },

  // ===================== BLOCK A — SECOND FLOOR (2) =====================
  {
    id: 'a-2-neurology',
    code: 'NEU-01',
    name: 'Neurology Department',
    shortName: 'Neurology',
    category: 'Department',
    kind: 'neurology',
    buildingId: 'block-a',
    floor: 2,
    roomNumber: '201',
    description: 'Brain, spine, and nerve disorder consultations including migraine and stroke follow-up.',
    summary: 'Brain & nerve care',
    isFeaturedDept: true,
    deptImageUrl: neurologyImg,
    rect: SLOTS.TL,
    accessible: true,
    entryNodeId: 'a-2-h1-147',
    keywords: ['neurology', 'brain', 'nerve', 'migraine', 'stroke', 'spine'],
  },
  {
    id: 'a-2-surgery',
    code: 'SUR-01',
    name: 'General Surgery Department',
    shortName: 'General Surgery',
    category: 'Department',
    kind: 'surgery',
    buildingId: 'block-a',
    floor: 2,
    roomNumber: '202',
    description: 'Surgical consultations, pre-op assessment, and post-operative follow-up clinics.',
    summary: 'Surgical consults & follow-up',
    rect: SLOTS.TM,
    accessible: true,
    entryNodeId: 'a-2-h1-436',
    keywords: ['surgery', 'general surgery', 'surgeon', 'operation', 'pre-op'],
  },
  {
    id: 'a-2-bloodbank',
    code: 'BLD-01',
    name: 'Blood Bank',
    shortName: 'Blood Bank',
    category: 'Facility',
    kind: 'bloodbank',
    buildingId: 'block-a',
    floor: 2,
    roomNumber: '203',
    description: 'Verified blood storage, donor screening desk, and emergency cross-matching.',
    summary: 'Blood storage & donation',
    rect: SLOTS.TR,
    accessible: true,
    entryNodeId: 'a-2-h1-742',
    keywords: ['blood', 'blood bank', 'donor', 'plasma', 'transfusion'],
  },
  {
    id: 'a-2-dentistry',
    code: 'DEN-01',
    name: 'Dentistry Department',
    shortName: 'Dentistry',
    category: 'Department',
    kind: 'dentistry',
    buildingId: 'block-a',
    floor: 2,
    roomNumber: '204',
    description: 'Dental checkups, scaling, root canal evaluation, and oral care clinic.',
    summary: 'Dental & oral care',
    rect: SLOTS.ML,
    accessible: true,
    entryNodeId: 'a-2-h1-147',
    keywords: ['dentistry', 'dental', 'dentist', 'tooth', 'teeth', 'oral'],
  },
  {
    id: 'a-2-waiting',
    code: 'WTA-03',
    name: 'Surgical Waiting Lounge',
    shortName: 'Waiting Area',
    category: 'Facility',
    kind: 'waiting',
    buildingId: 'block-a',
    floor: 2,
    roomNumber: '205',
    description: 'Quiet family waiting lounge serving Neurology, Surgery, and Dentistry clinics.',
    summary: '2nd floor seating lounge',
    rect: SLOTS.MM,
    accessible: true,
    entryNodeId: 'a-2-h1-436',
    keywords: ['waiting', 'lounge', 'family', 'second floor'],
  },
  {
    id: 'a-2-lift',
    code: 'LFT-A2',
    name: 'Lift A (Second Floor)',
    shortName: 'Lift A',
    category: 'Transit',
    kind: 'lift',
    buildingId: 'block-a',
    floor: 2,
    roomNumber: 'Lift A',
    description: 'Wheelchair-accessible central elevator on Second Floor, Block A.',
    summary: 'Accessible elevator (G–02)',
    rect: SLOTS.MR1,
    accessible: true,
    entryNodeId: 'a-2-h1-694',
    keywords: ['lift', 'elevator', 'second floor'],
  },
  {
    id: 'a-2-stairs',
    code: 'STR-A2',
    name: 'Stairs A (Second Floor)',
    shortName: 'Stairs A',
    category: 'Transit',
    kind: 'stairs',
    buildingId: 'block-a',
    floor: 2,
    roomNumber: 'Stairs A',
    description: 'Stairwell connecting Second Floor down to First and Ground Floors.',
    summary: 'Staircase (G–02)',
    rect: SLOTS.MR2,
    accessible: false,
    entryNodeId: 'a-2-h1-831',
    keywords: ['stairs', 'staircase', 'second floor'],
  },
  {
    id: 'a-2-recovery',
    code: 'WRD-01',
    name: 'Post-Op Recovery Lounge',
    shortName: 'Recovery Unit',
    category: 'Facility',
    kind: 'desk',
    buildingId: 'block-a',
    floor: 2,
    roomNumber: '206',
    description: 'Day-care observation unit and nurse station near General Surgery.',
    summary: 'Day-care recovery beds',
    rect: SLOTS.BR,
    accessible: true,
    entryNodeId: 'a-2-h2-742',
    keywords: ['recovery', 'ward', 'post-op', 'observation', 'nurse'],
  },

  // ===================== BLOCK B — GROUND FLOOR (0) =====================
  {
    id: 'b-g-pediatrics',
    code: 'PD-01',
    name: 'Pediatrics Department',
    shortName: 'Pediatrics',
    category: 'Department',
    kind: 'pediatrics',
    buildingId: 'block-b',
    floor: 0,
    roomNumber: 'B-01',
    description: 'Child healthcare, newborn checkups, growth tracking, and routine immunizations.',
    summary: 'Child healthcare',
    isFeaturedDept: true,
    deptImageUrl: pediatricsImg,
    rect: SLOTS.TL,
    accessible: true,
    entryNodeId: 'b-0-h1-147',
    keywords: ['pediatrics', 'child', 'kids', 'baby', 'vaccine', 'immunization'],
  },
  {
    id: 'b-g-dermatology',
    code: 'DER-01',
    name: 'Dermatology Department',
    shortName: 'Dermatology',
    category: 'Department',
    kind: 'dermatology',
    buildingId: 'block-b',
    floor: 0,
    roomNumber: 'B-02',
    description: 'Skin, hair, allergy evaluation, and outpatient dermatology procedures.',
    summary: 'Skin & allergy care',
    rect: SLOTS.TM,
    accessible: true,
    entryNodeId: 'b-0-h1-436',
    keywords: ['dermatology', 'skin', 'allergy', 'hair', 'rash', 'dermatologist'],
  },
  {
    id: 'b-g-immunization',
    code: 'IMM-01',
    name: 'Immunization Room',
    shortName: 'Immunization',
    category: 'Facility',
    kind: 'pediatrics',
    buildingId: 'block-b',
    floor: 0,
    roomNumber: 'B-03',
    description: 'Dedicated vaccination booth serving pediatric and adult travel immunization.',
    summary: 'Vaccination clinic',
    rect: SLOTS.TR,
    accessible: true,
    entryNodeId: 'b-0-h1-742',
    keywords: ['vaccine', 'vaccination', 'immunization', 'shot'],
  },
  {
    id: 'b-g-waiting',
    code: 'WTB-01',
    name: 'Waiting Area (Block B)',
    shortName: 'Waiting Area',
    category: 'Facility',
    kind: 'waiting',
    buildingId: 'block-b',
    floor: 0,
    roomNumber: 'B-04',
    description: 'Family-friendly seating space serving Pediatrics and Dermatology.',
    summary: 'Block B ground seating',
    rect: SLOTS.MM,
    accessible: true,
    entryNodeId: 'b-0-h1-436',
    keywords: ['waiting', 'block b', 'seating', 'kids waiting'],
  },
  {
    id: 'b-g-lift',
    code: 'LFT-B0',
    name: 'Lift B (Ground Floor)',
    shortName: 'Lift B',
    category: 'Transit',
    kind: 'lift',
    buildingId: 'block-b',
    floor: 0,
    roomNumber: 'Lift B',
    description: 'Accessible elevator connecting Ground, First, and Second Floors in Block B.',
    summary: 'Accessible elevator (G–02)',
    rect: SLOTS.MR1,
    accessible: true,
    entryNodeId: 'b-0-h1-694',
    keywords: ['lift', 'elevator', 'block b'],
  },
  {
    id: 'b-g-stairs',
    code: 'STR-B0',
    name: 'Stairs B (Ground Floor)',
    shortName: 'Stairs B',
    category: 'Transit',
    kind: 'stairs',
    buildingId: 'block-b',
    floor: 0,
    roomNumber: 'Stairs B',
    description: 'Stairwell connecting Ground, First, and Second Floors in Block B.',
    summary: 'Staircase (G–02)',
    rect: SLOTS.MR2,
    accessible: false,
    entryNodeId: 'b-0-h1-831',
    keywords: ['stairs', 'staircase', 'block b'],
  },
  {
    id: 'b-g-helpdesk',
    code: 'HLP-B0',
    name: 'Block B Help Desk',
    shortName: 'Help Desk',
    category: 'Facility',
    kind: 'desk',
    buildingId: 'block-b',
    floor: 0,
    roomNumber: 'B-05',
    description: 'Specialty wing reception, skyway directions, and stroller/wheelchair assistance.',
    summary: 'Block B directions desk',
    rect: SLOTS.BM,
    accessible: true,
    entryNodeId: 'b-0-h2-436',
    keywords: ['help desk', 'block b', 'reception', 'skyway'],
  },

  // ===================== BLOCK B — FIRST FLOOR (1) =====================
  {
    id: 'b-1-orthopedics',
    code: 'OR-01',
    name: 'Orthopedics Department',
    shortName: 'Orthopedics',
    category: 'Department',
    kind: 'orthopedics',
    buildingId: 'block-b',
    floor: 1,
    roomNumber: 'B-101',
    description: 'Bone, joint, fracture care, sports injury evaluation, and plaster clinic.',
    summary: 'Bone & joint care',
    isFeaturedDept: true,
    deptImageUrl: orthopedicsImg,
    rect: SLOTS.TL,
    accessible: true,
    entryNodeId: 'b-1-h1-147',
    keywords: ['orthopedics', 'ortho', 'bone', 'joint', 'knee', 'fracture', 'plaster'],
  },
  {
    id: 'b-1-gynecology',
    code: 'GYN-01',
    name: 'Gynecology Department',
    shortName: 'Gynecology',
    category: 'Department',
    kind: 'gynecology',
    buildingId: 'block-b',
    floor: 1,
    roomNumber: 'B-102',
    description: 'Women’s health consultations, prenatal checkups, and wellness screening.',
    summary: 'Women’s health & prenatal',
    rect: SLOTS.TM,
    accessible: true,
    entryNodeId: 'b-1-h1-436',
    keywords: ['gynecology', 'women', 'obgyn', 'prenatal', 'pregnancy', 'maternity'],
  },
  {
    id: 'b-1-physio',
    code: 'PHY-01',
    name: 'Physiotherapy Wing',
    shortName: 'Physiotherapy',
    category: 'Facility',
    kind: 'rehab',
    buildingId: 'block-b',
    floor: 1,
    roomNumber: 'B-103',
    description: 'Guided mobility exercises, joint rehab, and pain management therapy.',
    summary: 'Mobility & rehab therapy',
    rect: SLOTS.TR,
    accessible: true,
    entryNodeId: 'b-1-h1-742',
    keywords: ['physio', 'physiotherapy', 'rehab', 'exercise', 'joint'],
  },
  {
    id: 'b-1-lift',
    code: 'LFT-B1',
    name: 'Lift B (First Floor)',
    shortName: 'Lift B',
    category: 'Transit',
    kind: 'lift',
    buildingId: 'block-b',
    floor: 1,
    roomNumber: 'Lift B',
    description: 'Wheelchair-accessible elevator serving Block B First Floor.',
    summary: 'Accessible elevator (G–02)',
    rect: SLOTS.MR1,
    accessible: true,
    entryNodeId: 'b-1-h1-694',
    keywords: ['lift', 'elevator', 'block b'],
  },
  {
    id: 'b-1-stairs',
    code: 'STR-B1',
    name: 'Stairs B (First Floor)',
    shortName: 'Stairs B',
    category: 'Transit',
    kind: 'stairs',
    buildingId: 'block-b',
    floor: 1,
    roomNumber: 'Stairs B',
    description: 'Stairwell connecting Block B First Floor to Ground and Second Floors.',
    summary: 'Staircase (G–02)',
    rect: SLOTS.MR2,
    accessible: false,
    entryNodeId: 'b-1-h1-831',
    keywords: ['stairs', 'staircase', 'block b'],
  },
  {
    id: 'b-1-washrooms',
    code: 'WSH-B1',
    name: 'Washrooms (Block B)',
    shortName: 'Washrooms',
    category: 'Facility',
    kind: 'washroom',
    buildingId: 'block-b',
    floor: 1,
    roomNumber: 'B-104',
    description: 'Accessible restrooms and baby-changing room on Block B First Floor.',
    summary: 'Restrooms & family stall',
    rect: SLOTS.BL,
    accessible: true,
    entryNodeId: 'b-1-h2-147',
    keywords: ['washroom', 'restroom', 'toilet', 'block b'],
  },
  {
    id: 'b-1-waiting',
    code: 'WTB-02',
    name: 'Specialty Waiting Area',
    shortName: 'Waiting Area',
    category: 'Facility',
    kind: 'waiting',
    buildingId: 'block-b',
    floor: 1,
    roomNumber: 'B-105',
    description: 'Calm seating hall for Orthopedics, Gynecology, and Physiotherapy patients.',
    summary: 'Block B 1st floor seating',
    rect: SLOTS.BM,
    accessible: true,
    entryNodeId: 'b-1-h2-436',
    keywords: ['waiting', 'block b', 'lounge'],
  },

  // ===================== BLOCK B — SECOND FLOOR (2) =====================
  {
    id: 'b-2-rehab',
    code: 'RHB-01',
    name: 'Orthopedic Rehab Studio',
    shortName: 'Ortho Rehab',
    category: 'Facility',
    kind: 'rehab',
    buildingId: 'block-b',
    floor: 2,
    roomNumber: 'B-201',
    description: 'Post-surgery gait training, balance therapy, and strength recovery room.',
    summary: 'Post-injury recovery gym',
    rect: SLOTS.TL,
    accessible: true,
    entryNodeId: 'b-2-h1-147',
    keywords: ['rehab', 'recovery', 'ortho', 'physiotherapy'],
  },
  {
    id: 'b-2-maternity',
    code: 'MAT-01',
    name: 'Maternity Consultation Suites',
    shortName: 'Maternity Suites',
    category: 'Facility',
    kind: 'gynecology',
    buildingId: 'block-b',
    floor: 2,
    roomNumber: 'B-202',
    description: 'Private prenatal counseling and postnatal care suites connected to Gynecology.',
    summary: 'Prenatal & postnatal care',
    rect: SLOTS.TM,
    accessible: true,
    entryNodeId: 'b-2-h1-436',
    keywords: ['maternity', 'prenatal', 'postnatal', 'gynecology'],
  },
  {
    id: 'b-2-lift',
    code: 'LFT-B2',
    name: 'Lift B (Second Floor)',
    shortName: 'Lift B',
    category: 'Transit',
    kind: 'lift',
    buildingId: 'block-b',
    floor: 2,
    roomNumber: 'Lift B',
    description: 'Accessible elevator serving Block B Second Floor.',
    summary: 'Accessible elevator (G–02)',
    rect: SLOTS.MR1,
    accessible: true,
    entryNodeId: 'b-2-h1-694',
    keywords: ['lift', 'elevator', 'block b'],
  },
  {
    id: 'b-2-stairs',
    code: 'STR-B2',
    name: 'Stairs B (Second Floor)',
    shortName: 'Stairs B',
    category: 'Transit',
    kind: 'stairs',
    buildingId: 'block-b',
    floor: 2,
    roomNumber: 'Stairs B',
    description: 'Stairwell serving Block B Second Floor.',
    summary: 'Staircase (G–02)',
    rect: SLOTS.MR2,
    accessible: false,
    entryNodeId: 'b-2-h1-831',
    keywords: ['stairs', 'staircase', 'block b'],
  },
  {
    id: 'b-2-waiting',
    code: 'WTB-03',
    name: 'Block B 2nd Floor Lounge',
    shortName: 'Waiting Lounge',
    category: 'Facility',
    kind: 'waiting',
    buildingId: 'block-b',
    floor: 2,
    roomNumber: 'B-203',
    description: 'Quiet daylight seating area for Rehab and Maternity visitors.',
    summary: 'Daylight seating lounge',
    rect: SLOTS.BM,
    accessible: true,
    entryNodeId: 'b-2-h2-436',
    keywords: ['waiting', 'lounge', 'block b'],
  },
];

// ===================== SAMPLE PROTOTYPE DOCTORS =====================
export const DOCTORS_DIRECTORY: DoctorProfile[] = [
  {
    id: 'doc-sharma',
    name: 'Dr. Rohan Sharma',
    initials: 'RS',
    specialization: 'Internal Medicine',
    departmentId: 'a-g-genmed',
    departmentName: 'General Medicine',
    locationId: 'a-g-genmed',
    buildingId: 'block-a',
    floor: 0,
    roomNumber: 'G-02',
    scheduleLabel: 'Mon–Sat · 9:00 AM – 2:00 PM',
    avatarTone: 'from-sky-500 to-blue-700',
    photoUrl: docPortraitM1,
  },
  {
    id: 'doc-mehta',
    name: 'Dr. Ananya Mehta',
    initials: 'AM',
    specialization: 'Cardiologist',
    departmentId: 'a-1-cardiology',
    departmentName: 'Cardiology',
    locationId: 'a-1-cardiology',
    buildingId: 'block-a',
    floor: 1,
    roomNumber: '101',
    scheduleLabel: 'Mon–Fri · 10:00 AM – 4:00 PM',
    avatarTone: 'from-rose-500 to-red-600',
    photoUrl: docPortraitF1,
  },
  {
    id: 'doc-verma',
    name: 'Dr. Vikram Verma',
    initials: 'VV',
    specialization: 'Orthopedic Surgeon',
    departmentId: 'b-1-orthopedics',
    departmentName: 'Orthopedics',
    locationId: 'b-1-orthopedics',
    buildingId: 'block-b',
    floor: 1,
    roomNumber: 'B-101',
    scheduleLabel: 'Mon–Sat · 11:00 AM – 5:00 PM',
    avatarTone: 'from-cyan-600 to-sky-700',
    photoUrl: docPortraitM2,
  },
  {
    id: 'doc-nair',
    name: 'Dr. Priya Nair',
    initials: 'PN',
    specialization: 'Pediatrician',
    departmentId: 'b-g-pediatrics',
    departmentName: 'Pediatrics',
    locationId: 'b-g-pediatrics',
    buildingId: 'block-b',
    floor: 0,
    roomNumber: 'B-01',
    scheduleLabel: 'Mon–Sat · 9:30 AM – 3:00 PM',
    avatarTone: 'from-emerald-500 to-teal-700',
    photoUrl: docPortraitF2,
  },
  {
    id: 'doc-kapoor',
    name: 'Dr. Siddharth Kapoor',
    initials: 'SK',
    specialization: 'Neurologist',
    departmentId: 'a-2-neurology',
    departmentName: 'Neurology',
    locationId: 'a-2-neurology',
    buildingId: 'block-a',
    floor: 2,
    roomNumber: '201',
    scheduleLabel: 'Tue–Sat · 10:00 AM – 3:30 PM',
    avatarTone: 'from-indigo-500 to-blue-800',
    photoUrl: docPortraitM3,
  },
  {
    id: 'doc-iyer',
    name: 'Dr. Kavita Iyer',
    initials: 'KI',
    specialization: 'Dermatologist',
    departmentId: 'b-g-dermatology',
    departmentName: 'Dermatology',
    locationId: 'b-g-dermatology',
    buildingId: 'block-b',
    floor: 0,
    roomNumber: 'B-02',
    scheduleLabel: 'Mon–Fri · 11:00 AM – 4:00 PM',
    avatarTone: 'from-amber-500 to-orange-600',
    photoUrl: docPortraitF3,
  },
  {
    id: 'doc-malhotra',
    name: 'Dr. Arjun Malhotra',
    initials: 'AM',
    specialization: 'ENT Specialist',
    departmentId: 'a-1-ent',
    departmentName: 'ENT',
    locationId: 'a-1-ent',
    buildingId: 'block-a',
    floor: 1,
    roomNumber: '104',
    scheduleLabel: 'Mon–Sat · 10:00 AM – 2:30 PM',
    avatarTone: 'from-blue-500 to-indigo-700',
    photoUrl: docPortraitM1,
  },
  {
    id: 'doc-bhatia',
    name: 'Dr. Neha Bhatia',
    initials: 'NB',
    specialization: 'Ophthalmologist',
    departmentId: 'a-1-ophthalmology',
    departmentName: 'Ophthalmology',
    locationId: 'a-1-ophthalmology',
    buildingId: 'block-a',
    floor: 1,
    roomNumber: '106',
    scheduleLabel: 'Mon–Fri · 9:00 AM – 3:00 PM',
    avatarTone: 'from-sky-600 to-cyan-700',
    photoUrl: docPortraitF1,
  },
  {
    id: 'doc-desai',
    name: 'Dr. Meera Desai',
    initials: 'MD',
    specialization: 'Gynecologist',
    departmentId: 'b-1-gynecology',
    departmentName: 'Gynecology',
    locationId: 'b-1-gynecology',
    buildingId: 'block-b',
    floor: 1,
    roomNumber: 'B-102',
    scheduleLabel: 'Mon–Sat · 10:00 AM – 4:30 PM',
    avatarTone: 'from-pink-500 to-rose-600',
    photoUrl: docPortraitF3,
  },
  {
    id: 'doc-rao',
    name: 'Dr. Karthik Rao',
    initials: 'KR',
    specialization: 'General Surgeon',
    departmentId: 'a-2-surgery',
    departmentName: 'General Surgery',
    locationId: 'a-2-surgery',
    buildingId: 'block-a',
    floor: 2,
    roomNumber: '202',
    scheduleLabel: 'Mon–Fri · 9:00 AM – 2:00 PM',
    avatarTone: 'from-slate-600 to-blue-900',
    photoUrl: docPortraitM3,
  },
  {
    id: 'doc-joshi',
    name: 'Dr. Sneha Joshi',
    initials: 'SJ',
    specialization: 'Dental Surgeon',
    departmentId: 'a-2-dentistry',
    departmentName: 'Dentistry',
    locationId: 'a-2-dentistry',
    buildingId: 'block-a',
    floor: 2,
    roomNumber: '204',
    scheduleLabel: 'Mon–Sat · 10:00 AM – 5:00 PM',
    avatarTone: 'from-teal-500 to-emerald-700',
    photoUrl: docPortraitF2,
  },
  {
    id: 'doc-singh',
    name: 'Dr. Devendra Singh',
    initials: 'DS',
    specialization: 'Emergency Physician',
    departmentId: 'a-g-emergency',
    departmentName: 'Emergency',
    locationId: 'a-g-emergency',
    buildingId: 'block-a',
    floor: 0,
    roomNumber: 'ER-01',
    scheduleLabel: '24/7 Duty Rotation',
    avatarTone: 'from-red-500 to-rose-700',
    photoUrl: docPortraitM2,
  },
];

// Primary department showcase list (all 12 required departments)
export const DEPARTMENT_LOCATIONS: MapLocation[] = [
  'a-g-genmed',
  'b-1-orthopedics',
  'b-g-pediatrics',
  'a-2-neurology',
  'a-1-cardiology',
  'b-g-dermatology',
  'a-1-ent',
  'a-1-ophthalmology',
  'b-1-gynecology',
  'a-2-surgery',
  'a-2-dentistry',
  'a-g-emergency',
]
  .map((id) => MAP_LOCATIONS.find((l) => l.id === id))
  .filter((x): x is MapLocation => Boolean(x));

// Primary facilities directory (all 13 required facilities)
export const FACILITY_LOCATIONS: MapLocation[] = [
  'a-g-reception',
  'a-g-registration',
  'a-g-pharmacy',
  'a-1-lab',
  'a-1-radiology',
  'a-g-billing',
  'a-g-waiting',
  'a-g-washrooms',
  'a-2-bloodbank',
  'a-g-lift',
  'a-g-stairs',
  'a-g-parking',
  'a-g-emergency',
]
  .map((id) => MAP_LOCATIONS.find((l) => l.id === id))
  .filter((x): x is MapLocation => Boolean(x));

// Legacy route-code resolver so RegisterTokenView, TrackTokenView & EmergencyView keep working
const LEGACY_CODE_MAP: Record<string, string> = {
  'ENT-01': 'a-g-reception',
  'REC-01': 'a-g-reception',
  'REG-01': 'a-g-registration',
  'GM-01': 'a-g-genmed',
  'PHM-01': 'a-g-pharmacy',
  'LFT-01': 'a-g-lift',
  'STR-01': 'a-g-stairs',
  'WTA-01': 'a-g-waiting',
  'WSH-01': 'a-g-washrooms',
  'EMG-01': 'a-g-emergency',
  'EMG-02': 'a-g-emergency',
  'OR-01': 'b-1-orthopedics',
  'PD-01': 'b-g-pediatrics',
  'RAD-01': 'a-1-radiology',
  'RAD-02': 'a-1-radiology',
  'RAD-03': 'a-1-radiology',
  'CD-01': 'a-1-cardiology',
  'LAB-01': 'a-1-lab',
  'BLD-01': 'a-2-bloodbank',
  'WRD-01': 'a-2-recovery',
  'BIL-01': 'a-g-billing',
  'PRK-01': 'a-g-parking',
  'NEU-01': 'a-2-neurology',
  'DER-01': 'b-g-dermatology',
  'GYN-01': 'b-1-gynecology',
  'SUR-01': 'a-2-surgery',
  'DEN-01': 'a-2-dentistry',
  'OPH-01': 'a-1-ophthalmology',
};

export function resolveLocationId(codeOrId?: string | null): string | null {
  if (!codeOrId) return null;
  const trimmed = codeOrId.trim();
  const byId = MAP_LOCATIONS.find((l) => l.id === trimmed);
  if (byId) return byId.id;
  const upper = trimmed.toUpperCase();
  if (LEGACY_CODE_MAP[upper]) return LEGACY_CODE_MAP[upper];
  const byCode = MAP_LOCATIONS.find((l) => l.code.toUpperCase() === upper);
  return byCode ? byCode.id : null;
}

export function getLocationById(id: string): MapLocation | undefined {
  return MAP_LOCATIONS.find((l) => l.id === id);
}

export function getLocationsForFloor(
  buildingId: BuildingId,
  floor: FloorNumber,
): MapLocation[] {
  return MAP_LOCATIONS.filter(
    (l) => l.buildingId === buildingId && l.floor === floor,
  );
}

// ===================== CONNECTED NAVIGATION GRAPH =====================
// Approximate scale: 12 SVG pixels ≈ 1 meter of hospital corridor
const PX_PER_METER = 12;

function buildGraph(): {
  nodes: Map<string, NavNode>;
  edges: NavEdge[];
  adjacency: Map<string, Array<{ to: string; edge: NavEdge }>>;
} {
  const nodes = new Map<string, NavNode>();
  const edges: NavEdge[] = [];
  const adjacency = new Map<string, Array<{ to: string; edge: NavEdge }>>();

  const addNode = (node: NavNode) => {
    nodes.set(node.id, node);
    if (!adjacency.has(node.id)) adjacency.set(node.id, []);
  };

  const addBidirectionalEdge = (
    from: string,
    to: string,
    mode: NavEdge['mode'],
    accessible: boolean,
    explicitDistanceM?: number,
  ) => {
    const a = nodes.get(from);
    const b = nodes.get(to);
    if (!a || !b) return;
    const dist =
      explicitDistanceM ??
      Math.max(
        2,
        Math.round(Math.hypot(a.x - b.x, a.y - b.y) / PX_PER_METER),
      );
    const e1: NavEdge = { from, to, distanceM: dist, mode, accessible };
    const e2: NavEdge = { from: to, to: from, distanceM: dist, mode, accessible };
    edges.push(e1, e2);
    adjacency.get(from)!.push({ to, edge: e1 });
    adjacency.get(to)!.push({ to: from, edge: e2 });
  };

  const floors: FloorNumber[] = [0, 1, 2];
  const buildings: BuildingId[] = ['block-a', 'block-b'];

  // Create orthogonal corridor spine on every building & floor
  for (const b of buildings) {
    const bKey = b === 'block-a' ? 'a' : 'b';
    for (const f of floors) {
      const h1Stops = [60, 147, 282, 436, 590, 694, 742, 831, 900];
      const h2Stops = [147, 282, 436, 590, 742];

      for (const x of h1Stops) {
        addNode({
          id: `${bKey}-${f}-h1-${x}`,
          buildingId: b,
          floor: f,
          x,
          y: 220,
          kind: 'corridor',
        });
      }
      for (let i = 0; i < h1Stops.length - 1; i++) {
        addBidirectionalEdge(
          `${bKey}-${f}-h1-${h1Stops[i]}`,
          `${bKey}-${f}-h1-${h1Stops[i + 1]}`,
          'walk',
          true,
        );
      }

      for (const x of h2Stops) {
        addNode({
          id: `${bKey}-${f}-h2-${x}`,
          buildingId: b,
          floor: f,
          x,
          y: 382,
          kind: 'corridor',
        });
      }
      for (let i = 0; i < h2Stops.length - 1; i++) {
        addBidirectionalEdge(
          `${bKey}-${f}-h2-${h2Stops[i]}`,
          `${bKey}-${f}-h2-${h2Stops[i + 1]}`,
          'walk',
          true,
        );
      }

      // Connect H1 <-> H2 via V1 (x=282) and V2 (x=590)
      addBidirectionalEdge(`${bKey}-${f}-h1-282`, `${bKey}-${f}-h2-282`, 'walk', true);
      addBidirectionalEdge(`${bKey}-${f}-h1-590`, `${bKey}-${f}-h2-590`, 'walk', true);

      // Bridge portal endpoints on Ground & First Floor
      if (f === 0 || f === 1) {
        if (b === 'block-a') {
          addNode({
            id: `${bKey}-${f}-bridge`,
            buildingId: b,
            floor: f,
            x: 922,
            y: 220,
            kind: 'bridge',
            label: 'Skyway to Block B',
          });
          addBidirectionalEdge(`${bKey}-${f}-h1-900`, `${bKey}-${f}-bridge`, 'walk', true, 4);
        } else {
          addNode({
            id: `${bKey}-${f}-bridge`,
            buildingId: b,
            floor: f,
            x: 38,
            y: 220,
            kind: 'bridge',
            label: 'Skyway to Block A',
          });
          addBidirectionalEdge(`${bKey}-${f}-h1-60`, `${bKey}-${f}-bridge`, 'walk', true, 4);
        }
      }
    }

    // Vertical Lift edges (accessible) & Stairs edges (non-accessible)
    addBidirectionalEdge(`${bKey}-0-h1-694`, `${bKey}-1-h1-694`, 'lift', true, 6);
    addBidirectionalEdge(`${bKey}-1-h1-694`, `${bKey}-2-h1-694`, 'lift', true, 6);
    addBidirectionalEdge(`${bKey}-0-h1-694`, `${bKey}-2-h1-694`, 'lift', true, 10);

    addBidirectionalEdge(`${bKey}-0-h1-831`, `${bKey}-1-h1-831`, 'stairs', false, 12);
    addBidirectionalEdge(`${bKey}-1-h1-831`, `${bKey}-2-h1-831`, 'stairs', false, 12);
  }

  // Horizontal Skyway Bridge edges linking Block A <-> Block B on G and 01
  addBidirectionalEdge('a-0-bridge', 'b-0-bridge', 'bridge', true, 24);
  addBidirectionalEdge('a-1-bridge', 'b-1-bridge', 'bridge', true, 24);

  // Attach every MapLocation node straight onto its orthogonal door/entry point
  for (const loc of MAP_LOCATIONS) {
    const locNodeId = `loc:${loc.id}`;
    const pinX = loc.isExterior ? 147 : loc.rect.doorX;
    const pinY = loc.isExterior ? 514 : loc.rect.labelY;
    const doorNodeId = `door:${loc.id}`;

    addNode({
      id: locNodeId,
      buildingId: loc.buildingId,
      floor: loc.floor,
      x: pinX,
      y: pinY,
      kind: loc.kind === 'lift' ? 'lift' : loc.kind === 'stairs' ? 'stairs' : 'location',
      locationId: loc.id,
      label: loc.shortName,
    });

    if (loc.isExterior) {
      addNode({
        id: doorNodeId,
        buildingId: loc.buildingId,
        floor: loc.floor,
        x: 282,
        y: 514,
        kind: 'door',
      });
      addBidirectionalEdge(locNodeId, doorNodeId, 'walk', true, 10);
      addBidirectionalEdge(doorNodeId, loc.entryNodeId, 'walk', true, 12);
    } else {
      addNode({
        id: doorNodeId,
        buildingId: loc.buildingId,
        floor: loc.floor,
        x: loc.rect.doorX,
        y: loc.rect.doorY,
        kind: 'door',
      });
      addBidirectionalEdge(locNodeId, doorNodeId, 'walk', true, 3);
      addBidirectionalEdge(doorNodeId, loc.entryNodeId, 'walk', true, 4);
    }
  }

  return { nodes, edges, adjacency };
}

const NAV_GRAPH = buildGraph();

function getTurnDirection(
  prev: NavNode,
  curr: NavNode,
  next: NavNode,
): 'straight' | 'left' | 'right' {
  const v1x = curr.x - prev.x;
  const v1y = curr.y - prev.y;
  const v2x = next.x - curr.x;
  const v2y = next.y - curr.y;
  const len1 = Math.hypot(v1x, v1y);
  const len2 = Math.hypot(v2x, v2y);
  if (len1 < 4 || len2 < 4) return 'straight';
  const cross = v1x * v2y - v1y * v2x;
  const dot = v1x * v2x + v1y * v2y;
  const sin = cross / (len1 * len2);
  if (Math.abs(sin) < 0.45 && dot > 0) return 'straight';
  // Screen y points down: positive cross product means turning clockwise (right)
  return cross > 0 ? 'right' : 'left';
}

export function calculateIndoorRoute(
  fromId: string,
  toId: string,
  options: { accessibleOnly?: boolean } = {},
): CalculatedRoute | null {
  const from = getLocationById(fromId);
  const to = getLocationById(toId);
  if (!from || !to) return null;

  const accessibleOnly = Boolean(options.accessibleOnly);

  if (from.id === to.id) {
    const startNode = NAV_GRAPH.nodes.get(`loc:${from.id}`)!;
    return {
      from,
      to,
      accessibleOnly,
      nodeIds: [startNode.id],
      nodes: [startNode],
      segments: [],
      floorsVisited: [{ buildingId: from.buildingId, floor: from.floor }],
      totalDistanceM: 0,
      estimatedWalkMins: 0,
      usesLift: false,
      usesStairs: false,
      usesBridge: false,
      floorChanges: 0,
      buildingChanges: 0,
      steps: [
        {
          index: 1,
          buildingId: from.buildingId,
          floor: from.floor,
          kind: 'arrive',
          distanceM: 0,
          textEn: `You are already at ${from.name} (${getBuildingShort(from.buildingId)}, ${getFloorLabel(from.floor)}).`,
          textHi: `Aap pehle se hi ${from.name} (${getBuildingShort(from.buildingId)}, ${getFloorLabel(from.floor)}) par hain.`,
          fromNodeId: startNode.id,
          toNodeId: startNode.id,
        },
      ],
    };
  }

  const startKey = `loc:${from.id}`;
  const goalKey = `loc:${to.id}`;

  // Dijkstra shortest-path search
  const dist = new Map<string, number>();
  const prev = new Map<string, { nodeId: string; edge: NavEdge }>();
  const visited = new Set<string>();
  const queue: Array<{ id: string; cost: number }> = [{ id: startKey, cost: 0 }];
  dist.set(startKey, 0);

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const current = queue.shift()!;
    if (visited.has(current.id)) continue;
    visited.add(current.id);
    if (current.id === goalKey) break;

    const neighbors = NAV_GRAPH.adjacency.get(current.id) || [];
    for (const { to: nextId, edge } of neighbors) {
      if (accessibleOnly && !edge.accessible) continue;
      // Mild preference for lifts over stairs when step-free isn't toggled
      const penalty = edge.mode === 'stairs' ? 6 : edge.mode === 'lift' ? 2 : 0;
      const alt = current.cost + edge.distanceM + penalty;
      if (alt < (dist.get(nextId) ?? Infinity)) {
        dist.set(nextId, alt);
        prev.set(nextId, { nodeId: current.id, edge });
        queue.push({ id: nextId, cost: alt });
      }
    }
  }

  if (!prev.has(goalKey)) return null;

  // Reconstruct node list + edge list
  const nodeIds: string[] = [];
  const usedEdges: NavEdge[] = [];
  let cursor = goalKey;
  nodeIds.push(cursor);
  while (cursor !== startKey) {
    const step = prev.get(cursor)!;
    usedEdges.push(step.edge);
    cursor = step.nodeId;
    nodeIds.push(cursor);
  }
  nodeIds.reverse();
  usedEdges.reverse();

  const nodes = nodeIds.map((id) => NAV_GRAPH.nodes.get(id)!);

  // Build drawable polyline segments grouped by (buildingId, floor)
  const segments: CalculatedRoute['segments'] = [];
  const floorsVisited: Array<{ buildingId: BuildingId; floor: FloorNumber }> = [];
  const seenFloors = new Set<string>();

  for (let i = 0; i < usedEdges.length; i++) {
    const edge = usedEdges[i];
    const a = nodes[i];
    const b = nodes[i + 1];
    const fKey = `${a.buildingId}-${a.floor}`;
    if (!seenFloors.has(fKey)) {
      seenFloors.add(fKey);
      floorsVisited.push({ buildingId: a.buildingId, floor: a.floor });
    }
    const bKey = `${b.buildingId}-${b.floor}`;
    if (!seenFloors.has(bKey)) {
      seenFloors.add(bKey);
      floorsVisited.push({ buildingId: b.buildingId, floor: b.floor });
    }

    if (edge.mode === 'walk') {
      const lastSeg = segments[segments.length - 1];
      if (
        lastSeg &&
        lastSeg.mode === 'walk' &&
        lastSeg.buildingId === a.buildingId &&
        lastSeg.floor === a.floor
      ) {
        lastSeg.points.push({ x: b.x, y: b.y });
      } else {
        segments.push({
          buildingId: a.buildingId,
          floor: a.floor,
          mode: 'walk',
          points: [
            { x: a.x, y: a.y },
            { x: b.x, y: b.y },
          ],
        });
      }
    }
  }

  let totalDistanceM = 0;
  let usesLift = false;
  let usesStairs = false;
  let usesBridge = false;
  let floorChanges = 0;
  let buildingChanges = 0;

  for (const edge of usedEdges) {
    totalDistanceM += edge.distanceM;
    if (edge.mode === 'lift') {
      usesLift = true;
      floorChanges += 1;
    }
    if (edge.mode === 'stairs') {
      usesStairs = true;
      floorChanges += 1;
    }
    if (edge.mode === 'bridge') {
      usesBridge = true;
      buildingChanges += 1;
    }
  }

  // Generate clean, human-readable step-by-step instructions from real path geometry
  const rawSteps: Omit<RouteStep, 'index'>[] = [];
  rawSteps.push({
    buildingId: from.buildingId,
    floor: from.floor,
    kind: 'start',
    distanceM: 0,
    textEn: `Start from ${from.shortName} (${getBuildingShort(from.buildingId)}, ${getFloorLabel(from.floor)})`,
    textHi: `${from.shortName} (${getBuildingShort(from.buildingId)}, ${getFloorLabel(from.floor)}) se shuru karein`,
    fromNodeId: nodes[0].id,
    toNodeId: nodes[0].id,
  });

  let walkAccumM = 0;
  let walkStartNode = nodes[0];

  const flushWalk = (
    endNode: NavNode,
    kind: 'walk' | 'turn-left' | 'turn-right' = 'walk',
  ) => {
    if (walkAccumM <= 0) return;
    const rounded = Math.max(4, Math.round(walkAccumM));
    if (kind === 'turn-left') {
      rawSteps.push({
        buildingId: endNode.buildingId,
        floor: endNode.floor,
        kind: 'turn-left',
        distanceM: rounded,
        textEn: `Turn left and walk about ${rounded} m along the corridor`,
        textHi: `Bayein mudein aur corridor mein lagbhag ${rounded} m seedhe chalein`,
        fromNodeId: walkStartNode.id,
        toNodeId: endNode.id,
      });
    } else if (kind === 'turn-right') {
      rawSteps.push({
        buildingId: endNode.buildingId,
        floor: endNode.floor,
        kind: 'turn-right',
        distanceM: rounded,
        textEn: `Turn right and walk about ${rounded} m along the corridor`,
        textHi: `Dayein mudein aur corridor mein lagbhag ${rounded} m seedhe chalein`,
        fromNodeId: walkStartNode.id,
        toNodeId: endNode.id,
      });
    } else {
      rawSteps.push({
        buildingId: endNode.buildingId,
        floor: endNode.floor,
        kind: 'walk',
        distanceM: rounded,
        textEn: `Go straight along the corridor for about ${rounded} m`,
        textHi: `Corridor mein lagbhag ${rounded} m seedhe chalein`,
        fromNodeId: walkStartNode.id,
        toNodeId: endNode.id,
      });
    }
    walkAccumM = 0;
    walkStartNode = endNode;
  };

  let pendingTurn: 'walk' | 'turn-left' | 'turn-right' = 'walk';

  for (let i = 0; i < usedEdges.length; i++) {
    const edge = usedEdges[i];
    const a = nodes[i];
    const b = nodes[i + 1];

    if (edge.mode === 'lift') {
      flushWalk(a, pendingTurn);
      pendingTurn = 'walk';
      const liftLabel = b.buildingId === 'block-a' ? 'Lift A' : 'Lift B';
      rawSteps.push({
        buildingId: b.buildingId,
        floor: b.floor,
        kind: 'lift',
        distanceM: edge.distanceM,
        textEn: `Take ${liftLabel} to ${getFloorLabel(b.floor)} (${getBuildingShort(b.buildingId)})`,
        textHi: `${liftLabel} lekar ${getFloorLabel(b.floor)} (${getBuildingShort(b.buildingId)}) jayein`,
        fromNodeId: a.id,
        toNodeId: b.id,
      });
      walkStartNode = b;
      continue;
    }

    if (edge.mode === 'stairs') {
      flushWalk(a, pendingTurn);
      pendingTurn = 'walk';
      const stairLabel = b.buildingId === 'block-a' ? 'Stairs A' : 'Stairs B';
      rawSteps.push({
        buildingId: b.buildingId,
        floor: b.floor,
        kind: 'stairs',
        distanceM: edge.distanceM,
        textEn: `Use ${stairLabel} to reach ${getFloorLabel(b.floor)} (${getBuildingShort(b.buildingId)})`,
        textHi: `${stairLabel} se ${getFloorLabel(b.floor)} (${getBuildingShort(b.buildingId)}) jayein`,
        fromNodeId: a.id,
        toNodeId: b.id,
      });
      walkStartNode = b;
      continue;
    }

    if (edge.mode === 'bridge') {
      flushWalk(a, pendingTurn);
      pendingTurn = 'walk';
      rawSteps.push({
        buildingId: b.buildingId,
        floor: b.floor,
        kind: 'bridge',
        distanceM: edge.distanceM,
        textEn: `Cross the indoor skyway bridge into ${getBuildingShort(b.buildingId)} (${getFloorLabel(b.floor)})`,
        textHi: `Indoor skyway bridge cross karke ${getBuildingShort(b.buildingId)} (${getFloorLabel(b.floor)}) mein pravesh karein`,
        fromNodeId: a.id,
        toNodeId: b.id,
      });
      walkStartNode = b;
      continue;
    }

    walkAccumM += edge.distanceM;

    if (i < usedEdges.length - 1 && usedEdges[i + 1].mode === 'walk') {
      const nextNode = nodes[i + 2];
      // Ignore micro-door turns right next to start or finish
      const isRoomStub =
        a.kind === 'location' ||
        b.kind === 'door' ||
        nextNode.kind === 'location';
      if (!isRoomStub) {
        const turn = getTurnDirection(a, b, nextNode);
        if (turn !== 'straight') {
          flushWalk(b, pendingTurn);
          pendingTurn = turn === 'left' ? 'turn-left' : 'turn-right';
        }
      }
    }
  }

  flushWalk(nodes[nodes.length - 1], pendingTurn);

  rawSteps.push({
    buildingId: to.buildingId,
    floor: to.floor,
    kind: 'arrive',
    distanceM: 0,
    textEn: `You will reach ${to.name} (${to.roomNumber})`,
    textHi: `Aap ${to.name} (${to.roomNumber}) pahunch jayenge`,
    fromNodeId: nodes[nodes.length - 1].id,
    toNodeId: nodes[nodes.length - 1].id,
  });

  const steps: RouteStep[] = rawSteps.map((s, idx) => ({ ...s, index: idx + 1 }));
  const estimatedWalkMins = Math.max(
    1,
    Math.ceil(totalDistanceM / 55 + floorChanges * 0.7),
  );

  return {
    from,
    to,
    accessibleOnly,
    nodeIds,
    nodes,
    segments,
    floorsVisited,
    totalDistanceM: Math.round(totalDistanceM),
    estimatedWalkMins,
    usesLift,
    usesStairs,
    usesBridge,
    floorChanges,
    buildingChanges,
    steps,
  };
}
