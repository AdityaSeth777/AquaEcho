/** Legacy AquaEcho sea, kept as it was: Perlin noise by Stefan Gustavson, folded into sharp crests. */
const noise = /* glsl */ `
vec4 permute(vec4 x) { return mod(((x*34.0)+1.0)*x, 289.0); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
vec3 fade(vec3 t) { return t*t*t*(t*(t*6.0-15.0)+10.0); }
float cnoise(vec3 P) {
  vec3 Pi0 = mod(floor(P), 289.0), Pi1 = mod(floor(P) + 1.0, 289.0);
  vec3 Pf0 = fract(P), Pf1 = Pf0 - 1.0;
  vec4 ix = vec4(Pi0.x, Pi1.x, Pi0.x, Pi1.x), iy = vec4(Pi0.yy, Pi1.yy);
  vec4 ixy = permute(permute(ix) + iy), ixy0 = permute(ixy + Pi0.zzzz), ixy1 = permute(ixy + Pi1.zzzz);
  vec4 gx0 = ixy0 / 7.0, gy0 = fract(floor(gx0) / 7.0) - 0.5; gx0 = fract(gx0);
  vec4 gz0 = vec4(0.5) - abs(gx0) - abs(gy0), sz0 = step(gz0, vec4(0.0));
  gx0 -= sz0 * (step(0.0, gx0) - 0.5); gy0 -= sz0 * (step(0.0, gy0) - 0.5);
  vec4 gx1 = ixy1 / 7.0, gy1 = fract(floor(gx1) / 7.0) - 0.5; gx1 = fract(gx1);
  vec4 gz1 = vec4(0.5) - abs(gx1) - abs(gy1), sz1 = step(gz1, vec4(0.0));
  gx1 -= sz1 * (step(0.0, gx1) - 0.5); gy1 -= sz1 * (step(0.0, gy1) - 0.5);
  vec3 g000 = vec3(gx0.x,gy0.x,gz0.x), g100 = vec3(gx0.y,gy0.y,gz0.y), g010 = vec3(gx0.z,gy0.z,gz0.z), g110 = vec3(gx0.w,gy0.w,gz0.w);
  vec3 g001 = vec3(gx1.x,gy1.x,gz1.x), g101 = vec3(gx1.y,gy1.y,gz1.y), g011 = vec3(gx1.z,gy1.z,gz1.z), g111 = vec3(gx1.w,gy1.w,gz1.w);
  vec4 n0 = taylorInvSqrt(vec4(dot(g000,g000), dot(g010,g010), dot(g100,g100), dot(g110,g110)));
  g000 *= n0.x; g010 *= n0.y; g100 *= n0.z; g110 *= n0.w;
  vec4 n1 = taylorInvSqrt(vec4(dot(g001,g001), dot(g011,g011), dot(g101,g101), dot(g111,g111)));
  g001 *= n1.x; g011 *= n1.y; g101 *= n1.z; g111 *= n1.w;
  vec3 f = fade(Pf0);
  vec4 nz = mix(
    vec4(dot(g000, Pf0), dot(g100, vec3(Pf1.x, Pf0.yz)), dot(g010, vec3(Pf0.x, Pf1.y, Pf0.z)), dot(g110, vec3(Pf1.xy, Pf0.z))),
    vec4(dot(g001, vec3(Pf0.xy, Pf1.z)), dot(g101, vec3(Pf1.x, Pf0.y, Pf1.z)), dot(g011, vec3(Pf0.x, Pf1.yz)), dot(g111, Pf1)), f.z);
  vec2 nyz = mix(nz.xy, nz.zw, f.y);
  return 2.2 * mix(nyz.x, nyz.y, f.x);
}`;

export const RIPPLES = 10;

export const seaVertex = /* glsl */ `
uniform float uTime;
uniform vec3 uRipples[${RIPPLES}]; // x, z, seconds since it started
varying float vElevation;
varying vec3 vWorld;
${noise}
void main() {
  vec4 p = modelMatrix * vec4(position, 1.0);
  float e = sin(p.x * 4.0 + uTime * 0.75) * sin(p.z * 1.5 + uTime * 0.75) * 0.2;
  for (float i = 1.0; i <= 4.0; i++) e -= abs(cnoise(vec3(p.xz * 3.0 * i, uTime * 0.2)) * 0.15 / i);
  for (int i = 0; i < ${RIPPLES}; i++) {
    float age = uRipples[i].z, d = distance(p.xz, uRipples[i].xy) - age * 1.1;
    e += 0.11 * sin(d * 14.0) * exp(-d * d * 9.0) * exp(-age * 1.3) * smoothstep(0.0, 0.15, age);
  }
  p.y += e;
  vElevation = e;
  vWorld = p.xyz;
  gl_Position = projectionMatrix * viewMatrix * p;
}`;

export const seaFragment = /* glsl */ `
varying float vElevation;
varying vec3 vWorld;
uniform vec3 uDeep;
uniform vec3 uCrest;
void main() {
  float m = (vElevation + 0.08) * 5.0;
  float d = distance(vWorld, cameraPosition);
  vec3 c = mix(uDeep, uCrest, m) * (1.0 - 0.6 * smoothstep(8.0, 15.0, d));
  if (cameraPosition.y < vWorld.y) c = mix(vec3(0.0, 0.05, 0.28), vec3(0.25, 0.68, 1.0), clamp(m * 0.45 + 0.45, 0.0, 1.0)) * exp(-d * 0.24);
  gl_FragColor = vec4(max(c, 0.0), 1.0);
}`;

export const worldVertex = /* glsl */ `
varying vec3 vWorld;
varying vec2 vUv;
void main() { vec4 p = modelMatrix * vec4(position, 1.0); vWorld = p.xyz; vUv = uv; gl_Position = projectionMatrix * viewMatrix * p; }`;

/** Pool floor: tiles, moving light, the black line, and the line AquaEcho puts in its place. */
export const floorFragment = /* glsl */ `
varying vec3 vWorld;
uniform float uTime, uTravel, uLine, uGuide;
float caustic(vec2 uv) {
  vec2 p = mod(uv * 6.28318, 6.28318) - 250.0, i = p;
  float c = 1.0;
  for (int n = 0; n < 4; n++) {
    float t = uTime * 0.55 * (1.0 - 3.5 / float(n + 1));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + t) / 0.005), p.y / (cos(i.y + t) / 0.005)));
  }
  return pow(abs(1.17 - pow(c / 4.0, 1.4)), 8.0);
}
void main() {
  vec2 q = vec2(vWorld.x, vWorld.z - uTravel);
  float d = distance(vWorld, cameraPosition);
  vec2 g = abs(fract(q / 0.4) - 0.5) * 0.4, w = fwidth(q) * 1.2 + 0.004;
  float tile = 1.0 - smoothstep(0.0, w.x, 0.2 - g.x) * smoothstep(0.0, w.y, 0.2 - g.y);
  vec3 c = vec3(0.01, 0.10, 0.42) + vec3(0.03, 0.14, 0.40) * tile * exp(-d * 0.25);
  c += vec3(0.10, 0.42, 0.85) * min(caustic(q * 0.32), 1.0) * 0.8;
  float x = abs(vWorld.x);
  c = mix(c, vec3(0.0, 0.004, 0.02), (1.0 - smoothstep(0.13, 0.15, x)) * uLine);
  c *= exp(-d * 0.17);
  float run = 0.75 + 0.25 * sin(q.y * 3.0);
  c += vec3(1.0, 0.83, 0.0) * uGuide * ((1.0 - smoothstep(0.035, 0.06, x)) + 0.35 * exp(-x * 5.0)) * run * exp(-d * 0.10);
  gl_FragColor = vec4(c, 1.0);
}`;

export const rayFragment = /* glsl */ `
varying vec2 vUv;
uniform float uTime, uSeed, uPower;
void main() {
  float side = smoothstep(0.0, 0.5, vUv.x) * smoothstep(1.0, 0.5, vUv.x);
  float a = side * side * pow(vUv.y, 1.6) * (0.55 + 0.45 * sin(uTime * 0.5 + uSeed * 7.0));
  gl_FragColor = vec4(vec3(0.12, 0.42, 1.0) * a * 0.32 * uPower, 1.0);
}`;

/** Specks in the water, and bubbles that rise. */
export const speckVertex = /* glsl */ `
attribute float aSeed;
uniform float uTime, uTravel, uScale, uRise;
uniform vec3 uBox;
varying float vA;
void main() {
  vec3 p = position;
  p.y += uTime * uRise * (0.4 + aSeed);
  p.z += uTravel * 0.8;
  p.x += sin(uTime * (0.6 + aSeed) + aSeed * 40.0) * 0.06;
  p = (fract(p / uBox) - 0.5) * uBox;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vec4 v = viewMatrix * w;
  vA = smoothstep(0.05, -0.35, w.y) * smoothstep(0.2, 1.0, -v.z) * exp(v.z * 0.16) * (0.35 + 0.65 * aSeed);
  gl_PointSize = uScale * (0.4 + aSeed) / max(-v.z, 0.3);
  gl_Position = projectionMatrix * v;
}`;
export const speckFragment = /* glsl */ `
varying float vA;
uniform float uHollow;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = mix(exp(-r * r * 4.0), smoothstep(0.55, 0.85, r) + 0.25, uHollow) * (1.0 - smoothstep(0.85, 1.0, r));
  gl_FragColor = vec4(vec3(0.45, 0.78, 1.0) * a * vA, 1.0);
}`;

/** The swimmer is drawn as points of light over a dark solid body, brightest at the edges. */
export const bodyVertex = /* glsl */ `
uniform float uSize;
varying float vRim;
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vec3 n = normalize(mat3(modelMatrix) * normal);
  vRim = 1.0 - abs(dot(n, normalize(cameraPosition - w.xyz)));
  vWorld = w.xyz;
  vec4 v = viewMatrix * w;
  gl_PointSize = uSize / max(-v.z, 0.3);
  gl_Position = projectionMatrix * v;
}`;
export const bodyFragment = /* glsl */ `
varying float vRim;
varying vec3 vWorld;
uniform float uTime;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  float sweep = exp(-pow(fract(vWorld.z * 0.35 - uTime * 0.22) - 0.5, 2.0) * 90.0);
  vec3 c = mix(vec3(0.10, 0.34, 0.95), vec3(0.72, 0.92, 1.0), clamp(pow(vRim, 1.8) + sweep * 0.7, 0.0, 1.0));
  gl_FragColor = vec4(c * (1.0 - r * r * 0.6), 1.0);
}`;
export const skinFragment = /* glsl */ `
varying float vRim;
varying vec3 vWorld;
void main() { gl_FragColor = vec4(mix(vec3(0.004, 0.03, 0.14), vec3(0.08, 0.40, 1.0), pow(vRim, 3.0)), 1.0); }`;

export const RINGS = 6;
/** A cue, seen. Each pulse sends out one ring, as thick as the pulse is long. */
export const ringFragment = /* glsl */ `
varying vec2 vUv;
uniform vec2 uRings[${RINGS}]; // seconds since the pulse began, length of the pulse
void main() {
  float r = length(vUv - 0.5) * 2.0, a = 0.0;
  for (int i = 0; i < ${RINGS}; i++) {
    float age = uRings[i].x, front = age * 0.75, back = max(age - uRings[i].y, 0.0) * 0.75;
    if (age < 0.0) continue;
    a += smoothstep(back - 0.02, back, r) * (1.0 - smoothstep(front - 0.01, front + 0.01, r)) * pow(max(1.0 - r, 0.0), 1.3) * (0.18 + 0.82 * pow(0.5 + 0.5 * cos((r - front) * 75.0), 3.0)) * step(age, 3.0);
  }
  gl_FragColor = vec4(vec3(1.0, 0.83, 0.0) * min(a, 1.0) * 0.9, 1.0);
}`;
