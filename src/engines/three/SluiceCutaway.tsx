// Cutaway of an ancient sluice, after the description in H. Parker, "Ancient
// Ceylon" (1909): a rectangular open well near the waterline of the inner slope,
// fed by a stone culvert and drained by another to the foot of the outer slope.
// No gate is drawn, because none survives. See videos/bisokotuwa/sources.md.
import { ThreeCanvas } from '@remotion/three';
import { useMemo } from 'react';
import { AbsoluteFill, Easing, interpolate, random, useCurrentFrame } from 'remotion';
import * as THREE from 'three';
import { fontById, palette } from '../../brand.ts';

type P = [number, number];

const CREST = 7;
const SLOPE = 8.8 / CREST;
const WATER = 5;
const WELL = { x1: -3.95, x2: -2.35, top: 5.75, floor: 0.3, water: 3.5 };
const INLET_TOP = 1.15;
const OUTLET_TOP = 1.05;
const CUT = -1.5;
const BACK = -6;
const inner = (y: number) => -10 + y * SLOPE;
const outer = (y: number) => 10 - y * SLOPE;

const EARTH_REAR: P[] = [[-10, 0], [-1.2, CREST], [1.2, CREST], [10, 0]];
const EARTH_CUT: P[][] = [
  [[-10, 0], [inner(WELL.floor), WELL.floor], [outer(WELL.floor), WELL.floor], [10, 0]],
  [[inner(INLET_TOP), INLET_TOP], [WELL.x1, INLET_TOP], [WELL.x1, (WELL.x1 + 10) / SLOPE]],
  [[WELL.x2, OUTLET_TOP], [outer(OUTLET_TOP), OUTLET_TOP], [1.2, CREST], [-1.2, CREST], [WELL.x2, (WELL.x2 + 10) / SLOPE]],
];

function slab(points: P[], z1: number, z2: number) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth: z2 - z1, bevelEnabled: false });
  g.translate(0, 0, z1);
  return g;
}

function earthTexture(base: string, bands: string[], seed: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1500; i++) {
    const r = (k: string) => random(`${seed}${i}${k}`);
    g.globalAlpha = 0.07 + r('a') * 0.2;
    g.fillStyle = bands[Math.floor(r('c') * bands.length)]!;
    g.beginPath();
    g.ellipse(r('x') * 512, r('y') * 512, 2 + r('w') * 13, 1.5 + r('h') * 6, 0, 0, 7);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(0.22, 0.22);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

type Stone = { x: number; y: number; w: number; h: number; shade: number };
function stones(): Stone[] {
  const out: Stone[] = [];
  const course = (x1: number, x2: number, y: number, h: number, key: string) => {
    let x = x1;
    for (let i = 0; x < x2 - 0.05; i++) {
      const w = Math.min(0.75 + random(`${key}${i}`) * 0.55, x2 - x);
      out.push({ x: x + w / 2, y, w: w - 0.035, h, shade: random(`${key}s${i}`) });
      x += w;
    }
  };
  course(inner(0.3), WELL.x1 - 0.24, 0.17, 0.24, 'a');
  course(inner(1.3), WELL.x1 - 0.24, INLET_TOP + 0.13, 0.26, 'b');
  course(WELL.x1, WELL.x2, 0.17, 0.24, 'c');
  course(WELL.x2 + 0.24, outer(0.3), 0.17, 0.24, 'd');
  course(WELL.x2 + 0.24, outer(1.2), OUTLET_TOP + 0.13, 0.26, 'e');
  const wall = (x: number, from: number, key: string) => {
    let y = from;
    for (let i = 0; y < WELL.top - 0.05; i++) {
      const h = Math.min(0.42 + random(`${key}${i}`) * 0.22, WELL.top - y);
      out.push({ x, y: y + h / 2, w: 0.44, h: h - 0.035, shade: random(`${key}s${i}`) });
      y += h;
    }
  };
  wall(WELL.x1 - 0.02, INLET_TOP, 'l');
  wall(WELL.x2 + 0.02, OUTLET_TOP, 'r');
  return out;
}

// Flow path. `time` is when a drop reaches each point: it lingers in the well.
const PATH: { p: P; time: number }[] = [
  { p: [-13.5, 2.6], time: 0 },
  { p: [-10.4, 1.1], time: 0.13 },
  { p: [-8.6, 0.72], time: 0.19 },
  { p: [-4, 0.72], time: 0.32 },
  { p: [-3.15, 1.3], time: 0.4 },
  { p: [-2.5, 0.72], time: 0.6 },
  { p: [9.4, 0.62], time: 0.88 },
  { p: [14, 0.1], time: 1 },
];
function along(u: number): P {
  const i = Math.max(1, PATH.findIndex((k) => k.time >= u));
  const [a, b] = [PATH[i - 1]!, PATH[i]!];
  const t = (u - a.time) / (b.time - a.time);
  return [a.p[0] + (b.p[0] - a.p[0]) * t, a.p[1] + (b.p[1] - a.p[1]) * t];
}
const DROPS = 420;

function Flow({ frame }: { frame: number }) {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: '#D6F6FF', transparent: true, opacity: 0.85 }), DROPS);
    m.frustumCulled = false;
    return m;
  }, []);
  const m = new THREE.Matrix4();
  for (let i = 0; i < DROPS; i++) {
    const r = (k: string) => random(`drop${i}${k}`);
    const u = (r('u') + frame / 300) % 1;
    let [x, y] = along(u);
    let spread = 0.2;
    if (u > 0.33 && u < 0.6) {
      // Turning over in the well: energy is spent here.
      const swirl = Math.sin(((u - 0.33) / 0.27) * Math.PI);
      const a = frame / (16 + r('p') * 14) + r('q') * 7;
      x = WELL.x1 + 0.8 + Math.cos(a) * 0.5 * (0.4 + r('c')) + (x + 3.15) * 0.3;
      y += swirl * r('h') * 2.3 + Math.sin(a) * 0.22;
      spread = 0.06;
    } else if (u < 0.17) spread = 1.5 * (1 - u / 0.19) + 0.2;
    const size = (0.026 + r('s') * 0.034) * Math.min(1, u * 14, (1 - u) * 14);
    m.makeScale(size * (u > 0.62 || (u > 0.17 && u < 0.32) ? 2.6 : 1), size, size);
    m.setPosition(x, Math.max(0.38, y + (r('y') - 0.5) * spread), -0.15 - r('z') * 1.1);
    mesh.setMatrixAt(i, m);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return <primitive object={mesh} />;
}

function Model({ frame }: { frame: number }) {
  const g = useMemo(() => {
    const rear = slab(EARTH_REAR, BACK, CUT);
    const cut = EARTH_CUT.map((p) => slab(p, CUT, 0));
    const lake = slab([[-22, 0], [-10, 0], [inner(WATER), WATER], [-22, WATER]], BACK, 0);
    const ground = slab([[-22, -9], [22, -9], [22, 0], [-22, 0]], BACK, 0);
    return { rear, cut, lake, ground, stones: stones() };
  }, []);
  const tex = useMemo(
    () => ({
      cut: earthTexture('#80634A', ['#57402D', '#9C7C5C', '#6B5039', '#AE9170'], 'cut'),
      rear: earthTexture('#4A3623', ['#2C1F14', '#6B4E32', '#3B2B1B'], 'rear'),
      ground: earthTexture('#33261B', ['#1B130D', '#4B3828', '#241A12'], 'ground'),
    }),
    [],
  );
  const water = { color: '#2E9FC0', transparent: true, roughness: 0.12, metalness: 0, depthWrite: false } as const;
  const ripple = Math.sin(frame / 22) * 0.02;
  return (
    <>
      <mesh geometry={g.ground} receiveShadow>
        <meshStandardMaterial map={tex.ground} roughness={1} />
      </mesh>
      <mesh geometry={g.rear} receiveShadow castShadow>
        <meshStandardMaterial map={tex.rear} roughness={1} />
      </mesh>
      {g.cut.map((geo, i) => (
        <mesh key={i} geometry={geo} receiveShadow castShadow>
          <meshStandardMaterial map={tex.cut} roughness={0.95} />
        </mesh>
      ))}
      {g.stones.map((s, i) => (
        <mesh key={i} position={[s.x, s.y, CUT / 2 + 0.04]} castShadow receiveShadow>
          <boxGeometry args={[s.w, s.h, -CUT + 0.1]} />
          <meshStandardMaterial color={new THREE.Color('#B9B2A2').multiplyScalar(0.72 + s.shade * 0.4)} roughness={0.8} />
        </mesh>
      ))}
      <mesh geometry={g.lake} position={[0, ripple, 0]}>
        <meshStandardMaterial {...water} opacity={0.5} />
      </mesh>
      {/* Bright line of the lake surface */}
      <mesh position={[(inner(WATER) - 22) / 2, WATER + ripple, BACK / 2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[inner(WATER) + 22, -BACK]} />
        <meshStandardMaterial color="#8FE0EE" transparent opacity={0.55} roughness={0.1} />
      </mesh>
      {(
        [
          [inner(0.7), WELL.x1 + 0.2, WELL.floor, INLET_TOP],
          [WELL.x1 + 0.2, WELL.x2 - 0.2, WELL.floor, WELL.water],
          [WELL.x2 - 0.2, 16, WELL.floor, 0.78],
        ] as const
      ).map(([x1, x2, y1, y2], i) => (
        <mesh key={i} position={[(x1 + x2) / 2, (y1 + y2) / 2 + (i === 1 ? ripple * 2 : 0), CUT / 2 - 0.05]}>
          <boxGeometry args={[x2 - x1, y2 - y1, -CUT - 0.2]} />
          <meshStandardMaterial {...water} color="#38B4D6" opacity={0.6} emissive="#0E5E78" emissiveIntensity={0.7} />
        </mesh>
      ))}
      {/* Young paddy beyond the outlet */}
      {Array.from({ length: 90 }, (_, i) => (
        <mesh key={i} position={[10.8 + (i % 15) * 0.5, 0.22, -2.1 - Math.floor(i / 15) * 0.65]} rotation={[0, 0, Math.sin(frame / 24 + i) * 0.06]}>
          <coneGeometry args={[0.1, 0.62 + random(`rice${i}`) * 0.25, 5]} />
          <meshStandardMaterial color="#7FA544" roughness={0.9} />
        </mesh>
      ))}
      <Flow frame={frame} />
    </>
  );
}

const SHOTS = {
  inlet: { from: { x: -6.4, y: 0.75, dist: 38, yaw: -0.32 }, to: { x: -4.3, y: 0.95, dist: 32, yaw: 0.14 } },
  outlet: { from: { x: -1.6, y: 0.95, dist: 33, yaw: 0.14 }, to: { x: 10.2, y: 0.8, dist: 35, yaw: 0.26 } },
};
const LABELS: { text: string; at: [number, number, number]; shot: keyof typeof SHOTS; when: [number, number] }[] = [
  { text: 'වැව', at: [-7.4, 5.1, 0], shot: 'inlet', when: [0.05, 0.7] },
  { text: 'බිසෝකොටුව', at: [-3.15, 5.95, 0], shot: 'inlet', when: [0.2, 1] },
  { text: 'වැව් බැම්ම', at: [1.2, 3.6, 0], shot: 'outlet', when: [0.08, 0.5] },
  { text: 'කුඹුරු', at: [11.4, 1.5, 0], shot: 'outlet', when: [0.66, 1] },
];

export function SluiceCutaway({ shot, frames, labels = true }: { shot: keyof typeof SHOTS; frames: number; labels?: boolean }) {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [0, Math.max(1, frames * 0.82)], [0, 1], { easing: Easing.inOut(Easing.sin), extrapolateRight: 'clamp' });
  const { from, to } = SHOTS[shot];
  const v = (k: 'x' | 'y' | 'dist' | 'yaw') => from[k] + (to[k] - from[k]) * t;
  const camera = useMemo(() => new THREE.PerspectiveCamera(28, 1080 / 1920, 0.1, 200), []);
  camera.position.set(v('x') + Math.sin(v('yaw')) * v('dist'), v('y') + 3.4, Math.cos(v('yaw')) * v('dist'));
  camera.lookAt(v('x'), v('y'), 0);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  // Both shots continue one flow, so the second starts further along.
  const clock = frame + (shot === 'outlet' ? 400 : 0);
  const font = fontById('noto-800');
  return (
    <AbsoluteFill style={{ background: `linear-gradient(#0A1018, #1C2A38 38%, #57483A 56%, ${palette.dark} 60%)` }}>
      <ThreeCanvas width={1080} height={1920} camera={camera} shadows>
        <ambientLight intensity={0.75} color="#BFD4E8" />
        <directionalLight position={[-6, 14, 16]} intensity={2} color="#FFE9CC" castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-18} shadow-camera-right={18} shadow-camera-top={14} shadow-camera-bottom={-10} shadow-bias={-0.0006} />
        <directionalLight position={[14, 8, -10]} intensity={1.4} color="#F5A84A" />
        <Model frame={clock} />
      </ThreeCanvas>
      <AbsoluteFill style={{ background: 'linear-gradient(transparent 48%, rgba(6,8,11,.55) 66%, rgba(6,8,11,.8))' }} />
      {labels &&
        LABELS.filter((l) => l.shot === shot).map((l) => {
          const p = new THREE.Vector3(...l.at).project(camera);
          const o = interpolate(frame / frames, [l.when[0], l.when[0] + 0.06, l.when[1] - 0.04, l.when[1]], [0, 1, 1, l.when[1] === 1 ? 1 : 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
          return (
            <div
              key={l.text}
              style={{ position: 'absolute', left: ((p.x + 1) / 2) * 1080, top: ((1 - p.y) / 2) * 1920, transform: 'translate(-50%, -100%)', opacity: o, color: palette.light, font: `${font.weight} 38px/1.6 '${font.family}'`, whiteSpace: 'nowrap', textShadow: '0 2px 12px rgba(0,0,0,.8)' }}
            >
              {l.text}
              <div style={{ width: 3, height: 34, margin: '2px auto 0', background: palette.accent }} />
            </div>
          );
        })}
      {labels && (
        <div style={{ position: 'absolute', left: 64, top: 286, color: palette.light, opacity: 0.72, font: `${font.weight} 25px/1.6 '${font.family}'` }}>සරල කළ රූප සටහනකි</div>
      )}
    </AbsoluteFill>
  );
}
