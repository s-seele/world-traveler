import * as THREE from 'three';
import { createEarthMaterial, loadTexture } from './globe.js';
import { latLonToVector3 } from './geo.js';

// Full-resolution imagery is cut into a 16×8 grid of 22.5° tiles (see
// public/tiles). When the camera gets close, the tiles under the view are
// loaded and drawn as sphere patches on top of the 8K base globe.
const COLS = 16;
const ROWS = 8;
const TILE_DEG = 22.5;

// Below this camera distance (in earth radii) the 8K base texture starts to
// get magnified on screen, so detail tiles take over.
export const DETAIL_DISTANCE = 1.9;

// Keep at most this many tiles in GPU memory.
const MAX_CACHED_TILES = 28;

// The patch tessellation is a superset of the base sphere's vertices (base:
// 128×128 segments), so patches never dip below the base surface.
const PATCH_SEGMENTS = 16;

const tileInfos = [];
for (let row = 0; row < ROWS; row++) {
  for (let col = 0; col < COLS; col++) {
    const latTop = 90 - row * TILE_DEG;
    const lonLeft = -180 + col * TILE_DEG;
    const center = latLonToVector3(latTop - TILE_DEG / 2, lonLeft + TILE_DEG / 2);
    // Angular radius: farthest corner (or edge midpoint near the poles).
    let radius = 0;
    for (const [lat, lon] of [
      [latTop, lonLeft],
      [latTop, lonLeft + TILE_DEG],
      [latTop - TILE_DEG, lonLeft],
      [latTop - TILE_DEG, lonLeft + TILE_DEG],
      [latTop, lonLeft + TILE_DEG / 2],
      [latTop - TILE_DEG, lonLeft + TILE_DEG / 2],
    ]) {
      radius = Math.max(radius, center.angleTo(latLonToVector3(lat, lon)));
    }
    tileInfos.push({ key: `${row}_${col}`, row, col, center, radius });
  }
}

// Angle (radians, measured at the earth's center) between the point below the
// camera and the farthest point visible in the screen's corner.
function visibleGroundRadius(camera, distance) {
  const halfV = THREE.MathUtils.degToRad(camera.fov / 2);
  const halfDiag = Math.atan(Math.tan(halfV) * Math.hypot(1, camera.aspect));
  const s = distance * Math.sin(halfDiag);
  const horizon = Math.acos(1 / distance);
  return s >= 1 ? horizon : Math.min(horizon, Math.asin(s) - halfDiag);
}

export function createDetailLayer(renderer, sunDirection) {
  const group = new THREE.Group();
  const loader = new THREE.TextureLoader();
  const base = import.meta.env.BASE_URL;
  const tiles = new Map(); // key → { mesh, loading, lastNeeded }
  const cameraDir = new THREE.Vector3();
  let frame = 0;

  function createTile(info) {
    const geometry = new THREE.SphereGeometry(
      1,
      PATCH_SEGMENTS,
      PATCH_SEGMENTS,
      (info.col * Math.PI * 2) / COLS,
      (Math.PI * 2) / COLS,
      (info.row * Math.PI) / ROWS,
      Math.PI / ROWS,
    );
    const material = createEarthMaterial(sunDirection, {
      materialParams: {
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      },
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = false;
    group.add(mesh);

    const tile = { mesh, lastNeeded: frame, disposed: false };
    Promise.all([
      loadTexture(loader, `${base}tiles/day/${info.key}.jpg`, renderer),
      loadTexture(loader, `${base}tiles/night/${info.key}.jpg`, renderer),
    ])
      .then(([day, night]) => {
        if (tile.disposed) {
          day.dispose();
          night.dispose();
          return;
        }
        material.uniforms.dayMap.value = day;
        material.uniforms.nightMap.value = night;
        tile.ready = true;
      })
      .catch((error) => console.warn(`Kachel ${info.key} fehlt`, error));
    return tile;
  }

  function disposeTile(key, tile) {
    tile.disposed = true;
    group.remove(tile.mesh);
    tile.mesh.geometry.dispose();
    tile.mesh.material.uniforms.dayMap.value?.dispose();
    tile.mesh.material.uniforms.nightMap.value?.dispose();
    tile.mesh.material.dispose();
    tiles.delete(key);
  }

  function update(camera) {
    frame++;
    const distance = camera.position.length();
    const active = distance < DETAIL_DISTANCE;

    if (active) {
      cameraDir.copy(camera.position).normalize();
      const viewRadius = visibleGroundRadius(camera, distance);
      for (const info of tileInfos) {
        const needed = cameraDir.angleTo(info.center) - info.radius < viewRadius;
        if (!needed) continue;
        let tile = tiles.get(info.key);
        if (!tile) {
          tile = createTile(info);
          tiles.set(info.key, tile);
        }
        tile.lastNeeded = frame;
      }
    }

    for (const tile of tiles.values()) {
      tile.mesh.visible = active && tile.ready === true && tile.lastNeeded === frame;
    }

    // Drop the tiles that haven't been needed for the longest time.
    if (tiles.size > MAX_CACHED_TILES) {
      const stale = [...tiles.entries()]
        .filter(([, tile]) => tile.lastNeeded !== frame)
        .sort((a, b) => a[1].lastNeeded - b[1].lastNeeded);
      for (const [key, tile] of stale.slice(0, tiles.size - MAX_CACHED_TILES)) {
        disposeTile(key, tile);
      }
    }
  }

  return { group, update };
}
