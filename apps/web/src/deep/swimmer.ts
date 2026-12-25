import * as THREE from 'three';
import { bodyFragment, bodyVertex, skinFragment } from './shaders';

/** Cross-sections along a limb: how far along it is, then its half-width and half-depth, in metres. */
type Profile = [along: number, wide: number, deep: number][];

const at = (p: Profile, t: number): [number, number, number] => {
  const x = t * (p.length - 1), i = Math.min(Math.floor(x), p.length - 2), f = x - i, s = f * f * (3 - 2 * f);
  const a = p[i]!, b = p[i + 1]!;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s];
};

/** Limbs point along -z from their joint, which is where a swimmer's head points too. */
function skin(p: Profile) {
  const rings = 28, sides = 20, pos: number[] = [], index: number[] = [];
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= sides; j++) {
    const [z, w, d] = at(p, i / rings), a = (j / sides) * Math.PI * 2;
    pos.push(Math.cos(a) * w, Math.sin(a) * d, -z);
    if (i < rings && j < sides) { const k = i * (sides + 1) + j, n = k + sides + 1; index.push(k, n, k + 1, n, n + 1, k + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function dust(p: Profile, perMetre: number) {
  const long = p.at(-1)![0] - p[0]![0], n = Math.round(Math.abs(long) * perMetre * (Math.max(...p.map((s) => s[1])) / 0.06));
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const [z, w, d] = at(p, Math.random()), a = Math.random() * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), l = Math.hypot(c / w, s / d);
    pos.set([c * w * 1.02, s * d * 1.02, -z], i * 3);
    nor.set([c / w / l, s / d / l, 0], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return g;
}

const TORSO: Profile = [[-0.1, 0.02, 0.02], [-0.04, 0.13, 0.085], [0.06, 0.155, 0.1], [0.2, 0.128, 0.088], [0.36, 0.165, 0.112], [0.48, 0.185, 0.105], [0.55, 0.14, 0.075], [0.6, 0.06, 0.055], [0.68, 0.052, 0.052]];
const HEAD: Profile = [[-0.05, 0.03, 0.04], [0, 0.066, 0.082], [0.07, 0.08, 0.102], [0.14, 0.074, 0.092], [0.19, 0.045, 0.055], [0.205, 0.005, 0.005]];
const UPPER_ARM: Profile = [[-0.05, 0.02, 0.02], [0, 0.056, 0.056], [0.1, 0.05, 0.048], [0.22, 0.041, 0.041], [0.3, 0.036, 0.036]];
const FOREARM: Profile = [[-0.03, 0.03, 0.03], [0.06, 0.041, 0.038], [0.16, 0.033, 0.029], [0.25, 0.024, 0.02], [0.3, 0.038, 0.014], [0.38, 0.036, 0.011], [0.44, 0.006, 0.005]];
const THIGH: Profile = [[-0.06, 0.04, 0.04], [0.02, 0.083, 0.088], [0.18, 0.074, 0.076], [0.34, 0.056, 0.056], [0.44, 0.048, 0.05]];
const SHIN: Profile = [[-0.03, 0.04, 0.044], [0.1, 0.052, 0.056], [0.22, 0.042, 0.044], [0.38, 0.028, 0.03], [0.44, 0.032, 0.032]];
const FOOT: Profile = [[-0.05, 0.02, 0.025], [0, 0.034, 0.034], [0.1, 0.042, 0.022], [0.2, 0.034, 0.011], [0.23, 0.008, 0.005]];

export function createSwimmer(detail: number) {
  const dots = new THREE.ShaderMaterial({ vertexShader: bodyVertex, fragmentShader: bodyFragment, uniforms: { uSize: { value: 12 }, uTime: { value: 0 } } });
  const solid = new THREE.ShaderMaterial({ vertexShader: bodyVertex, fragmentShader: skinFragment, uniforms: { uSize: { value: 1 } }, side: THREE.DoubleSide });
  const limb = (p: Profile, parent: THREE.Object3D, x: number, y: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.add(new THREE.Mesh(skin(p), solid), new THREE.Points(dust(p, 6200 * detail), dots));
    parent.add(g);
    return g;
  };
  const root = new THREE.Group(), hips = new THREE.Group();
  root.add(hips);
  root.scale.setScalar(1.25);
  const torso = limb(TORSO, hips, 0, 0, 0);
  const head = limb(HEAD, torso, 0, 0.01, -0.68);
  const arms = [1, -1].map((side) => {
    const upper = limb(UPPER_ARM, torso, side * 0.185, 0, -0.5), fore = limb(FOREARM, upper, 0, 0, -0.3);
    return { side, upper, fore };
  });
  const legs = [1, -1].map((side) => {
    const thigh = limb(THIGH, hips, side * 0.085, 0, 0.02), shin = limb(SHIN, thigh, 0, 0, -0.44), foot = limb(FOOT, shin, 0, 0, -0.44);
    return { side, thigh, shin, foot };
  });
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.011, 10, 28), new THREE.MeshBasicMaterial({ color: '#ffd400', toneMapped: false }));
  band.scale.y = 0.85;
  band.position.z = -0.235;
  arms[1]!.fore.add(band);

  /** Front crawl. One turn of `t` is one full arm cycle. */
  const pose = (t: number) => {
    const w = t * Math.PI * 2;
    hips.rotation.z = Math.sin(w) * 0.5;
    head.rotation.z = -Math.sin(w) * 0.4;
    head.rotation.x = -0.12;
    for (const { side, upper, fore } of arms) {
      // 0 reaches ahead, then the arm goes down, back, and over the top.
      const a = (((side > 0 ? w : w + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2), s = Math.sin(a);
      upper.rotation.set(-a, s < 0 ? side * s * 0.45 : 0, 0);
      fore.rotation.x = s > 0 ? -s * 0.75 : s * 1.9;
    }
    for (const { side, thigh, shin, foot } of legs) {
      const k = w * 3 + (side > 0 ? 0 : Math.PI);
      thigh.rotation.set(Math.sin(k) * 0.13, Math.PI + side * 0.03, 0);
      shin.rotation.x = 0.06 + 0.26 * Math.max(0, Math.sin(k - 1.1));
      foot.rotation.x = -0.05 + 0.16 * Math.sin(k - 1.6);
    }
  };
  return { root, pose, dots, wrist: (to: THREE.Vector3) => band.getWorldPosition(to) };
}
