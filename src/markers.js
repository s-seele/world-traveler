import * as THREE from 'three';
import { latLonToVector3 } from './geo.js';

// Simple round dots for pins, colored by trip, plus a ring for the pin being
// placed. A stand-in until the pushpin sprites and yarn of milestone 3.

const RADIUS = 1.004; // just above the surface, so the globe hides pins behind it

function dotTexture(ring) {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 6, 0, Math.PI * 2);
  if (ring) {
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
  } else {
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function points(size, ring) {
  const geometry = new THREE.BufferGeometry();
  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      size,
      sizeAttenuation: false,
      map: dotTexture(ring),
      vertexColors: !ring,
      transparent: true,
      alphaTest: 0.1,
    }),
  );
}

export function createMarkers() {
  const group = new THREE.Group();
  const pins = points(11, false);
  const pending = points(22, true);
  pending.visible = false;
  group.add(pins, pending);
  pending.geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));

  const v = new THREE.Vector3();
  const color = new THREE.Color();

  // `items`: [{ lat, lon, color }]
  function setPins(items) {
    const positions = [];
    const colors = [];
    for (const item of items) {
      positions.push(...latLonToVector3(item.lat, item.lon, RADIUS, v).toArray());
      colors.push(...color.set(item.color).toArray());
    }
    pins.geometry.dispose();
    pins.geometry = new THREE.BufferGeometry();
    pins.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    pins.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  }

  function setPending(place) {
    pending.visible = Boolean(place);
    if (!place) return;
    const position = pending.geometry.getAttribute('position');
    latLonToVector3(place.lat, place.lon, RADIUS, v);
    position.setXYZ(0, v.x, v.y, v.z);
    position.needsUpdate = true;
    pending.geometry.computeBoundingSphere();
  }

  return { group, setPins, setPending };
}
