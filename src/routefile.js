import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export function routeSlug(name) {
  const s = String(name ?? '')
    .replace(/[^a-z0-9_-]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
  if (!s) return 'routereel';
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s) ? `route-${s}` : s;
}

export function resolveOutDir(outDir, { home = os.homedir() } = {}) {
  if (outDir === undefined || outDir === null || outDir === '') {
    const dl = path.join(home, 'Downloads');
    return fs.existsSync(dl) ? dl : home;
  }
  let p = String(outDir);
  if (p === '~') p = home;
  else if (p.startsWith('~/')) p = path.join(home, p.slice(2));
  if (!path.isAbsolute(p)) {
    throw new Error('INPUT: out_dir must be an absolute path or start with ~/');
  }
  return p;
}

export async function writeRouteFile(project, { outDir, fileBase }) {
  try {
    await fsp.mkdir(outDir, { recursive: true });
  } catch (e) {
    throw new Error(`IO: cannot write to ${outDir}: ${e.code || e.message}`);
  }
  const body = JSON.stringify(project, null, 2);
  for (let n = 1; n <= 999; n++) {
    const file = path.join(outDir, `${fileBase}${n === 1 ? '' : `-${n}`}.routereel.json`);
    let fh;
    try {
      fh = await fsp.open(file, 'wx');
    } catch (e) {
      if (e.code === 'EEXIST') continue;
      throw new Error(`IO: cannot write to ${outDir}: ${e.code || e.message}`);
    }
    try {
      await fh.writeFile(body);
    } catch (e) {
      throw new Error(`IO: cannot write to ${outDir}: ${e.code || e.message}`);
    } finally {
      await fh.close();
    }
    return file;
  }
  throw new Error(`IO: too many files named ${fileBase} in ${outDir}`);
}
