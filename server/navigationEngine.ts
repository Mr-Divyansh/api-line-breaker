import type { StoredEdge, StoredLocation } from './store.ts';

export interface RouteEdgeOutput {
  from_code: string;
  to_code: string;
  weight: number;
  floor_number: number;
  is_vertical: boolean;
  corridor_label?: string;
}

export interface RouteStepOutput {
  step_number: number;
  code: string;
  location_name: string;
  floor_number: number;
  floor_label: string;
  instruction_en: string;
  instruction_hi: string;
  distance_m: number;
  corridor_label?: string;
  is_floor_change?: boolean;
}

export interface ComputedRoute {
  from: StoredLocation;
  to: StoredLocation;
  node_path: StoredLocation[];
  edges: RouteEdgeOutput[];
  steps: RouteStepOutput[];
  floors_traversed: number[];
  total_distance_m: number;
  estimated_walk_mins: number;
  floor_changes: number;
  uses_lift: boolean;
}

function getEdgeBetween(edges: StoredEdge[], a: string, b: string): { edge: StoredEdge; forward: boolean } | null {
  for (const e of edges) {
    if (e.from_code === a && e.to_code === b) return { edge: e, forward: true };
    if (e.from_code === b && e.to_code === a) return { edge: e, forward: false };
  }
  return null;
}

export function computeIndoorRoute(params: {
  fromCode: string;
  toCode: string;
  locations: StoredLocation[];
  edges: StoredEdge[];
  accessibleOnly?: boolean;
}): { ok: true; route: ComputedRoute } | { ok: false; code: 'LOCATION_NOT_FOUND' | 'ROUTE_NOT_FOUND'; message: string } {
  const fromCode = params.fromCode.trim().toUpperCase();
  const toCode = params.toCode.trim().toUpperCase();
  const from = params.locations.find((l) => l.code === fromCode);
  const to = params.locations.find((l) => l.code === toCode);

  if (!from || !to) {
    return {
      ok: false,
      code: 'LOCATION_NOT_FOUND',
      message: 'Please select valid starting and destination locations.',
    };
  }

  if (from.code === to.code) {
    return {
      ok: true,
      route: {
        from,
        to,
        node_path: [from],
        edges: [],
        floors_traversed: [from.floor_number],
        steps: [
          {
            step_number: 1,
            code: from.code,
            location_name: from.name,
            floor_number: from.floor_number,
            floor_label: from.floor_label,
            instruction_en: `You are already at ${from.name} (${from.floor_label}).`,
            instruction_hi: `आप पहले से ${from.name} (${from.floor_label}) पर हैं।`,
            distance_m: 0,
          },
        ],
        total_distance_m: 0,
        estimated_walk_mins: 0,
        floor_changes: 0,
        uses_lift: false,
      },
    };
  }

  const allowedLocations = params.accessibleOnly
    ? params.locations.filter((l) => l.is_accessible || l.code === from.code || l.code === to.code)
    : params.locations;
  const allowedSet = new Set(allowedLocations.map((l) => l.code));

  const adj = new Map<string, { to: string; weight: number; is_vertical?: boolean }[]>();
  for (const loc of allowedLocations) adj.set(loc.code, []);
  for (const e of params.edges) {
    if (!allowedSet.has(e.from_code) || !allowedSet.has(e.to_code)) continue;
    adj.get(e.from_code)?.push({ to: e.to_code, weight: e.weight, is_vertical: e.is_vertical });
    adj.get(e.to_code)?.push({ to: e.from_code, weight: e.weight, is_vertical: e.is_vertical });
  }

  const dist = new Map<string, number>();
  const prev = new Map<string, string | null>();
  const unvisited = new Set<string>(allowedSet);
  for (const code of unvisited) {
    dist.set(code, Infinity);
    prev.set(code, null);
  }
  dist.set(from.code, 0);

  while (unvisited.size > 0) {
    let u: string | null = null;
    let minD = Infinity;
    for (const code of unvisited) {
      const d = dist.get(code) ?? Infinity;
      if (d < minD) {
        minD = d;
        u = code;
      }
    }
    if (!u || minD === Infinity || u === to.code) break;
    unvisited.delete(u);

    for (const edge of adj.get(u) ?? []) {
      if (!unvisited.has(edge.to)) continue;
      const alt = minD + edge.weight;
      if (alt < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, alt);
        prev.set(edge.to, u);
      }
    }
  }

  const codePath: string[] = [];
  let curr: string | null = to.code;
  while (curr) {
    codePath.unshift(curr);
    curr = prev.get(curr) ?? null;
  }

  if (codePath.length === 0 || codePath[0] !== from.code) {
    return {
      ok: false,
      code: 'ROUTE_NOT_FOUND',
      message: params.accessibleOnly
        ? 'No step-free route found between those locations. Try disabling step-free mode.'
        : 'No indoor corridor path connects those locations.',
    };
  }

  const nodePath = codePath
    .map((c) => params.locations.find((l) => l.code === c)!)
    .filter(Boolean);

  const routeEdges: RouteEdgeOutput[] = [];
  const steps: RouteStepOutput[] = [];
  const floorsSet = new Set<number>();
  let totalDist = 0;
  let floorChanges = 0;
  let usesLift = false;

  for (let i = 0; i < nodePath.length; i += 1) {
    const node = nodePath[i];
    floorsSet.add(node.floor_number);
    const next = nodePath[i + 1];

    if (i === 0) {
      steps.push({
        step_number: 1,
        code: node.code,
        location_name: node.name,
        floor_number: node.floor_number,
        floor_label: node.floor_label,
        instruction_en: `Start at ${node.name} on the ${node.floor_label}.`,
        instruction_hi: `${node.floor_label} पर स्थित ${node.name} से शुरुआत करें।`,
        distance_m: 0,
      });
      continue;
    }

    const prevNode = nodePath[i - 1];
    const match = getEdgeBetween(params.edges, prevNode.code, node.code);
    const edge = match?.edge;
    const forward = match?.forward ?? true;
    const w = edge?.weight ?? 15;
    const isVertical = Boolean(edge?.is_vertical || prevNode.floor_number !== node.floor_number);
    const corridorLabel = edge?.corridor_label;

    totalDist += w;
    routeEdges.push({
      from_code: prevNode.code,
      to_code: node.code,
      weight: w,
      floor_number: isVertical ? prevNode.floor_number : node.floor_number,
      is_vertical: isVertical,
      corridor_label: corridorLabel,
    });

    const isFinal = !next;
    if (isVertical) {
      floorChanges += 1;
      const viaLift = node.code.startsWith('LFT') || prevNode.code.startsWith('LFT');
      if (viaLift) usesLift = true;
      const goingUp = node.floor_number > prevNode.floor_number;
      const verbEn = viaLift ? 'Take the lift' : 'Take the stairs';
      const verbHi = viaLift ? 'लिफ्ट लेकर' : 'सीढ़ियों से';
      const dirEn = goingUp ? 'up to' : 'down to';
      const dirHi = goingUp ? 'ऊपर' : 'नीचे';

      steps.push({
        step_number: steps.length + 1,
        code: node.code,
        location_name: node.name,
        floor_number: node.floor_number,
        floor_label: node.floor_label,
        instruction_en: `${verbEn} ${dirEn} the ${node.floor_label} (${node.name}).`,
        instruction_hi: `${verbHi} ${dirHi} ${node.floor_label} (${node.name}) पर जाएं।`,
        distance_m: w,
        corridor_label: corridorLabel,
        is_floor_change: true,
      });
    } else if (isFinal) {
      const viaEn = corridorLabel ? ` via ${corridorLabel}` : '';
      const viaHi = corridorLabel ? ` (${corridorLabel} से होते हुए)` : '';
      steps.push({
        step_number: steps.length + 1,
        code: node.code,
        location_name: node.name,
        floor_number: node.floor_number,
        floor_label: node.floor_label,
        instruction_en: `Follow the corridor for ${w}m${viaEn} to arrive at ${node.name}.`,
        instruction_hi: `${w} मीटर${viaHi} आगे बढ़ें — आप ${node.name} पर पहुंच गए हैं।`,
        distance_m: w,
        corridor_label: corridorLabel,
      });
    } else {
      // Corridor-driven instruction first (falls back to edge label, never raw coordinate guesses)
      const hintEn = forward ? edge?.instruction_en : edge?.reverse_instruction_en;
      const hintHi = forward ? edge?.instruction_hi : edge?.reverse_instruction_hi;
      const fallbackEn = corridorLabel
        ? `Walk ${w}m along ${corridorLabel} to ${node.name}.`
        : `Follow the connected corridor (${w}m) to ${node.name}.`;
      const fallbackHi = corridorLabel
        ? `${corridorLabel} पर ${w} मीटर चलकर ${node.name} की ओर जाएं।`
        : `जुड़े गलियारे से (${w} मीटर) ${node.name} की ओर जाएं।`;

      steps.push({
        step_number: steps.length + 1,
        code: node.code,
        location_name: node.name,
        floor_number: node.floor_number,
        floor_label: node.floor_label,
        instruction_en: hintEn || fallbackEn,
        instruction_hi: hintHi || fallbackHi,
        distance_m: w,
        corridor_label: corridorLabel,
      });
    }
  }

  return {
    ok: true,
    route: {
      from,
      to,
      node_path: nodePath,
      edges: routeEdges,
      steps,
      floors_traversed: Array.from(floorsSet).sort((a, b) => a - b),
      total_distance_m: totalDist,
      estimated_walk_mins: Math.max(1, Math.ceil(totalDist / 45) + floorChanges),
      floor_changes: floorChanges,
      uses_lift: usesLift,
    },
  };
}
