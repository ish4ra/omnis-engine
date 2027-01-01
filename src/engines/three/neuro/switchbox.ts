// The pons as the switch of sleep: rings of light turning round it, toggles that
// click over one by one, and fine filaments that carry the order outwards.
import * as THREE from 'three';
import { clamp, smooth, stream } from '../blood/noise.ts';
import { PLACES } from './brain.ts';
import { glass, type Mood } from './glass.ts';
import { bundle, pulses, type Strand } from './tracts.ts';

const ringGlass = (mood: Mood, tone: string, dashes: number) =>
  new THREE.ShaderMaterial({
    uniforms: { ...mood, uTone: { value: new THREE.Color(tone) }, uLevel: { value: 1 }, uDash: { value: dashes } },
    vertexShader: 'varying vec2 vU; varying vec3 vN, vP; void main() { vU = uv; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      varying vec2 vU; varying vec3 vN, vP; uniform vec3 uTone; uniform float uLevel, uDash, uTime;
      void main() {
        float nv = abs(dot(normalize(vN), normalize(cameraPosition - vP)));
        float d = fract(vU.x * uDash), seg = smoothstep(0.02, 0.05, d) * smoothstep(0.80, 0.76, d);
        float run = pow(fract(vU.x * 2.0 - uTime * 0.45), 10.0);
        vec3 c = uTone * (0.05 + 0.34 * seg * (0.35 + pow(1.0 - nv, 1.5) * 1.3) + 1.5 * run * (0.3 + 0.7 * seg));
        gl_FragColor = vec4(c * uLevel, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });

/** Flat bands, so each ring has a broad glass face as well as an edge. */
function flat(r: number, wide: number, thick: number) {
  const s = [new THREE.Vector2(r - thick, -wide), new THREE.Vector2(r + thick, -wide), new THREE.Vector2(r + thick * 1.5, 0), new THREE.Vector2(r + thick, wide), new THREE.Vector2(r - thick, wide), new THREE.Vector2(r - thick, -wide)];
  return new THREE.LatheGeometry(s, 160);
}

export function makeSwitch(mood: Mood) {
  const group = new THREE.Group();
  const rings = (
    [
      [0.5, 0.05, 0.006, '#8B5CF6', 24, 0.0, 0.0, 0.5],
      [0.6, 0.014, 0.007, '#38BDF8', 60, 0.16, 0.1, -0.7],
      [0.72, 0.032, 0.005, '#7C5CFF', 9, -0.2, 0.22, 0.42],
      [0.85, 0.012, 0.006, '#5CC8FF', 90, 0.34, -0.18, -0.3],
      [1.0, 0.024, 0.005, '#8B5CF6', 14, -0.42, -0.3, 0.24],
    ] as const
  ).map(([r, wide, thick, tone, dashes, tx, tz, speed]) => {
    const material = ringGlass(mood, tone, dashes);
    const mesh = new THREE.Mesh(flat(r, wide, thick), material);
    const pivot = new THREE.Group();
    pivot.rotation.set(tx, 0, tz - 0.12);
    pivot.position.copy(PLACES.pons);
    pivot.add(mesh);
    mesh.renderOrder = 6;
    group.add(pivot);
    return { mesh, material, speed, pivot };
  });

  const NODES = 42;
  const toggles = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.016, 0.062, 4, 10), glass(mood, { body: '#2A2466', rim: '#9FD8FF', alpha: 0.85, rimK: 1.2, polish: 0.3, litK: 1.4, instanced: true }), NODES);
  toggles.geometry.setAttribute('aLit', new THREE.InstancedBufferAttribute(new Float32Array(NODES * 3), 3));
  toggles.frustumCulled = false;
  toggles.renderOrder = 6;
  group.add(toggles);

  const rnd = stream(909);
  const strands: Strand[] = Array.from({ length: 64 }, (_, i) => {
    const d = new THREE.Vector3(rnd() * 1.5 - 0.72, rnd() * 1.5 - 0.62, rnd() * 2 - 1).normalize();
    const bend = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.7);
    const reach = 0.75 + rnd() * 0.95;
    const points = [0.28, 0.45, 0.7, 1].map((s) => PLACES.pons.clone().addScaledVector(d, s * reach).addScaledVector(bend, Math.sin(s * 2.6) * s * 0.6));
    return { points, radius: 0.005 + rnd() * 0.008, taper: 0.35, seed: rnd(), kind: i % 3 === 0 ? 1 : 0, steps: 40, around: 5 };
  });
  const filaments = pulses(mood, { base: '#3B2A9E', pulse: '#9A6BFF', rate: 1.3, speed: 0.85, alpha: 0.5, additive: true });
  const threads = new THREE.Mesh(bundle(strands), filaments);
  threads.renderOrder = 6;
  group.add(threads);

  const [m, q, p, one, up, out] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(1, 1, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3()];
  return {
    group,
    /** power brings it to life; lock turns the toggles from violet to amber, one after another. */
    update(time: number, power: number, lock: number) {
      group.visible = power > 0.01;
      rings.forEach(({ mesh, material, speed }) => {
        mesh.rotation.y = time * speed;
        material.uniforms.uLevel!.value = power;
      });
      filaments.uniforms.uShow!.value = power;
      filaments.uniforms.uFront!.value = power;
      const lit = toggles.geometry.attributes.aLit!;
      for (let i = 0; i < NODES; i++) {
        const row = i % 3;
        const a = (Math.floor(i / 3) / (NODES / 3)) * Math.PI * 2 + row * 0.15 + time * 0.1;
        const r = 0.435 - 0.03 * Math.abs(row - 1);
        const on = smooth(0, 0.08, lock * 1.1 - i / NODES);
        out.set(Math.cos(a), (row - 1) * 0.5 + 0.6 * (on - 0.5), Math.sin(a)).normalize();
        p.copy(PLACES.pons).add(one.clone().set(Math.cos(a) * r, (row - 1) * 0.13, Math.sin(a) * r));
        toggles.setMatrixAt(i, m.compose(p, q.setFromUnitVectors(up, out), one.set(1, 1, 1).multiplyScalar(clamp(power * 1.4) + 1e-4)));
        const blink = 0.4 + 0.6 * Math.max(0, Math.sin(time * 2.2 + i * 1.9)) ** 3;
        lit.setXYZ(i, power * ((0.35 + 0.6 * blink) * (1 - on) + 2.2 * on), power * ((0.5 + 1.1 * blink) * (1 - on) + 0.85 * on), power * ((1.3 + 1.6 * blink) * (1 - on) + 0.05 * on));
      }
      one.set(1, 1, 1);
      toggles.instanceMatrix.needsUpdate = true;
      lit.needsUpdate = true;
    },
  };
}
