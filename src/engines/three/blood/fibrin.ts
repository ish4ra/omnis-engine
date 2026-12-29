// Scene 4: fibrin threads weave a net across the artery and red cells pile into
// it, until everything sets as one dark clot. Scene 5 opens with the same clot
// falling apart once the clotting proteins are used up.
import * as THREE from 'three';
import { makeCells, makeSpin } from './cells.ts';
import { ball, blend, sculpt } from './implicit.ts';
import { clamp, easeOut, fbm, hash, lerp, noise3, smooth, stream } from './noise.ts';
import { dots, makeLook, organic, type Look } from './organic.ts';
import { Path, tubeWall, wallMaterial } from './vessel.ts';
import { makeLens, type World } from './world.ts';

const R = 5.6;
const MAIN = 78;
const FINE = 460;
/** Thin fibres wound round every main thread, so it reads as a cord. */
const PLY = 3;

type Strand = { curve: THREE.CatmullRomCurve3; birth: number; time: number; radius: number };

function weave(): Strand[] {
  const rnd = stream(91);
  const main: Strand[] = Array.from({ length: MAIN }, (_, i) => {
    const a = (i / MAIN) * Math.PI * 2 * 7.3 + rnd() * 0.7;
    const b = a + Math.PI + (rnd() - 0.5) * 1.9;
    const z = 0.9 - rnd() * 3.4;
    // Rooted well inside the wall, so no loose end ever shows.
    const root = R * 1.2;
    const [p, q] = [new THREE.Vector3(Math.cos(a) * root, Math.sin(a) * root, z), new THREE.Vector3(Math.cos(b) * root, Math.sin(b) * root, z + (rnd() - 0.5) * 1.6)];
    const curve = new THREE.CatmullRomCurve3(
      Array.from({ length: 8 }, (_, k) => {
        const u = k / 7;
        const v = p.clone().lerp(q, u);
        const loose = Math.sin(u * Math.PI);
        return v.add(new THREE.Vector3((rnd() - 0.5) * 1.05 * loose, (rnd() - 0.5) * 1.05 * loose, (rnd() - 0.5) * 0.9 * loose));
      }),
    );
    // The first few threads cross alone, then the net fills in faster and faster.
    return { curve, birth: 0.05 + 0.4 * (i / MAIN) ** 0.62, time: 0.075 + rnd() * 0.05, radius: 0.026 + rnd() ** 2 * 0.045 };
  });
  const ply = main.flatMap((s, i) =>
    Array.from({ length: PLY }, (_, k): Strand => {
      const wide = s.radius * 1.15 + 0.012;
      const pts = Array.from({ length: 34 }, (_, j) => {
        const u = j / 33;
        const a = u * 15 + (k / PLY) * Math.PI * 2 + i;
        // The cord frays where it grips the wall.
        const grip = smooth(0.2, 0.06, u) + smooth(0.8, 0.94, u);
        const loose = 1 + 1.6 * Math.max(0, noise3(i * 3.1, u * 5, k)) ** 2 + 6.5 * grip;
        return s.curve.getPoint(u).add(new THREE.Vector3(Math.cos(a) * wide * loose, Math.sin(a) * wide * loose, Math.cos(a + 1.2) * wide * loose));
      });
      return { curve: new THREE.CatmullRomCurve3(pts), birth: s.birth + 0.012 * (k + 1), time: s.time, radius: 0.013 + rnd() * 0.012 };
    }),
  );
  const fine: Strand[] = Array.from({ length: FINE }, () => {
    // Each fine thread bridges two main threads that pass near one another.
    const from = main[Math.floor(rnd() * MAIN)]!;
    const p = from.curve.getPoint(0.12 + rnd() * 0.76);
    let [best, near] = [99, p];
    let to = from;
    for (let k = 0; k < 26; k++) {
      const other = main[Math.floor(rnd() * MAIN)]!;
      const q = other.curve.getPoint(0.1 + rnd() * 0.8);
      const d = q.distanceTo(p);
      if (other !== from && d > 0.9 && d < best) [best, near, to] = [d, q, other];
    }
    const mid = p.clone().lerp(near, 0.5).add(new THREE.Vector3((rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5));
    return { curve: new THREE.CatmullRomCurve3([p, p.clone().lerp(mid, 0.55), mid, mid.clone().lerp(near, 0.5), near]), birth: Math.max(from.birth, to.birth) + 0.05 + rnd() * 0.16, time: 0.05 + rnd() * 0.04, radius: 0.009 + rnd() ** 2 * 0.021 };
  });
  return [...main, ...ply, ...fine];
}

/** Every thread in one mesh. aGrow: when it starts, how long it takes, place along it, thickness. */
function netGeometry(strands: Strand[]) {
  const parts = strands.map((s, i) => new THREE.TubeGeometry(s.curve, i < MAIN ? 80 : i < MAIN * (1 + PLY) ? 100 : 20, s.radius, i < MAIN ? 8 : 5));
  const count = parts.reduce((n, g) => n + g.attributes.position!.count, 0);
  const [pos, nor, uv, grow, index]: [Float32Array, Float32Array, Float32Array, Float32Array, number[]] = [new Float32Array(count * 3), new Float32Array(count * 3), new Float32Array(count * 2), new Float32Array(count * 4), []];
  let at = 0;
  parts.forEach((g, i) => {
    const s = strands[i]!;
    pos.set(g.attributes.position!.array, at * 3);
    nor.set(g.attributes.normal!.array, at * 3);
    uv.set(g.attributes.uv!.array, at * 2);
    for (let k = 0; k < g.attributes.uv!.count; k++) grow.set([s.birth, s.time, g.attributes.uv!.getX(k), s.radius], (at + k) * 4);
    for (const v of g.index!.array) index.push(v + at);
    at += g.attributes.position!.count;
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('aGrow', new THREE.BufferAttribute(grow, 4));
  out.setIndex(index);
  return out;
}

const LAYERS = 6;
const PER = 78;
type Trapped = { rest: THREE.Vector3; tilt: THREE.Quaternion; order: number; size: number; layer: number };
/** Where each cell ends up: spiral-packed layers against the net, no two in one place. */
function pile(): Trapped[] {
  const rnd = stream(92);
  return Array.from({ length: LAYERS * PER }, (_, i) => {
    const layer = Math.floor(i / PER);
    const k = i % PER;
    const r = Math.sqrt((k + 0.5) / PER) * (R - 0.5);
    const a = k * 2.39996 + layer * 1.1;
    const e = new THREE.Euler(Math.PI / 2 + (rnd() - 0.5) * 1.25, 0, (rnd() - 0.5) * 1.1);
    return {
      rest: new THREE.Vector3(Math.cos(a) * r + (rnd() - 0.5) * 0.18, Math.sin(a) * r + (rnd() - 0.5) * 0.18, -0.35 - layer * 0.86 + (rnd() - 0.5) * 0.34),
      tilt: new THREE.Quaternion().setFromEuler(e),
      order: clamp((layer + rnd() * 1.7 - 0.35) / (LAYERS + 0.9)),
      size: 0.53 + rnd() * 0.08,
      layer,
    };
  });
}

/** Jelly drawn tight over the front cells and up the wall. */
function gelGeometry(cells: Trapped[]) {
  const [RINGS, AROUND] = [120, 220];
  const front = cells.filter((c) => c.layer < 2);
  const [pos, index]: [Float32Array, number[]] = [new Float32Array((RINGS + 1) * (AROUND + 1) * 3), []];
  for (let i = 0, k = 0; i <= RINGS; i++)
    for (let j = 0; j <= AROUND; j++, k++) {
      const r = (i / RINGS) * (R + 0.9);
      const a = (j / AROUND) * Math.PI * 2;
      const [x, y] = [Math.cos(a) * r, Math.sin(a) * r];
      let lift = 0;
      for (const c of front) {
        const d2 = (c.rest.x - x) ** 2 + (c.rest.y - y) ** 2;
        if (d2 < 1.6) lift = Math.max(lift, (c.layer ? 0.1 : 0.42) * Math.exp(-d2 * 2.6) + 0.18 * (c.layer ? 0 : 1) * Math.exp(-d2 * 9));
      }
      const wall = 1.1 * smooth(R - 1.2, R + 0.9, r) ** 2;
      pos.set([x, y, -0.27 + lift * 0.95 + wall + 0.26 * fbm(x * 0.55, y * 0.55, 3, 3)], k * 3);
      if (i < RINGS && j < AROUND) index.push(k, k + AROUND + 1, k + 1, k + 1, k + AROUND + 1, k + AROUND + 2);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const BULGE = /* glsl */ `
  uniform float uLoad;
  vec3 bulge(vec3 p) {
    float k = max(0.0, 1.0 - dot(p.xy, p.xy) / ${(R * R).toFixed(2)});
    p.z += uLoad * k * 1.15 + 0.05 * uLoad * k * sin(uTime * 5.98);
    p.xy *= 1.0 - 0.045 * uLoad * k;
    return p;
  }`;
const bulgeZ = (x: number, y: number, load: number, time: number) => load * Math.max(0, 1 - (x * x + y * y) / (R * R)) * (1.15 + 0.05 * Math.sin(time * 5.98));

function knots(look: Look, strands: Strand[], load: THREE.IUniform, uGrow: THREE.IUniform, uFray: THREE.IUniform) {
  const bead = sculpt((x, y, z) => blend(blend(ball(x, y, z, 0.62), ball(x - 0.5, y + 0.16, z, 0.36), 0.4), ball(x + 0.42, y - 0.3, z + 0.1, 0.32), 0.4) + 0.06 * noise3(x * 4, y * 4, z * 4), [-1.2, -1.2, -1.2], [1.2, 1.2, 1.2], 0.15);
  const ends = strands.slice(MAIN * (1 + PLY));
  const mesh = new THREE.InstancedMesh(bead, net(look, load, uGrow, uFray, true), ends.length);
  const birth = new Float32Array(ends.length * 4);
  const rnd = stream(93);
  const m = new THREE.Matrix4();
  ends.forEach((s, i) => {
    const p = s.curve.getPoint(0);
    m.compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6)), new THREE.Vector3().setScalar(0.07 + rnd() ** 2 * 0.13));
    mesh.setMatrixAt(i, m);
    birth.set([s.birth - 0.02, 0.1, 0, 0.03], i * 4);
  });
  bead.setAttribute('aGrow', new THREE.InstancedBufferAttribute(birth, 4));
  mesh.frustumCulled = false;
  return mesh;
}

function net(look: Look, uLoad: THREE.IUniform, uGrow: THREE.IUniform, uFray: THREE.IUniform, bead = false) {
  return organic(look, {
    color: '#F0D9A6', deep: '#E0A040', glow: new THREE.Color(0.1, 0.068, 0.026), rough: 0.14, gloss: 1.15, through: 0.7,
    uniforms: { uLoad, uGrow, uFray },
    vertHead: `attribute vec4 aGrow; varying vec4 vGrow; uniform float uGrow, uFray; ${BULGE}`,
    vertBody: `vGrow = aGrow;
      float grown = clamp((uGrow - aGrow.x) / aGrow.y, 0.0, 1.0);
      ${
        bead
          ? 'p *= grown * (1.0 - uFray);'
          : `// Twisted fibres: thick and thin along the thread, tapering at the growing end.
      float lumps = 0.10 * sin(aGrow.z * 63.0 + aGrow.x * 90.0) + 0.07 * sin(aGrow.z * 141.0 + uv.y * 12.566);
      float taper = smoothstep(0.0, 0.10, grown - aGrow.z + step(0.999, grown) * 0.2);
      p += n * aGrow.w * (lumps - 0.75 * (1.0 - taper) - 0.5 * uFray);
      // Loose threads curl away once the net gives up.
      p += uFray * vec3(0.5 * sin(aGrow.x * 70.0 + aGrow.z * 6.0), 0.5 * cos(aGrow.x * 50.0 + aGrow.z * 5.0), 1.6 * aGrow.z);
      p = bulge(p);`
      }`,
    fragHead: 'varying vec4 vGrow; uniform float uGrow, uFray, uLoad;',
    fragBody: bead
      ? ''
      : `float grown = clamp((uGrow - vGrow.x) / vGrow.y, 0.0, 1.0);
      // Dissolving starts at scattered points and eats along each thread.
      float eaten = 0.5 + 0.5 * sin(vGrow.z * 17.0 + vGrow.x * 200.0) * cos(vGrow.z * 7.0 + vGrow.x * 90.0);
      if (vGrow.z > grown || eaten < uFray * 1.08 - 0.02) discard;
      float tipGlow = exp(-(grown - vGrow.z) * 26.0) * step(grown, 0.999);
      glow += vec3(1.9, 1.25, 0.4) * tipGlow + vec3(1.0, 0.45, 0.1) * exp(-(eaten - uFray) * 30.0) * step(0.02, uFray);
      // Bands along the fibre, as seen in an electron microscope.
      albedo *= 0.86 + 0.14 * sin(vGrow.z * 420.0);
      // Stained and shaded where it meets the wall.
      float base = smoothstep(4.3, 5.7, length(vP.xy));
      albedo = mix(albedo, vec3(0.32, 0.03, 0.02), base * 0.85);
      deep = mix(deep, vec3(0.4, 0.03, 0.02), base * 0.85);
      glow *= (1.0 + 1.3 * uLoad) * (1.0 - base);`,
  });
}

const HOLE = { x: 0.93, y: -0.37, z: 3.4 }; // direction in the wall, and place along it

export function buildFibrin(breaking = false): World & { anchor: THREE.Vector3 } {
  const look = makeLook();
  look.uKeyFall.value = 0.009;
  look.uKeyCol.value.setRGB(1, 0.9, 0.8).multiplyScalar(1.7);
  const camera = new THREE.PerspectiveCamera(50, 1080 / 1920, 0.2, 160);
  const scene = new THREE.Scene();
  scene.background = look.uFog.value;
  const path = new Path([[2.5, -1.5, -92], [1.2, 0.4, -60], [0, 0.4, -30], [0, 0, -10], [0, 0, 6], [0.2, 0, 24]]);
  const squeeze = { value: 0 };
  const tear = { value: 0 };
  scene.add(
    new THREE.Mesh(
      tubeWall(path, { radius: R * 1.06, seed: 12, folds: 0.2, steps: 460, around: 170 }),
      wallMaterial(look, {
        uniforms: { uSqueeze: squeeze, uTear: tear },
        vertHead: 'uniform float uSqueeze; varying vec3 vRaw;',
        vertBody: 'vRaw = p; p -= n * (0.12 * sin(p.z * 0.22 - uTime * 5.98) + uSqueeze * 0.5 * exp(-pow((p.z + 1.0) / 3.2, 2.0)));',
        fragHead: 'uniform float uTear, uSqueeze; varying vec3 vRaw;',
        fragBody: `// The lining reddens and swells where the net grips it.
        float grip = exp(-pow((vRaw.z + 0.9) / 2.1, 2.0)) * uSqueeze;
        glow += vec3(0.16, 0.014, 0.008) * grip * (0.4 + 0.9 * skin.z);
        if (uTear > 0.0) {
          // A small ragged gap in the lining.
          vec3 way = normalize(vec3(vRaw.xy, 0.0));
          float across = acos(clamp(dot(way.xy, vec2(${HOLE.x}, ${HOLE.y})), -1.0, 1.0)) * 5.6;
          float e = length(vec2(across, (vRaw.z - ${HOLE.z.toFixed(1)}) * 0.72)) + 0.16 * sin(atan(across, vRaw.z - ${HOLE.z.toFixed(1)}) * 7.0) + (skin.z - 0.5) * 0.35;
          float open = uTear * 1.75;
          if (e < open) discard;
          float lipEdge = exp(-(e - open) * 4.0) * uTear;
          albedo = mix(albedo, vec3(0.55, 0.05, 0.04), lipEdge);
          glow += vec3(0.5, 0.05, 0.02) * lipEdge;
        }`,
      }),
    ),
  );
  if (breaking) {
    // Tissue outside the vessel, seen through the gap.
    const beyond = new THREE.Mesh(sculpt((x, y, z) => 3.2 - Math.hypot(x, y * 0.9, z * 0.8) + 0.9 * fbm(x * 0.8, y * 0.8, z * 0.8, 3), [-4.4, -4.4, -4.4], [4.4, 4.4, 4.4], 0.22), organic(look, { color: '#C77058', deep: '#D8603A', glow: new THREE.Color(0.09, 0.022, 0.01), rough: 0.4, gloss: 0.6, side: THREE.DoubleSide }));
    beyond.position.set(HOLE.x * (R + 2.6), HOLE.y * (R + 2.6), HOLE.z);
    scene.add(beyond);
  }

  const strands = weave();
  const [uLoad, uGrow, uFray] = [{ value: 0 }, { value: 0 }, { value: 0 }];
  const web = new THREE.Mesh(netGeometry(strands), net(look, uLoad, uGrow, uFray));
  web.frustumCulled = false;
  scene.add(web, knots(look, strands, uLoad, uGrow, uFray));

  const trapped = pile();
  const PASSING = 130;
  const cells = makeCells(look, camera, trapped.length + PASSING, 94, { gloss: 1.05 });
  const spin = makeSpin(trapped.length + PASSING, 95);
  scene.add(cells.mesh);
  const rnd = stream(96);
  const passing = Array.from({ length: PASSING }, () => ({ r: Math.sqrt(rnd()) * 4.7, a: rnd() * 6.28, ahead: rnd() ** 0.9, size: 0.55 + rnd() * 0.12 }));
  const leaks = trapped.map((_, i) => hash(i, 3, 5) < 0.24);

  const gelAlpha = { value: 0 };
  const gel = new THREE.Mesh(
    gelGeometry(trapped),
    organic(look, {
      color: '#5E040B', deep: '#A3080C', glow: new THREE.Color(0.018, 0.0008, 0.0012), rough: 0.2, gloss: 0.5, through: 0.9, transparent: true,
      uniforms: { uLoad, uGel: gelAlpha },
      vertHead: BULGE,
      vertBody: 'p = bulge(p); p.z += 0.03 * sin(p.x * 2.2 + uTime * 1.9) * sin(p.y * 1.9 - uTime * 1.4);',
      fragHead: 'uniform float uGel;',
      fragBody: `// Sets from scattered patches until they meet.
        float patches = 0.5 + 0.25 * sin(vLocal.x * 1.7 + 1.0) * cos(vLocal.y * 1.5) + 0.25 * sin(vLocal.x * 0.9 - vLocal.y * 1.3);
        float set = smoothstep(patches - 0.16, patches + 0.16, uGel * 1.32 - 0.16);
        alpha = set * (0.8 + 0.19 * pow(1.0 - max(0.0, dot(n, v)), 1.4));`,
      side: THREE.DoubleSide,
    }),
  );
  gel.renderOrder = 5;
  scene.add(gel);

  const MOTES = 700;
  const light = dots(look, MOTES);
  scene.add(light.points);
  const motes = Array.from({ length: MOTES }, () => ({ r: Math.sqrt(rnd()) * 5, a: rnd() * 6.28, z: rnd(), size: 0.035 + rnd() ** 3 * 0.13, kind: rnd() }));

  const lens = Object.assign(makeLens(), { blur: 0.42, bloom: 0.24 });
  const [p, q, aim, hole] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(HOLE.x * R, HOLE.y * R, HOLE.z)];
  const anchor = new THREE.Vector3(1.5, 2.3, 0.6);
  const fog = new THREE.Color();

  return {
    scene,
    camera,
    lens,
    anchor,
    update(frame, frames) {
      const time = frame / 30 + (breaking ? 12 : 0);
      const t = clamp(frame / Math.max(1, frames - 1));
      const seconds = frames / 30;
      look.uTime.value = time;
      const set = breaking ? 1 - smooth(0.06, 0.42, t) : smooth(0.46, 0.88, t);
      const jam = breaking ? 1 - smooth(0.12, 0.6, t) : smooth(0.2, 0.86, t);
      uGrow.value = breaking ? 2 : t;
      uFray.value = breaking ? smooth(0.08, 0.72, t) * 1.05 : 0;
      uLoad.value = breaking ? 1 - 0.4 * smooth(0.1, 0.5, t) : smooth(0.2, 0.85, t) + 0.1 * Math.sin(time * 5.98) * smooth(0.3, 0.6, t) * (1 - set);
      squeeze.value = jam * 0.7;
      gelAlpha.value = set;
      tear.value = breaking ? smooth(0.22, 0.5, t) : 0;

      // Light and warmth from upstream die as the passage closes.
      fog.setRGB(lerp(0.42, 0.085, jam), lerp(0.055, 0.007, jam), lerp(0.032, 0.008, jam));
      look.uFog.value.copy(fog);
      look.uBackCol.value.setRGB(1, 0.3, 0.16).multiplyScalar(lerp(1.0, 0.35, jam));
      look.uBack.value.set(0, 0.3, -24);
      lens.sun.set(0, 0.4, -40);
      lens.shafts = lerp(0.42, 0.1, jam);
      lens.exposure = lerp(breaking ? 0.74 : 0.76, 1.32, jam);

      const yaw = breaking ? lerp(0.42, -0.3, smooth(0, 0.8, t)) : lerp(-0.3, 0.42, smooth(0, 1, t));
      const away = breaking ? lerp(15.8, 12, smooth(0, 0.7, t)) : lerp(15.5, 10.2, smooth(0, 0.5, t)) + 5.6 * smooth(0.52, 1, t);
      const lift = breaking ? 0.4 : lerp(-1.2, 0.4, smooth(0, 0.8, t));
      camera.position.set(Math.sin(yaw) * away * 0.34, lift + 0.2 * Math.sin(time * 0.7), 0.4 + Math.cos(yaw) * away);
      const turn = breaking ? smooth(0.12, 0.62, t) : 0;
      camera.position.x -= 2.6 * turn;
      camera.position.y += 1.1 * turn;
      aim.set(4.3 * turn, lerp(0.25, -1.7, turn), lerp(-0.5, 2.9, turn));
      camera.up.set(Math.sin(yaw * 0.16), Math.cos(yaw * 0.16), 0);
      camera.lookAt(aim);
      lens.focus = camera.position.distanceTo(aim) - 0.8;
      look.uKey.value.set(camera.position.x - 3.4, camera.position.y + 4.2, camera.position.z - 1.5);
      look.uFill.value.set(4.6, -3.4, 5);

      // How far the stream has moved. It slows as the net takes the load.
      const moved = (x: number) => seconds * (15 * x - 6.1 * x * x);
      const now = moved(t);
      trapped.forEach((c, i) => {
        const x = c.rest.x;
        const y = c.rest.y;
        if (!breaking) {
          const due = lerp(moved(0.13), moved(0.84), c.order);
          const left = due - now; // still to travel
          const arrived = Math.max(0, -left);
          const slam = 0.42 * Math.exp(-arrived * 0.7) * Math.sin(Math.min(arrived * 1.1, Math.PI));
          const wander = Math.min(1, Math.max(0, left) / 9);
          p.set(x + 0.8 * wander * noise3(i, left * 0.12, 1), y + 0.8 * wander * noise3(i, left * 0.12, 7), c.rest.z - Math.max(0, left) + slam);
          const hit = smooth(2.6, 0, left);
          p.z += bulgeZ(x, y, uLoad.value, time) * hit;
          q.copy(spin(i, Math.max(0, left) * 0.16 + 3)).slerp(c.tilt, hit * hit);
          const age = smooth(0, 9, arrived);
          cells.place(i, p, q, c.size, (0.3 + 0.38 * smooth(0.5, 0.95, t)) * age);
          return;
        }
        // Coming loose: outer and front cells first.
        const go = leaks[i] ? lerp(0.2, 0.92, hash(i, 1, 2)) : lerp(0.1, 0.5, clamp(0.6 * hash(i, 1, 2) + (c.layer / LAYERS) * 0.5));
        const free = Math.max(0, t - go) * seconds;
        p.set(x, y, c.rest.z + bulgeZ(x, y, uLoad.value, time));
        q.copy(c.tilt);
        if (free > 0) {
          const run = (leaks[i] ? 1.7 : 2.4) * free ** 1.7;
          if (leaks[i]) {
            // Drawn to the gap, through it, and out into the tissue.
            const u = clamp(run / 7);
            const swirl = Math.sin(u * Math.PI);
            const out = Math.max(0, run - 7);
            p.lerp(hole, u * u * (3 - 2 * u));
            p.y += 1.5 * (hash(i, 7, 7) - 0.5) * u;
            p.x += 0.9 * swirl * noise3(i, u * 2, 3) + HOLE.x * out * 0.4;
            p.y += 0.9 * swirl * noise3(i, u * 2, 8) + HOLE.y * out * 0.4 - 0.05 * out * out;
            p.z += 1.6 * swirl + 0.7 * noise3(i, 1, 4) * clamp(u * 2 - 1);
          } else p.set(p.x - 1.5 * free + 0.5 * free * noise3(i, free * 0.3, 1), p.y + 0.5 * free * noise3(i, free * 0.3, 7), p.z + run * 1.5);
          q.slerp(spin(i, free * 1.6), smooth(0, 1.4, free));
        }
        const near = smooth(3.6, 7, p.distanceTo(camera.position));
        cells.place(i, p, q, c.size * near, 0.68 * (1 - smooth(0, 1.6, free)));
      });
      passing.forEach((c, i) => {
        // Early traffic that still gets through before the net closes.
        const k = trapped.length + i;
        const z = breaking ? -60 + ((c.ahead * 60 + Math.max(0, t - 0.45) * seconds * 9) % 78) : lerp(-moved(0.17) - 2, 14, c.ahead) + now;
        const gone = breaking ? smooth(0.45, 0.6, t) : 1;
        p.set(Math.cos(c.a) * c.r, Math.sin(c.a) * c.r, z);
        cells.place(k, p, spin(k, time * 1.3), c.size * gone * smooth(1.4, 3.4, p.distanceTo(camera.position)) * (z > 22 ? 0 : 1) + 1e-4);
      });
      cells.flush();
      motes.forEach((m, i) => {
        const z = -26 + ((m.z * 44 + now * 0.7 + time * 0.5) % 44);
        const green = m.kind < 0.32;
        const k = 0.9 + 0.5 * Math.sin(time * 2 + i);
        light.set(i, Math.cos(m.a + time * 0.05) * m.r, Math.sin(m.a + time * 0.05) * m.r, z, (green ? 0.15 : 1.4) * k, (green ? 1.1 : 0.85) * k, (green ? 0.4 : 0.3) * k, m.size);
      });
      light.flush();
      anchor.set(1.7, 2.5, 0.5 + bulgeZ(1.7, 2.5, uLoad.value, time));
      void easeOut;
    },
  };
}
