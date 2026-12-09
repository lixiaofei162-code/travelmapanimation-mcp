import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MODES, VARIANTS, distanceKm, inferMode, legDuration } from '../src/rules.js';

test('distance: Reykjavik to Tokyo is about 8,797 km', () => {
  const km = distanceKm([-21.9426, 64.1466], [139.6917, 35.6895]);
  assert.ok(km > 8750 && km < 8850, String(km));
});

test('distance: same point is 0', () => {
  assert.equal(distanceKm([10, 20], [10, 20]), 0);
});

test('modes list', () => {
  assert.deepEqual(MODES, ['flight', 'train', 'car', 'moto', 'walk', 'boat']);
});

test('inferMode boundaries', () => {
  assert.equal(inferMode(851), 'flight');
  assert.equal(inferMode(850), 'train');
  assert.equal(inferMode(180), 'train');
  assert.equal(inferMode(179.9), 'car');
  assert.equal(inferMode(12), 'car');
  assert.equal(inferMode(11.9), 'walk');
  assert.equal(inferMode(0), 'walk');
});

test('inferMode mid-range follows previous car or boat', () => {
  assert.equal(inferMode(500, 'car'), 'car');
  assert.equal(inferMode(500, 'boat'), 'boat');
  assert.equal(inferMode(500, 'flight'), 'train');
  assert.equal(inferMode(900, 'car'), 'flight');
});

test('legDuration thresholds', () => {
  assert.equal(legDuration('flight', 5001), 8);
  assert.equal(legDuration('flight', 1501), 6.5);
  assert.equal(legDuration('flight', 100), 5.5);
  assert.equal(legDuration('car', 121), 6.5);
  assert.equal(legDuration('car', 120), 5);
  assert.equal(legDuration('walk', 31), 7);
  assert.equal(legDuration('boat', 1000), 7);
  assert.equal(legDuration('boat', 1001), 9);
});

test('variant ids are complete', () => {
  assert.deepEqual(VARIANTS.train, ['steam', 'highspeed', 'bullet', 'tram', 'none']);
  assert.equal(VARIANTS.car.length, 9);
  for (const m of MODES) assert.ok(VARIANTS[m].includes('none'), m);
});
