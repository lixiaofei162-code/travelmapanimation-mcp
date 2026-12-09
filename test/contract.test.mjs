// Offline shape contract: our output must have the same keys and value types
// as a file exported by the studio itself (test/fixtures, made by
// scripts/make-studio-sample.mjs from the studio's own code).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildRoute, buildProject } from '../src/route.js';

const fixture = JSON.parse(
  fs.readFileSync(new URL('./fixtures/studio-export.routereel.json', import.meta.url), 'utf8'),
);
const sorted = (o) => Object.keys(o).sort();
const ours = () => {
  const { scenes } = buildRoute([
    { name: 'Reykjavik', lat: 64.1466, lng: -21.9426, cc: 'IS' },
    { name: 'Tokyo', lat: 35.6895, lng: 139.6917, cc: 'JP' },
    { name: 'Sydney', lat: -33.8688, lng: 151.2093, cc: 'AU', day: 2, variant: 'jet' },
  ]);
  return { scenes, project: buildProject(scenes, { aspect: '9:16' }) };
};

test('top-level keys match the studio export', () => {
  assert.deepEqual(Object.keys(ours().project), Object.keys(fixture));
});

test('travel scene keys match the studio export (day is the only optional one)', () => {
  const { scenes } = ours();
  const firstFixture = fixture.scenes[0];
  assert.ok(!('day' in firstFixture));
  assert.deepEqual(sorted(scenes[0]), sorted(firstFixture));
  assert.deepEqual(Object.keys(scenes[0]), Object.keys(firstFixture));
  const extra = Object.keys(fixture.scenes[1]).filter((k) => !(k in firstFixture));
  assert.deepEqual(extra, ['day']);
  assert.deepEqual(sorted(scenes[1]), sorted(fixture.scenes[1]));
});

test('value types match', () => {
  const [mine] = ours().scenes;
  const theirs = fixture.scenes[0];
  for (const k of Object.keys(theirs)) {
    assert.equal(typeof mine[k], typeof theirs[k], k);
    assert.equal(Array.isArray(mine[k]), Array.isArray(theirs[k]), k);
  }
  for (const side of ['from', 'to']) {
    assert.deepEqual(Object.keys(mine[side]), ['name', 'lng', 'lat', 'cc']);
    for (const k of ['name', 'lng', 'lat', 'cc']) {
      assert.equal(typeof mine[side][k], typeof theirs[side][k], `${side}.${k}`);
    }
  }
});

test('settings only use keys the studio knows', () => {
  for (const k of Object.keys(ours().project.settings)) {
    assert.ok(k in fixture.settings, k);
  }
});

test('the sample is a real route, not the built-in example', () => {
  const text = JSON.stringify(fixture);
  for (const city of ['London', 'Paris', 'Rome', 'Cairo']) assert.ok(!text.includes(city), city);
});
