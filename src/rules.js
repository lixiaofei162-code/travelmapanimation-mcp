// Rules follow the RouteReel studio (inferMode / computeLegDuration, vehicle
// variant ids, great-circle distance) as of 2026-12-09. Keep in sync if the
// studio changes; `npm run test:studio` checks the produced files against it.

export const MODES = ['flight', 'train', 'car', 'moto', 'walk', 'boat'];

export const VARIANTS = {
  flight: ['airliner', 'jet', 'helicopter', 'balloon', 'sleigh', 'none'],
  train: ['steam', 'highspeed', 'bullet', 'tram', 'none'],
  car: ['sedan', 'van', 'suv', 'taxi', 'hatchback', 'eurotruck', 'ustruck', 'bus', 'none'],
  moto: ['moto', 'bike', 'scooter', 'rickshaw', 'none'],
  walk: ['man_blocky_light', 'man_blocky_dark', 'woman_blocky', 'man', 'woman', 'horseback', 'none'],
  boat: ['liner', 'galleon', 'sailboat', 'none'],
};

const R = 6371.0088;
const rad = (d) => (d * Math.PI) / 180;

/** Great-circle (haversine) distance in km. Inputs are [lng, lat]. */
export function distanceKm([lng1, lat1], [lng2, lat2]) {
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function inferMode(km, lastMode = null) {
  if (km > 850) return 'flight';
  if (km >= 180) return lastMode === 'car' || lastMode === 'boat' ? lastMode : 'train';
  if (km >= 12) return 'car';
  return 'walk';
}

export function legDuration(mode, km) {
  switch (mode) {
    case 'flight': return km > 5000 ? 8 : km > 1500 ? 6.5 : 5.5;
    case 'train': return km > 1200 ? 9 : km > 400 ? 7 : 5.5;
    case 'car': return km > 1500 ? 11 : km > 500 ? 8.5 : km > 120 ? 6.5 : 5;
    case 'moto': return km > 500 ? 8.5 : 6;
    case 'walk': return km > 30 ? 7 : 5.5;
    case 'boat': return km > 1000 ? 9 : 7;
    default: return 5.5;
  }
}
