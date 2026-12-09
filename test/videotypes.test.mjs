import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { VIDEO_TYPES, SITE, STUDIO_URL } from '../src/videotypes.js';

const sitemap = fs.readFileSync(new URL('./fixtures/sitemap.xml', import.meta.url), 'utf8');
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

test('constants', () => {
  assert.equal(SITE, 'https://travelmapanimation.com');
  assert.equal(STUDIO_URL, 'https://travelmapanimation.com/studio');
});

test('8 video types, ids as planned', () => {
  assert.deepEqual(
    VIDEO_TYPES.map((v) => v.id),
    ['flight-path', 'road-trip', 'gpx-to-video', 'google-timeline', 'visited-countries', 'visited-states', 'travel-wrapped', 'green-screen-overlay'],
  );
});

test('every url is in the sitemap snapshot', () => {
  for (const v of VIDEO_TYPES) assert.ok(locs.includes(v.url), v.url);
});

test('every content page in the sitemap is listed (except home, studio, compare)', () => {
  const skip = (u) => u === SITE + '/' || u === STUDIO_URL || u === SITE + '/compare' || u.startsWith(SITE + '/compare/');
  const expected = locs.filter((u) => !skip(u)).sort();
  assert.deepEqual(VIDEO_TYPES.map((v) => v.url).sort(), expected);
});

test('texts exist in both languages and the compare page is not listed', () => {
  for (const v of VIDEO_TYPES) {
    for (const lang of ['en', 'zh']) {
      assert.ok(v[lang].title.trim().length > 0, `${v.id} ${lang} title`);
      assert.ok(v[lang].desc.trim().length > 0, `${v.id} ${lang} desc`);
    }
    assert.ok(!v.url.includes('/compare'));
  }
});
