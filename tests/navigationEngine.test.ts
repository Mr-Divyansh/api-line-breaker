import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { computeIndoorRoute } from '../server/navigationEngine';
import { navigationEdges as edges, hospitalLocations as locations } from '../server/store';

test('computeIndoorRoute finds valid corridor-aware multi-floor route', () => {
  const res = computeIndoorRoute({
    fromCode: 'ENT-01',
    toCode: 'RAD-02',
    locations,
    edges,
    accessibleOnly: false,
  });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.route.from.code, 'ENT-01');
  assert.equal(res.route.to.code, 'RAD-02');
  assert.ok(res.route.total_distance_m > 0);
  assert.ok(res.route.floors_traversed.includes(0));
  assert.ok(res.route.floors_traversed.includes(1));
  assert.ok(res.route.steps.length >= 2);
  assert.ok(res.route.steps.every((s) => s.instruction_en.length > 0 && s.instruction_hi.length > 0));
});

test('computeIndoorRoute avoids stairs when accessibleOnly is true', () => {
  const res = computeIndoorRoute({
    fromCode: 'ENT-01',
    toCode: 'LAB-01',
    locations,
    edges,
    accessibleOnly: true,
  });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.route.uses_lift, true);
  assert.equal(
    res.route.node_path.some((n) => n.name.toLowerCase().includes('stair')),
    false,
  );
  assert.ok(res.route.floors_traversed.includes(2));
});

test('computeIndoorRoute returns LOCATION_NOT_FOUND for unknown nodes', () => {
  const res = computeIndoorRoute({
    fromCode: 'ENT-01',
    toCode: 'UNKNOWN-99',
    locations,
    edges,
  });
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.code, 'LOCATION_NOT_FOUND');
});

test('computeIndoorRoute returns ROUTE_NOT_FOUND when destination is unreachable', () => {
  const isolatedNode = {
    code: 'ISO-01',
    name: 'Isolated Room',
    category: 'Amenity' as const,
    floor_number: 2,
    floor_label: 'Second Floor',
    x: 100,
    y: 100,
    description: 'Disconnected test room',
    is_accessible: true,
  };
  const res = computeIndoorRoute({
    fromCode: 'ENT-01',
    toCode: 'ISO-01',
    locations: [...locations, isolatedNode],
    edges,
  });
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.code, 'ROUTE_NOT_FOUND');
});

test('every seeded hospital location is reachable from Main Entrance (ENT-01)', () => {
  for (const loc of locations) {
    const res = computeIndoorRoute({
      fromCode: 'ENT-01',
      toCode: loc.code,
      locations,
      edges,
      accessibleOnly: false,
    });
    assert.equal(res.ok, true, `Location ${loc.code} (${loc.name}) should be reachable from ENT-01`);
  }
});

test('server and client indoor routes include Devanagari Hindi instructions', () => {
  const serverRoute = computeIndoorRoute({
    fromCode: 'ENT-01',
    toCode: 'LAB-01',
    locations,
    edges,
    accessibleOnly: true,
  });
  assert.equal(serverRoute.ok, true);
  if (serverRoute.ok) {
    assert.equal(serverRoute.route.uses_lift, true);
    for (const step of serverRoute.route.steps) {
      assert.match(step.instruction_hi, /[\u0900-\u097F]/);
    }
  }
  const mapSource = fs.readFileSync('src/data/hospitalMapData.ts', 'utf8');
  const hiMatches = mapSource.match(/textHi:\s*`[^`]*[\u0900-\u097F][^`]*`/g) ?? [];
  assert.ok(hiMatches.length >= 8, `Expected at least 8 Devanagari textHi templates, found ${hiMatches.length}`);
});

