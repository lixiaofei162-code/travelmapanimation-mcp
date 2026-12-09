import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateStops, buildRoute, buildProject, LIMITS } from '../src/route.js';

const REYK = { name: 'Reykjavik', lat: 64.1466, lng: -21.9426 };
const TOKYO = { name: 'Tokyo', lat: 35.6895, lng: 139.6917 };
const SYDNEY = { name: 'Sydney', lat: -33.8688, lng: 151.2093 };
const AUCK = { name: 'Auckland', lat: -36.8485, lng: 174.7633 };
const LISBON = { name: 'Lisbon', lat: 38.7223, lng: -9.1393 };
const PORTO = { name: 'Porto', lat: 41.1579, lng: -8.6291 };
const MADRID = { name: 'Madrid', lat: 40.4168, lng: -3.7038 };

const summary = (l) => [l.from.name, l.to.name, l.mode, l.modeInferred, l.variant, l.day];

test('explicit modes are used as given', () => {
  const { legs } = buildRoute([
    REYK,
    { ...TOKYO, mode: 'flight', variant: 'jet', day: 1 },
    { ...SYDNEY, mode: 'flight', day: 2 },
    { ...AUCK, mode: 'boat' },
  ]);
  assert.deepEqual(legs.map(summary), [
    ['Reykjavik', 'Tokyo', 'flight', false, 'jet', 1],
    ['Tokyo', 'Sydney', 'flight', false, '', 2],
    ['Sydney', 'Auckland', 'boat', false, '', null],
  ]);
});

test('missing mode is inferred from distance', () => {
  const { legs } = buildRoute([LISBON, PORTO, MADRID]);
  assert.equal(legs[0].mode, 'train');
  assert.equal(legs[0].modeInferred, true);
});

test('inferred middle leg follows previous car', () => {
  const { legs } = buildRoute([LISBON, { ...PORTO, mode: 'car' }, MADRID]);
  assert.equal(legs[1].mode, 'car');
  assert.equal(legs[1].modeInferred, true);
  assert.equal(legs[1].variant, '');
});

test('variant is kept when mode is inferred and variant fits', () => {
  const { legs } = buildRoute([LISBON, { ...PORTO, variant: 'highspeed' }]);
  assert.equal(legs[0].mode, 'train');
  assert.equal(legs[0].modeInferred, true);
  assert.equal(legs[0].variant, 'highspeed');
});

test('scene fields match the studio layout', () => {
  const { scenes } = buildRoute([REYK, TOKYO, { ...SYDNEY, day: 3 }]);
  assert.deepEqual(Object.keys(scenes[0]), [
    'id', 'type', 'origin', 'enabled', 'mode', 'from', 'to', 'duration', 'color',
    'lineStyle', 'legSpeed', 'waypoints', 'photos', 'vehicleVariant', 'vehicleColor',
    'clothesColor', 'path', 'camera', 'caption', 'rotate',
  ]);
  assert.equal(scenes[0].color, '#d8512d');
  assert.equal(scenes[0].path, 'auto');
  assert.equal(scenes[0].camera, 'cinematic');
  assert.equal(scenes[0].caption, 'Reykjavik → Tokyo');
  assert.deepEqual(Object.keys(scenes[0].from), ['name', 'lng', 'lat', 'cc']);
  assert.equal(scenes[0].from.cc, '');
  assert.equal(scenes[1].day, 3);
  assert.equal(Object.keys(scenes[1]).at(-1), 'day');
  assert.equal(new Set(scenes.map((s) => s.id)).size, scenes.length);
  assert.equal(scenes[0].duration, 8);
});

test('Chinese names are kept and cc is upper-cased', () => {
  const { scenes } = buildRoute([
    { name: '北京', lat: 39.9042, lng: 116.4074, cc: 'cn' },
    { name: '上海', lat: 31.2304, lng: 121.4737, mode: 'train', variant: 'bullet' },
  ]);
  assert.equal(scenes[0].from.cc, 'CN');
  assert.equal(scenes[0].to.name, '上海');
  assert.equal(scenes[0].vehicleVariant, 'bullet');
});

test('bad coordinates are reported per stop and field', () => {
  const r = validateStops([REYK, { ...TOKYO, lat: 121 }, { ...SYDNEY, lng: 'abc' }]);
  assert.equal(r.ok, false);
  assert.ok(r.problems.some((p) => p.index === 1 && p.field === 'lat'));
  assert.ok(r.problems.some((p) => p.index === 2 && p.field === 'lng'));
});

test('NaN and Infinity are rejected', () => {
  const r = validateStops([REYK, { ...TOKYO, lat: NaN }, { ...SYDNEY, lng: Infinity }]);
  assert.equal(r.ok, false);
  assert.equal(r.problems.length, 2);
});

const field = (stops, opts) => {
  const r = validateStops(stops, opts);
  assert.equal(r.ok, false);
  return r.problems;
};

test('other validation rules', () => {
  assert.equal(field([REYK])[0].field, 'stops');
  assert.equal(field(Array.from({ length: 31 }, (_, i) => ({ ...REYK, name: 'S' + i })))[0].field, 'stops');
  assert.ok(field([REYK, { ...TOKYO, name: '  ' }]).some((p) => p.index === 1 && p.field === 'name'));
  assert.ok(field([REYK, { ...TOKYO, name: 'x'.repeat(81) }]).some((p) => p.field === 'name'));
  assert.ok(field([REYK, { ...TOKYO, mode: 'rocket' }]).some((p) => p.index === 1 && p.field === 'mode'));
  assert.ok(field([REYK, { ...TOKYO, mode: 'train', variant: 'jet' }]).some((p) => p.index === 1 && p.field === 'variant'));
  assert.ok(field([REYK, { ...TOKYO, day: 0 }]).some((p) => p.index === 1 && p.field === 'day'));
  assert.ok(field([REYK, { ...TOKYO, day: 1000 }]).some((p) => p.field === 'day'));
  assert.ok(field([REYK, { ...TOKYO, day: 1.5 }]).some((p) => p.field === 'day'));
  assert.ok(field([REYK, { ...TOKYO, cc: 'CHN' }]).some((p) => p.index === 1 && p.field === 'cc'));
  assert.ok(field(null).some((p) => p.field === 'stops'));
});

test('non-stop-level problems have no stop index', () => {
  const p = field([REYK], { aspect: '3:2' });
  assert.ok(p.some((x) => x.field === 'aspect' && x.index == null));
  assert.ok(p.some((x) => x.field === 'stops' && x.index == null));
});

test('valid aspects are accepted', () => {
  for (const aspect of ['16:9', '9:16', '1:1', '4:5']) {
    assert.deepEqual(validateStops([REYK, TOKYO], { aspect }), { ok: true });
  }
});

test('first stop: mode, variant and day are ignored with a warning, not an error', () => {
  const stops = [{ ...REYK, mode: 'car', variant: 'bogus', day: 0 }, TOKYO];
  assert.deepEqual(validateStops(stops), { ok: true });
  const { legs, warnings } = buildRoute(stops);
  assert.equal(warnings.length, 1);
  assert.equal(legs[0].mode, 'flight');
  assert.equal(legs[0].day, null);
});

test('empty-string cc and variant count as not given', () => {
  const stops = [{ ...REYK, cc: '' }, { ...TOKYO, cc: '', variant: '' }];
  assert.deepEqual(validateStops(stops), { ok: true });
  const { scenes } = buildRoute(stops);
  assert.equal(scenes[0].to.cc, '');
  assert.equal(scenes[0].vehicleVariant, '');
});

test('two stops at the same point give 0 km and walk', () => {
  const { legs } = buildRoute([REYK, { ...REYK, name: 'Reykjavik Harbour' }]);
  assert.equal(legs[0].km, 0);
  assert.equal(legs[0].mode, 'walk');
  assert.equal(legs[0].mi, 0);
});

test('km and mi are rounded to one decimal', () => {
  const { legs } = buildRoute([REYK, TOKYO]);
  assert.equal(legs[0].km, Math.round(legs[0].km * 10) / 10);
  assert.equal(legs[0].mi, Math.round(legs[0].km * 0.621371 * 10) / 10);
});

test('limits are exported', () => {
  assert.deepEqual(LIMITS, { minStops: 2, maxStops: 30, maxNameChars: 80, maxDay: 999 });
});

test('buildProject shape', () => {
  const { scenes } = buildRoute([REYK, TOKYO]);
  const p = buildProject(scenes, { aspect: '9:16' });
  assert.equal(p.name, '');
  assert.deepEqual(p.settings, { aspect: '9:16' });
  assert.deepEqual(Object.keys(p), ['version', 'name', 'settings', 'scenes', 'mediaFiles']);
  assert.equal(buildProject(scenes, {}).settings.aspect, '16:9');
  assert.equal(buildProject(scenes, { title: 'x'.repeat(100) }).name.length, 80);
});
