// Local-only suite: opens our files with the studio's own code.
// Run with: STUDIO_DIR=<repo>/public/studio npm run test:studio
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildRoute, buildProject } from '../../src/route.js';
import { loadStudio, openLikeStudio, assertSameStops } from './studio-loader.mjs';
import { buildStudioSample, FIXTURE } from '../../scripts/make-studio-sample.mjs';

const make = (stops, opts = {}) => {
  const { scenes } = buildRoute(stops);
  return { scenes, text: JSON.stringify(buildProject(scenes, opts)) };
};

test('studio accepts our file as-is', async () => {
  const { scenes, text } = make(
    [
      { name: 'Reykjavik', lat: 64.1466, lng: -21.9426, cc: 'is' },
      { name: 'Tokyo', lat: 35.6895, lng: 139.6917, cc: 'JP', mode: 'flight', variant: 'jet', day: 1 },
      { name: 'Sydney', lat: -33.8688, lng: 151.2093, cc: 'AU' },
      { name: 'Auckland', lat: -36.8485, lng: 174.7633, cc: 'NZ', mode: 'boat', variant: 'sailboat', day: 3 },
    ],
    { aspect: '9:16' },
  );
  const { migrated, timeline } = await openLikeStudio(text);
  assertSameStops(scenes, migrated);
  assert.equal(timeline.scenes.length, 3);
  assert.ok(timeline.total > 0);
  assert.equal(timeline.W, 540);
  const s = await loadStudio();
  assert.equal(migrated.name, s.deriveProjectTitle(migrated));
  assert.equal(migrated.name, 'Reykjavik → Auckland');
});

test('Chinese route survives', async () => {
  const { scenes, text } = make([
    { name: '北京', lat: 39.9042, lng: 116.4074, cc: 'CN' },
    { name: '上海', lat: 31.2304, lng: 121.4737, cc: 'CN', mode: 'train', variant: 'bullet' },
    { name: '东京', lat: 35.6762, lng: 139.6503, cc: 'JP' },
  ]);
  const { migrated } = await openLikeStudio(text);
  assertSameStops(scenes, migrated);
  assert.equal(migrated.scenes.length, 2);
  assert.equal(migrated.scenes[1].mode, 'flight');
});

test('reverse: a broken file is silently replaced by the example, and our check catches it', async () => {
  await assert.rejects(openLikeStudio('{"scenes":"x"}'), /Not a RouteReel project file/);
  const s = await loadStudio();
  const fallback = s.migrateProject({ scenes: 'x' });
  assert.ok(JSON.stringify(fallback).includes('London'));
  const { scenes } = buildRoute([
    { name: 'Reykjavik', lat: 64.1466, lng: -21.9426 },
    { name: 'Tokyo', lat: 35.6895, lng: 139.6917 },
  ]);
  assert.throws(() => assertSameStops(scenes, fallback));
});

test('the fixture is what the studio produces today', async () => {
  const strip = (t) => {
    const p = JSON.parse(t);
    for (const sc of p.scenes) delete sc.id;
    return p;
  };
  assert.deepEqual(strip(await buildStudioSample()), strip(fs.readFileSync(FIXTURE, 'utf8')));
});
