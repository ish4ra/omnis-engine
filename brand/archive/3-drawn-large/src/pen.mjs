// A pen that draws a heavy stroke as one closed outline, using only straight
// lines and circular arcs: the parts the OMNIS O is made of.
export const n = (v) => String(+v.toFixed(3));

const rad = (deg) => (deg * Math.PI) / 180;

/**
 * weight: stroke width. from: [x, y, heading], heading 0 = right, 90 = down.
 * moves: a number goes straight; [radius, degrees] turns, positive = clockwise.
 * round: [start, end] true for a round end instead of a square cut.
 */
export function stroke(weight, from, moves, { round = [false, false] } = {}) {
  const h = weight / 2;
  let [x, y, a] = from;
  const points = [];
  const side = (k) => [x - Math.sin(rad(a)) * h * k, y + Math.cos(rad(a)) * h * k];
  const right = [];
  const left = [];
  const start = { l: side(-1), r: side(1) };
  let prev = start;
  points.push(start.l, start.r);
  const step = (make) => {
    const next = { l: side(-1), r: side(1) };
    left.push(make(next.l, -1));
    right.unshift(make(prev.r, 1, true));
    points.push(next.l, next.r);
    prev = next;
  };
  const cap = () => {
    for (let d = -90; d <= 90; d += 3) points.push([x + Math.cos(rad(a + d)) * h, y + Math.sin(rad(a + d)) * h]);
  };
  if (round[0]) { a += 180; cap(); a -= 180; }
  for (const m of moves) {
    if (typeof m === 'number') {
      x += Math.cos(rad(a)) * m;
      y += Math.sin(rad(a)) * m;
      step(([px, py]) => `L${n(px)} ${n(py)}`);
      continue;
    }
    const [r, turn] = m;
    const s = Math.sign(turn);
    if (r < h - 1e-6) throw new Error(`turn radius ${r} is tighter than half the stroke`);
    for (let rest = Math.abs(turn); rest > 1e-6; rest -= 90) {
      const part = Math.min(90, rest);
      const c = [x - Math.sin(rad(a)) * r * s, y + Math.cos(rad(a)) * r * s];
      const a0 = a;
      for (let d = 0; d <= part; d += 1) {
        const t = rad(a0 + d * s);
        for (const k of [-1, 1]) points.push([c[0] + Math.sin(t) * r * s - Math.sin(t) * h * k, c[1] - Math.cos(t) * r * s + Math.cos(t) * h * k]);
      }
      a = a0 + part * s;
      x = c[0] + Math.sin(rad(a)) * r * s;
      y = c[1] - Math.cos(rad(a)) * r * s;
      step(([px, py], k, back) => {
        const R = r - k * s * h;
        const sweep = (s > 0) !== Boolean(back) ? 1 : 0;
        return R < 1e-3 ? `L${n(px)} ${n(py)}` : `A${n(R)} ${n(R)} 0 0 ${sweep} ${n(px)} ${n(py)}`;
      });
    }
  }
  if (round[1]) cap();
  const at = ([px, py]) => `${n(px)} ${n(py)}`;
  const d =
    `M${at(start.l)}${left.join('')}` +
    (round[1] ? `A${n(h)} ${n(h)} 0 0 1 ${at(prev.r)}` : `L${at(prev.r)}`) +
    right.join('') +
    (round[0] ? `A${n(h)} ${n(h)} 0 0 1 ${at(start.l)}` : '') + 'Z';
  return { d, points, end: [x, y, a] };
}
