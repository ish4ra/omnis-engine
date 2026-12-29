// Scene 2: a clean cutaway of skin and a vessel. Two fangs come down through the
// tissue into the vessel and release venom under pressure.
import * as THREE from 'three';
import { makeCells, makeLanes, makeSpin } from './cells.ts';
import { clamp, easeOut, fbm, hash, lerp, noise3, ridged, smooth, stream } from './noise.ts';
import { dots, makeLook, organic, vesselSkin, type Look } from './organic.ts';
import { AMBER_VENOM, EMERALD, makeDrops } from './venom.ts';
import { Path, tubeWall, wallMaterial, wallShape } from './vessel.ts';
import { makeLens, type World } from './world.ts';

const R = 2.75;
const SKIN = 5.1;
const HALF = 10;
const axisY = (x: number) => -0.35 + 0.28 * Math.sin(x * 0.42 + 0.6);

const rgb = (hex: string) => new THREE.Color(hex);
const TONES = { outer: rgb('#7A4A33'), skin: rgb('#C98263'), dermis: rgb('#D98E7C'), fibre: rgb('#F0BFA8'), fat: rgb('#E8A94B'), fatDeep: rgb('#A85A1E'), muscle: rgb('#7E1A1C'), muscleLight: rgb('#B93A33'), wall: rgb('#E08A7E') };

/** Distance to the nearest lobule centre and to its edge. */
function lobules(x: number, y: number) {
  let [d1, d2] = [9, 9];
  const [cx, cy] = [Math.floor(x), Math.floor(y)];
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const d = Math.hypot(cx + i + hash(cx + i, cy + j, 3) - x, cy + j + hash(cx + i, cy + j, 8) - y);
      if (d < d1) [d1, d2] = [d, d1];
      else if (d < d2) d2 = d;
    }
  return { d: d1, edge: d2 - d1 };
}

/** The cut face: outer skin, dermis with fibres, fat lobules, then muscle. */
function cutFace() {
  const [NX, NY] = [300, 400];
  const [top, bottom] = [SKIN, -10.5];
  const [pos, tone, index]: [Float32Array, Float32Array, number[]] = [new Float32Array((NX + 1) * (NY + 1) * 3), new Float32Array((NX + 1) * (NY + 1) * 3), []];
  const c = new THREE.Color();
  const inside: boolean[] = [];
  for (let j = 0, k = 0; j <= NY; j++)
    for (let i = 0; i <= NX; i++, k++) {
      const x = lerp(-HALF, HALF, i / NX);
      const surface = SKIN + skinRelief(x, 0);
      const y = lerp(surface, bottom, j / NY);
      const depth = top - y;
      const warp = 0.28 * fbm(x * 0.55, y * 0.8, 1.2, 3);
      const d = depth + warp;
      let z = 0;
      if (d < 0.32) {
        c.copy(TONES.outer).lerp(TONES.skin, smooth(0.02, 0.3, d));
        z = 0.03 * noise3(x * 7, y * 7, 2);
      } else {
        const fibre = ridged(x * 0.8 + 1.5 * fbm(x * 0.6, y, 4, 2), y * 3.6, 5, 3);
        c.copy(TONES.dermis).lerp(TONES.fibre, smooth(0.55, 0.95, fibre) * 0.75).lerp(TONES.skin, 0.3 * smooth(1.2, 0.3, d));
        z = 0.1 * smooth(0.4, 1, fibre);
      }
      // Fat between the dermis and the vessel, and in pockets below it.
      const fat = Math.max(smooth(1.2, 1.5, d) * smooth(3.4, 2.7, d), smooth(0.12, 0.34, fbm(x * 0.32 + 7, y * 0.32, 2.2, 2)) * smooth(6.6, 7.4, d));
      if (fat > 0.01) {
        const l = lobules(x * 1.75, y * 2.1);
        const dome = smooth(0, 0.42, l.edge);
        const f = new THREE.Color().copy(TONES.fatDeep).lerp(TONES.fat, dome);
        c.lerp(f, fat);
        z = lerp(z, 0.02 + 0.26 * Math.sqrt(dome) * (1 - l.d * 0.4), fat);
      }
      const muscle = smooth(5.6, 6.4, d) * (1 - fat);
      if (muscle > 0.01) {
        const strand = ridged(x * 0.22, y * 2.1 + 0.7 * Math.sin(x * 0.35), 9, 3);
        c.lerp(new THREE.Color().copy(TONES.muscle).lerp(TONES.muscleLight, smooth(0.3, 0.95, strand)), muscle);
        z = lerp(z, 0.24 * smooth(0.1, 0.95, strand), muscle);
      }
      const gap = Math.abs(y - axisY(x));
      const edge = R * wallShape(x + 16, 0, 4, 0.05);
      // The vessel's own thick, pale wall.
      const rim = smooth(edge + 0.62, edge + 0.42, gap);
      if (rim > 0) {
        const layer = 0.5 + 0.5 * Math.sin((gap - edge) * 34 + 2 * noise3(x * 1.5, gap * 3, 1));
        c.lerp(new THREE.Color().copy(TONES.wall).lerp(TONES.muscleLight, 0.55 * layer), rim);
        z = lerp(z, 0.16 + 0.05 * layer, rim);
      }
      inside.push(gap < edge - 0.02);
      pos.set([x, y, z], k * 3);
      c.toArray(tone, k * 3);
    }
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      const a = j * (NX + 1) + i;
      if (inside[a] || inside[a + 1] || inside[a + NX + 1] || inside[a + NX + 2]) continue;
      index.push(a, a + NX + 1, a + 1, a + 1, a + NX + 1, a + NX + 2);
    }
  return finish(pos, tone, index);
}
function finish(pos: Float32Array, tone: Float32Array, index: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aTone', new THREE.BufferAttribute(tone, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function skinRelief(x: number, z: number) {
  const plate = lobules(x * 1.5 + 20, z * 1.5);
  return 0.16 * fbm(x * 0.35, z * 0.35, 6, 3) + 0.05 * smooth(0, 0.3, plate.edge) + 0.03 * noise3(x * 5, z * 5, 1);
}
function skinTop() {
  const [NX, NZ, DEEP] = [240, 130, 13];
  const pos = new Float32Array((NX + 1) * (NZ + 1) * 3);
  const tone = new Float32Array(pos.length);
  const index: number[] = [];
  const c = new THREE.Color();
  for (let j = 0, k = 0; j <= NZ; j++)
    for (let i = 0; i <= NX; i++, k++) {
      const [x, z] = [lerp(-HALF, HALF, i / NX), -DEEP * (j / NZ) ** 1.4];
      const plate = lobules(x * 1.5 + 20, z * 1.5);
      pos.set([x, SKIN + skinRelief(x, z), z], k * 3);
      c.copy(TONES.outer).lerp(TONES.skin, 0.25 + 0.6 * smooth(0, 0.24, plate.edge)).toArray(tone, k * 3);
      if (i < NX && j < NZ) index.push(k, k + 1, k + NX + 1, k + 1, k + NX + 2, k + NX + 1);
    }
  return finish(pos, tone, index);
}

// ---------- fangs ----------
const FANG = new THREE.CatmullRomCurve3([[-1.75, 10.5, 0], [-1.7, 8.2, 0], [-1.35, 5.6, 0], [-0.72, 3.1, 0], [0.28, 0.75, 0]].map((p) => new THREE.Vector3(...(p as [number, number, number]))));
/** Width along the fang, 0 at the root and 1 at the tip: full, then needle sharp. */
const fangWidth = (u: number) => 0.8 * (1 - u ** 2.3) ** 0.8 + 0.012;

function fangGeometry() {
  const [N, M] = [170, 44];
  const f = FANG.computeFrenetFrames(N, false);
  const [pos, uv, index]: [Float32Array, Float32Array, number[]] = [new Float32Array((N + 1) * (M + 1) * 3), new Float32Array((N + 1) * (M + 1) * 2), []];
  const [side, out] = [new THREE.Vector3(), new THREE.Vector3(0, 0, 1)];
  for (let i = 0, k = 0; i <= N; i++) {
    const u = i / N;
    const p = FANG.getPointAt(u);
    side.crossVectors(f.tangents[i]!, out).normalize();
    for (let j = 0; j <= M; j++, k++) {
      const a = (j / M) * Math.PI * 2;
      // A faint groove runs down the front, over the venom canal.
      const front = Math.exp(-(((a - Math.PI / 2) / 0.2) ** 2));
      const w = fangWidth(u) * (1 + 0.018 * noise3(Math.cos(a) * 3, Math.sin(a) * 3, u * 26)) * (1 - 0.13 * front * smooth(0.15, 0.4, u));
      const [c, s] = [Math.cos(a) * w, Math.sin(a) * w * 0.9];
      pos.set([p.x + side.x * c, p.y + side.y * c, p.z + s], k * 3);
      uv.set([a, u], k * 2);
      if (i < N && j < M) index.push(k, k + M + 1, k + 1, k + 1, k + M + 1, k + M + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
/** The fleshy sheath that folds back around each fang. */
function sheathGeometry() {
  const [N, M] = [70, 60];
  const [pos, index]: [Float32Array, number[]] = [new Float32Array((N + 1) * (M + 1) * 3), []];
  const tone = new Float32Array(pos.length).fill(1);
  for (let i = 0, k = 0; i <= N; i++) {
    const u = i / N;
    const p = FANG.getPointAt(u * 0.36);
    for (let j = 0; j <= M; j++, k++) {
      const a = (j / M) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const fold = 0.1 * Math.sin(a * 9 + 3 * noise3(c, s, u * 2)) * smooth(0.3, 1, u) + 0.12 * fbm(c * 1.6, s * 1.6, u * 5, 3);
      const lip = 0.2 * Math.exp(-(((u - 0.9) / 0.07) ** 2));
      const w = (fangWidth(u * 0.36) + 0.62 * (1 - 0.45 * u) + lip) * (u > 0.93 ? lerp(1, 0.62, ((u - 0.93) / 0.07) ** 2) : 1) + fold * 0.6;
      pos.set([p.x + c * w, p.y - 0.14 * c * u, p.z + s * w], k * 3);
      if (i < N && j < M) index.push(k, k + 1, k + M + 1, k + 1, k + M + 2, k + M + 1);
    }
  }
  return finish(pos, tone, index);
}

function capillaries(look: Look) {
  const group = new THREE.Group();
  const rnd = stream(31);
  const mats = [organic(look, { color: '#B01418', deep: '#E0281C', rough: 0.18, gloss: 1, glow: new THREE.Color(0.05, 0.002, 0.002) }), organic(look, { color: '#6A1E4A', deep: '#8A2A5C', rough: 0.2, gloss: 1 })];
  const grow = (x: number, y: number, heading: number, width: number, left: number) => {
    const pts: THREE.Vector3[] = [];
    let a = heading;
    for (let i = 0; i < 9; i++) {
      pts.push(new THREE.Vector3(x, y, 0.16 + 0.08 * Math.sin(i * 1.3)));
      a += (rnd() - 0.5) * 0.95;
      x += Math.cos(a) * 0.42;
      y = clamp(y + Math.sin(a) * 0.3, 2.95, SKIN - 0.42);
      if (left && i > 2 && rnd() < 0.36) grow(x, y, a + (rnd() < 0.5 ? 0.9 : -0.9), width * 0.62, left - 1);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const g = new THREE.TubeGeometry(curve, 60, width, 9);
    const p = g.attributes.position!;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + 0.03 * noise3(p.getX(i) * 4, p.getY(i) * 4, 1));
    group.add(new THREE.Mesh(g, mats[rnd() < 0.72 ? 0 : 1]!));
  };
  for (let i = 0; i < 7; i++) grow(-7.5 + i * 2.3 + rnd(), 3.2 + rnd() * 1.1, rnd() < 0.5 ? 0.3 : 2.8, 0.085, 2);
  // Small veins across the muscle below.
  for (let i = 0; i < 5; i++) {
    const y = -5 - i * 0.95;
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, k) => new THREE.Vector3(-HALF + k * 2.5, y + 0.45 * noise3(k * 0.5, i * 3, 2), 0.26)));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 140, 0.035 + rnd() * 0.05, 9), mats[i % 2]!));
  }
  return group;
}

const DROPS = 2600;
const MIST = 420;
const STAB = 0.27; // share of the scene when the fangs arrive
const SPRAY = 0.33;

export function buildFangs(): World {
  const look = makeLook();
  look.uFog.value.set('#170608');
  look.uFogD.value = 0.013;
  look.uKeyFall.value = 0.006;
  look.uKeyCol.value.set(1, 0.9, 0.82).multiplyScalar(1.75);
  look.uFillCol.value.set(0.35, 0.16, 0.13);
  look.uBackCol.value.set(1, 0.3, 0.16).multiplyScalar(0.8);
  const camera = new THREE.PerspectiveCamera(33, 1080 / 1920, 0.5, 90);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#120507');

  // Soft light in the air above the skin.
  const air = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 60),
    new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vUv; void main() { float d = length((vUv - vec2(0.52, 0.56)) * vec2(1.5, 1.9)); gl_FragColor = vec4(mix(vec3(0.34, 0.075, 0.045), vec3(0.012, 0.006, 0.012), smoothstep(0.0, 0.42, d)), 1.0); }',
    }),
  );
  air.position.set(0, 6, -22);
  scene.add(air);

  const press = { value: 0 };
  const tissue = { color: '#FFFFFF', deep: new THREE.Color(0.95, 0.3, 0.2), toned: true, rough: 0.42, gloss: 0.75, through: 0.5 } as const;
  scene.add(new THREE.Mesh(cutFace(), organic(look, tissue)));
  // The skin dips under each fang.
  scene.add(new THREE.Mesh(skinTop(), organic(look, { ...tissue, rough: 0.7, gloss: 0.35, uniforms: { uPress: press }, vertHead: 'uniform float uPress;', vertBody: 'p.y -= uPress * 0.55 * (exp(-pow(p.x + 2.75, 2.0) * 1.6 - p.z * p.z) + exp(-pow(p.x - 0.45, 2.0) * 1.6 - p.z * p.z));' })));
  scene.add(capillaries(look));

  // The vessel behind the cut: its far half, and just enough more to tuck under the lips.
  const path = new Path(Array.from({ length: 17 }, (_, i) => [-16 + i * 2, axisY(-16 + i * 2), 0] as [number, number, number]));
  const zero = Math.abs(path.side(1, 0).z) > 0.7 ? 0 : 1;
  const back = [0, 1, 2, 3].map((q) => (q * Math.PI) / 2).find((a) => path.side(1, a).z < -0.7) ?? zero;
  scene.add(new THREE.Mesh(tubeWall(path, { radius: R, seed: 4, folds: 0.1, steps: 420, around: 110, from: back - Math.PI / 2 - 0.17, sweep: Math.PI + 0.34 }), wallMaterial(look, { skin: { map: vesselSkin(), repeat: [3, 2.2], bump: 0.2 }, gloss: 0.4, vertBody: 'p -= n * 0.05 * sin(p.x * 0.5 - uTime * 5.98);' })));

  // Glossy lips along both cut edges.
  const lip = organic(look, { color: '#E59A8C', deep: '#D8402C', rough: 0.2, gloss: 1.1 });
  for (const s of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 60 }, (_, i) => { const x = lerp(-HALF, HALF, i / 59); return new THREE.Vector3(x, axisY(x) + s * (R * wallShape(x + 16, 0, 4, 0.05) + 0.06), 0.1 + 0.05 * noise3(x * 1.3, s, 2)); }));
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 300, 0.17, 14), lip));
  }

  const SPAN = path.length;
  const p = new THREE.Vector3();
  const lanes = makeLanes(SPAN, R * 0.9, 21, 1.25, 0.34).filter((l) => path.at(1, l.radius, l.angle, p).z < 0.35);
  const cells = makeCells(look, camera, lanes.length, 22, {}, [13, 28]);
  const spin = makeSpin(lanes.length, 23);
  scene.add(cells.mesh);

  const fangs = new THREE.Group();
  const ivory = organic(look, {
    color: '#F4E6C4', deep: '#E8A860', rough: 0.14, gloss: 1.15, through: 0.7,
    fragBody: `// Growth lines, a warm root and a clear, slightly glassy tip.
      float grow = sin(vUv.y * 210.0 + 2.0 * sin(vUv.x * 3.0)) * 0.5 + 0.5;
      albedo *= mix(vec3(0.80, 0.52, 0.30), vec3(1.0), smoothstep(0.1, 0.5, vUv.y)) * (0.93 + 0.07 * grow);
      float bore = exp(-pow((vUv.x - 1.5708) / 0.42, 2.0)) * smoothstep(0.88, 0.90, vUv.y) * smoothstep(0.965, 0.945, vUv.y);
      albedo *= 1.0 - 0.9 * bore; glow += uVenom * (bore * 1.6 + 0.16 * exp(-pow((vUv.x - 1.5708) / 0.3, 2.0)) * smoothstep(0.3, 0.8, vUv.y));`,
    fragHead: 'uniform vec3 uVenom;',
    uniforms: { uVenom: { value: new THREE.Color(0, 0, 0) } },
  });
  const flesh = organic(look, { color: '#C4696A', deep: '#C8322A', rough: 0.2, gloss: 1.05, through: 0.8, side: THREE.DoubleSide });
  const [fangG, sheathG] = [fangGeometry(), sheathGeometry()];
  const places = [{ x: -1.35, z: 0.75 }, { x: 1.85, z: 0.55 }];
  for (const at of places) {
    const one = new THREE.Group();
    one.add(new THREE.Mesh(fangG, ivory), new THREE.Mesh(sheathG, flesh));
    one.position.set(at.x, 0, at.z);
    fangs.add(one);
  }
  scene.add(fangs);

  const rnd = stream(24);
  const venom = makeDrops(look, DROPS, 25);
  scene.add(venom.mesh);
  const drops = Array.from({ length: DROPS }, () => ({ fang: rnd() < 0.5 ? 0 : 1, born: rnd() ** 0.85, spread: Math.sqrt(rnd()), turn: rnd() * 6.28, twist: 4.5 + rnd() * 4, reach: 0.5 + rnd() * 0.7, size: 0.02 + rnd() ** 2.6 * 0.085, seed: rnd() * 50, sink: rnd() - 0.4 }));
  const mist = dots(look, MIST + 60);
  scene.add(mist.points);
  const clouds = Array.from({ length: MIST }, () => ({ ...drops[Math.floor(rnd() * DROPS)]!, born: rnd(), size: 0.7 + rnd() * 1.3, amber: rnd() < 0.3 }));

  const tip = FANG.getPointAt(0.955);
  const aim = FANG.getTangentAt(0.95).clone();
  const across = new THREE.Vector3(-aim.y, aim.x, 0);
  const place = (d: (typeof drops)[number], age: number, out: THREE.Vector3) => {
    const at = places[d.fang]!;
    // A jet that slows in the blood, winds into a spiral, and is carried away.
    const push = 1.9 * d.reach * (1 - Math.exp(-2.6 * age));
    const wide = d.spread * (0.05 + 1.4 * (1 - Math.exp(-1.1 * age)));
    const a = d.turn + d.twist * (1 - Math.exp(-0.55 * age)) * 1.5;
    const carry = 0.85 * Math.max(0, age - 0.12) ** 1.3;
    out.set(at.x + tip.x, tip.y, at.z).addScaledVector(aim, push).addScaledVector(across, Math.cos(a) * wide);
    out.z += Math.sin(a) * wide * 0.9 - 0.75 * (1 - Math.exp(-1.6 * age));
    out.x += carry;
    out.x += 0.3 * noise3(d.seed, age * 1.1, 1) * age;
    out.y += 0.42 * noise3(d.seed, age * 1.1, 9) * Math.min(1.5, age) - 0.25 * d.sink * age;
    // Stay inside the vessel.
    const dy = out.y - axisY(out.x);
    const far = Math.hypot(dy, Math.min(0, out.z)) / (R * 0.88);
    if (far > 0.7) out.y = axisY(out.x) + dy * ((0.7 + 0.3 * Math.tanh((far - 0.7) / 0.3)) / far);
    return out;
  };

  const lens = Object.assign(makeLens(), { blur: 0.34, bloom: 0.34, shafts: 0, exposure: 1.1 });
  const next = new THREE.Vector3();
  const heading = new THREE.Vector3();

  return {
    scene,
    camera,
    lens,
    update(frame, frames) {
      const time = frame / 30;
      const t = frame / Math.max(1, frames - 1);
      const seconds = frames / 30;
      look.uTime.value = time;
      const stab = smooth(0, STAB, t) ** 1.5;
      const recoil = 0.16 * Math.exp(-Math.max(0, t - STAB) * 26) * Math.sin(Math.max(0, t - STAB) * 90);
      fangs.position.set((1 - stab) * -1.1, (1 - stab) * 4.6 + recoil + 0.05 * Math.sin(time * 1.4), 0);
      press.value = smooth(0.09, 0.2, t) * (1 - 0.35 * smooth(STAB, STAB + 0.1, t));
      const jet = smooth(SPRAY - 0.03, SPRAY + 0.05, t);
      ivory.uniforms.uVenom!.value.set(0.06, 0.95, 0.35).multiplyScalar(jet * (1.1 + 0.2 * Math.sin(time * 9)));

      // Before the cells, which ask how far away the camera is.
      const go = easeOut(t, 2);
      const yaw = lerp(-0.42, 0.16, smooth(0, 1, t));
      const away = lerp(28.5, 19.5, smooth(0.05, 0.75, t)) - 1.2 * smooth(0.88, 1, t);
      const aimY = lerp(3.3, -1.05, smooth(0.02, 0.55, t));
      camera.position.set(Math.sin(yaw) * away + 0.2, aimY + 2.6 - go * 1.1, Math.cos(yaw) * away);
      camera.up.set(0, 1, 0);
      camera.lookAt(0.2 + 0.7 * smooth(0.4, 1, t), aimY, -0.4);
      lens.focus = away;

      const flow = time * 2.9 + 0.22 * Math.sin(time * 5.98);
      lanes.forEach((c, i) => {
        const wob = noise3(i * 1.7, time * 0.4, 5);
        path.at((c.offset + flow * c.speed) % SPAN, c.radius + wob * 0.2, c.angle + wob * 0.12, p);
        // Cells shy away from the fang tips and the jets.
        let push = 0;
        for (const at of places) {
          const [dx, dy] = [p.x - at.x - tip.x + 0.1, p.y - tip.y - fangs.position.y];
          push += Math.exp(-(dx * dx + dy * dy * 0.5) * 2.2) * stab;
        }
        p.z -= push * 1.1;
        cells.place(i, p, spin(i, time), c.size, 0);
      });
      cells.flush();

      const start = SPRAY * seconds;
      const window = seconds - start;
      drops.forEach((d, i) => {
        const born = start + d.born * window * 0.96;
        const age = time - born;
        if (age <= 0) return venom.place(i, p.set(0, -60, 0), heading.set(0, 1, 0), 0.0001);
        place(d, age, p);
        place(d, age + 0.03, next);
        const speed = heading.subVectors(next, p).length() / 0.03;
        heading.divideScalar(Math.max(1e-6, speed * 0.03));
        venom.place(i, p, heading, d.size * smooth(0, 0.12, age), 0.95 + Math.min(1.1, speed * 0.16));
      });
      venom.flush();
      clouds.forEach((d, i) => {
        const age = time - (start + d.born * window * 0.96);
        if (age <= 0) return mist.set(i, 0, -60, 0, 0, 0, 0, 0);
        place(d, age, p);
        const k = 0.11 * smooth(0, 0.3, age) * Math.exp(-age * 0.42);
        const c = d.amber ? AMBER_VENOM : EMERALD;
        mist.set(i, p.x, p.y, p.z, c.r * k, c.g * k, c.b * k, d.size * (0.6 + 0.5 * Math.min(2, age)));
      });
      for (let i = 0; i < 60; i++) {
        const at = places[i % 2]!;
        const k = jet * (i < 2 ? 1.1 : 0);
        mist.set(MIST + i, at.x + tip.x, tip.y + fangs.position.y, at.z + 0.15, 0.15 * k, 1.1 * k, 0.45 * k, 1.7);
      }
      mist.flush();

      look.uKey.value.set(-5, 9, 12);
      look.uFill.value.set(8, -4, 9);
      look.uBack.value.set(3, 0.5, -7);
      // The jet lights the vessel around it.
      look.uWave.value[0]!.set(1.3, -0.2, -0.6, 0.6);
      look.uWavePower.value[0] = 0.28 * jet;
      look.uWaveCol.value.set(0.16, 1, 0.4);
    },
  };
}
