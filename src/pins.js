import * as THREE from 'three';
import { latLonToVector3 } from './geo.js';

// Pushpins on the globe: sprites that face the camera, with the needle tip on
// the place. They keep their size on screen at every zoom. On the night side
// a soft halo keeps them visible. When zoomed out, pins that would overlap
// merge into a badge with their count.

const PIN_W = 26; // px on screen
const PIN_H = 40;
const HEAD = { y: 29, r: 7.5 }; // head center above the tip, and radius, in px
const BADGE = 30; // px
const CLUSTER_RADIUS = 26; // px; pins closer than this merge into a badge
export const CLUSTER_MIN_DISTANCE = 1.6; // camera distance below which pins never merge
const SELECTED_SCALE = 1.25;

const TEX = 4; // texture pixels per screen pixel, sharp on retina screens

function pinTexture(color, glow) {
  const w = PIN_W * TEX;
  const hgt = PIN_H * TEX;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = hgt;
  const ctx = canvas.getContext('2d');
  const hx = w / 2;
  const hy = (PIN_H - HEAD.y) * TEX;
  const r = HEAD.r * TEX;

  if (glow) {
    const halo = ctx.createRadialGradient(hx, hy, r * 0.6, hx, hy, w / 2);
    halo.addColorStop(0, 'rgba(255, 245, 220, 0.55)');
    halo.addColorStop(1, 'rgba(255, 245, 220, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, hgt);
  }

  // Needle: from the head down to the tip at the bottom center.
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.lineWidth = 2.6 * TEX;
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.lineTo(w / 2, hgt - TEX);
  ctx.stroke();
  ctx.strokeStyle = '#d9dde3';
  ctx.lineWidth = 1.4 * TEX;
  ctx.stroke();

  // Head: a shiny ball in the trip color.
  const base = new THREE.Color(color);
  const light = base.clone().lerp(new THREE.Color(0xffffff), 0.55).getStyle();
  const dark = base.clone().multiplyScalar(0.5).getStyle();
  const ball = ctx.createRadialGradient(hx - r * 0.35, hy - r * 0.4, r * 0.1, hx, hy, r);
  ball.addColorStop(0, light);
  ball.addColorStop(0.45, base.getStyle());
  ball.addColorStop(1, dark);
  ctx.fillStyle = ball;
  ctx.beginPath();
  ctx.arc(hx, hy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = TEX;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function badgeTexture(count, color) {
  const size = BADGE * TEX;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const c = size / 2;
  ctx.beginPath();
  ctx.arc(c, c, c - 2.5 * TEX, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(14, 20, 38, 0.92)';
  ctx.fill();
  ctx.lineWidth = 2.5 * TEX;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = `600 ${(count > 99 ? 11 : 13) * TEX}px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(count), c, c + 0.5 * TEX);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function ringTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 6, 0, Math.PI * 2);
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#fff';
  ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function cached(cache, key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

export function createPins(camera) {
  const group = new THREE.Group();
  group.renderOrder = 10; // after the globe and the yarn
  const pinMaterials = new Map(); // `${color}|${glow}` → material
  const badgeMaterials = new Map(); // `${count}|${color}` → material
  let pins = []; // { id, lat, lon, color, position, sprite, screen, visible }
  let badges = []; // { sprite, pins, screen }
  let selected = null;
  let sunDirection = new THREE.Vector3(1, 0, 0);

  const pending = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: ringTexture(), sizeAttenuation: false, depthTest: false, transparent: true }),
  );
  pending.visible = false;
  pending.renderOrder = 10;
  group.add(pending);

  const pinMaterial = (color, glow) =>
    cached(pinMaterials, `${color}|${glow}`, () =>
      new THREE.SpriteMaterial({ map: pinTexture(color, glow), sizeAttenuation: false, depthTest: false, transparent: true }));

  const badgeMaterial = (count, color) =>
    cached(badgeMaterials, `${count}|${color}`, () =>
      new THREE.SpriteMaterial({ map: badgeTexture(count, color), sizeAttenuation: false, depthTest: false, transparent: true }));

  // `items`: [{ id, lat, lon, color }]
  function setPins(items) {
    for (const pin of pins) group.remove(pin.sprite);
    pins = items.map((item) => {
      const sprite = new THREE.Sprite();
      sprite.center.set(0.5, 0); // the needle tip marks the place
      sprite.renderOrder = 10;
      group.add(sprite);
      return {
        ...item,
        position: latLonToVector3(item.lat, item.lon, 1),
        sprite,
        screen: new THREE.Vector2(),
        visible: false,
      };
    });
  }

  function setPending(place) {
    pending.visible = Boolean(place);
    if (place) latLonToVector3(place.lat, place.lon, 1, pending.position);
  }

  // Sizes on screen are fractions of the view height (see SpriteMaterial
  // with sizeAttenuation off): 1 unit = 2·tan(fov/2) of the height.
  function pixelsToSprite(px) {
    return (px / window.innerHeight) * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  }

  const projected = new THREE.Vector3();
  function toScreen(position, out) {
    projected.copy(position).project(camera);
    return out.set(
      ((projected.x + 1) / 2) * window.innerWidth,
      ((1 - projected.y) / 2) * window.innerHeight,
    );
  }

  // A point on the unit sphere faces the camera when p·c > 1.
  const facesCamera = (position, margin = 1.0) => position.dot(camera.position) > margin;

  // Per frame: placement, day/night look and clustering.
  function update() {
    const w = pixelsToSprite(PIN_W);
    const hgt = pixelsToSprite(PIN_H);
    for (const pin of pins) {
      pin.visible = facesCamera(pin.position, 1.005);
      if (!pin.visible) continue;
      toScreen(pin.position, pin.screen);
      const night = pin.position.dot(sunDirection) < -0.05;
      pin.sprite.material = pinMaterial(pin.color, night);
      const scale = pin.id === selected ? SELECTED_SCALE : 1;
      pin.sprite.scale.set(w * scale, hgt * scale, 1);
      pin.sprite.position.copy(pin.position);
    }
    pending.scale.setScalar(pixelsToSprite(24));

    // Clustering in screen space, only when zoomed out.
    for (const badge of badges) group.remove(badge.sprite);
    badges = [];
    const clustering = camera.position.length() >= CLUSTER_MIN_DISTANCE;
    const free = pins.filter((pin) => pin.visible);
    const taken = new Set();
    for (const pin of free) {
      if (taken.has(pin) || !clustering) continue;
      // Grow the group by every pin that overlaps any member, so no pin
      // peeks out from under a badge.
      const members = [pin];
      for (let i = 0; i < members.length; i++) {
        for (const other of free) {
          if (!members.includes(other) && !taken.has(other) &&
              other.screen.distanceTo(members[i].screen) < CLUSTER_RADIUS) members.push(other);
        }
      }
      if (members.length < 2) continue;
      for (const member of members) taken.add(member);
      const center = new THREE.Vector3();
      for (const member of members) center.add(member.position);
      center.normalize();
      const colors = new Set(members.map((m) => m.color));
      const sprite = new THREE.Sprite(badgeMaterial(members.length, colors.size === 1 ? members[0].color : '#ffffff'));
      sprite.renderOrder = 11;
      sprite.position.copy(center);
      sprite.scale.setScalar(pixelsToSprite(BADGE));
      group.add(sprite);
      badges.push({ sprite, pins: members, screen: toScreen(center, new THREE.Vector2()) });
    }
    for (const pin of pins) pin.sprite.visible = pin.visible && !taken.has(pin);
  }

  // What is under the pointer: { badge: [pins] }, { pin } or null. Front-most
  // pins win, as they are drawn on top.
  function pick(x, y) {
    const point = new THREE.Vector2(x, y);
    for (const badge of badges) {
      if (badge.screen.distanceTo(point) <= BADGE / 2) return { badge: badge.pins };
    }
    let best = null;
    for (const pin of pins) {
      if (!pin.sprite.visible) continue;
      const scale = pin.id === selected ? SELECTED_SCALE : 1;
      const dx = Math.abs(x - pin.screen.x);
      const dy = pin.screen.y - y; // height above the tip
      const onHead = Math.hypot(dx, dy - HEAD.y * scale) <= (HEAD.r + 3) * scale;
      const onNeedle = dx <= 4 && dy >= -3 && dy <= PIN_H * scale;
      if (!onHead && !onNeedle) continue;
      const depth = pin.position.distanceTo(camera.position);
      if (!best || depth < best.depth) best = { pin, depth };
    }
    return best ? { pin: best.pin } : null;
  }

  return {
    group,
    setPins,
    setPending,
    setSelected: (id) => (selected = id),
    setSunDirection: (direction) => (sunDirection = direction),
    update,
    pick,
  };
}
