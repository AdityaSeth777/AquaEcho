import { logo } from '@aquaecho/tokens';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RINGS, ringFragment, worldVertex } from './shaders';

const YELLOW = '#ffd400';

/** Turns a cue's on and off times into rings that spread and fade. */
export function createRings(size: number) {
  const uniforms = { uRings: { value: Array.from({ length: RINGS }, () => new THREE.Vector2(-1, 0)) } };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.ShaderMaterial({ vertexShader: worldVertex, fragmentShader: ringFragment, uniforms, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  let pulses: { at: number; long: number }[] = [];
  return {
    mesh,
    play(pattern: readonly number[], now: number) {
      let t = now;
      pulses = [];
      pattern.forEach((ms, i) => { if (i % 2 === 0) pulses.push({ at: t, long: ms / 1000 }); t += ms / 1000; });
      pulses.length = Math.min(pulses.length, RINGS);
    },
    /** Returns whether the watch is vibrating right now. */
    update(now: number) {
      uniforms.uRings.value.forEach((v, i) => { const p = pulses[i]; v.set(p ? now - p.at : -1, p?.long ?? 0); });
      return pulses.some((p) => now >= p.at && now < p.at + p.long);
    },
  };
}

export function createWatch() {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const metal = new THREE.MeshPhysicalMaterial({ color: '#8fa6c8', metalness: 1, roughness: 0.22, clearcoat: 0.6 });
  const rubber = new THREE.MeshPhysicalMaterial({ color: '#0b2a8c', roughness: 0.6, envMapIntensity: 0.45 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#000208', roughness: 0.05, metalness: 0, clearcoat: 1, envMapIntensity: 1.3 });
  body.add(new THREE.Mesh(new RoundedBoxGeometry(1.5, 1.8, 0.42, 8, 0.2), metal));
  const face = new THREE.Mesh(new RoundedBoxGeometry(1.36, 1.66, 0.08, 6, 0.04), glass);
  face.position.z = 0.2;
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 40), metal);
  crown.rotation.z = Math.PI / 2; crown.position.set(0.8, 0.35, 0);
  const button = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.42, 0.12, 4, 0.03), metal);
  button.position.set(0.76, -0.3, 0);
  body.add(face, crown, button);

  // The strap, curving round a wrist that is not there.
  const curve = new THREE.CatmullRomCurve3([[0, 0.82, 0.02], [0, 1.25, -0.12], [0, 1.45, -0.7], [0, 1.1, -1.4], [0, 0, -1.72], [0, -1.1, -1.4], [0, -1.45, -0.7], [0, -1.25, -0.12], [0, -0.82, 0.02]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const N = 90, W = 0.52, T = 0.055, pos: number[] = [], index: number[] = [];
  for (let i = 0; i <= N; i++) {
    const p = curve.getPointAt(i / N), t = curve.getTangentAt(i / N), n = new THREE.Vector3(0, -t.z, t.y);
    for (const [x, d] of [[-W, -T], [-W + 0.06, T], [W - 0.06, T], [W, -T]] as const) pos.push(x, p.y + n.y * d, p.z + n.z * d);
    if (i < N) for (let j = 0; j < 4; j++) { const a = i * 4 + j, b = i * 4 + ((j + 1) % 4); index.push(a, a + 4, b, b, a + 4, b + 4); }
  }
  const strap = new THREE.BufferGeometry();
  strap.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  strap.setIndex(index); strap.computeVertexNormals();
  rubber.side = THREE.DoubleSide;
  body.add(new THREE.Mesh(strap, rubber));

  // The screen shows only the line: straight ahead, or which way to steer.
  const lit = new THREE.MeshBasicMaterial({ color: YELLOW, toneMapped: false });
  const line = new THREE.Mesh(new THREE.BufferGeometry(), lit);
  line.position.z = 0.245;
  body.add(line);
  let shown = Number.NaN;
  const steer = (bend: number) => {
    if (Math.abs(bend - shown) < 0.004) return;
    shown = bend;
    const path = new THREE.CatmullRomCurve3([[0, -0.6], [0, -0.3], [bend * 0.18, 0], [bend * 0.36, 0.3], [bend * 0.42, 0.6]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
    line.geometry.dispose();
    line.geometry = new THREE.TubeGeometry(path, 40, 0.05, 10);
    line.geometry.scale(1, 1, 0.2);
  };
  steer(0);
  return { root, body, steer };
}

/** A swim drawn as one ribbon, there and back. Yellow is where the swimmer was off line. */
export function createLengths() {
  const LENGTHS = 6, LONG = 6, GAP = 0.62, points: THREE.Vector3[] = [], veered: number[] = [];
  const bumps: Record<number, [number, number]> = { 1: [0.55, 0.3], 3: [0.35, -0.24], 4: [0.7, 0.2] };
  for (let l = 0; l < LENGTHS; l++) for (let i = 0; i <= 60; i++) {
    const f = i / 60, b = bumps[l], off = b ? b[1] * Math.exp(-(((f - b[0]) / 0.12) ** 2)) : 0;
    const x = (l % 2 ? 0.5 - f : f - 0.5) * LONG;
    points.push(new THREE.Vector3(x, -l * 0.05, l * GAP + off));
    veered.push(Math.min(1, Math.abs(off) / 0.12));
  }
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const segments = 900, sides = 10, tube = new THREE.TubeGeometry(curve, segments, 0.062, sides);
  const colors: number[] = [], blue = new THREE.Color('#1257ff'), yellow = new THREE.Color(YELLOW), c = new THREE.Color();
  for (let i = 0; i <= segments; i++) {
    // The tube is spaced by distance, so find the nearest original point.
    const k = curve.getUtoTmapping(i / segments, 0) * (points.length - 1), n = Math.floor(k), f = k - n;
    c.lerpColors(blue, yellow, veered[n]! * (1 - f) + (veered[n + 1] ?? 0) * f);
    for (let j = 0; j <= sides; j++) colors.push(c.r, c.g, c.b);
  }
  tube.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const root = new THREE.Group();
  const ribbon = new THREE.Mesh(tube, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, envMapIntensity: 0.55 }));
  const wallMat = new THREE.MeshStandardMaterial({ color: '#0a2a86', roughness: 0.6, metalness: 0.2, transparent: true, opacity: 0.55 });
  for (const x of [-1, 1]) {
    const wall = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.5, LENGTHS * GAP + 0.5, 3, 0.03), wallMat);
    wall.position.set(x * (LONG / 2 + 0.16), -0.14, ((LENGTHS - 1) * GAP) / 2);
    root.add(wall);
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 32, 20), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }));
  root.add(ribbon, head);
  const total = tube.index!.count;
  return {
    root,
    draw(f: number) {
      const n = Math.max(1, Math.round(THREE.MathUtils.clamp(f, 0, 1) * segments));
      tube.setDrawRange(0, Math.min(total, n * sides * 6));
      curve.getPointAt(n / segments, head.position);
    },
  };
}

/** The logo, standing in the sea as a gate. Its shape comes from the one logo definition. */
export function createGate() {
  const root = new THREE.Group(), K = 1 / 62, floor = 408, middle = 256;
  const add = (shape: THREE.Shape, depth: number, material: THREE.Material) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 4, curveSegments: 64 });
    g.translate(0, 0, -depth / 2);
    root.add(new THREE.Mesh(g, material));
  };
  const white = new THREE.MeshPhysicalMaterial({ color: '#dfeaff', roughness: 0.25, metalness: 0.15, clearcoat: 1, emissive: '#16348c', emissiveIntensity: 0.35 });
  const echo = new THREE.MeshPhysicalMaterial({ color: '#1c74ff', roughness: 0.3, clearcoat: 1, envMapIntensity: 0.6, emissive: '#0f4dff', emissiveIntensity: 0.55 });
  for (const s of logo.strokes) {
    const arch = /^M\d+ \d+V(\d+)a(\d+)/.exec(s.d), bar = /^M(\d+) (\d+)H(\d+)/.exec(s.d), half = (s.width / 2) * K, shape = new THREE.Shape();
    if (arch) {
      const spring = (floor - Number(arch[1])) * K, r = Number(arch[2]) * K, foot = -0.8;
      shape.moveTo(r + half, foot); shape.lineTo(r + half, spring); shape.absarc(0, spring, r + half, 0, Math.PI, false);
      shape.lineTo(-r - half, foot); shape.lineTo(-r + half, foot); shape.lineTo(-r + half, spring);
      shape.absarc(0, spring, r - half, Math.PI, 0, true); shape.lineTo(r - half, foot); shape.closePath();
      add(shape, half < 0.3 ? 0.3 : 0.6, half < 0.3 ? echo : white);
    } else if (bar) {
      const l = (Number(bar[1]) - middle) * K, r = (Number(bar[3]) - middle) * K, y = (floor - Number(bar[2])) * K;
      shape.moveTo(l, y - half); shape.lineTo(r, y - half); shape.lineTo(r, y + half); shape.lineTo(l, y + half); shape.closePath();
      add(shape, 0.5, white);
    }
  }
  return root;
}

/** Floats along both lane ropes. They pass by as the swimmer moves. */
export function createRopes() {
  const PER = 90, STEP = 0.16, g = new THREE.CylinderGeometry(0.036, 0.036, 0.11, 18).rotateX(Math.PI / 2);
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.4 }), PER * 2);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  mesh.frustumCulled = false;
  for (let i = 0; i < PER * 2; i++) mesh.setColorAt(i, c.set(Math.floor((i % PER) / 5) % 2 ? '#dbe9ff' : '#1d55ff'));
  return {
    mesh,
    update(time: number, travel: number) {
      const shift = travel % (STEP * 10);
      for (let i = 0; i < PER * 2; i++) {
        const z = ((i % PER) - PER * 0.72) * STEP + shift;
        m.makeTranslation(i < PER ? -1.45 : 1.45, -0.27 + Math.sin(z * 1.7 - travel * 1.7 + time * 1.4) * 0.012, z);
        mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
