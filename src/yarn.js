import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { latLonToVector3 } from './geo.js';

// Yarn joining a trip's stops in order: a thread a little above the ground
// that bows to one side, as if it hung loosely between the pins. A dashed
// lighter strand over a darker one gives the twisted look. Line widths are in
// screen pixels, so the thread looks the same at every zoom.

const ALTITUDE = 0.0015; // about 10 km above the ground, clear of the terrain
const BOW = 0.07; // sideways sag, as a share of the segment length
const STEP = 0.004; // radians between samples along the thread
const WIDTH = 3.2; // px
const TWIST = 7; // px per dash of the light strand

// Points along one leg from `a` to `b` (unit vectors), without `b`.
function sampleLeg(a, b, out) {
  const angle = a.angleTo(b);
  if (angle < 1e-6) return;
  const side = new THREE.Vector3().crossVectors(a, b).normalize();
  // Sag towards the south, like a thread hanging under gravity on a map.
  if (side.y > 0) side.negate();
  const steps = Math.max(8, Math.ceil(angle / STEP));
  const q = new THREE.Quaternion();
  const full = new THREE.Quaternion().setFromUnitVectors(a, b);
  const identity = new THREE.Quaternion();
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    q.slerpQuaternions(identity, full, t);
    const p = a.clone().applyQuaternion(q);
    p.addScaledVector(side, BOW * angle * Math.sin(Math.PI * t));
    out.push(...p.normalize().multiplyScalar(1 + ALTITUDE).toArray());
  }
}

function strandMaterials(color) {
  const base = new THREE.Color(color);
  return [
    new LineMaterial({ color: base.clone().multiplyScalar(0.55), linewidth: WIDTH }),
    new LineMaterial({
      color: base.clone().lerp(new THREE.Color(0xffffff), 0.3),
      linewidth: WIDTH * 0.7,
      dashed: true,
    }),
  ];
}

export function createYarn() {
  const group = new THREE.Group();
  const materials = new Map(); // color → [base, strand]
  const pixelSize = new THREE.Vector2(window.innerWidth, window.innerHeight);

  function materialsFor(color) {
    if (!materials.has(color)) materials.set(color, strandMaterials(color));
    return materials.get(color);
  }

  // `trips`: [{ color, stops: [{ lat, lon }] }], stops in travel order.
  function setTrips(trips) {
    for (const line of group.children) line.geometry.dispose();
    group.clear();
    for (const { color, stops } of trips) {
      if (stops.length < 2) continue;
      const points = stops.map(({ lat, lon }) => latLonToVector3(lat, lon));
      const positions = [];
      for (let i = 0; i < points.length - 1; i++) sampleLeg(points[i], points[i + 1], positions);
      positions.push(...points.at(-1).clone().multiplyScalar(1 + ALTITUDE).toArray());
      if (positions.length < 6) continue;

      const geometry = new LineGeometry();
      geometry.setPositions(positions);
      for (const material of materialsFor(color)) {
        const line = new Line2(geometry, material);
        line.computeLineDistances();
        group.add(line);
      }
    }
  }

  // Keeps dashes a constant number of pixels long while zooming.
  function update(camera) {
    const altitude = camera.position.length() - 1;
    const worldPerPixel =
      (2 * altitude * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / window.innerHeight;
    pixelSize.set(window.innerWidth, window.innerHeight);
    for (const [base, strand] of materials.values()) {
      base.resolution.copy(pixelSize);
      strand.resolution.copy(pixelSize);
      strand.dashSize = strand.gapSize = TWIST * worldPerPixel;
    }
  }

  return { group, setTrips, update };
}
