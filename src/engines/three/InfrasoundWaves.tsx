// Infrasound: long, slow rings of pressure crossing dark air. A tight, fast band
// that fades early stands for sound people hear. An illustration, not to scale.
import { ThreeCanvas } from '@remotion/three';
import { useMemo } from 'react';
import { AbsoluteFill, Easing, interpolate, random, useCurrentFrame } from 'remotion';
import * as THREE from 'three';
import { additive, AMBER, CYAN, dotTexture, during, Label } from './glow.tsx';

const VERT = /* glsl */ `
  uniform float uTime;
  varying vec2 vP;
  varying float vH;
  // Pressure at distance r: long rings that keep their strength.
  float slow(float r) { return sin(r * 1.15 - uTime * 1.5) * exp(-r * 0.045) * smoothstep(0.0, 1.6, r); }
  void main() {
    vP = position.xy;
    float r = length(vP);
    vH = slow(r);
    vec3 p = position;
    p.z += vH * 0.85;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;
const FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uHuman;
  uniform vec3 uCyan;
  uniform vec3 uAmber;
  varying vec2 vP;
  varying float vH;
  void main() {
    float r = length(vP);
    float crest = pow(max(0.0, vH), 3.0);
    // Fine contour lines give the rings a glassy, translucent body.
    float lines = pow(0.5 + 0.5 * cos(r * 14.0 - uTime * 1.5), 14.0) * 0.16;
    vec3 col = uCyan * (crest * 1.25 + lines * exp(-r * 0.05) + max(0.0, vH) * 0.14);
    // Audible sound: short waves, bright near the source and soon gone.
    float quick = pow(0.5 + 0.5 * sin(r * 17.0 - uTime * 11.0), 4.0) * exp(-r * 0.62) * uHuman;
    col += uAmber * quick * 1.5;
    float edge = 1.0 - smoothstep(13.0, 21.0, r);
    gl_FragColor = vec4(col * edge, 1.0);
  }`;

function Rings({ time, human }: { time: number; human: number }) {
  const mesh = useMemo(() => {
    const material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uTime: { value: 0 }, uHuman: { value: 1 }, uCyan: { value: new THREE.Color(CYAN) }, uAmber: { value: new THREE.Color(AMBER) } },
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      // Adds light without making the canvas opaque, so the backdrop shows through.
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
    });
    return new THREE.Mesh(new THREE.RingGeometry(0.02, 21, 180, 150), material);
  }, []);
  mesh.material.uniforms.uTime!.value = time;
  mesh.material.uniforms.uHuman!.value = human;
  return <primitive object={mesh} rotation={[-Math.PI / 2, 0, 0]} />;
}

const AIR = 1500;
/** Air itself: motes that rock to and fro as each long wave passes. */
function Air({ time }: { time: number }) {
  const points = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(AIR * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(AIR * 3), 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.13, map: dotTexture(), vertexColors: true, ...additive }));
    p.frustumCulled = false;
    return p;
  }, []);
  const [pos, col] = [points.geometry.attributes.position!, points.geometry.attributes.color!];
  const cyan = new THREE.Color(CYAN);
  for (let i = 0; i < AIR; i++) {
    const r = Math.sqrt(random(`r${i}`)) * 17 + 0.6;
    const a = random(`a${i}`) * Math.PI * 2;
    const y = 0.3 + random(`y${i}`) ** 1.6 * 8;
    const wave = Math.sin(r * 1.15 - time * 1.5);
    const d = r + wave * 0.32;
    pos.setXYZ(i, Math.cos(a) * d, y + wave * 0.1, Math.sin(a) * d);
    const glow = (0.12 + 0.75 * Math.max(0, wave) ** 3) * Math.exp(-r * 0.05) * (1 - y * 0.08);
    col.setXYZ(i, cyan.r * glow, cyan.g * glow, cyan.b * glow);
  }
  pos.needsUpdate = col.needsUpdate = true;
  return <primitive object={points} />;
}

export function InfrasoundWaves({ frames, labels = true }: { frames: number; labels?: boolean }) {
  const frame = useCurrentFrame();
  const t = frame / Math.max(1, frames - 1);
  const ease = interpolate(t, [0, 1], [0, 1], { easing: Easing.inOut(Easing.sin), extrapolateRight: 'clamp' });
  // Start 8 seconds in, so the rings already fill the view.
  const time = 8 + frame / 30;
  // Audible sound is the comparison, then it gives way to the long waves.
  const human = interpolate(t, [0, 0.42, 0.62], [1, 1, 0.12], { extrapolateRight: 'clamp' });
  const camera = useMemo(() => new THREE.PerspectiveCamera(40, 1080 / 1920, 0.1, 200), []);
  const yaw = -0.25 + ease * 0.5;
  const distance = 12.5 + ease * 5.5;
  camera.position.set(Math.sin(yaw) * distance, 7 + ease * 1.4, Math.cos(yaw) * distance);
  camera.lookAt(0, -2.6, 0);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  return (
    <AbsoluteFill style={{ background: 'radial-gradient(ellipse 95% 48% at 50% 42%, #0E2A3A, #081521 55%, #04080D)' }}>
      <ThreeCanvas width={1080} height={1920} camera={camera} gl={{ alpha: true }}>
        <Rings time={time} human={human} />
        <Air time={time} />
        <sprite scale={[2.4, 2.4, 1]} position={[0, 0.1, 0]}>
          <spriteMaterial map={useMemo(dotTexture, [])} color="#CFF6FF" opacity={0.75 + 0.2 * Math.sin(time * 1.5)} {...additive} />
        </sprite>
      </ThreeCanvas>
      <AbsoluteFill style={{ background: 'linear-gradient(transparent 50%, rgba(4,8,13,.6) 66%, rgba(4,8,13,.8))' }} />
      {labels && (
        <>
          <Label x={64} y={250} colour={AMBER} opacity={during(t, 0.04, 1) * (0.45 + 0.55 * human)} big="20 – 20,000 Hz">
            මිනිස් කනට ඇසෙන පරාසය
          </Label>
          <Label x={64} y={400} colour={CYAN} opacity={during(t, 0.3, 1)} big="20 Hz ට අඩු">
            අධෝධ්වනි තරංග
          </Label>
        </>
      )}
    </AbsoluteFill>
  );
}
