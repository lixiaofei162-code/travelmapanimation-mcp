// Loads the RouteReel studio modules from a local checkout (STUDIO_DIR) for
// the local-only compatibility suite. Read-only: nothing is written there.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

let cached;

export async function loadStudio() {
  const dir = process.env.STUDIO_DIR;
  if (!dir || !existsSync(join(dir, 'js', 'project.js'))) {
    throw new Error('STUDIO_DIR must point to <repo>/public/studio');
  }
  if (!cached) {
    const load = (f) => import(pathToFileURL(join(dir, 'js', f)).href);
    const [project, media, engine] = await Promise.all([load('project.js'), load('media.js'), load('engine.js')]);
    cached = {
      newScene: project.newScene,
      migrateProject: project.migrateProject,
      sampleProject: project.sampleProject,
      defaultSettings: project.defaultSettings,
      deriveProjectTitle: project.deriveProjectTitle,
      unpackMedia: media.unpackMedia,
      compile: engine.compile,
    };
  }
  return cached;
}

/** Same steps as the studio's "Open route file" handler. */
export async function openLikeStudio(jsonText) {
  const s = await loadStudio();
  const raw = JSON.parse(jsonText);
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.scenes)) {
    throw new Error('Not a RouteReel project file');
  }
  await s.unpackMedia(raw);
  const migrated = s.migrateProject(raw);
  const timeline = s.compile(migrated, (x) => x);
  return { migrated, timeline };
}

/** Throws unless every input scene came through the studio unchanged. */
export function assertSameStops(inputScenes, migrated) {
  const got = migrated.scenes;
  if (got.length !== inputScenes.length) {
    throw new Error(`scene count: expected ${inputScenes.length}, got ${got.length}`);
  }
  inputScenes.forEach((want, i) => {
    const have = got[i];
    for (const side of ['from', 'to']) {
      for (const k of ['name', 'lng', 'lat', 'cc']) {
        if (have[side]?.[k] !== want[side][k]) {
          throw new Error(`scene ${i} ${side}.${k}: expected ${want[side][k]}, got ${have[side]?.[k]}`);
        }
      }
    }
    for (const k of ['mode', 'vehicleVariant', 'day']) {
      if (have[k] !== want[k]) throw new Error(`scene ${i} ${k}: expected ${want[k]}, got ${have[k]}`);
    }
  });
}
