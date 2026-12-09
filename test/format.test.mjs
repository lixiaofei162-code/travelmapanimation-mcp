import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRoute } from '../src/route.js';
import { formatLegs, formatCreated, formatProblems, formatIoError, formatVideoTypes } from '../src/format.js';

const REYK = { name: 'Reykjavik', lat: 64.1466, lng: -21.9426 };
const TOKYO = { name: 'Tokyo', lat: 35.6895, lng: 139.6917, day: 1 };
const SYDNEY = { name: 'Sydney', lat: -33.8688, lng: 151.2093, mode: 'flight' };
const route = buildRoute([REYK, TOKYO, SYDNEY]);
const FOOTER = 'RouteReel — https://travelmapanimation.com/studio';

const everyOutput = (lang) => [
  formatLegs(route.legs, route.warnings, lang),
  formatCreated({ path: '/tmp/x.routereel.json', legs: route.legs, warnings: route.warnings }, lang),
  formatProblems([{ index: 1, field: 'lat', message: 'lat must be between -90 and 90' }, { index: null, field: 'stops', message: 'need 2 to 30 stops' }], lang),
  formatIoError(new Error('IO: cannot write to /x: EACCES'), lang),
  formatVideoTypes(lang),
];

test('formatLegs (zh) shows route, inferred note, distance and day', () => {
  const t = formatLegs(route.legs, route.warnings, 'zh');
  assert.match(t, /Reykjavik → Tokyo/);
  assert.match(t, /按距离推断/);
  assert.match(t, /直线/);
  assert.match(t, /第 ?1 ?天|Day 1/);
  assert.match(t, / km/);
  assert.match(t, / mi/);
});

test('formatLegs (en) marks inferred modes and the straight-line note', () => {
  const t = formatLegs(route.legs, route.warnings, 'en');
  assert.match(t, /inferred from distance/);
  assert.match(t, /straight-line/);
  assert.doesNotMatch(t, /按距离推断/);
});

test('formatLegs includes warnings', () => {
  const r = buildRoute([{ ...REYK, mode: 'car' }, TOKYO]);
  assert.match(formatLegs(r.legs, r.warnings, 'en'), /first stop/i);
});

test('formatProblems names the stop and field, and says nothing was created', () => {
  const zh = formatProblems([{ index: 1, field: 'lat', message: 'bad' }], 'zh');
  assert.match(zh, /第 2 站/);
  assert.match(zh, /lat/);
  assert.match(zh, /没有生成/);
  const en = formatProblems([{ index: 1, field: 'lat', message: 'bad' }], 'en');
  assert.match(en, /stop 2/i);
  assert.match(en, /not created/i);
});

test('formatProblems never prints "null" for non-stop problems', () => {
  for (const lang of ['en', 'zh']) {
    const t = formatProblems([{ index: null, field: 'stops', message: 'need 2 to 30 stops' }], lang);
    assert.doesNotMatch(t, /null/);
    assert.match(t, /need 2 to 30 stops/);
  }
});

test('formatCreated has the path and the import steps', () => {
  const en = formatCreated({ path: '/tmp/x.routereel.json', legs: route.legs, warnings: [] }, 'en');
  assert.match(en, /\/tmp\/x\.routereel\.json/);
  assert.match(en, /Open route file/);
  const zh = formatCreated({ path: '/tmp/x.routereel.json', legs: route.legs, warnings: [] }, 'zh');
  assert.match(zh, /打开路线文件/);
});

test('formatVideoTypes lists all eight urls', () => {
  const t = formatVideoTypes('en');
  assert.equal((t.match(/https:\/\/travelmapanimation\.com\/[a-z-]+/g) || []).filter((u) => !u.endsWith('/studio')).length, 8);
});

test('zh output never puts Chinese punctuation right after a url', () => {
  for (const t of everyOutput('zh')) assert.doesNotMatch(t, /https?:\/\/[^\s]*[，。；）、]/);
});

test('every reply ends with the RouteReel line', () => {
  for (const lang of ['en', 'zh']) {
    for (const t of everyOutput(lang)) assert.equal(t.trimEnd().split('\n').at(-1), FOOTER);
  }
});
