// Paints the pilot's artwork in the OMNIS flat painted style, entirely in code.
// Every plane passes the same checks as supplied artwork (see fit-art.ts).
// npm run paint [-- <scene>]
import { chromium } from 'playwright';
import { PLANE } from '../src/engines/parallax/art-rules.ts';
import { installPlane } from './fit-art.ts';

const { width: W, height: H } = PLANE;
const L = -20;
const R = W + 20;

let seed = 1;
const rnd = (a = 0, b = 1) => {
  seed = (seed * 16807) % 2147483647;
  return a + ((seed - 1) / 2147483646) * (b - a);
};

const grad = (id: string, stops: [number, string, number?][], x2 = 0, y2 = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>`;
const glow = (id: string, cx: number, cy: number, r: number, c: string, a: number) =>
  `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${r}"><stop offset="0" stop-color="${c}" stop-opacity="${a}"/><stop offset=".45" stop-color="${c}" stop-opacity="${a * 0.35}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
const full = (fill: string, extra = '') => `<rect width="${W}" height="${H}" fill="${fill}" ${extra}/>`;

/** A ridge line from left to right, filled down to the bottom. */
const ridge = (y: number, rough: number, fill: string, step = 60, slope = 0) => {
  let d = `M${L} ${H + 20}V${y}`;
  for (let x = L; x <= R; x += step) d += `L${x} ${y + rnd(-rough, rough) + (slope * x) / W}`;
  return `<path fill="${fill}" d="${d}V${H + 20}Z"/>`;
};
const treeline = (y: number, size: number, fill: string, x1 = L, x2 = R, base = H) => {
  let s = '';
  for (let x = x1; x < x2; x += size * 0.55) s += `<ellipse cx="${x}" cy="${y + rnd(-size * 0.3, size * 0.3)}" rx="${size * rnd(0.5, 0.9)}" ry="${size * rnd(0.5, 1)}"/>`;
  return `<g fill="${fill}">${s}<rect x="${x1}" y="${y}" width="${x2 - x1}" height="${base}"/></g>`;
};
const strokes = (y1: number, y2: number, n: number, colour: string, len: number, a: number) =>
  Array.from({ length: n }, () => `<ellipse cx="${rnd(0, W)}" cy="${rnd(y1, y2)}" rx="${rnd(len * 0.3, len)}" ry="${rnd(1.5, 5)}" fill="${colour}" opacity="${rnd(a * 0.3, a)}"/>`).join('');
const leaves = (cx: number, cy: number, n: number, spread: number, fill: string) =>
  Array.from({ length: n }, () => {
    const [x, y] = [cx + rnd(-spread, spread), cy + rnd(-spread * 0.6, spread * 0.6)];
    return `<ellipse cx="${x}" cy="${y}" rx="${rnd(24, 60)}" ry="${rnd(9, 20)}" transform="rotate(${rnd(-50, 60)} ${x} ${y})" fill="${fill}"/>`;
  }).join('');
const reeds = (n: number, base: number, tall: number, fill: string) =>
  Array.from({ length: n }, () => {
    const x = rnd(0, W);
    const [t, b] = [rnd(tall * 0.4, tall), rnd(-70, 70)];
    return `<path d="M${x - 7} ${base}Q${x} ${base - t * 0.6} ${x + b} ${base - t}Q${x + 10} ${base - t * 0.5} ${x + 9} ${base}Z" fill="${fill}"/>`;
  }).join('');
const person = (x: number, y: number, h: number, pose: 'push' | 'chisel' | 'stand' | 'surveyor', fill: string, flip = 1) => {
  const p = (d: string, w: number) => `<path d="${d}" stroke="${fill}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
  const shapes = {
    push: `<circle cx="22" cy="-86" r="7.5" fill="${fill}"/>${p('M16 -74L-4 -44', 16)}${p('M-4 -42L8 -22 2 0', 9)}${p('M-6 -42L-20 -22 -34 0', 9)}${p('M15 -70L31 -56 47 -50', 6.5)}`,
    chisel: `<circle cx="10" cy="-72" r="7.5" fill="${fill}"/>${p('M6 -60L-4 -30', 16)}${p('M-4 -28L18 -26 16 0', 9)}${p('M-6 -28L-20 -12 -30 0', 9)}${p('M8 -56L26 -44 36 -34', 6.5)}${p('M6 -56L22 -66 34 -58', 6)}${p('M34 -66L34 -50', 4)}`,
    surveyor: `<circle cx="0" cy="-91" r="6.5" fill="${fill}"/><path fill="${fill}" d="M-14 -94Q0 -98 14 -94L13 -91.5Q0 -94 -13 -91.5ZM-7 -95Q-6 -104 0 -104T7 -95Z"/><path fill="${fill}" d="M-9 -82Q0 -86 9 -82L12 -36Q0 -32 -12 -36Z"/>${p('M-4 -36L-5 0', 8.5)}${p('M5 -36L6 0', 8.5)}${p('M7 -78L18 -64 31 -70', 6)}${p('M-8 -77L-13 -54', 6)}`,
    stand: `<circle cx="0" cy="-92" r="7.5" fill="${fill}"/>${p('M0 -78L0 -46', 17)}${p('M-3 -44L-6 0', 9)}${p('M4 -44L8 0', 9)}${p('M4 -76L20 -62 30 -74', 6)}${p('M-5 -76L-12 -50', 6)}`,
  };
  return `<g transform="translate(${x} ${y}) scale(${(h / 100) * flip} ${h / 100})">${shapes[pose]}</g>`;
};
const block = (x: number, y: number, w: number, h: number, face: string, top: string) =>
  `<path fill="${face}" d="M${x} ${y}h${w}v${h}h${-w}Z"/><path fill="${top}" d="M${x} ${y}l16 -14h${w}l-16 14Z"/>`;
const stoneWall = (x: number, y: number, cols: number, rows: number, w: number, h: number) => {
  let s = '';
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const shade = Math.round(rnd(52, 86));
      s += `<rect x="${x + c * w + (r % 2 ? w / 2 : 0) + 2}" y="${y + r * h + 2}" width="${w - 4}" height="${h - 4}" rx="4" fill="rgb(${shade + 14},${shade},${shade - 14})"/>`;
    }
  return s;
};

/** rough: how far edges wander, in pixels. Low for figures and small detail. */
type Plane = { defs?: string; body: string; rough?: number };
const DUSK = grad('g', [[0, '#0B1220'], [0.3, '#22304A'], [0.47, '#7A5A4A'], [0.56, '#D08A4A'], [0.6, '#6B4A38'], [1, '#141414']]);
const DAWN = grad('g', [[0, '#1C3350'], [0.28, '#56728A'], [0.46, '#D9A66C'], [0.54, '#F0C98A'], [1, '#3A4030']]);

const ART: Record<string, Record<string, () => Plane>> = {
  '01-reservoir': {
    sky: () => ({ defs: DUSK + glow('s', 900, 1330, 700, '#FFC070', 0.8), body: full('url(#g)') + full('url(#s)') + strokes(500, 1200, 60, '#E8B080', 260, 0.16) + `<circle cx="900" cy="1330" r="52" fill="#FFE0A8"/>` }),
    hills: () => ({ body: ridge(1290, 46, '#3B3A48', 90) + ridge(1350, 26, '#2B2C38', 70) }),
    water: () => ({ defs: grad('w', [[0, '#C98A50'], [0.1, '#7E6050'], [0.4, '#26384A'], [1, '#0A121A']]), body: `<rect x="-20" y="1395" width="${W + 40}" height="1200" fill="url(#w)"/>` + strokes(1400, 1700, 130, '#FFD9A0', 150, 0.5) + strokes(1700, 2400, 90, '#5D7C92', 220, 0.3) + strokes(1400, 1760, 40, '#FFF0CC', 60, 0.8).replaceAll(/cx="[\d.]+"/g, () => `cx="${rnd(820, 980)}"`) }),
    bund: () => ({ defs: grad('b', [[0, '#4A3A2A'], [0.3, '#231D18'], [1, '#0B0A0A']]), body: `<path fill="url(#b)" d="M${L} 1560L420 1600Q760 1640 960 1760L${R} 1960V${H + 20}H${L}Z"/>` + `<path fill="#15140E" d="M206 1590Q222 1500 214 1420L230 1420Q240 1510 236 1592Z"/>` + leaves(222, 1400, 46, 100, '#15140E') + strokes(1640, 2300, 80, '#6A5236', 120, 0.3) }),
    near: () => ({ body: `<path fill="#07080A" d="M${L} 2110Q300 2040 640 2150T${R} 2080V${H + 20}H${L}Z"/>` + reeds(60, 2180, 330, '#07080A') + `<path fill="#07080A" d="M${R} 0V1500Q1330 1100 1290 760Q1200 520 960 430Q1220 440 1300 560Q1290 300 1180 150L1230 -20Z"/>` + leaves(1080, 400, 90, 260, '#0A0C0C') + leaves(1290, 700, 60, 170, '#0A0C0C') }),
  },
  '02-pressure': {
    deep: () => ({ defs: grad('d', [[0, '#7FB0B4'], [0.16, '#2F7482'], [0.45, '#124252'], [0.75, '#071E2A'], [1, '#030A10']]) + glow('s', 520, 250, 1100, '#D8F0DC', 0.5), body: full('url(#d)') + full('url(#s)') + strokes(300, 2300, 120, '#5AA0A8', 260, 0.14) }),
    rays: () => ({ defs: grad('r', [[0, '#E8FFF0', 0.34], [0.7, '#9AD0D0', 0.05], [1, '#9AD0D0', 0]]), body: [[-70, 130], [180, 90], [420, 150], [700, 80], [900, 130]].map(([x, w]) => `<path fill="url(#r)" d="M${x} -20h${w}L${x! - 170 + w! * 2.4} 2000H${x! - 330}Z"/>`).join('') }),
    bund: () => ({ defs: grad('b', [[0, '#8A6A44'], [0.35, '#4E3B28'], [0.8, '#17130F'], [1, '#0A0908']]), body: `<path fill="url(#b)" d="M${R} 330L1230 430Q1090 900 930 1240Q760 1610 560 1840Q380 2040 ${L} 2130V${H + 20}H${R}Z"/>` + Array.from({ length: 60 }, () => { const t = rnd(); return `<ellipse cx="${1250 - 640 * t + rnd(0, 260)}" cy="${480 + 1340 * t + rnd(0, 200)}" rx="${rnd(18, 54)}" ry="${rnd(12, 30)}" fill="#2A2119" opacity="${rnd(0.3, 0.8)}"/>`; }).join('') }),
    near: () => ({ body: `<path fill="#030809" d="M${L} 2230Q400 2170 760 2250T${R} 2190V${H + 20}H${L}Z"/>` + reeds(46, 2270, 620, '#04100F') }),
  },
  '05-builders': {
    sky: () => ({ defs: DAWN + glow('s', 420, 980, 900, '#FFDFA0', 0.75), body: full('url(#g)') + full('url(#s)') + strokes(300, 1100, 60, '#FFE4B8', 300, 0.14) + ridge(1330, 40, '#8A7258', 80) }),
    wall: () => ({ body: `<path fill="#54432F" d="M${L} 1500L520 1440 1000 1200 ${R} 1120V${H + 400}H${L}Z"/>` + [0, 1, 2, 3, 4, 5, 6, 7, 8].map((r) => stoneWall(640 + (8 - r) * 52 - (r % 2) * 58, 1230 + r * 62, 9, 1, 116, 62)).join('') + strokes(1560, 2300, 90, '#8A6E4A', 160, 0.3) }),
    people: () => ({ rough: 9, defs: grad('b', [[0, '#A08760'], [1, '#54442E']]), body: `<path fill="#30261B" d="M${L} 1800Q500 1740 ${R} 1790V${H + 400}H${L}Z"/>` + block(560, 1610, 270, 170, 'url(#b)', '#CDB283') + person(420, 1782, 300, 'push', '#17110C') + person(300, 1790, 290, 'push', '#1D150F') + block(960, 1690, 190, 96, 'url(#b)', '#CDB283') + person(900, 1786, 250, 'chisel', '#17110C') + person(1200, 1780, 285, 'stand', '#1D150F', -1) }),
    near: () => ({ body: `<path fill="#0B0907" d="M${L} 2120Q260 2010 560 2120T1080 2090L${R} 2150V${H + 20}H${L}Z"/>` + reeds(26, 2160, 180, '#0B0907') }),
  },
  '06-parker': {
    jungle: () => ({ defs: grad('g', [[0, '#0B1A1C'], [0.35, '#1F3A38'], [0.55, '#4C6A58'], [0.7, '#1E2E28'], [1, '#080C0B']]) + glow('s', 620, 1080, 760, '#D8E8B0', 0.6), body: full('url(#g)') + full('url(#s)') + treeline(1240, 90, '#35524A') }),
    trees: () => ({ body: [60, 330, 1080, 1290].map((x, i) => `<path fill="#14211E" d="M${x} -20h${70 + i * 8}Q${x + 60} 900 ${x + 130} 1700H${x - 50}Q${x + 20} 900 ${x} -20Z"/>`).join('') + `<path fill="#152622" d="M${L} -20H${R}V500Q1180 580 930 455Q720 350 500 445Q250 580 ${L} 500Z"/>` + leaves(200, 260, 130, 260, '#152622') + leaves(1160, 300, 130, 240, '#152622') + `<rect y="1600" x="-20" width="${W + 40}" height="1000" fill="#111A17"/>` }),
    ruin: () => ({ rough: 11, defs: grad('o', [[0, '#050706'], [1, '#12150F']]) + glow('l', 940, 1560, 420, '#FFC46A', 0.7), body: `<path fill="#0E120F" d="M${L} 1760Q700 1690 ${R} 1770V${H + 400}H${L}Z"/>` + stoneWall(330, 1330, 5, 8, 124, 60) + stoneWall(300, 1300, 6, 1, 126, 56) + leaves(420, 1330, 40, 130, '#22382E') + full('url(#l)') + `<path fill="url(#o)" d="M452 1392h440v400h-440Z"/>` + leaves(880, 1400, 20, 70, '#22382E') + person(1050, 1790, 340, 'surveyor', '#0A0C0A', -1) + `<path fill="none" stroke="#0A0C0A" stroke-width="4" d="M944 1552v14M930 1580q14 -26 28 0"/><rect x="931" y="1578" width="26" height="38" rx="5" fill="#FFE6B0"/>` }),
    near: () => ({ body: `<path fill="#040706" d="M${L} 2070Q420 1980 800 2080T${R} 2030V${H + 20}H${L}Z"/>` + reeds(50, 2130, 360, '#040706') + leaves(60, 1500, 60, 190, '#060A09') + leaves(1380, 900, 70, 200, '#060A09') }),
  },
  '07-fields': {
    sky: () => ({ defs: DAWN + glow('s', 640, 1150, 860, '#FFE2A8', 0.85), body: full('url(#g)') + full('url(#s)') + strokes(300, 1050, 70, '#FFEBC8', 320, 0.18) + `<circle cx="640" cy="1180" r="46" fill="#FFF3D0"/>` }),
    hills: () => ({ body: ridge(1230, 44, '#6C7A78', 90) + ridge(1300, 20, '#4A5C50', 60) + treeline(1330, 40, '#2C4030') }),
    fields: () => ({ defs: grad('f', [[0, '#C9B060'], [0.25, '#7C9440'], [0.6, '#3B5A28'], [1, '#12200F']]) + grad('c', [[0, '#FFE9B8'], [0.3, '#A9CDD0'], [0.7, '#4F8794'], [1, '#234A55']]), body: `<path fill="url(#f)" d="M${L} 1390H${R}V${H + 20}H${L}Z"/>` + [1440, 1520, 1630, 1780, 1980].map((y, i) => `<path fill="none" stroke="#2A3A1A" stroke-width="${8 + i * 6}" d="M${L} ${y + 20}Q${W * 0.5} ${y - 30 + i * 6} ${R} ${y + 26}"/>`).join('') + `<path fill="#22351A" d="M642 1390h42Q712 1564 578 1768T446 2300H200Q276 1972 484 1712T642 1390Z"/><path fill="url(#c)" d="M650 1390h26Q700 1560 560 1760T420 2300H230Q300 1980 500 1720T650 1390Z"/>` + [1500, 1580, 1670, 1780, 1900, 2030].map((y, i) => `<ellipse cx="${[655, 628, 570, 512, 420, 362][i]}" cy="${y}" rx="${14 + i * 9}" ry="${2 + i * 0.7}" fill="#F4FBF2" opacity=".6"/>`).join('') + strokes(1400, 2200, 160, '#DCE08A', 70, 0.35) }),
    near: () => ({ body: `<path fill="#0B140A" d="M${L} 2130Q500 2070 ${R} 2140V${H + 20}H${L}Z"/>` + reeds(120, 2190, 300, '#0D180B') }),
  },
};

const LIFT: Record<string, number> = { '05-builders/wall': 250, '05-builders/people': 250, '06-parker/ruin': 250, '06-parker/trees': 0 };

const only = process.argv[2];
const browser = await chromium.launch();
await Promise.all(
  Object.entries(ART)
    .map(async ([scene, planes], sceneIndex) => {
      if (only && scene !== only) return;
      const page = await browser.newPage();
      const svgs = Object.entries(planes).map(([name, paint], i) => {
        seed = 1000 + sceneIndex * 97 + i * 13;
        const { defs = '', body: raw, rough = 22 } = paint();
        // Subjects sit above the caption area.
        const body = LIFT[`${scene}/${name}`] ? `<g transform="translate(0 ${-LIFT[`${scene}/${name}`]!})">${raw}</g>` : raw;
        // The displacement gives flat shapes a hand-painted edge.
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs}<filter id="p" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".014 .022" numOctaves="4" seed="${seed}"/><feDisplacementMap in="SourceGraphic" scale="${rough}" xChannelSelector="R" yChannelSelector="G"/></filter></defs><g filter="url(#p)" transform="translate(-14 -14) scale(1.02)">${body}</g></svg>`;
        return { name, svg };
      });
      for (const { name, svg } of svgs) {
        const b64 = await page.evaluate(async ([svg, w, h]) => {
          const img = new Image();
          img.src = URL.createObjectURL(new Blob([svg as string], { type: 'image/svg+xml' }));
          await img.decode();
          const c = document.createElement('canvas');
          [c.width, c.height] = [w as number, h as number];
          c.getContext('2d')!.drawImage(img, 0, 0);
          return c.toDataURL('image/png').split(',')[1]!;
        }, [svg, W, H]);
        await installPlane(page, 'bisokotuwa', `${scene}/${name}`, Buffer.from(b64, 'base64'));
      }
    }),
);
await browser.close();
