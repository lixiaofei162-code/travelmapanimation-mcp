import { randomUUID } from 'node:crypto';
import { MODES, VARIANTS, distanceKm, inferMode, legDuration } from './rules.js';

export const LIMITS = { minStops: 2, maxStops: 30, maxNameChars: 80, maxDay: 999 };
export const ASPECTS = ['16:9', '9:16', '1:1', '4:5'];

const unset = (v) => v === undefined || v === null || v === '';
const validCoord = (v, max) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= max;
const r1 = (n) => Math.round(n * 10) / 10;

/** Check stops (and optionally aspect). Reports every problem, not just the first. */
export function validateStops(stops, { aspect } = {}) {
  const problems = [];
  const add = (index, field, message) => problems.push({ index, field, message });

  if (aspect !== undefined && !ASPECTS.includes(aspect)) {
    add(null, 'aspect', `aspect must be one of ${ASPECTS.join(', ')}`);
  }
  if (!Array.isArray(stops)) {
    add(null, 'stops', 'stops must be an array');
    return { ok: false, problems };
  }
  if (stops.length < LIMITS.minStops || stops.length > LIMITS.maxStops) {
    add(null, 'stops', `need ${LIMITS.minStops} to ${LIMITS.maxStops} stops, got ${stops.length}`);
  }

  let lastMode = null;
  stops.forEach((s, i) => {
    if (!s || typeof s !== 'object') return add(i, 'stop', 'stop must be an object');
    const name = typeof s.name === 'string' ? s.name.trim() : '';
    if (!name || name.length > LIMITS.maxNameChars) {
      add(i, 'name', `name must be 1 to ${LIMITS.maxNameChars} characters`);
    }
    const latOk = validCoord(s.lat, 90);
    const lngOk = validCoord(s.lng, 180);
    if (!latOk) add(i, 'lat', 'lat must be a number between -90 and 90 (decimal degrees)');
    if (!lngOk) add(i, 'lng', 'lng must be a number between -180 and 180 (decimal degrees)');
    if (!unset(s.cc) && !(typeof s.cc === 'string' && /^[A-Za-z]{2}$/.test(s.cc))) {
      add(i, 'cc', 'cc must be a two-letter country code');
    }
    if (i === 0) return; // mode, variant, day on the first stop are ignored

    let mode = null;
    if (!unset(s.mode)) {
      if (MODES.includes(s.mode)) mode = s.mode;
      else add(i, 'mode', `mode must be one of ${MODES.join(', ')}`);
    }
    const prev = stops[i - 1];
    const prevOk = prev && validCoord(prev.lat, 90) && validCoord(prev.lng, 180);
    if (!mode && latOk && lngOk && prevOk) {
      mode = inferMode(distanceKm([prev.lng, prev.lat], [s.lng, s.lat]), lastMode);
    }
    if (!unset(s.variant) && mode && !VARIANTS[mode].includes(s.variant)) {
      add(i, 'variant', `variant "${s.variant}" is not valid for ${mode}; use one of ${VARIANTS[mode].join(', ')}`);
    }
    if (!unset(s.day) && !(Number.isInteger(s.day) && s.day >= 1 && s.day <= LIMITS.maxDay)) {
      add(i, 'day', `day must be a whole number from 1 to ${LIMITS.maxDay}`);
    }
    lastMode = mode ?? lastMode;
  });

  return problems.length ? { ok: false, problems } : { ok: true };
}

function place(s) {
  return {
    name: s.name.trim(),
    lng: s.lng,
    lat: s.lat,
    cc: unset(s.cc) ? '' : s.cc.toUpperCase(),
  };
}

function newId(used) {
  for (;;) {
    const id = randomUUID().replace(/[^a-z0-9]/gi, '').slice(0, 7);
    if (!used.has(id)) {
      used.add(id);
      return id;
    }
  }
}

/** Stops must already pass validateStops. */
export function buildRoute(stops) {
  const legs = [];
  const scenes = [];
  const warnings = [];
  const used = new Set();
  const first = stops[0];
  if (!unset(first.mode) || !unset(first.variant) || !unset(first.day)) {
    warnings.push('The first stop has no previous leg, so its mode, variant and day were ignored.');
  }

  let lastMode = null;
  for (let i = 1; i < stops.length; i++) {
    const a = place(stops[i - 1]);
    const b = place(stops[i]);
    const s = stops[i];
    const rawKm = distanceKm([a.lng, a.lat], [b.lng, b.lat]);
    const modeInferred = unset(s.mode);
    const mode = modeInferred ? inferMode(rawKm, lastMode) : s.mode;
    const variant = unset(s.variant) ? '' : s.variant;
    const day = unset(s.day) ? null : s.day;
    const km = r1(rawKm);
    legs.push({ from: a, to: b, mode, modeInferred, variant, km, mi: r1(rawKm * 0.621371), day });

    const scene = {
      id: newId(used),
      type: 'travel',
      origin: 'user',
      enabled: true,
      mode,
      from: a,
      to: b,
      duration: legDuration(mode, rawKm),
      color: '#d8512d',
      lineStyle: 'solid',
      legSpeed: 1,
      waypoints: [],
      photos: [],
      vehicleVariant: variant,
      vehicleColor: '',
      clothesColor: '',
      path: 'auto',
      camera: 'cinematic',
      caption: `${a.name} → ${b.name}`,
      rotate: false,
    };
    if (day !== null) scene.day = day;
    scenes.push(scene);
    lastMode = mode;
  }
  return { legs, scenes, warnings };
}

export function buildProject(scenes, { title, aspect = '16:9' } = {}) {
  return {
    version: 2,
    name: unset(title) ? '' : String(title).slice(0, LIMITS.maxNameChars),
    settings: { aspect },
    scenes,
    mediaFiles: {},
  };
}
