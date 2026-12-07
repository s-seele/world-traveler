import * as THREE from 'three';
import { latLonToVector3 } from './geo.js';

const DURATION = 1600; // ms

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

// Smooth camera flights to a place. The camera moves along a great circle and
// rises in between when the way is long, like a plane.
export function createFlight(camera, controls) {
  let flight = null;
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const q0 = new THREE.Quaternion();

  function flyTo(lat, lon, distance) {
    distance = THREE.MathUtils.clamp(distance, controls.minDistance, controls.maxDistance);
    from.copy(camera.position).normalize();
    latLonToVector3(lat, lon, 1, to);
    const angle = from.angleTo(to);
    flight = {
      start: performance.now(),
      startDistance: camera.position.length(),
      distance,
      rotation: new THREE.Quaternion().setFromUnitVectors(from, to),
      lift: Math.min(angle * 0.8, controls.maxDistance - Math.max(distance, camera.position.length())),
    };
  }

  // Call once per frame, before controls.update(). Returns true while flying.
  function update(now) {
    if (!flight) return false;
    const t = Math.min((now - flight.start) / DURATION, 1);
    const k = ease(t);
    q.slerpQuaternions(q0, flight.rotation, k);
    const distance =
      THREE.MathUtils.lerp(flight.startDistance, flight.distance, k) +
      Math.max(flight.lift, 0) * Math.sin(Math.PI * t);
    camera.position.copy(from).applyQuaternion(q).multiplyScalar(distance);
    if (t === 1) flight = null;
    return true;
  }

  // Dragging or zooming takes over from a flight.
  controls.addEventListener('start', () => (flight = null));

  return { flyTo, update };
}

// A camera distance that shows all `places` ({ lat, lon }), and their center.
export function viewOf(places) {
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (const { lat, lon } of places) center.add(latLonToVector3(lat, lon, 1, v));
  if (center.lengthSq() < 1e-9) center.set(1, 0, 0);
  center.normalize();
  let spread = 0;
  for (const { lat, lon } of places) spread = Math.max(spread, center.angleTo(latLonToVector3(lat, lon, 1, v)));
  const lat = THREE.MathUtils.radToDeg(Math.asin(center.y));
  const lon = THREE.MathUtils.radToDeg(Math.atan2(-center.z, center.x));
  return { lat, lon, distance: 1.6 + spread * 3.2 };
}
