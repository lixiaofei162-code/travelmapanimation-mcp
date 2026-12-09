// Builds a sample route with the studio's own code and writes it to
// test/fixtures/studio-export.routereel.json. Needs STUDIO_DIR (local only).
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadStudio } from '../test/studio/studio-loader.mjs';

export const FIXTURE = fileURLToPath(new URL('../test/fixtures/studio-export.routereel.json', import.meta.url));

export async function buildStudioSample() {
  const s = await loadStudio();
  const place = (name, lng, lat, cc) => ({ name, lng, lat, cc });
  const a = s.newScene('travel');
  a.from = place('Reykjavik', -21.9426, 64.1466, 'IS');
  a.to = place('Tokyo', 139.6917, 35.6895, 'JP');
  const b = s.newScene('travel', a);
  b.to = place('Sydney', 151.2093, -33.8688, 'AU');
  b.day = 2;
  b.vehicleVariant = 'jet';
  const project = s.migrateProject({
    version: 2,
    name: 'Reykjavik → Sydney',
    settings: s.defaultSettings(),
    scenes: [a, b],
  });
  return JSON.stringify({ ...project, mediaFiles: {} }, null, 2);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(FIXTURE, await buildStudioSample());
  console.error('wrote ' + FIXTURE);
}
