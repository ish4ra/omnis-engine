// The camera's lens and film: focus blur, bloom, light shafts, vignette and a
// filmic colour curve, all from one high-range render of the scene.
import { useFrame } from '@react-three/fiber';
import { ThreeCanvas } from '@remotion/three';
import { useMemo } from 'react';
import { useCurrentFrame } from 'remotion';
import * as THREE from 'three';
import type { World } from './world.ts';

const QUAD = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader: `varying vec2 vUv;\n${fragmentShader}`, uniforms, depthTest: false, depthWrite: false });

function makeFilm() {
  const half = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const;
  const main = new THREE.WebGLRenderTarget(2, 2, { ...half, samples: 4 });
  main.depthTexture = new THREE.DepthTexture(2, 2, THREE.UnsignedIntType);
  const small = [0, 1, 2, 3, 4, 5].map(() => new THREE.WebGLRenderTarget(2, 2, { ...half, depthBuffer: false }));
  const tex = () => ({ value: null as THREE.Texture | null });
  const step = { value: new THREE.Vector2() };
  const bright = pass(
    /* glsl */ `uniform sampler2D tMap; uniform vec2 uStep; uniform float uCut;
    void main() {
      vec3 c = vec3(0.0);
      for (int i = 0; i < 4; i++) c += min(vec3(24.0), texture2D(tMap, vUv + uStep * vec2(i < 2 ? -1.0 : 1.0, (i == 0 || i == 2) ? -1.0 : 1.0)).rgb);
      c *= 0.25;
      float l = max(c.r, max(c.g, c.b));
      gl_FragColor = vec4(c * (uCut > 0.0 ? smoothstep(uCut * 0.7, uCut * 2.4, l) : 1.0), 1.0);
    }`,
    { tMap: tex(), uStep: step, uCut: { value: 0.9 } },
  );
  const blur = pass(
    /* glsl */ `uniform sampler2D tMap; uniform vec2 uStep;
    void main() {
      vec3 c = texture2D(tMap, vUv).rgb * 0.227;
      c += (texture2D(tMap, vUv + uStep * 1.385).rgb + texture2D(tMap, vUv - uStep * 1.385).rgb) * 0.316;
      c += (texture2D(tMap, vUv + uStep * 3.231).rgb + texture2D(tMap, vUv - uStep * 3.231).rgb) * 0.0703;
      gl_FragColor = vec4(c, 1.0);
    }`,
    { tMap: tex(), uStep: step },
  );
  // Light streaming from one point, smeared out of the glow at a quarter of the size.
  const rays = pass(
    /* glsl */ `uniform sampler2D tMap; uniform vec2 uSun;
    void main() {
      vec3 s = vec3(0.0); vec2 dir = (uSun - vUv) / 18.0; vec2 u = vUv; float w = 1.0;
      for (int i = 0; i < 18; i++) { u += dir * 0.85; s += texture2D(tMap, clamp(u, 0.0, 1.0)).rgb * w; w *= 0.93; }
      gl_FragColor = vec4(s / 11.0, 1.0);
    }`,
    { tMap: tex(), uSun: { value: new THREE.Vector2() } },
  );
  const final = pass(
    /* glsl */ `uniform sampler2D tMap, tDepth, tB0, tB1, tB2, tRays;
    uniform vec2 uPixel; uniform float uNear, uFar, uFocus, uBlur, uBloom, uShafts, uExposure; uniform vec3 uTint;
    float dist(vec2 u) { float z = texture2D(tDepth, u).r * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
    float soft(float d) { return clamp(abs(d - uFocus) / max(d, 0.3) * uBlur, 0.0, 1.0) * (d < uFocus ? 1.5 : 1.0); }
    // Fitted ACES: strong reds roll off towards warm light instead of clipping flat.
    vec3 film(vec3 x) {
      x = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * x;
      x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081);
      return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * x, 0.0, 1.0);
    }
    void main() {
      float d = dist(vUv);
      float r = soft(d) * 15.0;
      // Turned differently at each pixel, and the same on every frame.
      float spin = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      vec3 c = texture2D(tMap, vUv).rgb;
      if (r > 0.7) {
        vec3 sum = c; float w = 1.0;
        for (int i = 0; i < 24; i++) {
          float k = sqrt((float(i) + 0.5) / 24.0), a = float(i) * 2.39996 + spin;
          vec2 u = vUv + vec2(cos(a), sin(a)) * k * r * uPixel;
          float dd = dist(u);
          // Sharp things in front must not smear over a soft background.
          float take = dd < d - 0.6 ? clamp(soft(dd) * 15.0 / max(0.5, k * r), 0.0, 1.0) : 1.0;
          // Capped and barely favoured: a pinpoint highlight would scatter into grain.
          vec3 s = min(vec3(1.5), texture2D(tMap, u).rgb);
          float glint = take * (1.0 + 0.1 * max(s.r, max(s.g, s.b)));
          sum += s * glint; w += glint;
        }
        c = sum / w;
      }
      c += (texture2D(tB0, vUv).rgb * 0.5 + texture2D(tB1, vUv).rgb * 0.65 + texture2D(tB2, vUv).rgb * 0.8) * uBloom;
      if (uShafts > 0.0) c += texture2D(tRays, vUv).rgb * uShafts;
      vec2 q = (vUv - 0.5) * vec2(0.82, 1.0);
      c *= uTint * uExposure * (1.0 - 0.62 * smoothstep(0.28, 0.78, length(q)));
      c = film(c * 1.35);
      c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.05);
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.35);
      c = pow(max(c, 0.0), vec3(1.0 / 2.2));
      // Still dither, the same on every frame: hides banding without flicker.
      float g = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      gl_FragColor = vec4(c + (g - 0.5) / 160.0, 1.0);
    }`,
    { tMap: tex(), tDepth: tex(), tB0: tex(), tB1: tex(), tB2: tex(), tRays: tex(), uPixel: { value: new THREE.Vector2() }, uNear: { value: 0.1 }, uFar: { value: 100 }, uFocus: { value: 8 }, uBlur: { value: 0.5 }, uBloom: { value: 0.7 }, uShafts: { value: 0.3 }, uExposure: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) } },
  );
  // Contact shadow, read from the depth of the picture at half size.
  const [lit, dim, dim2] = [half, half, half].map((h) => new THREE.WebGLRenderTarget(2, 2, { ...h, depthBuffer: false })) as [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  const DIST = /* glsl */ `uniform sampler2D tDepth; uniform float uNear, uFar; uniform vec2 uTan;
    float dist(vec2 u) { float z = texture2D(tDepth, u).r * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }`;
  const lensUniforms = { tDepth: tex(), uNear: { value: 0.1 }, uFar: { value: 100 }, uTan: { value: new THREE.Vector2() } };
  const corners = pass(
    /* glsl */ `${DIST} uniform float uReach; uniform vec2 uStep;
    vec3 at(vec2 u) { float d = dist(u); return vec3((u * 2.0 - 1.0) * uTan * d, -d); }
    void main() {
      vec3 p = at(vUv);
      // The nearer neighbour on each side, so edges keep their own normal.
      vec3 r = at(vUv + vec2(uStep.x, 0.0)) - p, l = p - at(vUv - vec2(uStep.x, 0.0));
      vec3 t = at(vUv + vec2(0.0, uStep.y)) - p, b = p - at(vUv - vec2(0.0, uStep.y));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
      float spin = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      vec2 reach = 0.5 * uReach / (uTan * -p.z);
      float dark = 0.0;
      for (int i = 0; i < 12; i++) {
        float k = (float(i) + 0.5) / 12.0, a = float(i) * 2.39996 + spin;
        vec3 d = at(vUv + vec2(cos(a), sin(a)) * k * reach) - p;
        float q = dot(d, d);
        dark += max(0.0, dot(n, d) - 0.012 * -p.z * 0.1) / (q + 0.02 * uReach * uReach) * sqrt(q) * smoothstep(1.6 * uReach, 0.4 * uReach, sqrt(q));
      }
      gl_FragColor = vec4(clamp(1.0 - dark / 12.0 * 1.9, 0.0, 1.0), -p.z, 0.0, 1.0);
    }`,
    { ...lensUniforms, uReach: { value: 0.8 }, uStep: step },
  );
  const soften = pass(
    /* glsl */ `uniform sampler2D tMap; uniform vec2 uStep;
    void main() {
      vec2 c = texture2D(tMap, vUv).rg; float s = c.r, w = 1.0;
      for (int i = -3; i <= 3; i++) if (i != 0) { vec2 q = texture2D(tMap, vUv + uStep * float(i)).rg; float k = exp(-abs(q.g - c.g) * 9.0 / (0.05 * c.g + 0.2)); s += q.r * k; w += k; }
      gl_FragColor = vec4(s / w, c.g, 0.0, 1.0);
    }`,
    { tMap: tex(), uStep: step },
  );
  const shade = pass(/* glsl */ `uniform sampler2D tMap, tDark; uniform float uAo; void main() { gl_FragColor = vec4(texture2D(tMap, vUv).rgb * mix(1.0, texture2D(tDark, vUv).r, uAo), 1.0); }`, { tMap: tex(), tDark: tex(), uAo: { value: 0 } });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), final);
  quad.frustumCulled = false;
  const flat = new THREE.Camera();
  const size = new THREE.Vector2();
  const sun = new THREE.Vector3();

  return (gl: THREE.WebGLRenderer, { scene, camera, lens, shadows }: World) => {
    gl.getDrawingBufferSize(size);
    const [w, h] = [size.x, size.y];
    if (main.width !== w || main.height !== h) {
      main.setSize(w, h);
      lit.setSize(w, h);
      [dim, dim2].forEach((t) => t.setSize(Math.ceil(w / 2), Math.ceil(h / 2)));
      small.forEach((t, i) => t.setSize(Math.ceil(w / 2 ** (2 + (i >> 1))), Math.ceil(h / 2 ** (2 + (i >> 1)))));
    }
    gl.toneMapping = THREE.NoToneMapping;
    if (shadows && !gl.shadowMap.enabled) Object.assign(gl.shadowMap, { enabled: true, type: THREE.PCFShadowMap });
    const draw = (material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => {
      quad.material = material;
      gl.setRenderTarget(to);
      gl.render(quad, flat);
    };
    gl.setRenderTarget(main);
    gl.clear();
    gl.render(scene, camera);
    let picture = main;
    if (lens.ao) {
      const c = corners.uniforms;
      c.tDepth!.value = main.depthTexture;
      [c.uNear!.value, c.uFar!.value, c.uReach!.value] = [camera.near, camera.far, lens.aoReach ?? 0.8];
      const tan = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom;
      c.uTan!.value.set(tan * camera.aspect, tan);
      step.value.set(1 / dim.width, 1 / dim.height);
      draw(corners, dim);
      soften.uniforms.tMap!.value = dim.texture;
      step.value.set(1 / dim.width, 0);
      draw(soften, dim2);
      soften.uniforms.tMap!.value = dim2.texture;
      step.value.set(0, 1 / dim.height);
      draw(soften, dim);
      [shade.uniforms.tMap!.value, shade.uniforms.tDark!.value, shade.uniforms.uAo!.value] = [main.texture, dim.texture, lens.ao];
      draw(shade, lit);
      picture = lit;
    }
    // Three widths of glow, each made from the one before.
    for (let i = 0; i < 3; i++) {
      const [a, b] = [small[i * 2]!, small[i * 2 + 1]!];
      const from = i ? small[i * 2 - 2]! : picture;
      bright.uniforms.tMap!.value = from.texture;
      bright.uniforms.uCut!.value = i ? 0 : 1.1;
      step.value.set(1 / from.width, 1 / from.height);
      draw(bright, a);
      for (let k = 0; k < 2; k++) {
        blur.uniforms.tMap!.value = a.texture;
        step.value.set((1 + k) / a.width, 0);
        draw(blur, b);
        blur.uniforms.tMap!.value = b.texture;
        step.value.set(0, (1 + k) / a.height);
        draw(blur, a);
      }
    }
    const u = final.uniforms;
    u.tMap!.value = picture.texture;
    u.tDepth!.value = main.depthTexture;
    [u.tB0!.value, u.tB1!.value, u.tB2!.value] = [small[0]!.texture, small[2]!.texture, small[4]!.texture];
    u.uPixel!.value.set(1 / 1080, 1 / 1920);
    sun.copy(lens.sun).project(camera);
    const shafts = sun.z < 1 ? lens.shafts : 0;
    if (shafts > 0) {
      rays.uniforms.tMap!.value = small[2]!.texture;
      rays.uniforms.uSun!.value.set(sun.x * 0.5 + 0.5, sun.y * 0.5 + 0.5);
      draw(rays, small[1]!);
    }
    u.tRays!.value = small[1]!.texture;
    [u.uNear!.value, u.uFar!.value, u.uFocus!.value, u.uBlur!.value] = [camera.near, camera.far, lens.focus, lens.blur];
    [u.uBloom!.value, u.uShafts!.value, u.uExposure!.value] = [lens.bloom, shafts, lens.exposure];
    u.uTint!.value.copy(lens.tint);
    draw(final, null);
  };
}

function Film({ world }: { world: World }) {
  const film = useMemo(makeFilm, []);
  // A priority above zero hands the drawing over to this function.
  useFrame(({ gl }) => film(gl, world), 1);
  return null;
}

/** Runs one world: builds it once, then places and films it for every frame. */
export function Cinema({ build, frames, offset = 0, overlay }: { build: () => World; frames: number; offset?: number; overlay?: (world: World, frame: number) => React.ReactNode }) {
  const frame = useCurrentFrame() - offset;
  const world = useMemo(build, []);
  world.update(frame, frames);
  world.camera.updateMatrixWorld();
  world.camera.updateProjectionMatrix();
  return (
    <>
      <ThreeCanvas width={1080} height={1920} camera={world.camera} gl={{ antialias: false, alpha: false }}>
        <Film world={world} />
      </ThreeCanvas>
      {overlay?.(world, frame)}
    </>
  );
}
