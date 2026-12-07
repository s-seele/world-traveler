import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createGlobe } from './globe.js';
import { createDetailLayer } from './detail.js';
import { createStars, createSunMarker } from './sky.js';
import { latLonToVector3, subsolarPoint, vector3ToLatLon } from './geo.js';
import { createFlight, viewOf } from './flight.js';
import { createPins, CLUSTER_MIN_DISTANCE } from './pins.js';
import { createYarn } from './yarn.js';
import { openDatabase, memoryDatabase } from './db.js';
import { createJournal, demoData } from './journal.js';
import { createPanel, showSaveError } from './ui/panel.js';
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
const yarn = createYarn();
scene.add(yarn.group);
const pins = createPins(camera);
pins.setSunDirection(sunDirection);
scene.add(pins.group);

let selectedPin = () => null; // the pin whose card is open

startJournal().catch((error) => {
  console.error(error);
  alert('Deine Reisen konnten nicht geladen werden. Bitte die App neu öffnen.');
});

async function startJournal() {
  const db = params.has('demo') ? memoryDatabase(demoData()) : await openDatabase();
  const journal = await createJournal(db);

  // Draws pins and yarn. `moved` ({ id, lat, lon }) shows a pin that is
  // being dragged at its new place before it is saved.
  function draw(moved = null) {
    const place = (pin) => (moved && pin.id === moved.id ? { ...pin, ...moved } : pin);
    const trips = journal.trips();
    pins.setPins(trips.flatMap((trip) =>
      journal.pinsOf(trip.id).map((pin) => ({ ...place(pin), color: trip.color }))));
    yarn.setTrips(trips.map((trip) => ({ color: trip.color, stops: journal.pinsOf(trip.id).map(place) })));
  }
  journal.onChange(() => draw());
  draw();

  const panel = createPanel({
    journal,
    showTrip(trip) {
      const tripPins = journal.pinsOf(trip.id);
      if (tripPins.length === 0) return;
      const view = viewOf(tripPins);
      flight.flyTo(view.lat, view.lon, view.distance);
    },
    showPin(pin) {
      flight.flyTo(pin.lat, pin.lon, Math.min(camera.position.length(), 1.5));
      pinForm.edit(pin);
    },
  });

  const pinForm = createPinForm({
    journal,
    onPlaceChange: (place) => pins.setPending(place),
    // Show the entry, but stay where the user is looking.
    onSaved: (pin) => panel.openTrip(pin.tripId, { fly: false }),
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

  handleGlobeInput({
    clickGlobe(place) {
      // A click beside the pin being edited only closes its card.
      if (pinForm.editing()) pinForm.close();
      else pinForm.open(place);
    },
    clickPin(id) {
      const pin = journal.pin(id);
      pinForm.edit(pin);
      panel.openTrip(pin.tripId, { fly: false });
    },
    clickBadge(members) {
      const view = viewOf(members);
      // Close enough that pins no longer merge, so one click separates them.
      flight.flyTo(view.lat, view.lon, Math.min(view.distance, CLUSTER_MIN_DISTANCE - 0.05));
    },
    dragPin: (id, place) => draw({ id, ...place }),
    dropPin(id, place) {
      journal.savePin({ id, ...place }).catch((error) => {
        draw();
        showSaveError(error);
      });
    },
  });
  selectedPin = pinForm.editing;
}

// Clicks and drags on the globe: a click on empty ground places a pin, a click
// on a pin or badge selects it, and dragging a pin moves it. Dragging
// anywhere else turns the globe.
function handleGlobeInput(handlers) {
  const canvas = renderer.domElement;
  const raycaster = new THREE.Raycaster();
  const sphere = new THREE.Sphere(new THREE.Vector3(), 1);
  const pointer = new THREE.Vector2();
  const hit = new THREE.Vector3();
  let down = null;

  function globePoint(event, offset = { x: 0, y: 0 }) {
    pointer.set(
      ((event.clientX + offset.x) / window.innerWidth) * 2 - 1,
      -((event.clientY + offset.y) / window.innerHeight) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, camera);
    return raycaster.ray.intersectSphere(sphere, hit) ? vector3ToLatLon(hit) : null;
  }

  // Runs before OrbitControls (capture phase on the parent), so grabbing a
  // pin doesn't also turn the globe.
  container.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return (down = null);
    const target = pins.pick(event.clientX, event.clientY);
    down = { x: event.clientX, y: event.clientY, time: performance.now(), target, dragging: false };
    // Where the needle tip is relative to the pointer, so the pin doesn't
    // jump when grabbed by its head.
    if (target?.pin) down.tip = { x: target.pin.screen.x - event.clientX, y: target.pin.screen.y - event.clientY };
    if (target?.pin) {
      controls.enabled = false;
      canvas.setPointerCapture(event.pointerId);
    }
  }, { capture: true });

  canvas.addEventListener('pointermove', (event) => {
    if (!down) {
      const target = pins.pick(event.clientX, event.clientY);
      canvas.style.cursor = target ? 'pointer' : '';
      return;
    }
    const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
    if (down.target?.pin && (down.dragging || moved > 4)) {
      down.dragging = true;
      canvas.style.cursor = 'grabbing';
      const place = globePoint(event, down.tip);
      if (place) {
        down.place = place;
        handlers.dragPin(down.target.pin.id, place);
      }
    }
  });

  function end(event) {
    if (!down) return;
    const { target, dragging, place } = down;
    const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
    const quick = performance.now() - down.time < 600;
    down = null;
    controls.enabled = true;
    canvas.style.cursor = '';
    if (event.type === 'pointercancel') return;

    if (target?.pin) {
      if (dragging && place) handlers.dropPin(target.pin.id, place);
      else if (!dragging) handlers.clickPin(target.pin.id);
      return;
    }
    if (moved > 5 || !quick) return;
    if (target?.badge) return handlers.clickBadge(target.badge);
    const point = globePoint(event);
    if (point) handlers.clickGlobe(point);
  }
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
}

renderer.setAnimationLoop(() => {
  flight.update(performance.now());
  controls.update();
  updateSunMarkerVisibility();
  detail.update(camera);
  pins.setSelected(selectedPin());
  pins.update();
  yarn.update(camera);
  renderer.render(scene, camera);
});
