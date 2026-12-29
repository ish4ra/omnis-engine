// Seeded noise for sculpting. Pure, so every frame and every machine agree.
export const hash = (x: number, y: number, z: number) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 ^ 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Smooth value noise, -1 to 1. */
export function noise3(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [ease(x - i), ease(y - j), ease(z - k)];
  const row = (b: number, c: number) => mix(hash(i, j + b, k + c), hash(i + 1, j + b, k + c), u);
  return mix(mix(row(0, 0), row(1, 0), v), mix(row(0, 1), row(1, 1), v), w) * 2 - 1;
}
export function fbm(x: number, y: number, z: number, octaves = 4): number {
  let [sum, gain, scale] = [0, 0.5, 1];
  for (let o = 0; o < octaves; o++, gain *= 0.5, scale *= 2.03) sum += gain * noise3(x * scale + o * 17.3, y * scale - o * 9.1, z * scale + o * 4.7);
  return sum;
}
/** Folded noise: sharp creases between soft swellings, like living tissue. */
export const ridged = (x: number, y: number, z: number, octaves = 4) => 1 - Math.abs(fbm(x, y, z, octaves)) * 2;

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const lerp = mix;
/** Rises fast and settles. */
export const easeOut = (t: number, p = 3) => 1 - (1 - clamp(t)) ** p;

/** A fast repeatable stream of numbers from 0 to 1. */
export function stream(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
