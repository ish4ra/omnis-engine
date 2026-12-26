// සියල්ල, drawn by hand for OMNIS. No font is used: every letter is built from
// pen strokes on the same scale as the logo (cap height 100).
import { stroke } from './pen.mjs';

/** One path per colour, so touching strokes merge without a seam. */
function finish(name, strokes) {
  const all = strokes.flatMap((p) => p.points);
  const [xs, ys] = [all.map((p) => p[0]), all.map((p) => p[1])];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  const parts = ['ink', 'accent'].map((fill) => ({ fill, d: strokes.filter((s) => s.fill === fill).map((s) => s.d).join('') })).filter((p) => p.d);
  return { name, parts, box: { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y } };
}
const sheet = () => {
  const strokes = [];
  return { strokes, add: (fill, ...a) => strokes.push({ ...stroke(...a), fill }) };
};

// ---------- 1. Split Ring: letters cut from the rings of the O ----------
function splitRing() {
  const s = 19;
  const { strokes, add } = sheet();
  const W = 128;
  const bar = 44;
  const rb = (W - s) / 4;
  const bowl = 100 - s / 2 - rb;
  const turn = bowl - bar; // shoulder radius
  const [l, c, e] = [s / 2, W / 2, W - s / 2];
  const bowls = (x) => {
    add('ink', s, [x + c, bowl, 90], [[rb, 180]]);
    add('ink', s, [x + c, bowl, 90], [[rb, -180]]);
  };
  // Shoulder of a bowl into the middle bar, then the half ring that stands on it.
  const crown = (x, dir) => {
    const inner = x + c + dir * 14.5;
    add('ink', s, [x + (dir > 0 ? e : l), bowl, -90], [[turn, -90 * dir], e - turn - c - 5]);
    add('ink', s, [inner, bar + s / 2, -90], [bar + s / 2 - 27, [17, 180 * dir]]);
  };
  bowls(0);
  crown(0, 1);
  crown(0, -1);
  add('ink', s, [-10, bar, 0], [50]);
  add('ink', s, [l + 4, -13, -90], [[25, 90], W - s - 58, [25, 90]]);
  let x = W + 20;
  bowls(x);
  crown(x, 1);
  add('ink', s, [x + l, bowl, -90], [bowl - 27 - 36, [36, 90], 5]);
  x += W + 20;
  // R: middle of the ring. The right half slides down on the cut, like the O.
  const R = 57;
  const la = (x, slide, fill) => {
    const m = x + R + s / 2;
    const [top, stem] = [s / 2, m + 18];
    const mid = top + R + slide;
    const r = (m + R - stem) / 2;
    add('ink', s, [m, top, 180], [[R, -180]]);
    add(fill, s, [m, top + slide, 0], [[R, 90], 1, [r, 180], R + top - 47]);
    add(fill, 17, [m, 47 + slide, 0], [35]);
    add(fill, s, [m, top + 2 * R + slide, 0], [[R, -43]]);
  };
  la(x, 0, 'ink');
  add('ink', 14, [x + 97, 20, -90], [68]);
  add('ink', 14, [x + 97, -41, 0], [6, [14, 180], 6]);
  la(x + 2 * R + s + 18, 17, 'accent');
  return finish('Split Ring', strokes);
}

// ---------- 2. One Line: an even, round-ended line; the two ල share one base ----------
function oneLine() {
  const s = 18;
  const { strokes, add } = sheet();
  const line = (fill, from, moves, a = false, b = false) => add(fill, s, from, moves, { round: [a, b] });
  const W = 122;
  const [bar, base] = [42, 94];
  const r = (W - s) / 4;
  const [l, c, e] = [s / 2, W / 2, W - s / 2];
  const bowls = (x) => {
    line('ink', [x + c, base - r, 90], [[r, 180]], true);
    line('ink', [x + c, base - r, 90], [[r, -180]], true);
  };
  const crown = (x, dir) => {
    const run = e - c - 13 - 22 - 9;
    line('ink', [x + (dir > 0 ? e : l), base - r, -90], [base - r - bar - 18, [18, -90 * dir], run + 4, [9, 90 * dir], bar - 9 - 25, [16, 146 * dir]], false, true);
  };
  bowls(0);
  crown(0, 1);
  crown(0, -1);
  line('ink', [2, bar, 0], [30], true);
  line('ink', [l + 5, -14, -90], [[22, 90], W - s - 54, [22, 90]], true, true);
  let x = W + 22;
  bowls(x);
  crown(x, 1);
  line('ink', [x + l, base - r, -90], [base - r - 26 - 32, [32, 90], 6], false, true);
  x += W + 22;
  const [L, low, bend] = [118, 130, 36];
  const la = (x) => {
    const [left, right, stem] = [x + s / 2, x + L - s / 2, x + 58];
    const curl = (right - stem) / 2;
    line('ink', [x + 40, bar, 0], [38], true, true);
    line('ink', [stem, bar, 90], [14, [curl, -180], bar + 14 - s / 2 - bend, [bend, -90], right - left - 2 * bend, [bend, -90], low - s / 2 - 2 * bend, [bend, -90]]);
    return { from: left + bend, right };
  };
  const one = la(x);
  const two = la(x + L + 20);
  line('ink', [one.right - 22, s / 2, -90], [31, [14, 90], 0.01, [14, 180], 10]);
  const cut = two.right - bend - 14;
  line('ink', [one.from, low, 0], [cut - one.from]);
  line('accent', [cut, low, 0], [22, [bend, -62]], false, true);
  return finish('One Line', strokes);
}

// ---------- 3. Cut Stone: solid blocks opened by thin cuts ----------
function cutStone() {
  const [s, g] = [25, 7.5];
  const { strokes, add } = sheet();
  const h = s / 2;
  const W = 3 * s + 2 * g;
  const [l, c, e] = [h, W / 2, W - h];
  const [bar, base] = [s + g + h, 100 - h];
  const block = (fill, x0, y0, x1, y1) => add(fill, y1 - y0, [x0, (y0 + y1) / 2, 0], [x1 - x0]);
  const bowls = (x) => {
    add('ink', s, [x + l, bar + h, 90], [base - bar - s, [h, -90], e - l - s, [h, -90], base - bar - s]);
    block('ink', x + c - h, bar + h + g, x + c + h, base);
  };
  const crown = (x, dir) => {
    const inner = c + dir * (g / 2);
    const [a, b] = [inner, inner + dir * s].sort((p, q) => p - q);
    add('ink', s, [x + (dir > 0 ? e : l), bar + h, -90], [0.01, [h, -90 * dir], Math.abs((dir > 0 ? e : l) - inner) - h]);
    block('ink', x + a, s, x + b, bar);
    add('ink', s, [x + (a + b) / 2, s, -90], [0.01, [h, 90 * dir], W / 2 - g / 2 - s]);
  };
  bowls(0);
  crown(0, 1);
  crown(0, -1);
  block('ink', -11, bar - h, 20, bar + h);
  add('accent', 18, [9, -g, -90], [11, [9, 90], W - 36, [9, 90], 11]);
  let x = W + 17;
  bowls(x);
  crown(x, 1);
  add('ink', s, [x + l, bar + h, -90], [bar + h - s, [h, 90], c - g / 2 - s]);
  x += W + 17;
  const L = 112;
  const la = (x) => {
    const [right, stem, low] = [x + L - h, x + 53, 100 + g + h];
    block('ink', x + s + g, s + g, x + L - s - g, s + g + 17);
    add('ink', s, [stem, s + g, 90], [base - h - s - g, [h, -90], right - stem - s, [h, -90], base - h - 24, [24 - h + 0.0 + 6, -90], right - x - h - 2 * 18 + 0, [18, -90], low - 18 - 24, [24, -90], L - h - 24]);
  };
  la(x);
  block('accent', x + L - s, -g - 40, x + L - 7, -g);
  add('accent', 14, [x + L - 7.1, -g - 33, 0], [0.1, [7, 180], 0.1]); // solid half round flag
  la(x + L + 17);
  return finish('Cut Stone', strokes);
}

export const DESIGNS = { ring: splitRing(), line: oneLine(), stone: cutStone() };
