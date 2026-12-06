import * as THREE from 'three';

const SEGMENTS = 128;

const earthVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;

  void main() {
    vUv = uv;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    vec4 world = modelMatrix * vec4(position, 1.0);
    vPositionWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const earthFragment = /* glsl */ `
  uniform sampler2D dayMap;
  uniform sampler2D nightMap;
  uniform vec3 sunDirection;

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;

  void main() {
    vec3 normal = normalize(vNormalWorld);
    // Cosine of the sun's elevation angle: >0 day, <0 night.
    float sunCos = dot(normal, sunDirection);

    vec3 day = texture2D(dayMap, vUv).rgb;
    vec3 night = texture2D(nightMap, vUv).rgb;

    // Soft twilight band of roughly ±6° around the terminator.
    float dayMix = smoothstep(-0.1, 0.1, sunCos);

    // Light falloff towards the terminator, so the day side isn't flat.
    vec3 dayLit = day * (0.55 + 0.45 * smoothstep(0.0, 0.6, sunCos));

    // City lights fade in during dusk; dark side slightly lifted so the
    // continents remain readable.
    float lights = smoothstep(0.05, -0.15, sunCos);
    vec3 nightLit = night * (0.45 + 1.1 * lights);

    vec3 color = mix(nightLit, dayLit, dayMix);

    // Faint warm tint right at the terminator (sunset colors).
    float twilight = 1.0 - smoothstep(0.0, 0.07, abs(sunCos - 0.01));
    color = mix(color, color * vec3(1.35, 0.85, 0.6) + vec3(0.05, 0.015, 0.0), twilight * 0.6);

    // Thin atmospheric rim on the lit side.
    vec3 viewDir = normalize(cameraPosition - vPositionWorld);
    float rim = pow(1.0 - max(dot(viewDir, normal), 0.0), 5.0);
    color += vec3(0.35, 0.6, 1.0) * rim * 0.18 * smoothstep(-0.2, 0.4, sunCos);

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const atmosphereVertex = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vNormalView;

  void main() {
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const atmosphereFragment = /* glsl */ `
  uniform vec3 sunDirection;
  varying vec3 vNormalWorld;
  varying vec3 vNormalView;

  void main() {
    // Rendered on the back faces of a slightly larger sphere. Seen from the
    // camera, vNormalView.z is about -0.3 where the line of sight grazes the
    // globe's edge and 0 at the atmosphere's outer edge, so the glow hugs the
    // globe and fades out towards space.
    float intensity = pow(clamp(-vNormalView.z * 3.4, 0.0, 1.0), 1.5);
    float lit = smoothstep(-0.35, 0.35, dot(normalize(vNormalWorld), sunDirection));
    vec3 glow = vec3(0.35, 0.65, 1.0) * intensity * mix(0.08, 0.5, lit);
    gl_FragColor = vec4(glow, 1.0);
    #include <colorspace_fragment>
  }
`;

export function loadTexture(loader, url, renderer) {
  return loader.loadAsync(url).then((texture) => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return texture;
  });
}

// The day/night material. `sunDirection` is a shared uniform object so the
// globe and all detail tiles follow the sun together.
export function createEarthMaterial(sunDirection, options = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      dayMap: { value: options.dayMap ?? null },
      nightMap: { value: options.nightMap ?? null },
      sunDirection,
    },
    vertexShader: earthVertex,
    fragmentShader: earthFragment,
    ...options.materialParams,
  });
}

// Creates the earth and its atmosphere. Low-res textures load first so the
// globe shows up quickly; the 8K textures replace them when ready.
export function createGlobe(renderer) {
  const group = new THREE.Group();
  const base = import.meta.env.BASE_URL;

  const sunDirection = { value: new THREE.Vector3(1, 0, 0) };
  const material = createEarthMaterial(sunDirection);
  const uniforms = material.uniforms;

  const earth = new THREE.Mesh(new THREE.SphereGeometry(1, SEGMENTS, SEGMENTS), material);
  earth.visible = false;
  group.add(earth);

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(1.045, SEGMENTS, SEGMENTS),
    new THREE.ShaderMaterial({
      uniforms: { sunDirection },
      vertexShader: atmosphereVertex,
      fragmentShader: atmosphereFragment,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  );
  group.add(atmosphere);

  const loader = new THREE.TextureLoader();
  const useHighRes = renderer.capabilities.maxTextureSize >= 8192;

  const ready = Promise.all([
    loadTexture(loader, `${base}textures/day_2k.jpg`, renderer),
    loadTexture(loader, `${base}textures/night_2k.jpg`, renderer),
  ]).then(([day, night]) => {
    uniforms.dayMap.value = day;
    uniforms.nightMap.value = night;
    earth.visible = true;

    if (useHighRes) {
      Promise.all([
        loadTexture(loader, `${base}textures/day_8k.jpg`, renderer),
        loadTexture(loader, `${base}textures/night_8k.jpg`, renderer),
      ]).then(([dayHi, nightHi]) => {
        uniforms.dayMap.value = dayHi;
        uniforms.nightMap.value = nightHi;
        day.dispose();
        night.dispose();
      });
    }
  });

  return {
    group,
    earth,
    ready,
    sunDirection,
    setSunDirection(direction) {
      uniforms.sunDirection.value.copy(direction).normalize();
    },
  };
}
