import { CUES } from '@aquaecho/core';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createOcean } from './ocean';
import { floorFragment, rayFragment, seaFragment, seaVertex, speckFragment, speckVertex, worldVertex } from './shaders';
import { createSwimmer } from './swimmer';
import { createGate, createLengths, createRings, createRopes, createWatch } from './things';

type V3 = [number, number, number];
/** `at` is a place on the page: 1.5 is halfway through the second section. `aside` moves the subject away from the words, `lift` moves it up. */
type Shot = { at: number; from: V3; to: V3; aside: number; lift?: number };

const WATCH_Z = -13, LENGTHS_Z = -26, GATE_Z = -46;
const SHOTS: Shot[] = [
  { at: 0.5, from: [0, 1.15, 5], to: [0, 1.15, 0], aside: 0 }, // The view from the original home page.
  { at: 0.9, from: [0, 0.75, 4.4], to: [0, 0.1, 0], aside: 0 },
  { at: 1.08, from: [0.9, -0.55, 3.5], to: [0, -0.75, -0.2], aside: 0.5 },
  { at: 1.2, from: [2.1, -0.95, 1.5], to: [0, -0.95, -0.35], aside: 1 },
  { at: 1.42, from: [1.5, -0.62, 2.4], to: [0, -1.1, -0.6], aside: 1 },
  { at: 1.56, from: [0.1, -0.42, 2.9], to: [0, -1.35, -0.7], aside: 1 },
  { at: 1.86, from: [-0.3, -0.45, 2.7], to: [0, -1.3, -0.8], aside: 1 },
  { at: 2.0, from: [-0.9, -0.9, -4], to: [0, -1.4, WATCH_Z], aside: 0.8 },
  { at: 2.3, from: [0.5, -1.35, WATCH_Z + 4.3], to: [0, -1.6, WATCH_Z], aside: 1 },
  { at: 2.75, from: [-0.6, -1.45, WATCH_Z + 4.1], to: [0, -1.6, WATCH_Z], aside: 1 },
  { at: 3.05, from: [2.5, -0.4, LENGTHS_Z + 9], to: [0, -2.2, LENGTHS_Z + 1.5], aside: 0.8 },
  { at: 3.45, from: [1.5, 0.9, LENGTHS_Z + 6.4], to: [0, -2.4, LENGTHS_Z + 1.6], aside: 1 },
  { at: 3.8, from: [-0.8, 1.3, LENGTHS_Z + 5.9], to: [0, -2.4, LENGTHS_Z + 1.6], aside: 1 },
  { at: 4.0, from: [0, -0.9, GATE_Z + 14], to: [0, 0.4, GATE_Z], aside: 0.3 },
  { at: 4.2, from: [0, 1.0, GATE_Z + 12.5], to: [0, 1.0, GATE_Z], aside: 0, lift: 0.1 },
  { at: 4.7, from: [0, 1.1, GATE_Z + 12], to: [0, 1.1, GATE_Z], aside: 0, lift: 0.2 },
];
/** With reduced motion the picture cuts between these instead of travelling. */
const STILLS = [0.5, 1.2, 1.62, 1.9, 2.5, 3.6, 4.6];

const { smoothstep, clamp, lerp } = THREE.MathUtils;
const paths = (['from', 'to'] as const).map((k) => new THREE.CatmullRomCurve3(SHOTS.map((s) => new THREE.Vector3(...s[k])), false, 'catmullrom', 0.25));

export type Deep = {
  /** No graphics card, so the processor draws the picture. Moving it would freeze the page. */
  weak: boolean;
  goTo: (place: number) => void; move: (on: boolean) => void; dispose: () => void;
};

function drawnByProcessor() {
  const gl = document.createElement('canvas').getContext('webgl2'), info = gl?.getExtension('WEBGL_debug_renderer_info');
  const name = info ? String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

/** One continuous world: sea, pool, watch, lengths, and back out to the sea. Throws if WebGL is not available. */
export function createDeep(canvas: HTMLCanvasElement, options: { still: boolean; seaOnly?: boolean; onTooSlow?: () => void }): Deep {
  const weak = drawnByProcessor(), small = weak || Math.min(innerWidth, innerHeight) < 600;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !small, powerPreference: 'high-performance' });
  let ratio = weak ? 0.5 : Math.min(devicePixelRatio, small ? 1.5 : 1.75);
  renderer.setClearColor('#02040b');
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(75, 1, 0.05, 90);

  const ocean = createOcean(small);
  scene.add(ocean.root);

  /** The same surface from underneath. */
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 20, small ? 220 : 340, small ? 220 : 340),
    new THREE.ShaderMaterial({
      vertexShader: seaVertex, fragmentShader: seaFragment, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 } },
    }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.frustumCulled = false;
  scene.add(sea);

  const murk = new THREE.FogExp2('#020a24', 0);
  scene.fog = murk;

  const world = options.seaOnly ? null : build();
  function build() {
    const room = new RoomEnvironment(), pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(room, 0.04).texture;
    scene.environmentIntensity = 0.7;
    room.dispose(); pmrem.dispose();
    const sun = new THREE.DirectionalLight('#9cc8ff', 2.4);
    sun.position.set(1, 3, 2);
    scene.add(sun);

    const pool = new THREE.Group();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 30), new THREE.ShaderMaterial({ vertexShader: worldVertex, fragmentShader: floorFragment, uniforms: { uTime: { value: 0 }, uTravel: { value: 0 }, uLine: { value: 1 }, uGuide: { value: 0 } } }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, -2.7, -5);
    const ropes = createRopes(), swimmer = createSwimmer(small ? 0.55 : 1), cue = createRings(2.6);
    swimmer.root.rotation.order = 'YXZ';
    pool.add(floor, ropes.mesh, swimmer.root, cue.mesh);

    const rays = [-3.4, -1.7, -0.5, 1.1, 2.6, 4].map((x, i) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5 + (i % 3) * 0.6, 4.4), new THREE.ShaderMaterial({ vertexShader: worldVertex, fragmentShader: rayFragment, uniforms: { uTime: { value: 0 }, uSeed: { value: i * 0.37 }, uPower: { value: 1 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      mesh.position.set(x, -1.9, -2.6 - (i % 3) * 1.3); mesh.rotation.z = -0.28;
      return mesh;
    });
    const beams = new THREE.Group(); beams.add(...rays); scene.add(beams);

    const specks = (n: number, box: V3, scale: number, rise: number, hollow: number) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => Math.random() * box[i % 3]!), 3));
      g.setAttribute('aSeed', new THREE.Float32BufferAttribute(Array.from({ length: n }, Math.random), 1));
      const p = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: speckVertex, fragmentShader: speckFragment, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, uniforms: { uTime: { value: 0 }, uTravel: { value: 0 }, uScale: { value: scale }, uRise: { value: rise }, uHollow: { value: hollow }, uBox: { value: new THREE.Vector3(...box) } } }));
      p.frustumCulled = false;
      scene.add(p);
      return p;
    };
    const motes = specks(small ? 500 : 1100, [12, 5, 14], 16, 0.02, 0), bubbles = specks(small ? 70 : 150, [7, 4, 9], 42, 0.32, 1);

    const watch = createWatch(), watchCue = createRings(9);
    watch.root.position.set(0, -1.6, WATCH_Z);
    watchCue.mesh.position.set(0, -1.6, WATCH_Z - 0.6);
    const lengths = createLengths();
    lengths.root.position.set(0, -2.4, LENGTHS_Z);
    const gate = createGate();
    gate.position.set(0, 0, GATE_Z);
    gate.traverse((o) => o.layers.enable(1));
    sun.layers.enable(1);
    const mirror = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    ocean.uniforms.uMirror.value = mirror.texture;
    scene.add(pool, watch.root, watchCue.mesh, lengths.root, gate);
    return { pool, floor, ropes, swimmer, cue, rays, beams, motes, bubbles, watch, watchCue, lengths, gate, mirror };
  }

  let time = 12, moving = !options.still && !weak, still = !moving, target = 0.5, place = 0.5, steer = 0, steerTo = 0, lastCue = -9, tapped = true, shake = 0;
  const pointer = new THREE.Vector2(), look = new THREE.Vector2(), lookAt = new THREE.Vector3(), wrist = new THREE.Vector3(), hitAt = new THREE.Vector3();

  /** Draws the gate upside down on its own. Seen through the same camera, that is its reflection. */
  function reflect({ gate, mirror }: NonNullable<typeof world>) {
    gate.scale.y = -1;
    camera.layers.set(1);
    renderer.setRenderTarget(mirror);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.setClearColor('#02040b', 1);
    camera.layers.set(0);
    gate.scale.y = 1;
  }

  function draw(dt: number) {
    time += dt;
    const p = place, u = sea.material.uniforms;
    u.uTime!.value = time;
    ocean.update(time, dt);

    let i = 0;
    while (i < SHOTS.length - 2 && p > SHOTS[i + 1]!.at) i++;
    const a = SHOTS[i]!, b = SHOTS[i + 1]!, f = clamp((p - a.at) / (b.at - a.at), 0, 1), along = (i + f) / (SHOTS.length - 1);
    paths[0]!.getPoint(along, camera.position);
    paths[1]!.getPoint(along, lookAt);
    look.lerp(pointer, 1 - Math.exp(-dt * 3));
    camera.position.x += look.x * 0.18; camera.position.y += look.y * 0.05;
    if (camera.position.y > 0.3) camera.position.y += Math.sin(time * 0.55) * 0.035;
    camera.lookAt(lookAt);
    if (camera.position.y > 0.3) camera.rotateZ(Math.sin(time * 0.38) * 0.008); // Afloat, barely.
    const { width: w, height: h } = size, wide = w > h * 1.05, aside = lerp(a.aside, b.aside, f), lift = lerp(a.lift ?? 0, b.lift ?? 0, f);
    if (!wide) camera.position.lerp(lookAt, -0.4 * aside); // A tall screen is narrow, so step back.
    // Beside the words on a wide screen, above them on a tall one.
    camera.setViewOffset(w, h, wide ? -w * 0.2 * aside : 0, h * (wide ? lift : lift * 1.3 + 0.2 * aside), w, h);
    const above = camera.position.y > 0.02 && (p < 2 || p > 3.86); // The lengths float in the dark, away from the sea.
    ocean.root.visible = above;
    ocean.uniforms.uEcho.value.set(0, p > 3 ? GATE_Z : -1.5, 1);
    sea.position.z = Math.round((camera.position.z - 5) / 0.5) * 0.5;

    sea.visible = !above;
    if (world) {
      const s = p - 1, travel = time * 0.95;
      const inPool = p > 0.7 && p < 2.15;
      world.pool.visible = world.beams.visible = inPool;
      murk.density = inPool ? 0.2 : 0;
      sea.visible = !above && (p < 2.3 || p > 3.86);
      if (inPool) {
        // Straight, then drifting left, then back on line.
        const drift = smoothstep(s, 0.4, 0.62) * (1 - smoothstep(s, 0.7, 0.88));
        const heading = smoothstep(s, 0.4, 0.5) * (1 - smoothstep(s, 0.54, 0.64)) - smoothstep(s, 0.7, 0.77) * (1 - smoothstep(s, 0.82, 0.89));
        const { root, pose, dots } = world.swimmer;
        root.position.set(-0.8 * drift, -1.0 + Math.sin(time * 2.6) * 0.02, 0);
        root.rotation.y = 0.42 * heading;
        pose(time * 0.42);
        dots.uniforms.uTime!.value = time;
        dots.uniforms.uSize!.value = size.height * ratio * 0.0058;
        world.swimmer.root.updateMatrixWorld();
        world.cue.mesh.position.copy(world.swimmer.wrist(wrist));
        world.cue.mesh.quaternion.copy(camera.quaternion);
        if (drift > 0.55 && s < 0.74 && time - lastCue > 2.4) { world.cue.play(CUES['veer-left'].pattern, time); lastCue = time; tapped = false; }
        if (s > 0.87 && !tapped) { world.cue.play(CUES['on-course'].pattern, time); tapped = true; }
        if (still && drift > 0.55) world.cue.play([700], time - 0.9);
        world.cue.update(time);
        const fl = world.floor.material.uniforms;
        fl.uTime!.value = time; fl.uTravel!.value = travel;
        fl.uLine!.value = 1 - smoothstep(s, 0.3, 0.42);
        fl.uGuide!.value = smoothstep(s, 0.42, 0.58) * (0.65 + 0.35 * smoothstep(s, 0.72, 0.9));
        world.ropes.update(time, travel);
        for (const r of world.rays) { r.material.uniforms.uTime!.value = time; r.material.uniforms.uPower!.value = smoothstep(p, 0.9, 1.15); }
      }
      for (const m of [world.motes, world.bubbles]) {
        m.visible = p > 0.85 && p < 4.1;
        m.position.set(camera.position.x * 0.5, -2, camera.position.z - 4);
        const mu = m.material.uniforms;
        mu.uTime!.value = time; mu.uTravel!.value = inPool ? travel : time * 0.1; mu.uScale!.value = (m === world.motes ? 0.016 : 0.045) * size.height * ratio;
      }
      const { watch, watchCue, lengths, gate } = world;
      watch.root.visible = watchCue.mesh.visible = p > 1.85 && p < 3.1;
      if (watch.root.visible) {
        shake = watchCue.update(time) && !still ? 1 : shake * Math.exp(-dt * 12);
        steer += (steerTo - steer) * (still ? 1 : 1 - Math.exp(-dt * 7));
        watch.steer(steer);
        watch.root.rotation.set(-0.1 + look.y * 0.12, -0.38 + Math.sin(time * 0.35) * 0.16 + look.x * 0.3, 0.06);
        watch.body.position.set(Math.sin(time * 95) * 0.022 * shake, Math.sin(time * 81) * 0.014 * shake + Math.sin(time * 0.8) * 0.04, 0);
        watchCue.mesh.quaternion.copy(camera.quaternion);
      }
      lengths.root.visible = p > 2.8 && p < 4.05;
      if (lengths.root.visible) { lengths.draw(smoothstep(p, 2.98, 3.62)); lengths.root.rotation.y = -0.3 + look.x * 0.06; }
      gate.visible = p > 3.85;
      ocean.uniforms.uMirrorOn.value = gate.visible && above ? 1 : 0;
      if (gate.visible && above) reflect(world);
    }
    renderer.render(scene, camera);
  }

  const size = { width: 1, height: 1 };
  const resize = () => {
    size.width = canvas.clientWidth || 1; size.height = canvas.clientHeight || 1;
    renderer.setPixelRatio(ratio);
    renderer.setSize(size.width, size.height, false);
    renderer.getDrawingBufferSize(ocean.uniforms.uScreen.value);
    world?.mirror.setSize(Math.ceil(ocean.uniforms.uScreen.value.x / 2), Math.ceil(ocean.uniforms.uScreen.value.y / 2));
    camera.aspect = size.width / size.height;
    // Keep the horizon as wide on a phone as the subject needs.
    camera.fov = camera.aspect < 0.8 ? 82 : 75;
    camera.updateProjectionMatrix();
    wake();
  };

  let frame = 0, last = 0, slow = 0, crawl = 0, asked = false, onScreen = true;
  const loop = (now: number) => {
    const gap = last ? (now - last) / 1000 : 1 / 60, dt = Math.min(gap, 0.05);
    last = now; frame = 0;
    place = still ? target : place + (target - place) * (1 - Math.exp(-dt * 5));
    if (Math.abs(target - place) < 0.0005) place = target;
    draw(moving ? dt : 0);
    // A slow device gets a softer picture rather than a stuttering one.
    slow = gap > 0.026 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 40 && ratio > 0.8) { slow = 0; ratio *= 0.8; resize(); }
    // Under ten frames a second the whole page suffers: soften it at once, then stop. Pressing play still works.
    crawl = gap > 0.1 ? crawl + 1 : Math.max(0, crawl - 0.5);
    if (crawl > 8 && moving && !asked) {
      crawl = 0;
      if (ratio > 0.5) { ratio = Math.max(0.5, ratio / 2); resize(); } else { moving = false; still = true; options.onTooSlow?.(); }
    }
    if (onScreen && !document.hidden && (moving || place !== target)) frame = requestAnimationFrame(loop); else last = 0;
  };
  const wake = () => { if (!frame && onScreen && !document.hidden) frame = requestAnimationFrame(loop); };

  let lastPoint = 0;
  const onPointer = (e: PointerEvent) => {
    if (!moving) return;
    pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
    // Touch the sea and it answers.
    if (camera.position.y < 0.1 || e.timeStamp - lastPoint < 110) return;
    const box = canvas.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera);
    const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitAt);
    if (hit && hit.distanceTo(camera.position) < 11) { ocean.touch(hit.x, hit.z); lastPoint = e.timeStamp; }
  };
  const onCue = (e: Event) => {
    const { id, pattern } = (e as CustomEvent<{ id: string; pattern: number[] }>).detail;
    world?.watchCue.play(pattern, still ? time - 0.5 : time);
    steerTo = id === 'veer-left' ? 1 : id === 'veer-right' ? -1 : 0;
    wake();
  };
  const seen = new IntersectionObserver(([e]) => { onScreen = e!.isIntersecting; wake(); });
  const watchSize = new ResizeObserver(resize);
  seen.observe(canvas); watchSize.observe(canvas);
  addEventListener('pointermove', onPointer, { passive: true });
  addEventListener('aquaecho-cue', onCue);
  document.addEventListener('visibilitychange', wake);

  return {
    weak,
    goTo(to) {
      const next = still ? STILLS.reduce((x, s) => (Math.abs(s - to) < Math.abs(x - to) ? s : x)) : clamp(to, 0.5, 4.7);
      if (next !== target) { target = next; wake(); } // Scrolling between stills has nothing to draw.
    },
    move(on) { asked = on; moving = on; still = !on; wake(); },
    dispose() {
      cancelAnimationFrame(frame); onScreen = false;
      seen.disconnect(); watchSize.disconnect();
      removeEventListener('pointermove', onPointer); removeEventListener('aquaecho-cue', onCue); document.removeEventListener('visibilitychange', wake);
      scene.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Points) { o.geometry.dispose(); for (const m of [o.material].flat() as THREE.Material[]) m.dispose(); } });
      scene.environment?.dispose();
      world?.mirror.dispose();
      renderer.dispose();
    },
  };
}
