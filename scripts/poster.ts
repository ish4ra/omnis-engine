// Builds the painted-and-modelled thumbnail artwork of episode 5. The machines
// are drawn by the engine, cut out, and layered in a page with the paintings.
// node scripts/poster.ts <video> <design a|b|c|d> [shorts|tiktok] [--redraw] [--use]
// --use makes the first design the video's thumbnail artwork.
import { bundle } from '@remotion/bundler';
import { openBrowser, renderStill, selectComposition } from '@remotion/renderer';
import { cpSync, existsSync, copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import type { Poster } from '../src/engines/three/davinci/poster.ts';
import { ffmpeg } from './audio.ts';
import { loadProject, ROOT } from './project.ts';
import { engine } from './browser.ts';

export type Platform = 'shorts' | 'tiktok';
const SHOTS: Poster[] = ['helmet', 'robot', 'screw', 'tank', 'chute', 'gears'];

/** Draws every machine lit and as a shape, unless that is already done. */
async function machines(dir: string, redraw: boolean) {
  const jobs = SHOTS.flatMap((name) => [false, true].map((matte) => ({ name, matte, file: path.join(dir, `${name}${matte ? '-shape' : ''}.png`) }))).filter((j) => redraw || !existsSync(j.file));
  if (!jobs.length) return;
  const serveUrl = await bundle({ entryPoint: path.join(ROOT, 'src/index.ts') });
  await Promise.all(
    [0, 1, 2, 3].map(async () => {
      const browser = await openBrowser('chrome', engine);
      for (let j = jobs.shift(); j; j = jobs.shift()) {
        const inputProps = { name: j.name, matte: j.matte };
        const composition = await selectComposition({ serveUrl, id: 'poster', inputProps, puppeteerInstance: browser, ...engine });
        await renderStill({ composition, serveUrl, inputProps, output: j.file, puppeteerInstance: browser, ...engine });
      }
      await browser.close({ silent: true });
    }),
  );
}

type Piece = { shot: Poster; x: number; y: number; w: number; turn?: number; flip?: boolean; filter?: string; dim?: number };
/** x and y are where the middle of the 1080x1920 shot lands; w is its width. */
const piece = ({ shot, x, y, w, turn = 0, flip, filter = '', dim = 1 }: Piece) =>
  `<canvas data-shot="${shot}" style="left:${x - w / 2}px;top:${y - (w * 16) / 18}px;width:${w}px;transform:rotate(${turn}deg) scaleX(${flip ? -1 : 1});filter:${filter || 'none'};opacity:${dim}"></canvas>`;
const glow = (x: number, y: number, r: number, colour: string, blend = 'screen') => `<div class="fill" style="background:radial-gradient(circle ${r}px at ${x}px ${y}px, ${colour}, transparent);mix-blend-mode:${blend}"></div>`;
const rays = (x: number, y: number, strength: number) =>
  `<div class="fill" style="mix-blend-mode:screen;opacity:${strength};background:repeating-conic-gradient(from 4deg at ${x}px ${y}px, rgba(255,170,60,.55) 0deg, transparent 5deg 11deg, rgba(255,140,40,.35) 14deg, transparent 19deg 27deg);-webkit-mask:radial-gradient(circle 1250px at ${x}px ${y}px, #000 10%, transparent)"></div>`;
const sparks = (x: number, y: number, count: number, seed: number, reach = 1100) => `<canvas class="sparks" data-at="${x},${y},${count},${seed},${reach}" width="1080" height="1920"></canvas>`;
const shadeTop = (h: number, k = 0.9) => `<div class="fill" style="background:linear-gradient(rgba(5,4,3,${k}), rgba(5,4,3,${k * 0.7}) ${h * 0.6}px, transparent ${h}px)"></div>`;

/** A ragged line that wanders like torn canvas: broad bends with finer ones on top. */
function tear(x: (y: number) => number, from: number, to: number, seed: number, rough = 60) {
  const hash = (n: number) => { const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v) - 0.5; };
  const noise = (u: number) => { const [i, f] = [Math.floor(u), u - Math.floor(u)]; return hash(i) + (hash(i + 1) - hash(i)) * f * f * (3 - 2 * f); };
  const out: [number, number][] = [];
  for (let y = from; y <= to; y += 5) out.push([x(y) + rough * (noise(y / 120) + 0.4 * noise(y / 51 + 9) + 0.3 * noise(y / 21 + 50) + 0.13 * noise(y / 7 + 90)), y]);
  return out;
}
const poly = (p: [number, number][]) => p.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',');

// Traced by eye around the painted figure, in pixels of the 1280-wide scan.
const SITTER = 'M 590 196 C 650 176 720 194 776 254 C 846 334 868 470 876 600 C 890 700 905 790 960 850 C 1040 900 1120 960 1160 1080 C 1200 1220 1230 1500 1240 1908 L 30 1908 C 40 1700 40 1500 60 1360 C 80 1240 170 1180 220 1080 C 250 980 320 920 390 870 C 432 800 430 700 424 600 C 414 500 414 420 436 362 C 462 292 512 222 590 196 Z';

type Design = (platform: Platform) => string;
const DESIGNS: Record<string, Design> = {
  // The most famous painting on earth, with the machines bursting out from behind it.
  a: (p) => {
    const dx = p === 'tiktok' ? -90 : 0;
    return `
      <div class="fill" style="background:radial-gradient(circle 1150px at ${540 + dx}px 960px, #C4571A, #5A1F0B 45%, #0B0604 85%)"></div>
      ${rays(540 + dx, 960, 0.75)}
      ${glow(540 + dx, 900, 620, 'rgba(255,196,92,.95)')}
      ${piece({ shot: 'gears', x: 540 + dx, y: 1000, w: 1420, turn: -8, filter: 'brightness(.95)' })}
      ${piece({ shot: 'chute', x: 900 + dx, y: 1060, w: 700, turn: 8, filter: 'brightness(1.1) drop-shadow(0 0 26px rgba(0,0,0,.7))' })}
      ${piece({ shot: 'screw', x: 185 + dx, y: 1060, w: 720, turn: -8, filter: 'brightness(1.25) drop-shadow(0 0 26px rgba(0,0,0,.7))' })}
      <svg class="fill" viewBox="0 0 1080 1920"><defs><clipPath id="c"><path d="${SITTER}"/></clipPath><filter id="f" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur in="SourceAlpha" stdDeviation="26" result="b"/><feFlood flood-color="#FFB03A"/><feComposite in2="b" operator="in" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
        <g transform="translate(${-30 + dx} 640) scale(.86)" filter="url(#f)"><g clip-path="url(#c)"><image href="mona.jpg" width="1280" height="1908" style="filter:brightness(1.2) contrast(1.08) saturate(.82) hue-rotate(-9deg)"/></g></g></svg>
      ${glow(540 + dx, 1900, 900, 'rgba(120,40,8,.55)', 'multiply')}
      ${piece({ shot: 'tank', x: 540 + dx, y: 1700, w: 1010, filter: 'brightness(1.12) drop-shadow(0 -10px 40px rgba(0,0,0,.8))' })}
      ${sparks(540 + dx, 1000, 260, 11)}
      ${shadeTop(760, 0.86)}`;
  },
  // The canvas is torn open, and something made of steel is looking out.
  b: (p) => {
    const dx = p === 'tiktok' ? -60 : 0;
    const edge = tear((y) => 600 + dx - 60 * Math.sin((y / 1920) * Math.PI) + 34 * Math.sin(y / 260), -20, 1940, 77, 95);
    const flap = edge.map(([x, y], i): [number, number] => [x + 16 + 34 * Math.abs(Math.sin(i * 0.071)) + 18 * Math.abs(Math.sin(i * 0.19 + 1)), y]);
    return `
      <div class="fill" style="background:radial-gradient(circle 900px at ${850 + dx}px 1000px, #A6410E, #2A0E05 60%, #070403)"></div>
      ${rays(850 + dx, 960, 0.7)}
      ${glow(860 + dx, 900, 520, 'rgba(255,170,60,.9)')}
      ${piece({ shot: 'helmet', x: 872 + dx, y: 1330, w: 860, filter: 'brightness(1.08)' })}
      ${glow(862 + dx, 1090, 190, 'rgba(255,150,30,.7)')}
      <div class="fill" style="filter:drop-shadow(26px 0 34px rgba(0,0,0,.95))"><div class="fill" style="clip-path:polygon(-20px -20px, ${poly(flap)}, -20px 1940px);background:repeating-linear-gradient(8deg, rgba(90,60,25,.22) 0 2px, transparent 2px 5px), linear-gradient(90deg,#7A5630 ${470 + dx}px,#F3DDAE ${600 + dx}px,#C79D62 ${690 + dx}px)"></div></div>
      <div class="fill" style="clip-path:polygon(-20px -20px, ${poly(edge)}, -20px 1940px)"><img src="mona.jpg" style="left:${-420 + dx}px;top:-560px;width:1330px;height:1500px;filter:blur(30px) brightness(.8)"><img src="mona.jpg" style="left:${-402 + dx}px;top:545px;width:1330px;filter:brightness(1.2) contrast(1.08) saturate(.86) hue-rotate(-7deg);-webkit-mask:linear-gradient(transparent, #000 160px)">
        <div class="fill" style="background:linear-gradient(90deg, rgba(0,0,0,.35), transparent 25%, transparent 38%, rgba(255,150,40,.38) 56%);mix-blend-mode:hard-light"></div></div>
      ${sparks(900 + dx, 1050, 170, 5, 700)}
      ${shadeTop(860, 0.95)}`;
  },
  // His own self-portrait. Everything he imagined erupts from it.
  c: (p) => {
    const dx = p === 'tiktok' ? -90 : 0;
    const rim = tear((x) => 1085 + 62 * Math.cos((x - 540) / 200), -40, 1120, 31, 70).map(([y, x]): [number, number] => [x, y]);
    const lip = rim.map(([x, y], i): [number, number] => [x, y - 12 - 24 * Math.abs(Math.sin(i * 0.083)) - 12 * Math.abs(Math.sin(i * 0.23))]);
    return `
      <div class="fill" style="background:radial-gradient(circle 1150px at ${540 + dx}px 1000px, #D9661B, #5E1F0A 48%, #0A0504 88%)"></div>
      ${rays(540 + dx, 1040, 0.9)}
      ${piece({ shot: 'gears', x: 540 + dx, y: 960, w: 1240, turn: 14, filter: 'brightness(1.15)' })}
      ${glow(540 + dx, 1010, 520, 'rgba(255,205,110,.95)')}
      ${piece({ shot: 'chute', x: 905 + dx, y: 985, w: 640, turn: 14, filter: 'brightness(1.1) drop-shadow(0 0 26px rgba(0,0,0,.6))' })}
      ${piece({ shot: 'screw', x: 185 + dx, y: 985, w: 690, turn: -14, filter: 'brightness(1.25) drop-shadow(0 0 26px rgba(0,0,0,.6))' })}
      ${piece({ shot: 'tank', x: 548 + dx, y: 985, w: 700, turn: -4, filter: 'brightness(1.15) drop-shadow(0 20px 30px rgba(0,0,0,.6))' })}
      <div class="fill" style="filter:drop-shadow(0 -8px 30px rgba(255,190,80,.95))"><div class="fill" style="clip-path:polygon(${poly(lip)}, 1120px 1960px, -40px 1960px);background:repeating-linear-gradient(82deg, rgba(110,70,25,.2) 0 2px, transparent 2px 6px), linear-gradient(#FFF3CF 1040px,#E9C485 1100px,#A8743A 1160px)"></div></div>
      <div class="fill" style="filter:drop-shadow(0 -5px 5px rgba(60,28,5,.7))"><div class="fill" style="clip-path:polygon(${poly(rim)}, 1120px 1960px, -40px 1960px)"><img src="self.jpg" style="left:${-372 + dx}px;top:660px;width:1480px;filter:contrast(1.85) brightness(.84) saturate(1.1)"><div class="fill" style="background:#F2CF97;mix-blend-mode:multiply"></div><div class="fill" style="background:radial-gradient(ellipse 760px 700px at ${540 + dx}px 1460px, transparent 48%, rgba(48,16,3,.92))"></div>
        <div class="fill" style="background:linear-gradient(transparent 1060px, rgba(255,150,40,.28) 1120px, transparent 1230px);mix-blend-mode:screen"></div></div></div>
      ${sparks(540 + dx, 1040, 260, 23)}
      ${shadeTop(700, 0.8)}`;
  },
  // A machine with fire where its face should be, inside the circle and the square.
  d: (p) => {
    const dx = p === 'tiktok' ? -110 : 0;
    const [x, y, r] = [540 + dx, 1230, 490];
    const ticks = Array.from({ length: 72 }, (_, i) => { const a = (i / 72) * Math.PI * 2; const k = i % 6 ? 16 : 40; return `M ${x + Math.cos(a) * r} ${y + Math.sin(a) * r} L ${x + Math.cos(a) * (r - k)} ${y + Math.sin(a) * (r - k)}`; }).join(' ');
    return `
      <div class="fill" style="background:radial-gradient(circle 1100px at ${x}px 1050px, #93390D, #2C0F05 55%, #060302 90%)"></div>
      ${rays(x, 1050, 0.6)}
      ${piece({ shot: 'gears', x: x + 10, y: 1230, w: 1500, turn: 22, filter: 'brightness(.6) blur(3px)' })}
      ${piece({ shot: 'screw', x: 165 + dx, y: 1010, w: 610, turn: -8, filter: 'brightness(1.25)' })}
      ${piece({ shot: 'chute', x: 935 + dx, y: 1010, w: 600, turn: 9 })}
      <svg class="fill" viewBox="0 0 1080 1920" style="filter:drop-shadow(0 0 14px #FF9A2A)"><g fill="none" stroke="#FFD27A" stroke-width="6"><circle cx="${x}" cy="${y}" r="${r}"/><circle cx="${x}" cy="${y}" r="${r + 22}" stroke-width="2.5"/><rect x="${x - 420}" y="${y - 345}" width="840" height="835"/><path d="${ticks}" stroke-width="3.5"/></g></svg>
      ${glow(x, 900, 480, 'rgba(255,170,60,.8)')}
      ${piece({ shot: 'helmet', x: x + 45, y: 1470, w: 900, filter: 'brightness(1.05) drop-shadow(0 0 40px rgba(0,0,0,.65));-webkit-mask:linear-gradient(#000 60%, transparent 60%), linear-gradient(90deg, transparent 1%, #000 14%, #000 86%, transparent 99%)' })}
      <div class="fill" style="background:linear-gradient(transparent 1700px, rgba(5,3,2,.9) 1920px)"></div>
      ${glow(x + 40, 1225, 210, 'rgba(255,140,24,.75)')}
      ${sparks(x, 1150, 260, 41)}
      ${shadeTop(700, 0.85)}`;
  },
};

const page = (body: string) => `<!doctype html><style>
  html,body{margin:0;background:#000} #p{position:relative;width:1080px;height:1920px;overflow:hidden;isolation:isolate}
  #p>*,.fill,.fill>*{position:absolute} .fill{inset:0} canvas{height:auto}
</style><div id="p">${body}</div><script>
const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(src)); i.src = src; });
window.ready = (async () => {
  for (const c of document.querySelectorAll('canvas[data-shot]')) {
    const [lit, shape] = await Promise.all([load(c.dataset.shot + '.png'), load(c.dataset.shot + '-shape.png')]);
    [c.width, c.height] = [1080, 1920];
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(shape, 0, 0); const m = g.getImageData(0, 0, 1080, 1920).data;
    g.drawImage(lit, 0, 0); const d = g.getImageData(0, 0, 1080, 1920);
    // The machine was lit on black, so any light outside its shape is glow: keep it, see-through.
    for (let i = 0; i < m.length; i += 4) {
      const p = d.data, light = Math.max(p[i], p[i + 1], p[i + 2]);
      const a = Math.max(m[i], light > 6 ? light : 0);
      if (a) for (let k = 0; k < 3; k++) p[i + k] = Math.min(255, (p[i + k] * 255) / a);
      p[i + 3] = a;
    }
    g.putImageData(d, 0, 0);
  }
  for (const c of document.querySelectorAll('.sparks')) {
    const [x, y, n, seed, reach] = c.dataset.at.split(',').map(Number);
    const g = c.getContext('2d'); let s = seed * 7919; const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, far = 180 + reach * Math.pow(r(), 0.8), near = Math.pow(r(), 4), w = 1.4 + 4.5 * near, len = 4 + 34 * r() * (0.4 + near);
      const [px, py] = [x + Math.cos(a) * far, y + Math.sin(a) * far];
      g.shadowBlur = 14; g.shadowColor = '#FF8A1E'; g.strokeStyle = 'rgba(255,' + Math.round(150 + 60 * r()) + ',' + Math.round(40 + 50 * r()) + ',' + (0.45 + 0.55 * r()).toFixed(2) + ')'; g.lineWidth = w;
      g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len); g.stroke();
    }
  }
  await Promise.all([...document.images].map((i) => i.decode()));
})();
</script>`;

async function main() {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { redraw: { type: 'boolean', default: false }, use: { type: 'boolean', default: false } } });
  const [slug, design = '', platform = 'shorts'] = positionals;
  if (!slug || !DESIGNS[design[0]!] || !['shorts', 'tiktok'].includes(platform)) throw new Error('Usage: node scripts/poster.ts <video> <designs, such as abcd> [shorts|tiktok] [--redraw] [--use]');
  const p = loadProject(slug, false);
  const dir = path.join(p.out, 'poster');
  mkdirSync(dir, { recursive: true });
  cpSync(path.join(p.dir, 'art/paintings'), dir, { recursive: true });
  await machines(dir, values.redraw);
  const browser = await chromium.launch();
  await Promise.all(
    [...design].map(async (d) => {
      const view = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
      // Served from an invented address, because pages opened from disk may not read their own pictures.
      await view.route('http://poster.test/**', (route) => {
        const name = path.basename(new URL(route.request().url()).pathname);
        return name ? route.fulfill({ path: path.join(dir, name) }) : route.fulfill({ contentType: 'text/html', body: page(DESIGNS[d]!(platform as Platform)) });
      });
      await view.goto('http://poster.test/');
      await view.evaluate(() => (window as unknown as { ready: Promise<void> }).ready);
      const png = path.join(dir, `${d}-${platform}.png`);
      await view.locator('#p').screenshot({ path: png });
      const webp = png.replace(/png$/, 'webp');
      ffmpeg(['-i', png, '-c:v', 'libwebp', '-quality', '93', webp]);
      console.log(`wrote ${path.relative(ROOT, webp)} (${Math.round(readFileSync(webp).length / 1024)} KB)`);
    }),
  );
  await browser.close();

  if (values.use) {
    const to = path.join(p.dir, 'art/thumbnail');
    mkdirSync(to, { recursive: true });
    copyFileSync(path.join(dir, `${design[0]}-${platform}.webp`), path.join(to, `${platform}.webp`));
  }

  // The same pictures with the title on, exactly as the video's own thumbnail would print it.
  const shown = path.join(dir, 'public');
  cpSync(path.join(ROOT, 'brand/fonts'), path.join(shown, 'fonts'), { recursive: true });
  copyFileSync(path.join(ROOT, 'brand/exports/omnis-watermark.svg'), path.join(shown, 'omnis-watermark.svg'));
  for (const d of design) copyFileSync(path.join(dir, `${d}-${platform}.webp`), path.join(shown, `${d}-${platform}.webp`));
  const serveUrl = await bundle({ entryPoint: path.join(ROOT, 'src/index.ts'), publicDir: shown });
  await Promise.all(
    [...design].map(async (d) => {
      const name = `${d}-${platform}`;
      const plan = { ...p.plan, thumbnail: { ...p.plan.thumbnail, bigTitle: true, watermark: true, art: { shorts: name, tiktok: name } } };
      const inputProps = { plan, art: { [`thumbnail/${name}`]: `${name}.webp` }, platform };
      const composition = await selectComposition({ serveUrl, id: 'thumbnail', inputProps, ...engine });
      const output = path.join(ROOT, 'out', `ep05-thumb-option-${d.toUpperCase()}${platform === 'tiktok' ? '-tiktok' : ''}.png`);
      await renderStill({ composition, serveUrl, inputProps, output, ...engine });
      console.log(`wrote ${path.relative(ROOT, output)}`);
    }),
  );
}
if (process.argv[1] === import.meta.filename) await main();
