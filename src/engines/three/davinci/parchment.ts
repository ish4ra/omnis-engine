// Pages from the notebooks: stained sheets with glowing ink, written from right
// to left in mirrored letters. The drawings are ours, not copies of his pages.
import * as THREE from 'three';
import { fbm, stream } from '../blood/noise.ts';
import { gearOutline, pitchRadius } from './gears.ts';
import { INK, type Phase } from './materials.ts';

const [W, H] = [768, 1056];

/** One-stroke letters: x-height 0 to 10, y down, with the width each one takes. */
const LETTERS: Record<string, [number, string]> = {
  a: [10, 'M8 1C4 -1 1 3 1 6C1 10 5 10 8 6L8.5 1C8 5 8 10 11 9'], b: [9, 'M1 -8C0 0 0 6 2 9C5 11 9 8 8 4C7 1 3 2 1 5'], c: [9, 'M8 2C4 -1 1 3 1 6C1 10 5 11 9 8'],
  d: [10, 'M8 1C4 -1 1 3 1 6C1 10 5 10 8 6L10 -8C8 2 8 10 11 9'], e: [9, 'M1 6C5 6 8 4 7 1C5 -1 1 2 1 6C1 10 5 11 9 8'], f: [7, 'M9 -7C5 -11 4 -4 3 2C2 10 1 16 -2 16M0 1L7 0'],
  g: [9, 'M8 1C4 -1 1 3 1 6C1 10 5 9 8 5L7 12C6 17 0 17 0 13'], h: [10, 'M2 -9L1 10M1 4C4 -1 8 0 7 5C6 9 7 11 10 9'], i: [4, 'M2 0C1 5 1 11 4 9M3 -4L3.3 -3.6'], l: [4, 'M3 -9C1 0 0 10 4 9'],
  m: [13, 'M1 0L1 10M1 4C3 -1 6 0 5.5 5L5 10M5.5 4C8 -1 11 0 10.5 5C10 9 11 11 13 9'], n: [10, 'M1 0L1 10M1 4C4 -1 8 0 7 5C6 9 7 11 10 9'], o: [9, 'M5 0C1 0 0 4 1 7C2 11 8 11 8 5C8 1 6 0 4 1'],
  p: [9, 'M2 0L0 16M1.5 3C4 -1 9 0 8 5C7 10 3 11 1 8'], q: [10, 'M8 1C4 -1 1 3 1 6C1 10 5 10 8 6M8.5 0L7 16'], r: [7, 'M1 0L1 10M1 4C3 0 5 -1 7 1'], s: [8, 'M7 0C2 0 2 4 5 5C8 7 6 11 1 9'],
  t: [7, 'M4 -6C2 0 1 10 5 9M0 0L8 -0.5'], u: [11, 'M1 0C0 6 1 11 4 10C7 9 8 4 8 0C7 6 8 11 11 9'], v: [9, 'M0 0C2 2 3 7 4 10C6 6 8 3 8 0'], z: [9, 'M1 1L8 0C5 4 3 7 0 10L9 9'],
};
const NOTES = [
  'trovo se questo strumento fatto a vite sara ben fatto cioe fatto di tela lina stoppata i suoi pori con amido e svoltata con prestezza che detta vite si fa la femmina nell aria e montera in alto',
  'se un uomo ha un padiglione di pannolino intasato che sia di dodici braccia per faccia e alto dodici potra gittarsi d ogni grande altezza senza danno di se',
  'faro carri coperti sicuri e inoffensibili i quali entrando intra gli inimici con le sue artiglierie non e si grande moltitudine di gente d arme che non rompessino',
  'tanto apre l uomo nelle braccia quanto e la sua altezza dal di sotto del ginocchio al nascimento del membro e la quarta parte dell uomo la maggior larghezza delle spalle',
];

type Pen = CanvasRenderingContext2D;
/** Mirror writing: starts at the right edge and runs left, every letter reversed. */
function write(c: Pen, note: string, right: number, top: number, width: number, lines: number, size: number, seed: number) {
  const rnd = stream(seed);
  const words = note.split(' ');
  let k = Math.floor(rnd() * words.length);
  c.save();
  c.lineWidth = size * 0.09;
  c.lineCap = c.lineJoin = 'round';
  for (let row = 0; row < lines; row++) {
    let x = 0;
    const end = width * (row === lines - 1 ? 0.55 : 0.93 + rnd() * 0.07);
    while (x < end) {
      const word = words[k++ % words.length]!;
      for (const ch of word) {
        const [w, d] = LETTERS[ch] ?? LETTERS.a!;
        c.save();
        c.translate(right - x, top + row * size * 2.15 + (rnd() - 0.5) * size * 0.12);
        const s = size / 10;
        c.transform(-s, 0, -s * -0.18, s, 0, 0);
        c.lineWidth = 0.95 + rnd() * 0.5;
        c.stroke(new Path2D(d));
        c.restore();
        x += (w + 1) * s;
      }
      x += size * 0.75;
    }
  }
  c.restore();
}
const line = (c: Pen, pts: number[][], close = false) => {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x!, y!) : c.moveTo(x!, y!)));
  if (close) c.closePath();
  c.stroke();
};
const circle = (c: Pen, x: number, y: number, r: number, a = 0, b = Math.PI * 2) => (c.beginPath(), c.arc(x, y, r, a, b), c.stroke());
const thin = (c: Pen, w: number, alpha: number) => ((c.lineWidth = w), (c.strokeStyle = `rgba(0,255,0,${alpha})`));
const hatch = (c: Pen, x: number, y: number, w: number, h: number, n: number) => {
  thin(c, 1, 0.35);
  for (let i = 0; i < n; i++) line(c, [[x + (i / n) * w, y + h], [x + (i / n) * w + h * 0.5, y]]);
};
function wheel(c: Pen, x: number, y: number, teeth: number, m: number, turn = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  thin(c, 2.6, 0.95);
  line(c, gearOutline(teeth, m).map((p) => [p.x, p.y]), true);
  const r = pitchRadius(teeth, m);
  thin(c, 2, 0.8);
  circle(c, 0, 0, r * 0.7), circle(c, 0, 0, r * 0.26), circle(c, 0, 0, r * 0.12);
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) line(c, [[Math.cos((i * Math.PI) / 3 + s * 0.25) * r * 0.26, Math.sin((i * Math.PI) / 3 + s * 0.25) * r * 0.26], [Math.cos((i * Math.PI) / 3 + s * 0.09) * r * 0.7, Math.sin((i * Math.PI) / 3 + s * 0.09) * r * 0.7]]);
  thin(c, 1, 0.45);
  c.setLineDash([9, 6]);
  circle(c, 0, 0, r);
  c.setLineDash([]);
  for (const a of [0, Math.PI / 2]) line(c, [[-Math.cos(a) * r * 1.3, -Math.sin(a) * r * 1.3], [Math.cos(a) * r * 1.3, Math.sin(a) * r * 1.3]]);
  c.restore();
}
const CX = W / 2;
export type Page = 'man' | 'arm' | 'ribs' | 'screw' | 'tank' | 'chute' | 'gears' | 'knight';
const PAGES: Record<Page, (c: Pen) => void> = {
  // Proportions only: circle, square and the reach of the limbs.
  man: (c) => {
    const [x, y, r] = [CX, 440, 270];
    thin(c, 3, 1);
    circle(c, x, y, r);
    line(c, [[x - 222, y - 174], [x + 222, y - 174], [x + 222, y + 270], [x - 222, y + 270]], true);
    thin(c, 1.2, 0.5);
    circle(c, x, y, r * 0.5), circle(c, x, y - 40, r * 0.78), line(c, [[x, y - r], [x, y + r]]), line(c, [[x - r, y], [x + r, y]]);
    for (let i = 1; i < 8; i++) line(c, [[x - 222, y - 174 + i * 55.5], [x - 222 + (i % 2 ? 26 : 44), y - 174 + i * 55.5]]), line(c, [[x - 222 + i * 55.5, y + 270], [x - 222 + i * 55.5, y + 270 - (i % 2 ? 18 : 34)]]);
    thin(c, 2.2, 0.9);
    const limb = (x1: number, y1: number, x2: number, y2: number, w: number) => {
      const [dx, dy] = [x2 - x1, y2 - y1];
      const l = Math.hypot(dx, dy);
      const [nx, ny] = [(-dy / l) * w, (dx / l) * w];
      for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(x1 + nx * s, y1 + ny * s);
        c.bezierCurveTo(x1 + dx * 0.25 + nx * s * 1.5, y1 + dy * 0.25 + ny * s * 1.5, x1 + dx * 0.45 + nx * s * 0.7, y1 + dy * 0.45 + ny * s * 0.7, x1 + dx * 0.55 + nx * s, y1 + dy * 0.55 + ny * s);
        c.bezierCurveTo(x1 + dx * 0.7 + nx * s * 1.1, y1 + dy * 0.7 + ny * s * 1.1, x1 + dx * 0.85 + nx * s * 0.4, y1 + dy * 0.85 + ny * s * 0.4, x2 + nx * s * 0.35, y2 + ny * s * 0.35);
        c.stroke();
      }
      circle(c, x1 + dx * 0.52, y1 + dy * 0.52, 6);
    };
    for (const s of [-1, 1]) {
      limb(x + s * 44, y - 96, x + s * 220, y - 104, 15), limb(x + s * 42, y - 100, x + s * 208, y - 172, 14);
      limb(x + s * 20, y + 30, x + s * 24, y + 266, 22), limb(x + s * 26, y + 26, x + s * 134, y + 232, 20);
      c.beginPath(), c.moveTo(x + s * 46, y - 100), c.bezierCurveTo(x + s * 40, y - 40, x + s * 26, y - 10, x + s * 40, y + 34), c.stroke();
    }
    circle(c, x, y - 140, 32), circle(c, x, y, 4);
  },
  arm: (c) => {
    thin(c, 2.8, 1);
    for (const s of [-1, 1]) {
      c.beginPath(), c.moveTo(150, 210 + s * 52), c.bezierCurveTo(260, 190 + s * 88, 330, 300 + s * 40, 400, 330 + s * 44), c.bezierCurveTo(480, 350 + s * 66, 560, 430 + s * 28, 640, 470 + s * 20), c.stroke();
      thin(c, 1.8, 0.8);
      c.beginPath(), c.moveTo(160, 212 + s * 14), c.bezierCurveTo(260, 240 + s * 10, 330, 300 + s * 10, 390, 328 + s * 20), c.stroke();
      c.beginPath(), c.moveTo(410, 335 + s * 18), c.bezierCurveTo(500, 370 + s * 12, 570, 430 + s * 14, 640, 466 + s * 9), c.stroke();
    }
    thin(c, 1.2, 0.6);
    for (let i = 0; i < 9; i++) c.beginPath(), c.moveTo(165, 175 + i * 9), c.bezierCurveTo(260, 150 + i * 20, 330, 268 + i * 12, 392, 300 + i * 6), c.stroke();
    for (let i = 0; i < 7; i++) c.beginPath(), c.moveTo(412, 310 + i * 8), c.bezierCurveTo(490, 320 + i * 16, 560, 415 + i * 7, 640, 456 + i * 4), c.stroke();
    thin(c, 2.2, 0.9);
    circle(c, 400, 332, 27), circle(c, 400, 332, 9), circle(c, 148, 212, 34), circle(c, 648, 470, 18);
    for (let i = 0; i < 4; i++) line(c, [[660, 462 + i * 9], [716, 482 + i * 15], [744, 502 + i * 17]]);
    // The same arm as rods, joints and cords.
    thin(c, 2, 0.85);
    line(c, [[130, 640], [370, 700], [620, 610]]), line(c, [[130, 622], [370, 672], [620, 592]]);
    for (const [x, y, r] of [[130, 631, 30], [370, 686, 34], [620, 601, 24]] as const) circle(c, x, y, r), circle(c, x, y, r * 0.35);
    circle(c, 370, 686, 180, -2.2, -0.4);
    hatch(c, 200, 668, 90, 16, 14);
  },
  ribs: (c) => {
    const [x, y] = [CX, 190];
    thin(c, 2.2, 0.95);
    for (let i = 0; i < 17; i++) line(c, [[x - 13, y + i * 28], [x + 13, y + i * 28 - 5], [x + 14, y + i * 28 + 15], [x - 12, y + i * 28 + 18]], true);
    for (let i = 0; i < 10; i++)
      for (const s of [-1, 1]) {
        const w = 90 + 90 * Math.sin((0.25 + i * 0.075) * Math.PI);
        for (const d of [0, 9]) c.beginPath(), c.moveTo(x + s * 15, y + 34 + i * 27 + d), c.bezierCurveTo(x + s * w * 1.15, y + i * 27 + d, x + s * w * 1.25, y + 80 + i * 27 + d, x + s * (i < 7 ? 26 : w * 0.75), y + 104 + i * 25 + d), c.stroke();
      }
    for (const s of [-1, 1]) c.beginPath(), c.moveTo(x + s * 14, y + 440), c.bezierCurveTo(x + s * 150, y + 400, x + s * 170, y + 500, x + s * 84, y + 560), c.bezierCurveTo(x + s * 60, y + 600, x + s * 30, y + 560, x + s * 14, y + 500), c.stroke();
    thin(c, 1, 0.45);
    line(c, [[x, 120], [x, 800]]);
    for (const k of [220, 410, 630]) line(c, [[110, k], [W - 110, k]]);
  },
  screw: (c) => {
    const [x, y] = [CX, 600];
    thin(c, 2.4, 0.95);
    const p = (u: number, r: number) => [x + Math.cos(u * 9.2) * r * (1.5 - u * 0.5), y - 60 - u * 330 + Math.sin(u * 9.2) * r * 0.28];
    line(c, Array.from({ length: 120 }, (_, i) => p(i / 119, 190)));
    thin(c, 1.3, 0.6);
    for (let i = 0; i < 34; i++) line(c, [[x, p(i / 33, 0)[1]!], p(i / 33, 190)]);
    thin(c, 2.4, 0.95);
    for (const s of [-6, 6]) line(c, [[x + s, y + 60], [x + s, y - 440]]);
    for (const k of [0, 26]) c.beginPath(), c.ellipse(x, y + 60 + k, 200, 46, 0, 0, Math.PI * 2), c.stroke();
    for (let i = 0; i < 8; i++) line(c, [[x, y + 20], [x + Math.cos(i * 0.785) * 190, y + 60 + Math.sin(i * 0.785) * 44]]);
  },
  tank: (c) => {
    const [x, y] = [CX, 500];
    thin(c, 2.6, 0.95);
    c.beginPath(), c.ellipse(x, y, 270, 70, 0, 0, Math.PI * 2), c.stroke();
    c.beginPath(), c.ellipse(x, y + 44, 278, 74, 0, 0, Math.PI), c.stroke();
    for (const s of [-1, 1]) c.beginPath(), c.moveTo(x + s * 270, y), c.quadraticCurveTo(x + s * 160, y - 150, x + s * 20, y - 230), c.stroke();
    thin(c, 1.3, 0.6);
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI;
      c.beginPath(), c.moveTo(x + Math.cos(a) * 270, y + Math.sin(a) * 70), c.quadraticCurveTo(x + Math.cos(a) * 170, y - 130 + Math.sin(a) * 50, x + Math.cos(a) * 20, y - 230), c.stroke();
    }
    thin(c, 2.2, 0.9);
    for (let i = 0; i < 9; i++) {
      const a = ((i + 0.5) / 9) * Math.PI;
      const [ux, uy] = [Math.cos(a), Math.sin(a) * 0.3];
      for (const s of [-7, 7]) line(c, [[x + ux * 272, y + 26 + uy * 240 + s], [x + ux * 340, y + 28 + uy * 320 + s]]);
      circle(c, x + ux * 340, y + 28 + uy * 320, 8);
    }
    wheel(c, 210, 760, 18, 9), wheel(c, 372, 760, 12, 9, 0.2), wheel(c, 560, 760, 22, 9, 0.1);
  },
  chute: (c) => {
    const [x, y] = [CX, 470];
    thin(c, 2.6, 0.95);
    line(c, [[x, 160], [x - 210, y], [x + 30, y + 74], [x + 226, y - 30], [x, 160], [x + 30, y + 74]]);
    thin(c, 1.2, 0.55);
    line(c, [[x - 210, y], [x - 16, y - 100], [x + 226, y - 30]]), line(c, [[x, 160], [x - 16, y - 100]]);
    for (let i = 1; i < 9; i++) line(c, [[x - (210 * i) / 9, 160 + ((y - 160) * i) / 9], [x + (30 * i) / 9, 160 + ((y - 86) * i) / 9]]);
    for (const [a, b] of [[x - 210, y], [x + 30, y + 74], [x + 226, y - 30]] as const) line(c, [[a, b], [x + 6, 700]]);
    circle(c, x + 6, 706, 9);
    line(c, [[90, 160], [90, y + 74]]), line(c, [[78, 160], [102, 160]]), line(c, [[78, y + 74], [102, y + 74]]);
  },
  gears: (c) => {
    wheel(c, 270, 330, 26, 13), wheel(c, 270 + 13 * 20.5 * 0.94, 330 + 13 * 20.5 * 0.34, 15, 13, 0.12), wheel(c, 560, 690, 24, 10), wheel(c, 260, 720, 16, 11);
    thin(c, 1.4, 0.6);
    line(c, [[60, 600], [700, 600]]), circle(c, 270, 330, 230, 0.3, 2.4), circle(c, 560, 690, 165, 2.6, 5.2);
  },
  knight: (c) => {
    const [x, y] = [CX, 300];
    thin(c, 2.5, 0.95);
    for (const s of [-1, 1]) {
      c.beginPath(), c.moveTo(x, y - 60), c.bezierCurveTo(x + s * 60, y - 60, x + s * 130, y - 40, x + s * 134, y + 40), c.bezierCurveTo(x + s * 130, y + 160, x + s * 80, y + 210, x + s * 76, y + 260), c.stroke();
      for (let i = 0; i < 4; i++) circle(c, x + s * 168, y + 4, 62 - i * 13, s > 0 ? -2.2 : 0.6 + Math.PI - 1.5, s > 0 ? 1.4 : Math.PI + 2.2 - 0.9);
      line(c, [[x + s * 150, y + 40], [x + s * 206, y + 210], [x + s * 176, y + 390]]), line(c, [[x + s * 190, y + 30], [x + s * 246, y + 210], [x + s * 206, y + 396]]);
      circle(c, x + s * 226, y + 212, 26), circle(c, x + s * 226, y + 212, 9);
      line(c, [[x + s * 40, y + 90], [x + s * 168, y + 10], [x + s * 226, y + 186], [x + s * 190, y + 380]]);
    }
    wheel(c, x - 38, y + 96, 14, 7), wheel(c, x + 54, y + 110, 12, 7, 0.1);
    line(c, [[x - 76, y + 260], [x + 76, y + 260]]), line(c, [[x - 36, y - 60], [x - 36, y - 110], [x + 36, y - 110], [x + 36, y - 60]]);
  },
};

const made = new Map<string, THREE.CanvasTexture>();
/** Red holds the paper, green the ink. */
function pageTexture(page: Page, seed: number) {
  const key = `${page}${seed}`;
  const old = made.get(key);
  if (old) return old;
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [W, H];
  const c = canvas.getContext('2d')!;
  // Stains are soft, so they are made small and stretched.
  const small = document.createElement('canvas');
  const [w, h] = [96, 132];
  [small.width, small.height] = [w, h];
  const s = small.getContext('2d')!;
  const image = s.createImageData(w, h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const v = 0.5 + 0.42 * fbm(i * 0.05 + seed * 9, j * 0.05, seed, 4) + 0.12 * fbm(i * 0.6, j * 0.08, seed + 3, 2);
      image.data.set([Math.max(0, Math.min(255, v * 255)), 0, 0, 255], (j * w + i) * 4);
    }
  s.putImageData(image, 0, 0);
  c.imageSmoothingQuality = 'high';
  c.drawImage(small, 0, 0, W, H);
  c.globalCompositeOperation = 'lighter';
  c.lineCap = c.lineJoin = 'round';
  PAGES[page](c);
  c.strokeStyle = 'rgba(0,255,0,.85)';
  const low = { man: 756, arm: 800, ribs: 830, screw: 748, tank: 885, chute: 770, gears: 890, knight: 745 }[page];
  write(c, NOTES[seed % NOTES.length]!, W - 60, 60, W - 120, 2, 17, seed + 1);
  write(c, NOTES[(seed + 1) % NOTES.length]!, W - 60, low, W - 120, Math.floor((H - 40 - low) / 34), 16, seed + 2);
  const t = new THREE.CanvasTexture(canvas);
  t.anisotropy = 4;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  made.set(key, t);
  return t;
}

export type Sheet = { mesh: THREE.Mesh; draw: THREE.IUniform<number>; bright: THREE.IUniform<number>; fade: THREE.IUniform<number> };
/** A floating page, tall side about `size`. curl bends it. Light shows through the paper. */
export function sheet(phase: Phase, page: Page, seed: number, { size = 3, curl = 0.25, paper = 0.16, ink = 1 } = {}): Sheet {
  const wide = (size * W) / H;
  const g = new THREE.PlaneGeometry(wide, size, 28, 36);
  const uniforms = { uTime: phase.uTime, uPage: { value: pageTexture(page, seed) }, uDraw: { value: 1 }, uBright: { value: ink }, uFade: { value: 1 }, uPaper: { value: paper }, uCurl: { value: curl }, uSeed: { value: seed * 1.7 }, uInk: { value: INK.clone() } };
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uTime, uCurl, uSeed; varying vec2 vU; varying vec3 vP;
        void main() {
          vU = uv; vec3 p = position;
          p.z += uCurl * (p.x * p.x * 0.35 + 0.12 * sin(p.y * 1.6 + uTime * 0.8 + uSeed) + 0.07 * sin(p.x * 2.3 - uTime * 0.6 + uSeed * 2.0));
          vec4 w = modelMatrix * vec4(p, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uPage; uniform float uDraw, uBright, uFade, uPaper, uSeed; uniform vec3 uInk; varying vec2 vU; varying vec3 vP;
        float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1)) + uSeed) * 43758.5); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          vec2 e = min(vU, 1.0 - vU) * vec2(0.73, 1.0);
          // Torn, uneven edges, darker where fingers held them.
          float torn = min(e.x, e.y) - 0.012 - 0.02 * n(vU * vec2(22.0, 30.0)) - 0.012 * n(vU * 90.0);
          if (torn < 0.0) discard;
          vec4 t = texture2D(uPage, vU);
          // Written from right to left, top to bottom.
          float order = (1.0 - vU.y) * 0.8 + (1.0 - vU.x) * 0.2;
          float on = smoothstep(order - 0.02, order + 0.02, uDraw * 1.08 - 0.02);
          float wet = exp(-abs(uDraw * 1.08 - 0.02 - order) * 22.0) * step(uDraw, 0.995) * step(0.001, uDraw);
          vec3 v = normalize(cameraPosition - vP), nn = normalize(cross(dFdx(vP), dFdy(vP)));
          float edgeOn = 1.0 - abs(dot(nn, v));
          vec3 paper = vec3(0.62, 0.37, 0.16) * (0.35 + 0.9 * t.r) * uPaper * (1.0 + 1.6 * edgeOn) * mix(0.45, 1.0, smoothstep(0.0, 0.1, torn));
          vec3 rim = uInk * 0.5 * exp(-torn * 130.0) * uPaper * 3.0;
          vec3 ink = uInk * t.g * (on * 1.15 + wet * 3.0) * uBright;
          float a = uFade * clamp(0.34 + 0.3 * t.r + t.g * on, 0.0, 0.92);
          gl_FragColor = vec4((paper + rim + ink) / max(a, 0.2) * uFade, a);
        }`,
    }),
  );
  mesh.renderOrder = 3;
  return { mesh, draw: uniforms.uDraw, bright: uniforms.uBright, fade: uniforms.uFade };
}

/** A glowing construction line in the air, drawn from its first point to its last. */
export function glowLine(points: THREE.Vector3[], radius: number, bright = 1, closed = false) {
  const uniforms = { uDraw: { value: 1 }, uBright: { value: bright }, uInk: { value: INK.clone() } };
  const mesh = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed, 'catmullrom', points.length > 8 ? 0.5 : 0), points.length > 8 ? points.length * 3 : 240, radius, 6, closed),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uDraw, uBright; uniform vec3 uInk; varying vec2 vU; void main() { if (vU.x > uDraw) discard; gl_FragColor = vec4(uInk * uBright * (0.8 + 4.0 * exp((vU.x - uDraw) * 40.0) * step(uDraw, 0.995)), 1.0); }',
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  return { mesh, draw: uniforms.uDraw, bright: uniforms.uBright };
}
