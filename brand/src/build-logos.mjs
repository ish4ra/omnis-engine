// Builds every OMNIS logo as pure vector paths.
// Marks are drawn on a unit where the O has radius 50; wordmarks are outlined
// from OFL fonts and spaced by explicit ink-to-ink gaps, so no SVG needs a font.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import opentype from 'opentype.js';
import { DESIGNS, SHARE, SPACE } from './siyalla.mjs';

const BRAND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(readFileSync(path.join(BRAND, 'brand-config.json'), 'utf8'));

const n = (v) => String(+v.toFixed(3));

// ---------- geometry ----------
const ellipse = (cx, cy, rx, ry = rx, tilt = 0) => {
  const t = (tilt * Math.PI) / 180;
  const dx = rx * Math.cos(t);
  const dy = rx * Math.sin(t);
  const arc = (x, y) => `A${n(rx)} ${n(ry)} ${n(tilt)} 0 1 ${n(x)} ${n(y)}`;
  return `M${n(cx - dx)} ${n(cy - dy)}${arc(cx + dx, cy + dy)}${arc(cx - dx, cy - dy)}Z`;
};

// Half of a ring, cut on the vertical axis. side -1 = left, 1 = right.
const halfRing = (R, r, side, gap, dy) => {
  const x = side * gap;
  const Y = Math.sqrt(R * R - gap * gap);
  const y = Math.sqrt(r * r - gap * gap);
  const s = side < 0 ? 0 : 1;
  return `M${n(x)} ${n(dy - Y)}A${R} ${R} 0 0 ${s} ${n(x)} ${n(dy + Y)}V${n(dy + y)}A${r} ${r} 0 0 ${1 - s} ${n(x)} ${n(dy - y)}Z`;
};

const p = (d, fill) => ({ d, fill });

// Each mark: layers of paths plus its true ink box (O radius 50 around 0,0).
const marks = {
  // A thick wall bored off-axis: the opening shows a gold inner lip, as if the
  // lens barrel were seen slightly from the side.
  a: () => ({
    box: { x: -50, y: -50, w: 100, h: 100 },
    layers: [
      // Gold sits under the wall and slightly oversize, so no seam can show.
      p(ellipse(5.5, 5.5, 34) + ellipse(9, 9, 28.05), 'accent'),
      p(ellipse(0, 0, 50) + ellipse(5.5, 5.5, 33), 'ink'),
    ],
  }),
  // One ring, two planes: equal and opposite shifts along a vertical cut.
  b: ({ gap = 0 } = {}) => ({
    box: { x: -50, y: -59, w: 100, h: 118 },
    layers: [
      p(halfRing(50, 25, -1, gap, -9), 'ink'),
      p(halfRing(50, 25, 1, gap, 9), 'accent'),
    ],
  }),
  // Tilted-stress O; the copper dot replaces the thinnest point of the hairline.
  c: () => {
    const tilt = -20;
    const t = (tilt * Math.PI) / 180;
    const at = 46.6;
    const x = at * Math.sin(t);
    const y = -at * Math.cos(t);
    return {
      box: { x: -50, y: -53.4, w: 100, h: 103.4 },
      layers: [p(notchedO(50, 27, 43.6, tilt, x, y, 14.2), 'ink'), p(ellipse(x, y, 9.6), 'accent')],
    };
  },
};

// Circle minus tilted ellipse minus a circular notch at the top, as one path.
// Works in the untilted frame (notch centred on x=0) and rotates the points.
function notchedO(R, rx, ry, tilt, nx, ny, nr) {
  const t = (tilt * Math.PI) / 180;
  const d = Math.hypot(nx, ny);
  const inNotch = (x, y) => Math.hypot(x, y + d) < nr;
  // Walk each curve to the notch edge numerically.
  const edge = (fx) => {
    let lo = 0;
    let hi = Math.PI / 2;
    for (let i = 0; i < 60; i++) {
      const m = (lo + hi) / 2;
      const [x, y] = fx(m);
      if (inNotch(x, y)) lo = m;
      else hi = m;
    }
    return fx(hi);
  };
  const outer = edge((a) => [R * Math.sin(a), -R * Math.cos(a)]);
  const inner = edge((a) => [rx * Math.sin(a), -ry * Math.cos(a)]);
  const rot = ([x, y]) => `${n(x * Math.cos(t) - y * Math.sin(t))} ${n(x * Math.sin(t) + y * Math.cos(t))}`;
  const mir = ([x, y]) => [-x, y];
  return (
    `M${rot(outer)}A${R} ${R} 0 1 1 ${rot(mir(outer))}` +
    `A${nr} ${nr} 0 0 0 ${rot(mir(inner))}` +
    `A${rx} ${ry} ${tilt} 1 0 ${rot(inner)}` +
    `A${nr} ${nr} 0 0 0 ${rot(outer)}Z`
  );
}

// ---------- wordmarks ----------
// gaps: ink-to-ink distance after each letter, in units of cap height.
function outline(fontFile, letters, capHeight, gaps) {
  const buf = readFileSync(path.join(BRAND, 'fonts', fontFile));
  const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const hBox = font.charToGlyph('I').getPath(0, 0, 1000).getBoundingBox();
  const size = (1000 * capHeight) / (hBox.y2 - hBox.y1);
  let x = 0;
  let d = '';
  [...letters].forEach((ch, i) => {
    const glyph = font.charToGlyph(ch);
    const bb = glyph.getPath(0, 0, size).getBoundingBox();
    d += glyph.getPath(x - bb.x1, 0, size).toPathData(3);
    x += bb.x2 - bb.x1 + (gaps[i] ?? 0) * capHeight;
  });
  return { d, width: x };
}

const place = (layers, x, y, s) =>
  layers.map((l) => ({ ...l, t: `translate(${n(x)} ${n(y)}) scale(${n(s)})` }));

const lockups = {
  a: () => {
    const cap = 46;
    const w = outline(config.concepts.a.wordmarkFont, 'OMNIS', cap, [0.56, 0.6, 0.66, 0.62]);
    const x0 = 100 + 46;
    return {
      w: x0 + w.width,
      h: 100,
      layers: [...place(marks.a().layers, 50, 50, 1), { d: w.d, fill: 'ink', t: `translate(${n(x0)} ${50 + cap / 2})` }],
    };
  },
  b: () => {
    const cap = 100;
    const w = outline(config.concepts.b.wordmarkFont, 'MNIS', cap, [0.28, 0.28, 0.25]);
    const s = 1.03;
    const x0 = 100 * s + 0.23 * cap;
    return {
      w: x0 + w.width,
      h: 118 * s,
      layers: [
        ...place(marks.b().layers, 50 * s, 59 * s, s),
        { d: w.d, fill: 'ink', t: `translate(${n(x0)} ${n(59 * s + cap / 2)})` },
      ],
    };
  },
  c: () => {
    const cap = 100;
    const w = outline(config.concepts.c.wordmarkFont, 'MNIS', cap, [0.2, 0.2, 0.24]);
    const s = 1.03;
    const x0 = 100 * s + 0.22 * cap;
    return {
      w: x0 + w.width,
      h: 103.4 * s,
      layers: [
        ...place(marks.c().layers, 50 * s, 53.4 * s, s),
        { d: w.d, fill: 'ink', t: `translate(${n(x0)} ${n(53.4 * s + cap / 2)})` },
      ],
    };
  },
};

// ---------- output ----------
const draw = (layers, colors) =>
  layers
    .map((l) => `  <path fill="${colors[l.fill]}" fill-rule="${l.rule ?? (l.t?.includes('scale') === false ? 'nonzero' : 'evenodd')}"${l.t ? ` transform="${l.t}"` : ''} d="${l.d}"/>`)
    .join('\n');

const svg = (title, { x = 0, y = 0, w, h }, layers, colors, attrs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${[x, y, w, h].map(n).join(' ')}" role="img"${attrs}>\n  <title>${title}</title>\n${draw(layers, colors)}\n</svg>\n`;

mkdirSync(path.join(BRAND, 'concepts'), { recursive: true });
mkdirSync(path.join(BRAND, 'exports'), { recursive: true });
const write = (rel, body) => {
  writeFileSync(path.join(BRAND, rel), body);
  console.log('wrote', `brand/${rel}`);
};

for (const id of ['a', 'b', 'c']) {
  const { palette, name } = config.concepts[id];
  const onDark = { ink: palette.light, accent: palette.accent };
  const onLight = { ink: palette.dark, accent: palette.accent };
  const lockup = lockups[id]();
  const mark = marks[id]();
  write(`concepts/concept-${id}-logo.svg`, svg(`OMNIS: ${name}`, lockup, lockup.layers, onDark));
  write(`concepts/concept-${id}-logo-on-light.svg`, svg(`OMNIS: ${name}`, lockup, lockup.layers, onLight));
  write(`concepts/concept-${id}-mark.svg`, svg(`OMNIS mark: ${name}`, mark.box, mark.layers, onDark));
  write(`concepts/concept-${id}-mark-on-light.svg`, svg(`OMNIS mark: ${name}`, mark.box, mark.layers, onLight));
  // The chosen concept is also exported under its production names.
  if (id === config.activeConcept) {
    write('exports/omnis-logo.svg', svg('OMNIS', lockup, lockup.layers, onDark));
    write('exports/omnis-logo-on-light.svg', svg('OMNIS', lockup, lockup.layers, onLight));
    write('exports/omnis-mark.svg', svg('OMNIS', mark.box, mark.layers, onDark));
    write('exports/omnis-mark-on-light.svg', svg('OMNIS', mark.box, mark.layers, onLight));
    // The drawn tagline: every design is kept, the chosen one is also exported.
    for (const [design, { name: label, parts, box }] of Object.entries(DESIGNS)) {
      const s = (lockup.w * SHARE) / box.w;
      const top = lockup.h + lockup.w * SPACE;
      const word = parts.map((l) => ({ ...l, rule: 'nonzero' }));
      const t = `translate(${n((lockup.w * (1 - SHARE)) / 2 - box.x * s)} ${n(top - box.y * s)}) scale(${+s.toFixed(5)})`;
      const full = { w: lockup.w, h: top + box.h * s, layers: [...lockup.layers, ...word.map((l) => ({ ...l, t }))] };
      const chosen = design === config.identity.tagline.treatment;
      for (const [suffix, colors] of [['', onDark], ['-on-light', onLight]]) {
        const [a, b] = [svg(`සියල්ල: ${label}`, box, word, colors), svg(`OMNIS සියල්ල: ${label}`, full, full.layers, colors)];
        write(`concepts/siyalla-${design}${suffix}.svg`, a);
        write(`concepts/siyalla-${design}-lockup${suffix}.svg`, b);
        if (chosen) {
          write(`exports/omnis-siyalla${suffix}.svg`, a);
          write(`exports/omnis-lockup${suffix}.svg`, b);
        }
      }
    }
    write('exports/omnis-watermark-full.svg', svg('OMNIS', lockup, lockup.layers, onDark));
    write('exports/omnis-watermark-icon.svg', svg('OMNIS', mark.box, mark.layers, onDark));
  }
}

// Watermark: a tiny one-colour lockup, drawn in frame pixels from the config.
// A hairline between the two planes keeps the split readable in one colour.
{
  const wm = config.safeZones.vertical_1080x1920.watermark;
  const { text, font: fontFile, sizePx, letterSpacingEm } = wm.wordmark;
  const icon = marks[config.activeConcept](config.activeConcept === 'b' ? { gap: 2.4 } : undefined);
  const k = wm.iconHeight / icon.box.h;
  const buf = readFileSync(path.join(BRAND, 'fonts', fontFile));
  const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const cap = font.charToGlyph('I').getPath(0, 0, sizePx).getBoundingBox();
  const baseline = wm.iconHeight / 2 + (cap.y2 - cap.y1) / 2;
  const start = icon.box.w * k + wm.gap - font.charToGlyph(text[0]).getPath(0, 0, sizePx).getBoundingBox().x1;
  let x = start;
  let end = 0;
  let d = '';
  for (const ch of text) {
    const glyph = font.charToGlyph(ch);
    const outlined = glyph.getPath(x, baseline, sizePx);
    d += outlined.toPathData(3);
    end = outlined.getBoundingBox().x2;
    x += (glyph.advanceWidth / font.unitsPerEm + letterSpacingEm) * sizePx;
  }
  const s = +k.toFixed(5);
  const layers = [
    ...icon.layers.map((l) => ({ ...l, rule: 'evenodd', t: `translate(${n(-icon.box.x * k)} ${n(-icon.box.y * k)}) scale(${s})` })),
    { d, fill: 'ink', rule: 'nonzero' },
  ];
  const [w, h] = [Math.ceil(end), wm.iconHeight];
  const drawn = svg('OMNIS watermark', { w, h }, layers, { ink: wm.color, accent: wm.color }, ` width="${w}" height="${h}" opacity="${wm.opacity}"`);
  write('exports/omnis-watermark.svg', drawn);
}
