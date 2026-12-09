import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { routeSlug, resolveOutDir, writeRouteFile } from '../src/routefile.js';

const tmp = () => fs.mkdtemp(path.join(os.tmpdir(), 'rr-'));

test('slug rules', () => {
  assert.equal(routeSlug('Reykjavik to Sydney'), 'Reykjavik-to-Sydney');
  assert.equal(routeSlug('北京到上海'), 'routereel');
  assert.equal(routeSlug('北京-上海'), 'routereel');
  assert.equal(routeSlug('--a b--'), 'a-b');
  assert.equal(routeSlug(''), 'routereel');
});

test('resolveOutDir expands ~ and rejects relative paths', () => {
  assert.equal(resolveOutDir('~/x', { home: '/h' }), '/h/x');
  assert.equal(resolveOutDir('~', { home: '/h' }), '/h');
  assert.equal(resolveOutDir('/abs/dir', { home: '/h' }), '/abs/dir');
  assert.throws(() => resolveOutDir('rel/dir'), /^Error: INPUT:/);
});

test('resolveOutDir default is Downloads when it exists, else home', async () => {
  const withDl = await tmp();
  await fs.mkdir(path.join(withDl, 'Downloads'));
  assert.equal(resolveOutDir(undefined, { home: withDl }), path.join(withDl, 'Downloads'));
  const without = await tmp();
  assert.equal(resolveOutDir(undefined, { home: without }), without);
});

test('never overwrites: second file gets -2', async () => {
  const dir = await tmp();
  const p1 = await writeRouteFile({ a: 1 }, { outDir: dir, fileBase: 'a' });
  const p2 = await writeRouteFile({ a: 2 }, { outDir: dir, fileBase: 'a' });
  assert.ok(p1.endsWith('a.routereel.json'));
  assert.ok(p2.endsWith('a-2.routereel.json'));
  assert.deepEqual(JSON.parse(await fs.readFile(p1, 'utf8')), { a: 1 });
});

test('gives up after 999 files', async () => {
  const dir = await tmp();
  await fs.writeFile(path.join(dir, 'a.routereel.json'), '{}');
  for (let i = 2; i <= 999; i++) await fs.writeFile(path.join(dir, `a-${i}.routereel.json`), '{}');
  await assert.rejects(writeRouteFile({}, { outDir: dir, fileBase: 'a' }), /^Error: IO:/);
});

test('creates a missing directory and writes parseable JSON', async () => {
  const dir = path.join(await tmp(), 'a', 'b');
  const project = { version: 2, name: 'x', scenes: [] };
  const p = await writeRouteFile(project, { outDir: dir, fileBase: 'r' });
  assert.deepEqual(JSON.parse(await fs.readFile(p, 'utf8')), project);
  assert.ok(path.isAbsolute(p));
});

test('unwritable directory gives an IO error with the code', async () => {
  const dir = await tmp();
  await fs.chmod(dir, 0o500);
  try {
    if (process.getuid?.() === 0) {
      const p = await writeRouteFile({}, { outDir: dir, fileBase: 'r' });
      assert.ok(p.endsWith('r.routereel.json'));
    } else {
      await assert.rejects(writeRouteFile({}, { outDir: dir, fileBase: 'r' }), /IO: cannot write to .*EACCES/);
    }
  } finally {
    await fs.chmod(dir, 0o700);
  }
});

test('a directory path that is really a file gives an IO error', async () => {
  const dir = await tmp();
  const f = path.join(dir, 'file');
  await fs.writeFile(f, 'x');
  await assert.rejects(writeRouteFile({}, { outDir: path.join(f, 'sub'), fileBase: 'r' }), /^Error: IO:/);
});

test('Chinese-only titles end up as routereel.routereel.json', async () => {
  const dir = await tmp();
  const p = await writeRouteFile({}, { outDir: dir, fileBase: routeSlug('北京到上海') });
  assert.equal(path.basename(p), 'routereel.routereel.json');
});

test('routeSlug caps length and avoids Windows device names', () => {
  assert.ok(routeSlug('a'.repeat(300)).length <= 60);
  assert.equal(routeSlug('con'), 'route-con');
  assert.equal(routeSlug('NUL'), 'route-NUL');
  assert.equal(routeSlug('com1'), 'route-com1');
  assert.equal(routeSlug('console'), 'console');
});
