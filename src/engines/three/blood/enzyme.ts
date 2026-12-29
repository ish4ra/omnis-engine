// Scene 3: venom enzymes meet the blood's own clotting proteins. Every strike
// switches a protein on and sends a ring of light across the vessel.
import * as THREE from 'three';
import { makeCells, makeLanes, makeSpin } from './cells.ts';
import { ball, blend, sculpt } from './implicit.ts';
import { clamp, easeOut, fbm, noise3, smooth, stream } from './noise.ts';
import { dots, makeLook, organic, WAVES, type Look } from './organic.ts';
import { Path, tubeWall, wallMaterial } from './vessel.ts';
import { makeLens, type World } from './world.ts';

/** A cut-gem protein: hard facets, a deep active cleft and small spurs. */
function enzymeGeometry(seed: number) {
  const base = new THREE.IcosahedronGeometry(1, 5);
  const p = base.attributes.position!;
  const v = new THREE.Vector3();
  const rnd = stream(seed);
  const spurs = Array.from({ length: 9 }, () => new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize());
  const cleft = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let r = 0.82 + 0.3 * noise3(v.x * 1.7 + seed, v.y * 1.7, v.z * 1.7) + 0.1 * noise3(v.x * 4.6, v.y * 4.6 + seed, v.z * 4.6);
    for (const s of spurs) r += 0.42 * Math.exp(-(1 - v.dot(s)) * 22);
    // The mouth that grips a clotting factor.
    const across = Math.abs(v.x * 0.9 + 0.25 * v.y);
    r -= 0.5 * smooth(0.25, 0.95, v.dot(cleft)) * Math.exp(-((across / 0.26) ** 2));
    p.setXYZ(i, v.x * r, v.y * r, v.z * r);
  }
  // Points are not shared between faces, so every facet keeps a hard edge.
  base.computeVertexNormals();
  return base;
}
/** A folded protein: a cluster of soft lobes with a rippled surface. */
function proteinGeometry(seed: number) {
  const rnd = stream(seed);
  const lobes = Array.from({ length: 11 }, () => {
    const d = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(0.35 + rnd() * 0.5);
    return [d.x * 1.25, d.y, d.z, 0.26 + rnd() * 0.24] as const;
  });
  return sculpt(
    (x, y, z) => lobes.reduce((d, [a, b, c, r]) => blend(d, ball(x - a, y - b, z - c, r), 0.22), 9) + 0.045 * Math.sin(x * 11 + 3 * noise3(x * 2, y * 2, z * 2)) * Math.sin(y * 10) + 0.05 * fbm(x * 3.2, y * 3.2, z * 3.2, 2),
    [-1.6, -1.45, -1.45],
    [1.6, 1.45, 1.45],
    0.062,
  );
}
/** A coiled ribbon wrapped round each protein: its helix. */
function helixGeometry(seed: number) {
  const rnd = stream(seed);
  const [a, b] = [rnd() * 6, rnd() * 6];
  const pts = Array.from({ length: 220 }, (_, i) => {
    const u = i / 219;
    const lat = (u - 0.5) * 2.5;
    const turn = u * 7.5 + a;
    const r = 1.12 + 0.085 * Math.sin(u * 230) + 0.08 * Math.sin(u * 9 + b);
    const wind = 0.085 * Math.cos(u * 230);
    return new THREE.Vector3(Math.cos(turn) * Math.cos(lat) * r * 1.15, Math.sin(lat) * r + wind, Math.sin(turn) * Math.cos(lat) * r);
  });
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 1100, 0.026, 6);
}

type Strike = { at: number; where: THREE.Vector3; from: THREE.Vector3; size: number; e: number; p: number; turn: number };
/** When, where and how large. The first is the hero, close and centred. */
const STRIKES: [number, [number, number, number], number][] = [
  [0.24, [0.25, 0.9, 0], 1.12],
  [0.4, [-2.3, 4.2, -5], 0.95],
  [0.5, [2.3, -2.4, -4.2], 0.95],
  [0.58, [2.9, 4.6, -8], 0.95],
  [0.66, [-2.9, -2.9, -7], 0.95],
  [0.73, [0.4, 6.0, -13], 1.0],
  [0.8, [-3.0, 0.8, -12], 1.2],
  [0.86, [3.2, 1.0, -13.5], 1.2],
];
const SPARKS = 90; // from each strike

function shockRing(look: Look) {
  return new THREE.ShaderMaterial({
    uniforms: { ...look, uAge: { value: 0 }, uPower: { value: 0 } },
    vertexShader: 'varying vec2 vP; varying vec3 vW; void main() { vP = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      uniform float uAge, uPower; varying vec2 vP;
      float band(float r, float at, float w) { float d = (r - at) / w; return exp(-d * d); }
      void main() {
        float r = length(vP), a = atan(vP.y, vP.x);
        float rough = 0.004 * sin(a * 9.0 + uAge * 7.0) + 0.003 * sin(a * 23.0 - uAge * 11.0);
        float at = 0.9 + rough;
        float c = band(r, at, 0.018) * 1.9 + band(r, at - 0.09, 0.05) * 0.5 + band(r, at * 0.72, 0.012) * 0.75 + band(r, at * 0.5, 0.01) * 0.35;
        c += smoothstep(0.35, 0.9, r) * step(r, at) * 0.05;
        vec3 col = mix(vec3(0.25, 1.0, 0.35), vec3(1.0, 0.8, 0.22), 0.5 + 0.5 * sin(a * 2.0 + r * 5.0));
        gl_FragColor = vec4(col * c * uPower, 1.0);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  });
}

export function buildEnzyme(): World & { anchor: THREE.Vector3 } {
  const look = makeLook();
  look.uFog.value.setRGB(0.24, 0.026, 0.024);
  look.uFogD.value = 0.04;
  look.uWaveCol.value.setRGB(0.62, 1, 0.2);
  look.uKeyCol.value.setRGB(1, 0.93, 0.8).multiplyScalar(1.7);
  look.uKeyFall.value = 0.012;
  const camera = new THREE.PerspectiveCamera(46, 1080 / 1920, 0.2, 150);
  const scene = new THREE.Scene();
  scene.background = look.uFog.value;
  const path = new Path([[0, 0, 22], [0, 0.2, 6], [0.4, 0.6, -12], [-1.4, 2.4, -32], [-6, 5, -56], [-14, 7, -78]]);
  scene.add(new THREE.Mesh(tubeWall(path, { radius: 7.6, seed: 8, folds: 0.26, steps: 420, around: 160 }), wallMaterial(look, { vertBody: 'p -= n * 0.14 * sin(p.z * 0.2 + uTime * 5.98);' })));

  const lanes = makeLanes(path.length, 6.9, 41, 3.1, 0.62).filter((l) => l.radius > 3.9);
  const cells = makeCells(look, camera, lanes.length, 42);
  const spin = makeSpin(lanes.length, 43);
  scene.add(cells.mesh);

  const enzymes = [51, 52, 53].map(enzymeGeometry);
  const proteins = [61, 62, 63].map(proteinGeometry);
  const helices = [71, 72, 73].map(helixGeometry);
  const gem = () =>
    organic(look, {
      color: '#027A3E', deep: '#05C257', glow: new THREE.Color(0.0, 0.3, 0.09), rough: 0.12, gloss: 1.15, through: 1.0,
      fragBody: `// Inner fire: brighter in the cleft and where facets turn away.
        float turnAway = 1.0 - max(0.0, dot(n, v));
        float cleft = smoothstep(0.15, 0.75, vLocal.z) * exp(-pow((vLocal.x * 0.9 + 0.25 * vLocal.y) / 0.24, 2.0));
        glow = glow * (0.15 + 4.2 * pow(turnAway, 3.0)) + vec3(0.75, 1.0, 0.18) * cleft * 1.3;`,
    });
  const gold = () => organic(look, { color: '#D99A1E', deep: '#C97C0A', glow: new THREE.Color(0, 0, 0), rough: 0.2, gloss: 1.15, through: 1.1, fragBody: 'float hollow = smoothstep(1.25, 0.5, length(vLocal)); albedo *= 1.0 - 0.7 * hollow; deep *= 1.0 - 0.6 * hollow; glow *= 0.12 + 1.5 * pow(1.0 - max(0.0, dot(n, v)), 2.0);' });

  const rnd = stream(44);
  const strikes: Strike[] = STRIKES.map(([at, where, size], i) => ({
    at, size, where: new THREE.Vector3(...where), e: i % 3, p: (i + 1) % 3, turn: rnd() * 6.28,
    from: i ? new THREE.Vector3(rnd() - 0.5, rnd() * 0.8 - 0.2, 0.35 + rnd() * 0.5).normalize() : new THREE.Vector3(-0.62, 0.62, 0.42).normalize(),
  }));
  const pairs = strikes.map((s) => {
    const enzyme = new THREE.Mesh(enzymes[s.e]!, gem());
    const protein = new THREE.Group();
    const [body, coil] = [gold(), gold()];
    coil.uniforms.uColor!.value.set('#FFC65A');
    protein.add(new THREE.Mesh(proteins[s.p]!, body), new THREE.Mesh(helices[s.p]!, coil));
    const ringMaterial = shockRing(look);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 1.05, 160, 1), ringMaterial);
    ring.renderOrder = 12;
    scene.add(enzyme, protein, ring);
    return { enzyme, protein, body, coil, ring, ringMaterial };
  });

  // Free enzymes and proteins still on their way.
  const LOOSE = 46;
  const looseGem = new THREE.InstancedMesh(enzymes[0]!, gem(), LOOSE);
  const looseGold = new THREE.InstancedMesh(proteins[0]!, gold(), LOOSE);
  looseGem.frustumCulled = looseGold.frustumCulled = false;
  scene.add(looseGem, looseGold);
  const loose = [0, 1].map(() => Array.from({ length: LOOSE }, () => ({ s: rnd() * 60, r: 1.6 + Math.sqrt(rnd()) * 4.2, a: rnd() * 6.28, size: 0.16 + rnd() ** 2 * 0.4, v: 0.5 + rnd() * 0.5 })));
  const looseSpin = makeSpin(LOOSE * 2, 45);

  const DUST = 500;
  const light = dots(look, STRIKES.length * (SPARKS + 2) + DUST);
  scene.add(light.points);
  const sparks = Array.from({ length: STRIKES.length * SPARKS }, () => ({ d: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), v: 1.2 + rnd() * 4.2, size: 0.05 + rnd() ** 2 * 0.16, life: 0.6 + rnd() * 1.3, warm: rnd(), seed: rnd() * 40 }));
  const dust = Array.from({ length: DUST }, () => ({ s: rnd() * 60, r: Math.sqrt(rnd()) * 6.4, a: rnd() * 6.28, size: 0.03 + rnd() ** 3 * 0.12, green: rnd() < 0.4 }));

  const lens = Object.assign(makeLens(), { blur: 0.55, bloom: 0.4, shafts: 0.35, exposure: 0.95 });
  const [p, q, m, s3] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Matrix4(), new THREE.Vector3()];
  const axis = new THREE.Vector3(0.3, 1, 0.2).normalize();
  const anchor = new THREE.Vector3();
  const looseTime = (row: (typeof loose)[number][number], time: number) => (row.s + time * 1.5 * row.v) % 60;

  return {
    scene,
    camera,
    lens,
    anchor,
    update(frame, frames) {
      const time = frame / 30;
      const seconds = frames / 30;
      const t = frame / Math.max(1, frames - 1);
      look.uTime.value = time;

      const pull = smooth(0.02, 0.24, t);
      const back = smooth(0.32, 0.95, t);
      const jolt = Math.exp(-Math.max(0, t - 0.24) * seconds * 5) * (t > 0.24 ? 1 : 0);
      camera.position.set(-1.5 + 1.2 * pull + 1.5 * back + 0.07 * jolt * Math.sin(time * 61), 1.9 - 1.0 * pull + 0.8 * back + 0.07 * jolt * Math.cos(time * 53), 13.2 - 4.2 * pull + 4.6 * back - 1.3 * smooth(0.93, 1, t));
      camera.lookAt(0.05 + 0.1 * back, 0.55 + 0.15 * back, -2 - 4 * back);
      lens.focus = camera.position.z - 1.0 + 1.6 * back;
      look.uKey.value.set(camera.position.x - 3.5, camera.position.y + 5, camera.position.z + 0.5);
      look.uFill.value.set(5, -4, 5);
      look.uBack.value.set(-1, 2.6, -26);
      lens.sun.set(-1.6, 2.8, -34);

      for (let i = 0; i < WAVES; i++) look.uWavePower.value[i] = 0;
      strikes.forEach((k, i) => {
        const { enzyme, protein, body, coil, ring, ringMaterial } = pairs[i]!;
        const since = (t - k.at) * seconds; // seconds after the hit
        // Glide in, snap the last stretch, then stay locked together.
        const reach = since < 0 ? 1.62 + 5.2 * (1 - Math.exp(since * 0.55)) + 1.0 * (1 - Math.exp(since * 6)) : 1.62 - 0.22 * easeOut(since / 0.25);
        const drift = 0.22 * Math.sin(time * 0.8 + k.turn);
        const kick = 0.42 * Math.exp(-Math.max(0, since) * 3) * (since > 0 ? Math.sin(Math.min(1, since * 6) * Math.PI * 0.5) : 0);
        p.copy(k.where);
        p.y += drift;
        protein.position.copy(p).addScaledVector(k.from, -kick);
        const on = since > 0 ? smooth(0, 0.5, since) : 0;
        const beat = on * (0.75 + 0.25 * Math.sin(since * 7));
        const swell = 1 + 0.1 * on + 0.22 * Math.exp(-Math.max(0, since) * 5) * (since > 0 ? 1 : 0);
        protein.scale.setScalar(k.size * swell);
        protein.quaternion.setFromAxisAngle(axis, k.turn + time * 0.45 + on * 0.6);
        body.uniforms.uGlow!.value.setRGB(0.8 * beat, 0.62 * beat, 0.07 * beat);
        coil.uniforms.uGlow!.value.setRGB(1.3 * beat, 1.7 * beat, 0.3 * beat);
        enzyme.position.copy(protein.position).addScaledVector(k.from, reach * k.size);
        // The cleft turns to face its target.
        m.lookAt(protein.position, enzyme.position, camera.up);
        enzyme.quaternion.setFromRotationMatrix(m).multiply(q.setFromAxisAngle(s3.set(0, 0, 1), k.turn + time * (since < 0 ? 0.7 : 0) + (since > 0 ? k.at * seconds * 0.7 : 0)));
        enzyme.scale.setScalar(k.size * 0.95);
        if (i === 0) anchor.copy(enzyme.position);

        const age = Math.max(0, since);
        const live = since > 0 ? 1 : 0;
        const radius = 0.7 + 7.4 * easeOut(age / 1.7, 2.4);
        ring.visible = live === 1 && age < 1.9;
        ring.position.copy(protein.position).addScaledVector(k.from, 0.8 * k.size);
        ring.quaternion.copy(camera.quaternion).multiply(q.setFromAxisAngle(s3.set(1, 0.4, 0).normalize(), 0.5 * Math.sin(k.turn)));
        ring.scale.setScalar(radius * (i ? 0.75 : 1));
        ringMaterial.uniforms.uAge!.value = age;
        ringMaterial.uniforms.uPower!.value = live * Math.exp(-age * 1.9) * smooth(1.9, 1.3, age) * 1.7;
        if (live && age < 3) {
          // The newest strikes light the walls and the cells they pass.
          const slot = i % WAVES;
          look.uWave.value[slot]!.set(ring.position.x, ring.position.y, ring.position.z, 0.6 + 11 * easeOut(age / 2.6, 1.7));
          look.uWavePower.value[slot] = 0.85 * Math.exp(-age * 1.15);
        }
        const flash = live * Math.exp(-age * 6);
        const at = i * (SPARKS + 2);
        light.set(at, ring.position.x, ring.position.y, ring.position.z, 3.2 * flash, 3.6 * flash, 1.5 * flash, 5.5 * k.size);
        light.set(at + 1, enzyme.position.x, enzyme.position.y, enzyme.position.z, 0.02, 0.17, 0.06, 5 * k.size);
        for (let j = 0; j < SPARKS; j++) {
          const f = sparks[i * SPARKS + j]!;
          const go = f.v * (1 - Math.exp(-age * 1.9)) * 0.75;
          const c = live * clamp(1 - age / (f.life * 1.6)) ** 1.5;
          light.set(at + 2 + j, ring.position.x + f.d.x * go + 0.4 * noise3(f.seed, age, 1) * age, ring.position.y + f.d.y * go + 0.4 * noise3(f.seed, age, 5) * age, ring.position.z + f.d.z * go, (0.9 + 1.6 * f.warm) * c, 2.1 * c, (0.55 - 0.4 * f.warm) * c, f.size);
        }
      });

      const flow = time * 2.1 + 0.35 * Math.sin(time * 5.98);
      lanes.forEach((c, i) => {
        path.at((c.offset + flow * c.speed) % path.length, c.radius + 0.3 * noise3(i * 1.7, time * 0.3, 2), c.angle, p);
        // Cells slide around the large molecules instead of through them.
        for (const { enzyme, protein } of pairs)
          for (const solid of [enzyme.position, protein.position]) {
            const gap = p.distanceTo(solid);
            if (gap < 2.3) p.addScaledVector(s3.subVectors(p, solid).divideScalar(Math.max(0.05, gap)), (2.3 - gap) * 0.85);
          }
        cells.place(i, p, spin(i, time * 0.7), c.size * smooth(3.5, 7, p.distanceTo(camera.position)), 0.2);
      });
      cells.flush();
      [looseGem, looseGold].forEach((mesh, g) => {
        loose[g]!.forEach((row, i) => {
          path.at(looseTime(row, time) + 4, row.r, row.a, p);
          const clear = smooth(3.5, 8, p.distanceTo(camera.position));
          mesh.setMatrixAt(i, m.compose(p, looseSpin(i + g * LOOSE, time), s3.setScalar(row.size * clear + 1e-4)));
        });
        mesh.instanceMatrix.needsUpdate = true;
      });
      dust.forEach((d, i) => {
        path.at((d.s + time * 1.3) % 60, d.r, d.a + time * 0.06, p);
        light.set(STRIKES.length * (SPARKS + 2) + i, p.x, p.y, p.z, d.green ? 0.25 : 1.2, d.green ? 1.2 : 0.65, d.green ? 0.5 : 0.25, d.size);
      });
      light.flush();
    },
  };
}
