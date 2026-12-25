import * as THREE from 'three';

/** Glowing ripples the pointer leaves behind. */
export const TOUCHES = 10;

/**
 * Wind waves: many small swells added together, each sharper at the top than the bottom.
 * Returns the slope in xy and the height, from 0 to 1, in z. The idea is from afl_ext's "Very fast procedural ocean".
 */
const waves = /* glsl */ `
uniform float uTime;
uniform vec3 uTouches[${TOUCHES}]; // x, z, seconds since it was made
const float TALL = 0.82;
vec3 swell(vec2 p, int count, float blur) {
  float turn = 0.0, freq = 1.25, speed = 1.1, weight = 1.0, sum = 0.0, high = 0.0;
  vec2 slope = vec2(0.0);
  for (int i = 0; i < count; i++) {
    // The big waves roll towards the viewer. The small ones scatter.
    float a = 1.35 + sin(turn) * (0.55 + float(i) * 0.09);
    vec2 dir = vec2(cos(a), sin(a));
    float x = dot(dir, p) * freq - uTime * speed + turn, top = exp(sin(x) - 1.0), lean = top * cos(x);
    float keep = weight * exp(-freq * blur);
    high += top * keep + 0.46 * (weight - keep);
    slope += dir * lean * freq * keep;
    p -= dir * lean * weight * 0.16;
    sum += weight;
    turn += 12.9898; freq *= 1.21; speed *= 1.085; weight *= 0.815;
  }
  return vec3(slope, high) / sum;
}
/** Height and slope of the pointer's ripples, and how much they glow. */
vec4 touched(vec2 p) {
  vec4 t = vec4(0.0);
  for (int i = 0; i < ${TOUCHES}; i++) {
    float age = uTouches[i].z;
    if (age > 5.0) continue;
    vec2 to = p - uTouches[i].xy;
    float r = length(to) + 0.001, d = r - age * 0.9, w = exp(-d * d * 16.0) * exp(-age * 1.1) * smoothstep(0.0, 0.2, age);
    t.x += 0.05 * cos(d * 15.0) * w;
    t.yz += to / r * -0.75 * sin(d * 15.0) * w;
    t.w += w;
  }
  return t;
}`;

/** Where the light is: low, straight ahead, behind the name. */
const sky = /* glsl */ `
const vec3 MOON = vec3(0.0, 0.17, -0.985);
vec3 heavens(vec3 r) {
  float up = max(r.y, 0.0), near = max(dot(normalize(r), MOON), 0.0);
  vec3 c = vec3(0.006, 0.014, 0.045);
  c += vec3(0.020, 0.105, 0.44) * exp(-up * 8.0) * (0.30 + 0.70 * pow(near, 5.0));
  c += vec3(0.05, 0.20, 0.62) * pow(near, 26.0) * 0.55;
  return c;
}
float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`;

const oceanVertex = /* glsl */ `
varying vec3 vWorld;
varying float vFar;
${waves}
void main() {
  // The mesh is a fan in front of the camera, fine close by and coarse at the horizon.
  vec3 p = vec3(cameraPosition.x + position.x, 0.0, cameraPosition.z + position.z);
  float d = length(position.xz);
  vec3 s = swell(p.xz, 11, d * 0.012);
  p.y = (s.z - 0.46) * TALL * (1.0 - 0.75 * smoothstep(12.0, 60.0, d)) + touched(p.xz).x;
  vWorld = p; vFar = d;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const oceanFragment = /* glsl */ `
varying vec3 vWorld;
varying float vFar;
uniform vec3 uEcho; // x, z, strength
uniform float uMirrorOn;
uniform sampler2D uMirror;
uniform vec2 uScreen;
${waves}
${sky}
void main() {
  vec3 s = swell(vWorld.xz, 26, vFar * 0.0042);
  vec4 t = touched(vWorld.xz);
  vec3 n = normalize(vec3(-s.x * TALL * 1.7 - t.y, 1.0, -s.y * TALL * 1.7 - t.z));
  vec3 v = normalize(cameraPosition - vWorld);
  float facing = max(dot(n, v), 0.0), mirror = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
  vec3 r = reflect(-v, n); r.y = abs(r.y);

  // Light coming through the water, strongest in thin crests that face away from the moon.
  float crest = smoothstep(0.42, 0.74, s.z), thin = pow(max(dot(v, normalize(-MOON + n * 0.6)), 0.0), 2.0);
  vec3 c = vec3(0.002, 0.012, 0.075) + vec3(0.012, 0.17, 0.95) * (crest * (0.36 + 0.75 * thin) + 0.05);
  c += vec3(0.10, 0.45, 0.75) * pow(crest, 5.0) * 0.55;
  c = mix(c, heavens(r) * 1.5, min(mirror, 0.85));

  // Moonlight: a soft road, and hard glitter inside it.
  float shine = max(dot(normalize(r), MOON), 0.0);
  c += vec3(0.16, 0.42, 1.0) * pow(shine, 48.0) * 0.42;
  c += vec3(0.75, 0.92, 1.0) * pow(shine, 620.0) * 1.5;

  // The echo. Rings leave the name, and the sea lights up where they pass.
  float d = distance(vWorld.xz, uEcho.xy) + s.z * 0.5, glow = 0.0;
  for (float i = 0.0; i < 3.0; i++) {
    float age = mod(uTime * 0.5 + i * 2.6, 7.8), at = d - age * 2.3;
    float ring = exp(-at * at * 34.0) + 0.30 * exp(-abs(at) * 1.6) * step(at, 0.0);
    glow += ring * smoothstep(0.0, 0.7, age) * (1.0 - smoothstep(3.2, 7.6, age));
  }
  float lit = 0.22 + 1.1 * crest + 0.7 * pow(1.0 - facing, 2.0);
  c += vec3(0.08, 0.56, 1.0) * glow * lit * uEcho.z;
  c += vec3(0.30, 0.90, 1.0) * t.w * (0.25 + crest) * 0.9;

  // The gate, broken up by the waves. Light smears towards the viewer on moving water.
  if (uMirrorOn > 0.5) {
    vec2 at = gl_FragCoord.xy / uScreen;
    vec4 seen = vec4(0.0);
    for (float i = 0.0; i < 6.0; i++) seen += texture2D(uMirror, at + vec2(n.x * 0.055, n.z * 0.10 + (i - 2.0) * 0.011) * (0.5 + 0.12 * i));
    c = mix(c, seen.rgb / 6.0 * vec3(0.55, 0.78, 1.1), min(seen.a / 6.0, 1.0) * (0.32 + 0.5 * mirror));
  }

  c = mix(c, heavens(vec3(-v.x, 0.0, -v.z)), smoothstep(14.0, 62.0, vFar));
  c = c / (1.0 + 0.18 * c) + (grain(gl_FragCoord.xy) - 0.5) / 180.0;
  gl_FragColor = vec4(max(c, 0.0), 1.0);
}`;

const skyVertex = /* glsl */ `
varying vec3 vRay;
void main() { vRay = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }`;
const skyFragment = /* glsl */ `
varying vec3 vRay;
uniform float uTime;
${sky}
void main() {
  vec3 r = normalize(vRay), c = heavens(r);
  // A few stars, sparse enough to miss.
  vec2 g = vec2(atan(r.x, -r.z), r.y) * 46.0, id = floor(g);
  float seed = grain(id), star = smoothstep(0.07, 0.0, length(fract(g) - 0.5 - (vec2(grain(id + 7.0), grain(id + 3.0)) - 0.5) * 0.7));
  c += vec3(0.6, 0.8, 1.0) * star * step(0.955, seed) * smoothstep(0.12, 0.6, r.y) * (0.45 + 0.35 * sin(uTime * 0.7 + seed * 300.0));
  c += (grain(gl_FragCoord.xy) - 0.5) / 180.0;
  gl_FragColor = vec4(c, 1.0);
}`;

/** The sea seen from above, and the night over it. */
export function createOcean(small: boolean) {
  const across = small ? 170 : 300, out = small ? 170 : 280, near = 0.12, far = 75, wide = 1.5;
  const pos = new Float32Array((across + 1) * (out + 1) * 3), index: number[] = [];
  for (let i = 0, k = 0; i <= out; i++) for (let j = 0; j <= across; j++, k += 3) {
    const r = near * (far / near) ** (i / out), a = (j / across - 0.5) * 2 * wide;
    pos[k] = Math.sin(a) * r; pos[k + 2] = -Math.cos(a) * r;
    if (i < out && j < across) { const n = i * (across + 1) + j, m = n + across + 1; index.push(n, n + 1, m, m, n + 1, m + 1); }
  }
  const fan = new THREE.BufferGeometry();
  fan.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  fan.setIndex(index);
  const uTime = { value: 0 }, touches = Array.from({ length: TOUCHES }, () => new THREE.Vector3(0, 0, 99));
  const uniforms = {
    uTime, uTouches: { value: touches }, uEcho: { value: new THREE.Vector3(0, -3, 1) },
    uMirrorOn: { value: 0 }, uMirror: { value: null as THREE.Texture | null }, uScreen: { value: new THREE.Vector2(1, 1) },
  };
  const water = new THREE.Mesh(fan, new THREE.ShaderMaterial({ vertexShader: oceanVertex, fragmentShader: oceanFragment, uniforms, side: THREE.DoubleSide }));
  const night = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({ vertexShader: skyVertex, fragmentShader: skyFragment, uniforms: { uTime }, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth }));
  water.frustumCulled = night.frustumCulled = false;
  const root = new THREE.Group();
  root.add(water, night);
  let next = 0;
  return {
    root, uniforms,
    touch(x: number, z: number) { touches[next++ % TOUCHES]!.set(x, z, 0); },
    update(time: number, dt: number) { uTime.value = time; for (const t of touches) t.z += dt; },
  };
}
