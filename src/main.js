import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createGlobe } from './globe.js';
import { createDetailLayer } from './detail.js';
import { createStars, createSunMarker } from './sky.js';
import { latLonToVector3, subsolarPoint } from './geo.js';
import './style.css';

// Closest zoom: ~1.5 km per screen pixel, about the resolution of the
// detail tiles (1.85 km per texel), so the imagery stays crisp.
const MIN_DISTANCE = 1.33;
const MAX_DISTANCE = 6;
const START_VIEW = { lat: 47, lon: 10, distance: 3.2 }; // Europe

const container = document.getElementById('globe');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x02030a);

const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.01,
  200,
);
// Test parameters: `?view=lat,lon,distance` sets the start view, `?nodetail`
// turns off the high-res tiles.
const params = new URLSearchParams(location.search);
const [viewLat, viewLon, viewDistance] = (params.get('view') ?? '').split(',').map(Number);
const startView = Number.isFinite(viewDistance)
  ? { lat: viewLat, lon: viewLon, distance: viewDistance }
  : START_VIEW;
latLonToVector3(startView.lat, startView.lon, startView.distance, camera.position);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enablePan = false;
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = MIN_DISTANCE;
controls.maxDistance = MAX_DISTANCE;

// Slow rotation and zoom down as the camera gets closer to the surface.
function adaptControlsToAltitude() {
  const altitude = camera.position.length() - 1;
  controls.rotateSpeed = THREE.MathUtils.clamp(altitude * 0.45, 0.06, 1);
  controls.zoomSpeed = THREE.MathUtils.clamp(altitude * 0.6, 0.3, 1.2);
}
controls.addEventListener('change', adaptControlsToAltitude);
adaptControlsToAltitude();

const globe = createGlobe(renderer);
scene.add(globe.group);

const detail = createDetailLayer(renderer, globe.sunDirection);
if (!params.has('nodetail')) scene.add(detail.group);
scene.add(createStars());

const sunMarker = createSunMarker();
scene.add(sunMarker);

// `?time=2026-06-21T12:00Z` freezes the clock, for checking the day/night look.
const fixedTime = params.get('time');

const sunDirection = new THREE.Vector3();
function updateSun() {
  const { lat, lon } = subsolarPoint(fixedTime ? new Date(fixedTime) : new Date());
  latLonToVector3(lat, lon, 1, sunDirection);
  globe.setSunDirection(sunDirection);
  sunMarker.position.copy(sunDirection).multiplyScalar(1.02);
}

// The marker sits on the surface; show it only while that point faces the
// camera, so it never floats beside the globe.
const toCamera = new THREE.Vector3();
function updateSunMarkerVisibility() {
  toCamera.copy(camera.position).normalize();
  sunMarker.visible = toCamera.dot(sunDirection) > 0.15;
}
updateSun();
setInterval(updateSun, 60 * 1000);

globe.ready
  .then(() => document.body.classList.add('loaded'))
  .catch((error) => {
    console.error(error);
    document.getElementById('loading').textContent =
      'Die Weltkarte konnte nicht geladen werden.';
  });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

renderer.setAnimationLoop(() => {
  controls.update();
  updateSunMarkerVisibility();
  detail.update(camera);
  renderer.render(scene, camera);
});
