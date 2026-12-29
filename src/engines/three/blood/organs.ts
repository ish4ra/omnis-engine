// Scene 5, second half: a glass model of the circulation. The heart drives bright
// pulses down the aorta; past the clots in the kidney arteries the flow is dim.
// The heart is shown only as the pump.
import * as THREE from 'three';
import { makeCells, makeSpin } from './cells.ts';
import { bar, blend, carve, egg, pipe, sculpt, type Shape } from './implicit.ts';
import { clamp, fbm, lerp, noise3, smooth, stream } from './noise.ts';
import { dots, makeLook, organic, type Look } from './organic.ts';
import { makeLens, type World } from './world.ts';

const BEAT = 1.05; // seconds
/** One heartbeat, 0 to 1: a quick squeeze and a slow release. */
const squeezeAt = (time: number) => {
  const b = (((time % BEAT) + BEAT) % BEAT) / BEAT;
  return Math.exp(-(((b - 0.12) / 0.09) ** 2)) + 0.45 * Math.exp(-(((b - 0.36) / 0.08) ** 2));
};

const HEART = new THREE.Vector3(0.15, 2.95, 0);
const KIDNEY = [new THREE.Vector3(-1.95, -0.55, -0.15), new THREE.Vector3(1.95, -0.35, -0.15)];

const heartBody: Shape = (x, y, z) => {
  // Tilted so the tip points down and to the viewer's right.
  const [c, s] = [Math.cos(0.62), Math.sin(0.62)];
  const [u, v] = [x * c + y * s, -x * s + y * c];
  let d = egg(u - 0.1, v + 0.22, z, 0.82, 1.22, 0.74); // left ventricle
  d = blend(d, egg(u + 0.42, v + 0.05, z - 0.22, 0.66, 0.98, 0.62), 0.22); // right ventricle
  // The groove between them, where a coronary artery runs.
  d = carve(d, bar(u, v, z, [-0.02, 0.75, 0.86], [0.02, -1.25, 0.62], 0.1, 0.05), 0.16);
  d = blend(d, egg(u + 0.72, v - 0.82, z + 0.05, 0.52, 0.5, 0.5), 0.14); // right atrium
  d = blend(d, egg(u - 0.5, v - 0.86, z + 0.16, 0.5, 0.42, 0.46), 0.14); // left atrium
  return d + 0.02 * fbm(x * 3, y * 3, z * 3, 3);
};
const greatVessels: Shape = (x, y, z) => {
  const aorta = pipe(x, y, z, [[0.0, 0.62, 0.05], [-0.1, 1.25, 0.12], [0.1, 1.62, 0.0], [0.45, 1.68, -0.2], [0.72, 1.4, -0.42], [0.72, 0.9, -0.62]], [0.27, 0.27, 0.26, 0.25, 0.23, 0.21]);
  const lung = pipe(x, y, z, [[-0.12, 0.55, 0.5], [0.08, 1.0, 0.44], [0.42, 1.24, 0.16], [0.95, 1.22, -0.1]], [0.25, 0.24, 0.21, 0.15]);
  const vein = pipe(x, y, z, [[-0.72, 0.55, 0.0], [-0.74, 1.2, 0.0], [-0.68, 1.85, -0.04]], [0.22, 0.2, 0.19]);
  let d = blend(blend(aorta, lung, 0.06), vein, 0.08);
  for (const [a, b] of [[[0.02, 1.62, 0], [-0.12, 2.1, 0.02]], [[0.28, 1.68, -0.1], [0.24, 2.2, -0.12]], [[0.5, 1.64, -0.22], [0.66, 2.15, -0.24]]] as const) d = blend(d, bar(x, y, z, a, b, 0.1, 0.08), 0.1);
  return d;
};
const heart: Shape = (x, y, z) => blend(heartBody(x, y, z), greatVessels(x, y, z), 0.16);

const kidney = (side: number): Shape => (x, y, z) => {
  const u = x * side;
  let d = egg(u - 0.02, y, z, 0.62, 1.0, 0.44);
  d = carve(d, egg(u + 0.62, y, z, 0.36, 0.42, 0.5), 0.3);
  // The funnel that drains it, and the tube that leads away.
  d = blend(d, pipe(x, y, z, [[-0.22 * side, 0, 0], [-0.52 * side, -0.16, 0], [-0.72 * side, -0.62, 0], [-0.74 * side, -1.5, 0], [-0.66 * side, -2.5, 0.05]], [0.15, 0.12, 0.075, 0.055, 0.05]), 0.12);
  return d + 0.012 * fbm(x * 4, y * 4, z * 4, 2);
};

/** Blown glass: clear when faced, bright at the rim, light held inside. */
function glass(look: Look, color: string, rim: string, uniforms: Record<string, THREE.IUniform>, body = '', head = '', vert = '', vertHead = '') {
  return organic(look, {
    color, deep: color, rough: 0.08, gloss: 1.25, through: 1.2, transparent: true, uniforms: { uRim: { value: new THREE.Color(rim) }, ...uniforms },
    vertHead, vertBody: vert,
    fragHead: `uniform vec3 uRim; ${head}`,
    fragBody: `float edge = pow(1.0 - max(0.0, dot(n, v)), 2.0);
      glow += uRim * (0.10 + 1.25 * edge);
      alpha = 0.34 + 0.6 * edge;
      ${body}`,
    params: { depthWrite: true },
  });
}

type Branch = { curve: THREE.CatmullRomCurve3; radius: number; from: number; blocked: number; length: number; vein?: boolean };

function network(): { branches: Branch[]; clots: { p: THREE.Vector3; dir: THREE.Vector3 }[] } {
  const rnd = stream(121);
  const out: Branch[] = [];
  const clots: { p: THREE.Vector3; dir: THREE.Vector3 }[] = [];
  const add = (pts: number[][], radius: number, from: number, blocked = 0, vein = false): Branch => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    const b = { curve, radius, from, blocked, length: curve.getLength(), vein };
    out.push(b);
    return b;
  };
  /** Twigs that keep splitting, each a little thinner. */
  const twig = (p: THREE.Vector3, dir: THREE.Vector3, radius: number, from: number, blocked: number, depth: number, reach: number, keep?: (q: THREE.Vector3) => void) => {
    const pts = [p.clone()];
    const at = p.clone();
    const d = dir.clone();
    for (let i = 0; i < 4; i++) {
      d.add(new THREE.Vector3((rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.5)).normalize();
      at.addScaledVector(d, reach / 4);
      keep?.(at);
      pts.push(at.clone());
    }
    const b = add(pts.map((q) => q.toArray()), radius, from, blocked);
    if (depth > 0) for (let k = 0; k < 2; k++) twig(b.curve.getPoint(k ? 0.98 : 0.62), d.clone().add(new THREE.Vector3((rnd() - 0.5) * 1.6, (rnd() - 0.5) * 1.6, (rnd() - 0.5) * 0.8)).normalize(), radius * 0.66, from + b.length * (k ? 1 : 0.62), blocked, depth - 1, reach * 0.74, keep);
  };

  const [hx, hy] = [HEART.x, HEART.y];
  const aorta = add([[hx, hy + 0.55, 0.05], [hx - 0.1, hy + 1.25, 0.12], [hx + 0.1, hy + 1.62, 0], [hx + 0.45, hy + 1.68, -0.2], [hx + 0.72, hy + 1.4, -0.42], [hx + 0.72, hy + 0.9, -0.62], [hx + 0.66, hy - 0.4, -0.95], [0.32, hy - 1.7, -0.85], [0.12, 0.35, -0.5], [0.1, -0.9, -0.42], [0.08, -2.2, -0.42]], 0.17, 0);
  add([[hx - 0.62, hy + 0.35, 0], [hx - 0.62, hy - 0.45, -0.3], [-0.42, hy - 1.3, -0.6], [-0.38, 0.6, -0.68], [-0.32, -0.9, -0.62], [-0.27, -2.15, -0.56], [-0.62, -3.0, -0.5], [-1.12, -4.3, -0.34], [-1.3, -6.2, -0.24]], 0.16, 0, 0, true);
  add([[-0.29, -1.95, -0.58], [0.0, -2.6, -0.62], [0.5, -3.5, -0.5], [0.8, -4.6, -0.36], [0.86, -6.2, -0.26]], 0.12, 7, 0, true);
  add([[hx - 0.68, hy + 1.8, -0.04], [hx - 0.62, hy + 2.6, -0.06], [hx - 0.5, hy + 3.6, -0.08]], 0.14, 0, 0, true);
  const spot = 0.735;
  const joint = aorta.curve.getPoint(spot);
  KIDNEY.forEach((k, i) => {
    const side = i ? 1 : -1;
    const [a, b] = [joint, new THREE.Vector3(k.x - side * 0.34, k.y + 0.06, k.z)];
    const main = add([a.toArray(), [lerp(a.x, b.x, 0.35), a.y - 0.06, -0.2], [lerp(a.x, b.x, 0.7), lerp(a.y, b.y, 0.6), -0.06], b.toArray()], 0.1, aorta.from + aorta.length * spot, 0.42);
    clots.push({ p: main.curve.getPoint(0.42), dir: main.curve.getTangent(0.42) });
    const base = main.from + main.length;
    // Fan-shaped tree inside the kidney. Any point outside is drawn back in.
    const shape = kidney(side);
    const middle = new THREE.Vector3(k.x + side * 0.16, k.y, k.z);
    const keep = (q: THREE.Vector3) => {
      for (let n = 0; n < 24 && shape((q.x - k.x) / 1.16, (q.y - k.y) / 1.16, (q.z - k.z) / 1.16) > -0.1; n++) q.lerp(middle, 0.1);
    };
    for (let f = 0; f < 7; f++) {
      const ang = lerp(-1.25, 1.25, f / 6);
      twig(b, new THREE.Vector3(side * Math.cos(ang), Math.sin(ang) * 1.25, (rnd() - 0.5) * 0.4).normalize(), 0.036, base, 1, 2, 0.5, keep);
    }
  });
  // The two leg arteries and a scatter of finer branches.
  for (const s of [-1, 1]) {
    const leg = add([[0.08, -2.2, -0.42], [0.08 + s * 0.35, -2.8, -0.36], [s * 0.85, -4.2, -0.2], [s * 1.05, -6, -0.1]], 0.11, aorta.from + aorta.length);
    for (let k = 0; k < 4; k++) twig(leg.curve.getPoint(0.2 + k * 0.2), new THREE.Vector3(s * 0.9, -0.5, rnd() - 0.5).normalize(), 0.03, leg.from + leg.length * (0.2 + k * 0.2), 0, 2, 1.0);
  }
  for (let k = 0; k < 9; k++) {
    const u = 0.42 + k * 0.035;
    const s = k % 2 ? 1 : -1;
    twig(aorta.curve.getPoint(u), new THREE.Vector3(s, 0.15 - rnd() * 0.5, (rnd() - 0.7) * 0.8).normalize(), 0.034, aorta.from + aorta.length * u, 0, 3, 1.15);
  }
  for (const s of [-1, 1]) {
    const arm = add([[hx + (s < 0 ? -0.12 : 0.66), hy + 2.1, -0.1], [hx + s * 1.0, hy + 2.35, -0.2], [s * 2.3, hy + 2.1, -0.25], [s * 3.4, hy + 0.9, -0.3], [s * 3.7, hy - 1.2, -0.3]], 0.085, 0.9);
    for (let k = 0; k < 4; k++) twig(arm.curve.getPoint(0.3 + k * 0.17), new THREE.Vector3(-s * 0.4, -0.9, rnd() - 0.5).normalize(), 0.03, arm.from + arm.length * (0.3 + k * 0.17), 0, 2, 0.95);
  }
  return { branches: out, clots };
}

/** All branches as one mesh. aFlow: distance from the heart, blocked or not, how far beyond the clot, vein or not. */
function branchMesh(branches: Branch[], scale: number) {
  const parts = branches.map((b) => new THREE.TubeGeometry(b.curve, Math.max(10, Math.round(b.length * 14)), b.radius * scale, b.radius > 0.08 ? 16 : 7));
  const count = parts.reduce((n, g) => n + g.attributes.position!.count, 0);
  const [pos, nor, uv, flow, index]: [Float32Array, Float32Array, Float32Array, Float32Array, number[]] = [new Float32Array(count * 3), new Float32Array(count * 3), new Float32Array(count * 2), new Float32Array(count * 4), []];
  let at = 0;
  parts.forEach((g, i) => {
    const b = branches[i]!;
    pos.set(g.attributes.position!.array, at * 3);
    nor.set(g.attributes.normal!.array, at * 3);
    uv.set(g.attributes.uv!.array, at * 2);
    for (let k = 0; k < g.attributes.uv!.count; k++) {
      const u = g.attributes.uv!.getX(k);
      flow.set([b.from + u * b.length, b.blocked === 1 ? 1 : b.blocked ? smooth(b.blocked - 0.03, b.blocked + 0.06, u) : 0, b.radius, b.vein ? 1 : 0], (at + k) * 4);
    }
    for (const v of g.index!.array) index.push(v + at);
    at += g.attributes.position!.count;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aFlow', new THREE.BufferAttribute(flow, 4));
  g.setIndex(index);
  return g;
}

/** Arteries that lie on the heart itself, dropped onto its surface from outside. */
function coronaries() {
  const rnd = stream(131);
  const group: THREE.TubeGeometry[] = [];
  const drop = (x: number, y: number) => {
    let z = 1.6;
    for (let i = 0; i < 60 && z > -1; i++) z -= Math.max(0.004, heart(x, y, z) * 0.7);
    return new THREE.Vector3(x, y, z + 0.012);
  };
  const run = (x: number, y: number, a: number, steps: number, r: number, depth: number) => {
    const pts: THREE.Vector3[] = [];
    let heading = a;
    for (let i = 0; i < steps; i++) {
      if (heartBody(x, y, 0) > -0.1) break;
      pts.push(drop(x, y));
      heading += (rnd() - 0.5) * 0.42;
      x += Math.cos(heading) * 0.13;
      y += Math.sin(heading) * 0.13;
      if (depth && i > 1 && rnd() < 0.42) run(x, y, heading + (rnd() < 0.5 ? 0.75 : -0.75), Math.ceil(steps * 0.55), r * 0.62, depth - 1);
    }
    if (pts.length > 2) group.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 6, r, 8));
  };
  run(0.12, 0.55, -1.02, 14, 0.036, 2);
  run(-0.35, 0.5, -1.7, 9, 0.032, 2);
  run(0.42, 0.42, -0.62, 9, 0.028, 2);
  return group;
}

const clotShape: Shape = (x, y, z) => {
  const rnd = stream(141);
  let d = 9;
  for (let i = 0; i < 9; i++) d = blend(d, egg(x - (rnd() - 0.5) * 0.34, y - (rnd() - 0.5) * 0.16, z - (rnd() - 0.5) * 0.16, 0.09 + rnd() * 0.06, 0.075 + rnd() * 0.05, 0.075 + rnd() * 0.05), 0.07);
  return d + 0.01 * noise3(x * 22, y * 22, z * 22);
};

const FLOW = 330;

export function buildOrgans(): World {
  const look = makeLook();
  look.uFog.value.set('#0A0710');
  look.uFogD.value = 0.012;
  look.uKeyFall.value = 0.006;
  look.uKeyCol.value.setRGB(1, 0.92, 0.88).multiplyScalar(1.25);
  look.uFillCol.value.setRGB(0.22, 0.12, 0.3);
  look.uBackCol.value.setRGB(1, 0.25, 0.2).multiplyScalar(0.8);
  look.uEnvLow.value.setRGB(0.012, 0.008, 0.03);
  look.uEnvHigh.value.setRGB(0.16, 0.07, 0.12);
  const camera = new THREE.PerspectiveCamera(34, 1080 / 1920, 0.05, 80);
  const scene = new THREE.Scene();

  const pulse = { value: 0 };
  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 80),
    new THREE.ShaderMaterial({
      uniforms: { uPulse: pulse },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `varying vec2 vUv; uniform float uPulse;
        void main() {
          vec2 p = (vUv - 0.5) * 80.0;
          float d = length((p - vec2(0.0, 2.6)) * vec2(1.0, 0.75));
          vec3 c = mix(vec3(0.20, 0.022, 0.04) * (1.0 + 0.35 * uPulse), vec3(0.008, 0.006, 0.02), smoothstep(0.0, 11.0, d));
          // A faint measuring grid, as on a light table.
          vec2 g = abs(fract(p * 0.7) - 0.5);
          float line = smoothstep(0.485, 0.5, max(g.x, g.y));
          gl_FragColor = vec4(c + vec3(0.10, 0.03, 0.05) * line * smoothstep(11.0, 2.0, d), 1.0);
        }`,
    }),
  );
  wall.position.z = -9;
  scene.add(wall);

  const [uSqueeze, uHurt, uFail] = [{ value: 0 }, { value: 0 }, { value: 0 }];
  const beatVert = `// Twist and squeeze towards the tip.
    float low = smoothstep(1.0, -1.2, p.y);
    p.xz *= 1.0 - 0.085 * uSqueeze * low;
    p.y += 0.06 * uSqueeze * low;
    float tw = 0.10 * uSqueeze * low; p.xz = mat2(cos(tw), -sin(tw), sin(tw), cos(tw)) * p.xz;`;
  const heartGlass = new THREE.Mesh(
    sculpt(heart, [-1.9, -1.9, -1.35], [1.75, 2.45, 1.35], 0.05),
    glass(look, '#A31220', '#FF4438', { uSqueeze },
      `// Chambers glow from within on every beat.
       float core = pow(max(0.0, dot(n, v)), 1.6) * smoothstep(1.35, 0.1, length(vLocal - vec3(0.0, -0.25, 0.0)));
       glow += vec3(1.0, 0.10, 0.07) * core * (0.16 + 0.75 * uSqueeze);
       float fibre = 0.5 + 0.5 * sin((vLocal.x * 0.8 + vLocal.y) * 46.0 + 5.0 * sin(vLocal.x * 3.0 + vLocal.z * 4.0));
       albedo *= 0.7 + 0.3 * fibre; glow *= 0.85 + 0.15 * fibre;
       alpha = max(alpha, 0.62);`,
      'uniform float uSqueeze;', beatVert, 'uniform float uSqueeze;'),
  );
  const crown = new THREE.Group();
  const crownMaterial = organic(look, { color: '#FF7A54', deep: '#FF3A20', glow: new THREE.Color(0.6, 0.12, 0.06), rough: 0.15, gloss: 1.2, uniforms: { uSqueeze }, vertHead: 'uniform float uSqueeze;', vertBody: beatVert, fragHead: 'uniform float uSqueeze;', fragBody: 'glow *= 0.5 + 1.3 * uSqueeze;' });
  for (const g of coronaries()) crown.add(new THREE.Mesh(g, crownMaterial));
  const heartGroup = new THREE.Group();
  heartGroup.add(crown, heartGlass);
  heartGroup.position.copy(HEART);
  scene.add(heartGroup);

  const kidneyGlass = [0, 1].map((i) => {
    const side = i ? 1 : -1;
    const mesh = new THREE.Mesh(
      sculpt(kidney(side), [-1.1, -2.7, -0.75], [1.1, 1.25, 0.75], 0.045),
      glass(look, '#A3203A', '#FF6A5A', { uHurt, uFail, uSide: { value: side }, uPulse: pulse },
        `// Fan of pyramids round the inner edge, as in a cut kidney.
         vec2 c = vec2(vLocal.x * uSide + 0.42, vLocal.y);
         float fan = 0.5 + 0.5 * cos(atan(c.y, c.x) * 13.0);
         float zone = smoothstep(0.32, 0.5, length(c)) * smoothstep(1.02, 0.74, length(c * vec2(1.0, 0.86)));
         float bean = smoothstep(-1.15, -0.95, vLocal.y);
         float face = pow(max(0.0, dot(n, v)), 1.2) * bean;
         vec3 well = vec3(1.0, 0.16, 0.14) * (0.2 + 0.18 * uPulse);
         vec3 ill = vec3(0.30, 0.20, 0.12) * (0.18 + 0.05 * uPulse);
         glow *= mix(vec3(1.0), vec3(0.55, 0.42, 0.34), uHurt);
         glow += mix(well, ill, uHurt) * face * (0.45 + 0.9 * smoothstep(0.35, 0.8, fan) * zone);
         // Injury spreads outwards from where the blood should enter.
         float front = smoothstep(uFail * 1.9 - 0.35, uFail * 1.9, length(c));
         glow += vec3(1.0, 0.42, 0.04) * exp(-pow((length(c) - uFail * 1.75) * 5.5, 2.0)) * bean * uHurt * 0.8;
         albedo = mix(albedo, vec3(0.16, 0.10, 0.08), (1.0 - front) * uHurt * 0.8);
         alpha = max(alpha, 0.5);`,
        'uniform float uHurt, uFail, uSide, uPulse;'),
    );
    mesh.position.copy(KIDNEY[i]!);
    mesh.rotation.z = -side * 0.16;
    mesh.renderOrder = 3;
    scene.add(mesh);
    return mesh;
  });

  const { branches, clots } = network();
  const flowHead = 'attribute vec4 aFlow; varying vec4 vFlow;';
  const inner = new THREE.Mesh(
    branchMesh(branches, 0.55),
    organic(look, {
      color: '#C01018', deep: '#FF2A1A', rough: 0.3, gloss: 0.5, uniforms: { uHurt },
      vertHead: flowHead, vertBody: 'vFlow = aFlow;', fragHead: 'varying vec4 vFlow; uniform float uHurt;',
      fragBody: `// Each beat sends one bright wave outwards.
        float wave = fract(vFlow.x * 0.16 - uTime / ${BEAT.toFixed(2)});
        float hit = exp(-pow((wave - 0.5) * 5.0, 2.0));
        float supply = 1.0 - 0.93 * vFlow.y * uHurt;
        vec3 art = vec3(1.0, 0.13, 0.07) * (0.28 + 1.9 * hit) * supply;
        vec3 ven = vec3(0.20, 0.05, 0.26) * (0.5 + 0.3 * hit);
        glow = mix(art, ven, vFlow.w);
        albedo *= mix(1.0, 0.25, vFlow.y * uHurt); deep *= mix(1.0, 0.2, vFlow.y * uHurt);`,
    }),
  );
  const outer = new THREE.Mesh(
    branchMesh(branches, 1),
    glass(look, '#8A1020', '#FF6A58', { uHurt }, 'glow *= mix(vec3(0.55), vec3(0.24, 0.2, 0.4), vFlow.w) * (1.0 - 0.6 * vFlow.y * uHurt); alpha *= 0.62;', 'varying vec4 vFlow; uniform float uHurt;', 'vFlow = aFlow;', flowHead),
  );
  outer.renderOrder = 2;
  scene.add(inner, outer);

  const clotG = sculpt(clotShape, [-0.42, -0.3, -0.3], [0.42, 0.3, 0.3], 0.02);
  const clotM = organic(look, {
    color: '#5A3A08', deep: '#C87A10', rough: 0.1, gloss: 1.4, through: 1.4, uniforms: { uPulse: pulse }, fragHead: 'uniform float uPulse;',
    fragBody: `float mixGreen = smoothstep(-0.25, 0.3, vLocal.x + 0.12 * sin(vLocal.y * 30.0));
      vec3 c = mix(vec3(0.05, 1.0, 0.36), vec3(1.0, 0.56, 0.06), mixGreen);
      glow = c * (0.07 + 0.85 * pow(1.0 - max(0.0, dot(n, v)), 1.6)) * (0.8 + 0.35 * uPulse);`,
  });
  const rnd = stream(122);
  clots.forEach((c, i) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(clotG, clotM));
    // A few threads still gripping it.
    const threads = organic(look, { color: '#F0D9A6', deep: '#E0A040', glow: new THREE.Color(0.35, 0.24, 0.08), rough: 0.2, gloss: 1.1 });
    for (let k = 0; k < 34; k++) {
      const [a, x0, slope, wind] = [rnd() * 6.28, (rnd() - 0.5) * 0.26, (rnd() - 0.5) * 0.09, 0.28 + rnd() * 0.3];
      const pts = Array.from({ length: 9 }, (_, j) => { const b = a + j * wind; return new THREE.Vector3(x0 + slope * (j - 4) + 0.02 * (rnd() - 0.5), Math.cos(b) * (0.142 + rnd() * 0.02), Math.sin(b) * (0.142 + rnd() * 0.02)); });
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 70, 0.0028 + rnd() ** 2 * 0.0055, 6), threads));
    }
    g.position.copy(c.p);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), c.dir);
    g.scale.setScalar(i ? 0.98 : 0.86);
    g.renderOrder = 4;
    scene.add(g);
  });

  // Real cells riding in the larger vessels.
  const roads = branches.filter((b) => b.radius > 0.08);
  const cells = makeCells(look, camera, FLOW, 123, { glow: new THREE.Color(0.25, 0.02, 0.015) }, [8, 18]);
  const spin = makeSpin(FLOW, 124);
  scene.add(cells.mesh);
  const riders = Array.from({ length: FLOW }, () => { const b = roads[Math.floor(rnd() * roads.length)]!; return { b, u: rnd(), a: rnd() * 6.28, r: rnd() * 0.35, v: 0.55 + rnd() * 0.3 }; });

  const AIR = 420;
  const air = dots(look, AIR + clots.length * 2);
  scene.add(air.points);
  const specks = Array.from({ length: AIR }, () => ({ x: (rnd() - 0.5) * 11, y: (rnd() - 0.5) * 15, z: (rnd() - 0.5) * 9, size: 0.02 + rnd() ** 3 * 0.09, w: rnd() }));

  const lens = Object.assign(makeLens(), { blur: 0.4, bloom: 0.5, shafts: 0, exposure: 1.12 });
  const hero = clots[1]!.p;
  const [p, q] = [new THREE.Vector3(), new THREE.Quaternion()];

  return {
    scene,
    camera,
    lens,
    update(frame, frames) {
      const time = frame / 30 + 3;
      const t = clamp(frame / Math.max(1, frames - 1));
      const seconds = frame / 30;
      look.uTime.value = time;
      const sq = squeezeAt(time);
      uSqueeze.value = sq;
      pulse.value = sq;
      uHurt.value = 0.45 + 0.55 * smooth(0.2, 2.8, seconds);
      uFail.value = smooth(1.4, 5.4, seconds);

      // Out from the clot, slowly at first, then the whole system comes into view.
      const pull = smooth(0.15, 3.3, seconds);
      // Then it never rests: round to one side, and in on the kidney losing its flow.
      const close = smooth(0.42, 1.05, t) * pull;
      const away = 1.9 * (18.6 / 1.9) ** pull * lerp(1, 0.6, close);
      const yaw = lerp(0.5, 0, pull) + 0.16 * Math.sin((time - 3) * 0.42) * pull * (1 - close) + 0.4 * close;
      p.set(lerp(lerp(hero.x, 0, pull ** 1.6), 1.25, close), lerp(lerp(hero.y, -0.42, pull ** 1.6), -0.95, close), lerp(hero.z, 0, pull));
      camera.position.set(p.x + Math.sin(yaw) * away, p.y + away * lerp(0.2, 0.045, pull), p.z + Math.cos(yaw) * away);
      camera.up.set(0, 1, 0);
      camera.lookAt(p);
      lens.focus = away - 0.2;
      look.uKey.value.set(-5, 8, 12);
      look.uFill.value.set(6, -3, 6);
      look.uBack.value.set(2, 4, -8);
      kidneyGlass.forEach((k) => k.scale.setScalar(1.16 + 0.012 * sq));

      riders.forEach((r, i) => {
        const stuck = r.b.blocked > 0;
        const run = (r.u + (time * r.v + 0.1 * sq) / r.b.length) % 1;
        // In a blocked artery cells crowd up to the clot, and few get past.
        const u = stuck ? run * r.b.blocked * 0.86 : r.b.vein ? 1 - run : run;
        r.b.curve.getPoint(u, p);
        const w = r.b.radius * r.r;
        p.x += Math.cos(r.a) * w;
        p.z += Math.sin(r.a) * w;
        p.y += Math.sin(r.a * 1.7) * w;
        cells.place(i, p, spin(i, time), Math.min(0.05, r.b.radius * 0.34) * smooth(0, 0.04, run) * smooth(1, 0.96, run) + 1e-5, r.b.vein ? 0.5 : 0);
      });
      cells.flush();
      specks.forEach((s, i) => {
        const k = 0.5 + 0.5 * Math.sin(time * 1.3 + i);
        air.set(i, s.x + 0.25 * Math.sin(time * 0.2 + i), s.y + ((time * 0.08) % 1), s.z, 0.9 * k, 0.35 * k, 0.3 * k, s.size);
      });
      clots.forEach((c, i) => {
        const k = (0.75 + 0.35 * sq) * smooth(0.4, 2.2, seconds);
        air.set(AIR + i * 2, c.p.x - c.dir.x * 0.12, c.p.y, c.p.z + 0.2, 0.06 * k, 0.55 * k, 0.22 * k, 0.9);
        air.set(AIR + i * 2 + 1, c.p.x + c.dir.x * 0.12, c.p.y, c.p.z + 0.2, 0.6 * k, 0.3 * k, 0.04 * k, 0.9);
      });
      air.flush();
      void q;
    },
  };
}
