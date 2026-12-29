// Venom: droplets shaped like tears, and the glow around them.
import * as THREE from 'three';
import { stream } from './noise.ts';
import { organic, type Look } from './organic.ts';

export const EMERALD = new THREE.Color('#05D060');
export const AMBER_VENOM = new THREE.Color('#FF9A08');

/** A round drop drawn out to a point behind, pointing along +y. */
export function dropGeometry() {
  const line = Array.from({ length: 13 }, (_, i) => {
    const a = (i / 12) * Math.PI;
    return new THREE.Vector2(Math.max(1e-4, Math.sin(a) * Math.sin(a / 2) ** 0.8), Math.cos(a) * 1.2);
  });
  const g = new THREE.LatheGeometry(line.reverse(), 12);
  g.computeVertexNormals();
  return g;
}

export function makeDrops(look: Look, count: number, seed: number) {
  const g = dropGeometry();
  const tone = new Float32Array(count * 3);
  const rnd = stream(seed);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) c.copy(EMERALD).lerp(AMBER_VENOM, rnd() < 0.34 ? 0.75 + rnd() * 0.25 : rnd() * 0.16).toArray(tone, i * 3);
  g.setAttribute('aTone', new THREE.InstancedBufferAttribute(tone, 3));
  const mesh = new THREE.InstancedMesh(g, organic(look, { color: '#CFCFCF', deep: '#BFBFBF', glow: new THREE.Color(0.42, 0.42, 0.42), rough: 0.1, gloss: 1.1, through: 1, toned: true, fragBody: 'float edge = 1.0 - max(0.0, dot(n, v)); glow *= 0.25 + 1.6 * edge * edge;' }), count);
  mesh.frustumCulled = false;
  const [m, q, up, s] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(0, 1, 0), new THREE.Vector3()];
  return {
    mesh,
    tone,
    /** heading must be a unit vector. stretch lengthens the drop along it. */
    place(i: number, p: THREE.Vector3, heading: THREE.Vector3, size: number, stretch = 1) {
      m.compose(p, q.setFromUnitVectors(up, heading), s.set(size, size * stretch, size));
      mesh.setMatrixAt(i, m);
    },
    flush: () => void (mesh.instanceMatrix.needsUpdate = true),
  };
}
