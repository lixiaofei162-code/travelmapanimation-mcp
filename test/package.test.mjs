import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const pkg = JSON.parse(read('package.json'));
const manifest = fs.existsSync(path.join(ROOT, 'manifest.json')) ? JSON.parse(read('manifest.json')) : null;

const SKIP_DIRS = new Set(['node_modules', '.git', 'docs']);
const SKIP_FILES = new Set(['package-lock.json', 'test/package.test.mjs']);
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    const rel = path.relative(ROOT, full);
    // Skip by name whatever the entry is: a worktree's .git is a file, node_modules may be a link.
    if (SKIP_DIRS.has(e.name) || e.isSymbolicLink()) continue;
    if (e.isDirectory()) {
      walk(full, out);
    } else if (!SKIP_FILES.has(rel) && !/\.(png|mcpb)$/.test(e.name)) out.push(rel);
  }
  return out;
}

test('no generic personal-info patterns in any shipped or test file', () => {
  const patterns = [/\/Users\//, /[A-Z]:\\Users\\/i, /@gmail\.com/i];
  for (const f of walk(ROOT)) {
    const body = read(f);
    for (const p of patterns) assert.doesNotMatch(body, p, `${f} matches ${p}`);
  }
});

test('versions agree and are 0.1.0', () => {
  assert.ok(manifest, 'manifest.json exists');
  assert.equal(pkg.version, '0.1.0');
  assert.equal(manifest.version, '0.1.0');
});

test('manifest has the required fields', () => {
  assert.ok(manifest, 'manifest.json exists');
  assert.equal(manifest.manifest_version, '0.3');
  assert.equal(manifest.server.type, 'node');
  assert.equal(manifest.server.mcp_config.command, 'node');
  assert.equal(manifest.server.mcp_config.args[0], '${__dirname}/src/server.js');
  assert.equal(manifest.server.entry_point, 'src/server.js');
  assert.ok(manifest.author.name);
  assert.ok(!('email' in manifest.author));
  assert.ok(manifest.description);
  assert.deepEqual(manifest.tools.map((t) => t.name).sort(), ['create_route_file', 'list_video_types', 'preview_route']);
  assert.ok(fs.existsSync(path.join(ROOT, manifest.icon)));
  assert.equal(manifest.license, 'MIT');
});

test('engines and bin and files', () => {
  assert.equal(pkg.engines.node, '>=20');
  assert.equal(pkg.bin['travelmapanimation-mcp'], 'src/server.js');
  assert.deepEqual(pkg.files, ['src', 'assets', 'README.md', 'llms-install.md', 'manifest.json', 'LICENSE']);
  assert.equal(pkg.homepage, 'https://travelmapanimation.com/');
  assert.equal(pkg.scripts['verify:pack'], 'node scripts/verify-pack.mjs');
});

test('every *.test.mjs is in npm test, and the studio suite is not', () => {
  const inTest = pkg.scripts.test;
  for (const f of fs.readdirSync(path.join(ROOT, 'test')).filter((n) => n.endsWith('.test.mjs'))) {
    assert.ok(inTest.includes(`test/${f}`), f);
  }
  assert.ok(!inTest.includes('compat.studio'));
  assert.ok(pkg.scripts['test:studio'].includes('test/studio/compat.studio.mjs'));
});

test('no server.json yet (created at publish time)', () => {
  assert.ok(!fs.existsSync(path.join(ROOT, 'server.json')));
});

test('docs/ is git-ignored', () => {
  assert.match(read('.gitignore'), /^docs\/$/m);
});

test('README names the tools, the menu entry and the studio url', () => {
  const readme = read('README.md');
  for (const t of ['create_route_file', 'preview_route', 'list_video_types']) assert.ok(readme.includes(t), t);
  assert.ok(readme.includes('Open route file'));
  assert.ok(readme.includes('https://travelmapanimation.com/studio'));
  assert.ok(fs.existsSync(path.join(ROOT, 'llms-install.md')));
  assert.match(read('LICENSE'), /MIT License/);
});

test('.mcpbignore keeps tests, scripts and docs out of the bundle', () => {
  const ign = read('.mcpbignore');
  for (const d of ['test/', 'scripts/', 'docs/']) assert.ok(ign.includes(d), d);
});
