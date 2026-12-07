import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createGlobe } from './globe.js';
import { createDetailLayer } from './detail.js';
import { createStars, createSunMarker } from './sky.js';
import { latLonToVector3, subsolarPoint, vector3ToLatLon } from './geo.js';
import { createFlight, viewOf } from './flight.js';
import { createMarkers } from './markers.js';
import { openDatabase, memoryDatabase } from './db.js';
import { createJournal, demoData } from './journal.js';
import { createPanel } from './ui/panel.js';
import { createPinForm } from './ui/pin-form.js';
import { createPlaceSearch } from './ui/search.js';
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
// turns off the high-res tiles, `?demo` shows example trips (kept in memory
// only, never saved).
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

// --- Travel journal ---

const flight = createFlight(camera, controls);
const markers = createMarkers();
scene.add(markers.group);

startJournal().catch((error) => {
  console.error(error);
  alert('Deine Reisen konnten nicht geladen werden. Bitte die App neu öffnen.');
});

async function startJournal() {
  const db = params.has('demo') ? memoryDatabase(demoData()) : await openDatabase();
  const journal = await createJournal(db);

  const showPins = () =>
    markers.setPins(journal.pins().map((pin) => ({ ...pin, color: journal.trip(pin.tripId).color })));
  journal.onChange(showPins);
  showPins();

  const panel = createPanel({
    journal,
    showTrip(trip) {
      const pins = journal.pinsOf(trip.id);
      if (pins.length === 0) return;
      const view = viewOf(pins);
      flight.flyTo(view.lat, view.lon, view.distance);
    },
    showPin: (pin) => flight.flyTo(pin.lat, pin.lon, 1.5),
  });

  const pinForm = createPinForm({
    journal,
    onPlaceChange: (place) => markers.setPending(place),
    onSaved: (pin) => panel.openTrip(pin.tripId),
  });

  const search = createPlaceSearch({
    onSelect(place) {
      const [south, north, west, east] = place.bounds;
      const view = viewOf([{ lat: south, lon: west }, { lat: north, lon: east }]);
      flight.flyTo(place.lat, place.lon, view.distance);
      pinForm.open(place);
    },
  });

  document.getElementById('ui').append(panel.el, search.el, pinForm.el);
  onGlobeClick((place) => pinForm.open(place));
}

// Calls `handler({ lat, lon })` when the globe is clicked, but not at the end
// of a drag.
function onGlobeClick(handler) {
  const canvas = renderer.domElement;
  const raycaster = new THREE.Raycaster();
  const sphere = new THREE.Sphere(new THREE.Vector3(), 1);
  const pointer = new THREE.Vector2();
  const hit = new THREE.Vector3();
  let down = null;

  canvas.addEventListener('pointerdown', (event) => {
    down = event.button === 0 ? { x: event.clientX, y: event.clientY, time: performance.now() } : null;
  });
  canvas.addEventListener('pointerup', (event) => {
    if (!down) return;
    const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
    const quick = performance.now() - down.time < 600;
    down = null;
    if (moved > 5 || !quick) return;
    pointer.set(
      (event.clientX / window.innerWidth) * 2 - 1,
      -(event.clientY / window.innerHeight) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, camera);
    if (raycaster.ray.intersectSphere(sphere, hit)) handler(vector3ToLatLon(hit));
  });
}

renderer.setAnimationLoop(() => {
  flight.update(performance.now());
  controls.update();
  updateSunMarkerVisibility();
  detail.update(camera);
  renderer.render(scene, camera);
});
