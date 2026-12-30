// Builds one rigid piece of a machine out of many small parts: one mesh for each
// finish, plus the golden lines of its drawing.
import * as THREE from 'three';
import { stream } from '../blood/noise.ts';
import { finish, INK, type Finish, type Phase } from './materials.ts';

/** A place for a part: position, turn (radians, XYZ order) and size. */
export function at(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s: number | [number, number, number] = 1) {
  const size = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s);
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), size);
}
const UP = new THREE.Vector3(0, 1, 0);
/** Lays a part made along y between two points. The part must be one unit long and centred. */
export function between(a: THREE.Vector3, b: THREE.Vector3, thick = 1) {
  const d = b.clone().sub(a);
  return new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()), new THREE.Vector3(thick, d.length(), thick));
}

type Piece = { g: THREE.BufferGeometry; m: THREE.Matrix4; shift: [number, number, number] };
const edgeCache = new WeakMap<THREE.BufferGeometry, Float32Array>();
const edges = (g: THREE.BufferGeometry) => {
  const old = edgeCache.get(g);
  if (old) return old;
  const e = new THREE.EdgesGeometry(g, 32).attributes.position!.array as Float32Array;
  edgeCache.set(g, e);
  return e;
};

export class Kit {
  private pieces = new Map<Finish, Piece[]>();
  private lines: number[] = [];
  private random: () => number;
  constructor(seed = 1) {
    this.random = stream(seed * 7919);
  }
  /** draw = false leaves small parts such as rivets out of the drawing. */
  add(kind: Finish, g: THREE.BufferGeometry, m: THREE.Matrix4 = at(), draw = true) {
    const list = this.pieces.get(kind) ?? [];
    this.pieces.set(kind, list);
    list.push({ g, m, shift: [this.random() * 9, this.random() * 9, this.random() * 9] });
    if (draw) {
      const e = edges(g);
      const v = new THREE.Vector3();
      for (let i = 0; i < e.length; i += 3) this.lines.push(...v.set(e[i]!, e[i + 1]!, e[i + 2]!).applyMatrix4(m).toArray());
    }
    return this;
  }
  /** Adds a line to the drawing only. */
  ink(points: THREE.Vector3[]) {
    for (let i = 1; i < points.length; i++) this.lines.push(...points[i - 1]!.toArray(), ...points[i]!.toArray());
    return this;
  }
  geometry(kind: Finish) {
    const list = this.pieces.get(kind)!;
    const count = list.reduce((n, p) => n + p.g.attributes.position!.count, 0);
    const [pos, nor, tex, texN] = [0, 0, 0, 0].map(() => new Float32Array(count * 3)) as [Float32Array, Float32Array, Float32Array, Float32Array];
    const index: number[] = [];
    let base = 0;
    const [v, n, size] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const nm = new THREE.Matrix3();
    for (const { g, m, shift } of list) {
      const [p, q] = [g.attributes.position!, g.attributes.normal!];
      // Curved boards say for themselves which way their grain runs.
      const [pt, qt] = [g.attributes.along ?? p, g.attributes.alongN ?? q];
      nm.getNormalMatrix(m);
      size.setFromMatrixScale(m);
      for (let i = 0; i < p.count; i++) {
        const k = (base + i) * 3;
        v.fromBufferAttribute(pt, i);
        tex.set([v.x * size.x + shift[0], v.y * size.y + shift[1], v.z * size.z + shift[2]], k);
        v.fromBufferAttribute(p, i).applyMatrix4(m).toArray(pos, k);
        n.fromBufferAttribute(qt, i).toArray(texN, k);
        n.fromBufferAttribute(q, i).applyMatrix3(nm).normalize().toArray(nor, k);
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) index.push(g.index.getX(i) + base);
      else for (let i = 0; i < p.count; i++) index.push(i + base);
      base += p.count;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('aT', new THREE.BufferAttribute(tex, 3));
    out.setAttribute('aTn', new THREE.BufferAttribute(texN, 3));
    out.setIndex(index);
    return out;
  }
  build(shop: Workshop): THREE.Group {
    const group = new THREE.Group();
    for (const kind of this.pieces.keys()) {
      const mesh = new THREE.Mesh(this.geometry(kind), shop.material(kind));
      mesh.castShadow = mesh.receiveShadow = kind !== 'glass';
      if (kind === 'glass') mesh.renderOrder = 4;
      mesh.frustumCulled = false;
      group.add(mesh);
    }
    if (this.lines.length) group.add(shop.drawing(new Float32Array(this.lines)));
    return group;
  }
}

/** The materials and drawing lines of one machine, all following one phase. */
export class Workshop {
  private made = new Map<Finish, THREE.MeshStandardMaterial>();
  private ink: THREE.ShaderMaterial;
  phase: Phase;
  constructor(phase: Phase) {
    this.phase = phase;
    this.ink = inkMaterial(phase);
  }
  material(kind: Finish) {
    const old = this.made.get(kind);
    if (old) return old;
    const m = finish(kind, this.phase);
    this.made.set(kind, m);
    return m;
  }
  drawing(ends: Float32Array, wide = 2.6) {
    const n = ends.length / 6;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const both = new THREE.InstancedInterleavedBuffer(ends, 6);
    g.setAttribute('aA', new THREE.InterleavedBufferAttribute(both, 3, 0));
    g.setAttribute('aB', new THREE.InterleavedBufferAttribute(both, 3, 3));
    const rnd = stream(n);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, () => rnd()), 1));
    g.instanceCount = n;
    const m = this.ink;
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    mesh.userData.ink = true;
    // Nothing to draw once the machine is solid.
    mesh.onBeforeRender = () => void (g.instanceCount = this.phase.uInk.value > 0.002 ? n : 0);
    m.uniforms.uWide!.value = wide;
    return mesh;
  }
}

function inkMaterial(phase: Phase) {
  return new THREE.ShaderMaterial({
    uniforms: { ...phase, uWide: { value: 2.6 }, uColour: { value: INK.clone().multiplyScalar(1) } },
    vertexShader: /* glsl */ `
      attribute vec3 aA, aB; attribute float aSeed;
      uniform float uDraw, uWide; varying vec3 vW; varying float vSide, vSeed;
      void main() {
        // Each line is inked from one end, at its own moment.
        float grown = clamp((uDraw * 1.35 - aSeed) / 0.35, 0.0, 1.0);
        vec4 a = modelMatrix * vec4(aA, 1.0), b = modelMatrix * vec4(mix(aA, aB, grown), 1.0);
        vec4 ca = projectionMatrix * viewMatrix * a, cb = projectionMatrix * viewMatrix * b;
        vec2 dir = (cb.xy / max(cb.w, 1e-3) - ca.xy / max(ca.w, 1e-3)) * vec2(1080.0, 1920.0);
        dir = length(dir) > 1e-4 ? normalize(dir) : vec2(1.0, 0.0);
        vec4 c = position.x < 0.5 ? ca : cb;
        float wide = uWide * clamp(9.0 / c.w, 0.45, 1.6);
        c.xy += (vec2(-dir.y, dir.x) * position.y + dir * (position.x * 2.0 - 1.0) * 0.6) * wide / vec2(1080.0, 1920.0) * c.w;
        if (grown <= 0.0 || ca.w < 0.1 || cb.w < 0.1) c = vec4(2.0, 2.0, 2.0, 1.0);
        vW = mix(a, b, position.x).xyz; vSide = position.y; vSeed = aSeed;
        gl_Position = c;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uAxis, uColour; uniform float uFront, uInk, uTime, uGone; varying vec3 vW; varying float vSide, vSeed;
      void main() {
        // The drawing gives way where the real machine has arrived.
        float open = smoothstep(-0.12, 0.25, dot(vW, uAxis) - uFront + 0.25);
        // As the machine turns to dust its drawing shows again.
        open = max(open, step(0.001, uGone));
        float k = uInk * open * (1.0 - 0.55 * vSide * vSide) * (0.55 + 0.45 * vSeed);
        if (k < 0.004) discard;
        gl_FragColor = vec4(uColour * 0.62 * k, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/** Random points on a piece's surfaces, for the dust it turns into. */
export function scatter(root: THREE.Object3D, count: number, seed: number) {
  const rnd = stream(seed);
  const meshes: THREE.Mesh[] = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !o.userData.ink && (o as THREE.Mesh).geometry.attributes.aT) meshes.push(o as THREE.Mesh);
  });
  const total = meshes.reduce((n, m) => n + m.geometry.attributes.position!.count, 0);
  return Array.from({ length: count }, () => {
    let k = Math.floor(rnd() * total);
    const mesh = meshes.find((m) => (k -= m.geometry.attributes.position!.count) < 0)!;
    const p = mesh.geometry.attributes.position!;
    return new THREE.Vector3().fromBufferAttribute(p, k + p.count).applyMatrix4(mesh.matrixWorld);
  });
}
