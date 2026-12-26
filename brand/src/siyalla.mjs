// සියල්ල, drawn by hand for OMNIS. No font is used: every letter is built from
// pen strokes. The openings are cut wide, because the word is used small.
import { stroke } from './pen.mjs';

/** Width of the word, and the space above it, as shares of the logo width. */
export const SHARE = 1 / 3;
export const SPACE = 0.062;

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
  const s = 18;
  const { strokes, add } = sheet();
  const W = 130;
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
    const inner = x + c + dir * 14;
    add('ink', s, [x + (dir > 0 ? e : l), bowl, -90], [[turn, -90 * dir], e - turn - c - 14 + s / 2]);
    add('ink', s, [inner, bar + s / 2, -90], [bar + s / 2 - 27, [17, 180 * dir]]);
  };
  bowls(0);
  crown(0, 1);
  crown(0, -1);
  add('ink', s, [-10, bar, 0], [50]);
  add('ink', s, [l + 4, -13, -90], [[25, 90], W - s - 58, [25, 90]]);
  let x = W + 25;
  bowls(x);
  crown(x, 1);
  add('ink', s, [x + l, bowl, -90], [bowl - 27 - 36, [36, 90], 5]);
  x += W + 25;
  // R: middle of the ring. The right half slides down on the cut, like the O.
  const R = 59;
  const la = (x, slide, fill) => {
    const m = x + R + s / 2;
    const [top, stem] = [s / 2, m + 20];
    const mid = top + R + slide;
    const r = (m + R - stem) / 2;
    add('ink', s, [m, top, 180], [[R, -180]]);
    add(fill, s, [m, top + slide, 0], [[R, 90], 1, [r, 180], R + top - 48]);
    add(fill, 15, [m, 48 + slide, 0], [36]);
    add(fill, s, [m, top + 2 * R + slide, 0], [[R, -40]]);
  };
  la(x, 0, 'ink');
  add('ink', 13, [x + 98, 20, -90], [70]);
  add('ink', 13, [x + 98, -43.5, 0], [6, [15, 180], 6]);
  la(x + 2 * R + s + 24, 18, 'accent');
  return finish('Split Ring', strokes);
}

// ---------- 2. One Line: an even, round-ended line; the two ල share one base ----------
function oneLine() {
  const s = 17.5;
  const { strokes, add } = sheet();
  const line = (fill, from, moves, a = false, b = false) => add(fill, s, from, moves, { round: [a, b] });
  const W = 126;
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
  let x = W + 26;
  bowls(x);
  crown(x, 1);
  line('ink', [x + l, base - r, -90], [base - r - 26 - 32, [32, 90], 6], false, true);
  x += W + 26;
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
  line('ink', [one.right - 22, s / 2, -90], [32, [15, 90], 0.01, [15, 180], 12]);
  const cut = two.right - bend - 14;
  line('ink', [one.from, low, 0], [cut - one.from]);
  line('accent', [cut, low, 0], [22, [bend, -62]], false, true);
  return finish('One Line', strokes);
}

// ---------- 3. Cut Stone: solid blocks opened by thin cuts ----------
function cutStone() {
  const [s, g] = [20, 15];
  const { strokes, add } = sheet();
  const h = s / 2;
  const W = 3 * s + 2 * g + 6;
  const [l, c, e] = [h, W / 2, W - h];
  const [bar, base] = [s + g + h - 2, 100 - h];
  const block = (fill, x0, y0, x1, y1) => add(fill, y1 - y0, [x0, (y0 + y1) / 2, 0], [x1 - x0]);
  const bowls = (x) => {
    add('ink', s, [x + l, bar + h, 90], [base - bar - s, [h, -90], e - l - s, [h, -90], base - bar - s]);
    block('ink', x + c - h, bar + h + 11, x + c + h, base);
  };
  const crown = (x, dir) => {
    const inner = c + dir * (g / 2 - 1.5);
    const [a, b] = [inner, inner + dir * s].sort((p, q) => p - q);
    const side = dir > 0 ? e : l;
    add('ink', s, [x + side, bar + h, -90], [[h, -90 * dir], Math.abs(side - inner) - h]);
    block('ink', x + a, s, x + b, bar);
    add('ink', s, [x + (a + b) / 2, s, -90], [[h, 90 * dir], Math.abs(side - inner) + h - s]);
  };
  const gap = 12;
  bowls(0);
  crown(0, 1);
  crown(0, -1);
  block('ink', -12, bar - h, 20, bar + h);
  add('accent', 17, [8.5, -gap, -90], [10, [10, 90], W - 37, [10, 90], 10]);
  let x = W + 22;
  bowls(x);
  crown(x, 1);
  add('ink', s, [x + l, bar + h, -90], [bar + h - s, [h, 90], c - g / 2 - s]);
  x += W + 22;
  const [L, low, top, foot] = [114, 128, 17, 24];
  const la = (x) => {
    const [right, stem] = [x + L - h, x + 54];
    block('ink', x + s + 12, bar - h, x + L - s - 12, bar + 6);
    add('ink', s, [stem, bar - h, 90], [base - bar, [h, -90], right - stem - s, [h, -90], base - s - top, [top, -90], L - s - 2 * top, [top, -90], low - foot - h - top, [foot, -90], L - h - foot]);
  };
  la(x);
  block('accent', x + L - s, -gap - 40, x + L - 3, -gap);
  add('accent', 15, [x + L - 3.1, -gap - 32.5, 0], [0.1, [7.5, 180], 0.1]); // solid half round flag
  la(x + L + 22);
  return finish('Cut Stone', strokes);
}

export const DESIGNS = { ring: splitRing(), line: oneLine(), stone: cutStone() };
