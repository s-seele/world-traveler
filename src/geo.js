import { Vector3 } from 'three';

const DEG = Math.PI / 180;

// Maps latitude/longitude (degrees) to a point on a sphere. This matches the
// UV layout of THREE.SphereGeometry with an equirectangular texture:
// lon 0 → +X, lon -90 → +Z, lon +90 → -Z, north pole → +Y.
export function latLonToVector3(lat, lon, radius = 1, target = new Vector3()) {
  const phi = lat * DEG;
  const lambda = lon * DEG;
  return target.set(
    radius * Math.cos(phi) * Math.cos(lambda),
    radius * Math.sin(phi),
    -radius * Math.cos(phi) * Math.sin(lambda),
  );
}

export function vector3ToLatLon(v) {
  const n = v.clone().normalize();
  return {
    lat: Math.asin(n.y) / DEG,
    lon: Math.atan2(-n.z, n.x) / DEG,
  };
}

// Returns the point on Earth where the sun is directly overhead at `date`.
// Low-precision solar ephemeris (about 0.01° accurate), more than enough for
// drawing the day/night line.
export function subsolarPoint(date = new Date()) {
  const n = date.getTime() / 86400000 + 2440587.5 - 2451545.0; // days since J2000

  const L = (280.46 + 0.9856474 * n) % 360; // mean longitude
  const g = ((357.528 + 0.9856003 * n) % 360) * DEG; // mean anomaly
  const eclipticLon = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG;
  const obliquity = (23.439 - 0.0000004 * n) * DEG;

  const rightAscension = Math.atan2(
    Math.cos(obliquity) * Math.sin(eclipticLon),
    Math.cos(eclipticLon),
  );
  const declination = Math.asin(Math.sin(obliquity) * Math.sin(eclipticLon));

  const gmst = (280.46061837 + 360.98564736629 * n) % 360; // Greenwich sidereal time
  let lon = rightAscension / DEG - gmst;
  lon = ((((lon + 180) % 360) + 360) % 360) - 180;

  return { lat: declination / DEG, lon };
}
