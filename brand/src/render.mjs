// Renders every OMNIS brand PNG in headless Chromium and fails on any broken
// dimension, font fallback, safe-zone breach, clip or overlap.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright';
import opentype from 'opentype.js';
import { scene } from './scene.mjs';

const BRAND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(BRAND, rel));
const config = JSON.parse(read('brand-config.json'));
const { concepts, safeZones, sinhalaTypography: si, activeConcept: rec } = config;
const IDS = ['a', 'b', 'c'];

const failures = [];
const check = (ok, msg) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!ok) failures.push(msg);
};

// ---------- assets ----------
const dataUri = (mime, buf) => `data:${mime};base64,${Buffer.from(buf).toString('base64')}`;
const svgUri = (rel) => dataUri('image/svg+xml', read(rel));
const face = (family, weight, file) =>
  `@font-face{font-family:'${family}';font-weight:${weight};src:url(${dataUri('font/ttf', read(`fonts/${file}`))}) format('truetype')}`;

const UI_FONTS = face('Jost', 400, 'Jost-400.ttf') + face('Jost', 500, 'Jost-500.ttf');
const SINHALA_FONTS = si.fonts.map((c) => face(c.family, c.weight, c.file)).join('');
const TAGLINE_FONT = face('Noto Sans Sinhala', 500, 'NotoSansSinhala-500.ttf');

const page$ = (w, h, css, body) => `<!doctype html><html lang="si"><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0;padding:0}html,body{width:${w}px;height:${h}px;overflow:hidden}
body{position:relative;font-family:Jost;-webkit-font-smoothing:antialiased}img,svg{display:block}
${css}</style><body>${body}</body></html>`;

// ---------- browser helpers ----------
const browser = await chromium.launch();

async function open(w, h, html) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(async () => {
    await Promise.all([...document.fonts].map((f) => f.load()));
    await document.fonts.ready;
  });
  return page;
}

async function save(page, rel, w, h, opts = {}) {
  const buf = await page.screenshot({ type: 'png', ...opts });
  writeFileSync(path.join(BRAND, rel), buf);
  const [pw, ph, colour] = [buf.readUInt32BE(16), buf.readUInt32BE(20), buf[25]];
  check(pw === w && ph === h, `${rel} is ${pw}x${ph} (${(buf.length / 1e6).toFixed(2)} MB)`);
  if (opts.omitBackground) check(colour === 6, `${rel} has an alpha channel`);
  return buf;
}

// True painted extent of one element (stroke and shadow-free ink included):
// diff the page with and without it.
const probe = await browser.newPage();
async function inkBox(page, selector) {
  const a = await page.screenshot();
  await page.evaluate((s) => document.querySelectorAll(s).forEach((e) => (e.style.visibility = 'hidden')), selector);
  const b = await page.screenshot();
  await page.evaluate((s) => document.querySelectorAll(s).forEach((e) => (e.style.visibility = '')), selector);
  return probe.evaluate(async ([ua, ub]) => {
    const load = async (u) => {
      const i = new Image();
      i.src = u;
      await i.decode();
      const c = new OffscreenCanvas(i.width, i.height).getContext('2d');
      c.drawImage(i, 0, 0);
      return c.getImageData(0, 0, i.width, i.height);
    };
    const [A, B] = [await load(ua), await load(ub)];
    let [x1, y1, x2, y2] = [1e9, 1e9, -1, -1];
    for (let y = 0; y < A.height; y++)
      for (let x = 0; x < A.width; x++) {
        const k = (y * A.width + x) * 4;
        const d = Math.abs(A.data[k] - B.data[k]) + Math.abs(A.data[k + 1] - B.data[k + 1]) + Math.abs(A.data[k + 2] - B.data[k + 2]);
        if (d > 40) [x1, y1, x2, y2] = [Math.min(x1, x), Math.min(y1, y), Math.max(x2, x + 1), Math.max(y2, y + 1)];
      }
    return { x1, y1, x2, y2 };
  }, [dataUri('image/png', a), dataUri('image/png', b)]);
}
const inside = (b, z, pad = 0) => b.x1 >= z.x + pad && b.y1 >= z.y + pad && b.x2 <= z.x + z.w - pad && b.y2 <= z.y + z.h - pad;
const fmt = (b) => `x ${b.x1}-${b.x2}, y ${b.y1}-${b.y2}`;

// Every glyph under each selector must come from the intended embedded font.
async function checkFonts(page, selector, expected) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument');
  const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector });
  for (const nodeId of nodeIds) {
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
    const ok = fonts.length === 1 && fonts[0].isCustomFont && fonts[0].familyName.startsWith(expected);
    check(ok, `${selector} drawn only with ${expected} [${fonts.map((f) => `${f.familyName}:${f.glyphCount}`)}]`);
  }
  if (!nodeIds.length) check(false, `${selector} not found`);
}

async function checkNoOverlap(page, label) {
  const hits = await page.evaluate(() => {
    const els = [...document.querySelectorAll('[data-box]')];
    const out = [];
    els.forEach((a, i) => {
      const r = a.getBoundingClientRect();
      if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push(`${a.dataset.box} leaves the canvas`);
      if (getComputedStyle(a).overflow !== 'hidden' && a.scrollWidth > a.clientWidth + 1 && a.clientWidth) out.push(`${a.dataset.box} overflows`);
      els.slice(i + 1).forEach((b) => {
        const q = b.getBoundingClientRect();
        if (r.left < q.right - 0.5 && q.left < r.right - 0.5 && r.top < q.bottom - 0.5 && q.top < r.bottom - 0.5)
          out.push(`${a.dataset.box} / ${b.dataset.box}`);
      });
    });
    return out;
  });
  check(hits.length === 0, `${label}: no overlapping or overflowing boxes ${hits.join('; ')}`);
}

// ---------- 0. config and SVG hygiene ----------
for (const k of ['defaultCaption', 'defaultThumbnailTitle']) check(si.fonts.some((f) => f.id === si[k]), `${k} (${si[k]}) is a bundled font`);
for (const f of ['concepts', 'exports'].flatMap((d) => readdirSync(path.join(BRAND, d)).filter((x) => x.endsWith('.svg')).map((x) => `${d}/${x}`))) {
  const s = read(f).toString().replace('http://www.w3.org/2000/svg', '');
  check(!/<(text|image|style|script|foreignObject)|https?:|NaN|undefined/.test(s), `${f} is pure vector paths`);
}

// ---------- 1. avatars ----------
for (const id of IDS) {
  const page = await open(1080, 1080, page$(1080, 1080,
    `body{background:${concepts[id].palette.dark};display:grid;place-items:center}img{height:${id === 'b' ? 690 : 650}px}`,
    `<img class="m" src="${svgUri(`concepts/concept-${id}-mark.svg`)}">`));
  await save(page, `concepts/concept-${id}-avatar-1080.png`, 1080, 1080);
  if (id === rec) await save(page, 'exports/omnis-avatar-1080.png', 1080, 1080);
  const b = await inkBox(page, '.m');
  const reach = Math.hypot(Math.max(540 - b.x1, b.x2 - 540), 0) / 540;
  check(reach < 0.7 && Math.abs(b.x1 + b.x2 - 1080) <= 2 && Math.abs(b.y1 + b.y2 - 1080) <= 2, `avatar ${id} centred, clear of the circular crop`);
  await page.close();
}

// ---------- 2. watermark ----------
{
  const page = await open(1024, 1024, page$(1024, 1024, `body{display:grid;place-items:center}img{height:960px}`,
    `<img src="${svgUri('exports/omnis-watermark.svg')}">`));
  await save(page, 'exports/omnis-watermark.png', 1024, 1024, { omitBackground: true });
  await page.close();
}

// ---------- 3. YouTube banner ----------
let banner;
{
  const { palette } = concepts[rec];
  const z = safeZones.youtubeBanner_2560x1440;
  // The canvas itself is the mark at giant scale: two shifted half-rings whose
  // opening is wider than the safe zone, so the logo sits in clear space.
  const half = (side, dy, fill, op) => {
    const [R, r, s] = [1430, 930, side < 0 ? 0 : 1];
    return `<path fill="${fill}" opacity="${op}" d="M1280 ${720 + dy - R}A${R} ${R} 0 0 ${s} 1280 ${720 + dy + R}V${720 + dy + r}A${r} ${r} 0 0 ${1 - s} 1280 ${720 + dy - r}Z"/>`;
  };
  const page = await open(2560, 1440, page$(2560, 1440, `${TAGLINE_FONT}
    body{background:${palette.dark}}
    .bg{position:absolute;inset:0}
    .core{position:absolute;left:${z.x}px;top:${z.y}px;width:${z.w}px;height:${z.h}px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:34px}
    .logo{width:880px}
    .tag{font:500 50px/1.5 'Noto Sans Sinhala';color:${palette.light};opacity:.72}`,
    `<svg class="bg" viewBox="0 0 2560 1440">${half(-1, -130, palette.light, 0.035)}${half(1, 130, palette.accent, 0.075)}</svg>
     <div class="core"><img class="logo" src="${svgUri(`concepts/concept-${rec}-logo.svg`)}"><div class="tag">${config.brand.tagline}</div></div>`));
  banner = await save(page, 'exports/omnis-youtube-banner-2560x1440.png', 2560, 1440);
  check(banner.length < 6e6, 'banner is under the 6 MB upload limit');
  for (const s of ['.logo', '.tag']) {
    const b = await inkBox(page, s);
    check(inside(b, z, 12), `banner ${s} inside the 1546x423 safe zone (${fmt(b)})`);
  }
  await checkFonts(page, '.tag', 'Noto Sans Sinhala');
  await page.close();
}

// ---------- 4. Sinhala caption shootout ----------
{
  const c = si.caption;
  const W = 1080;
  const H = 1920;
  const tk = safeZones.vertical_1080x1920.tiktok.clearArea;
  // A fair test needs equal optical size: the drawn height of ම must match.
  const heights = si.fonts.map((f) => {
    const buf = read(`fonts/${f.file}`);
    const bb = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)).charToGlyph('ම').getPath(0, 0, 1000).getBoundingBox();
    return ((bb.y2 - bb.y1) / 1000) * f.sizePx;
  });
  check(Math.max(...heights) - Math.min(...heights) < 1.5, `caption fonts share one optical size (${heights.map((h) => h.toFixed(1))}px)`);

  const words = si.testSentence.split(' ').map((w) => (w === si.testActiveWord ? `<b>${w}</b>` : w)).join(' ');
  // Round-cornered outline, painted entirely behind the letterforms.
  const outline = [
    ...Array.from({ length: 24 }, (_, i) => {
      const t = (i / 24) * 2 * Math.PI;
      return `${(Math.cos(t) * c.strokePx).toFixed(2)}px ${(Math.sin(t) * c.strokePx).toFixed(2)}px 0 ${c.strokeColor}`;
    }),
    c.softShadow,
  ].join(',');
  const top = 136;
  const rowH = (tk.h - top) / si.fonts.length;
  const rows = si.fonts.map((f, i) => `
    <div class="cap c${i}" data-box="caption ${f.id}" style="top:${top + rowH * i}px;height:${rowH}px;"><p style="font:${f.weight} ${f.sizePx}px/${f.lineHeight} '${f.family}'">${words}</p></div>
    <div class="lab" data-box="label ${f.id}" style="top:${top + rowH * i}px;height:${rowH}px"><i>${i + 1}</i><span>${f.family}</span><em>${f.weight}</em></div>`).join('');
  const stressTop = tk.h + 74;
  const stress = si.fonts.map((f, i) => `
    <div class="st s${i}" data-box="stress ${f.id}" style="top:${stressTop + i * 106}px;font:${f.weight} ${Math.round(f.sizePx * 0.8)}px/106px '${f.family}'">${si.stressWords.join('<u></u>')}</div>
    <div class="sn" data-box="stress label ${f.id}" style="top:${stressTop + i * 106}px">${i + 1}</div>`).join('');

  const page = await open(W, H, page$(W, H, `${UI_FONTS}${SINHALA_FONTS}
    .bg{position:absolute;inset:0;filter:brightness(.62) saturate(.8)}
    .head{position:absolute;left:60px;top:62px;font:500 30px/1.2 Jost;color:#F5F7FA}
    .cap{position:absolute;left:60px;width:${tk.w - 60 - 20}px;display:flex;align-items:center}
    .cap p,.st{color:${c.fill};letter-spacing:0;text-shadow:${outline}}
    .cap b{font-weight:inherit;color:${c.activeFill}}
    .lab{position:absolute;left:${tk.w + 26}px;right:30px;display:flex;flex-direction:column;justify-content:center;color:#F5F7FA;font:400 27px/1.25 Jost}
    .lab i,.sn{font:500 27px/1.3 Jost;color:${c.activeFill}}.lab em{font-style:normal;opacity:.7}
    .rule{position:absolute;left:60px;right:60px;height:1px;background:#fff;opacity:.18}
    .st{position:absolute;left:112px;white-space:nowrap}.st u{display:inline-block;width:.75em}
    .sn{position:absolute;left:60px;line-height:106px}`,
    `<div class="bg">${scene()}</div><div class="head" data-box="head">OMNIS caption type test</div>${rows}
     ${si.fonts.map((_, i) => `<div class="rule" style="top:${top + rowH * i}px"></div>`).join('')}
     <div class="rule" style="top:${tk.h + 34}px"></div>${stress}`));
  await save(page, 'sinhala-caption-preview.png', W, H);

  const boxes = [];
  for (let i = 0; i < si.fonts.length; i++) {
    const f = si.fonts[i];
    await checkFonts(page, `.c${i} p`, f.family);
    await checkFonts(page, `.s${i}`, f.family);
    const b = await inkBox(page, `.c${i}`);
    check(inside(b, tk, 8), `${f.id} caption ink inside the TikTok clear area (${fmt(b)})`);
    check(b.y1 > top + rowH * i + 4 && b.y2 < top + rowH * (i + 1) - 4, `${f.id} caption stays inside its own row`);
    const s = await inkBox(page, `.s${i}`);
    check(inside(s, { x: 0, y: 0, w: W, h: H }, 20), `${f.id} stress line unclipped (${fmt(s)})`);
    boxes.push(b, s);
  }
  const clash = boxes.some((a, i) => boxes.slice(i + 1).some((b) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2));
  check(!clash, 'caption and stress-line ink never touch each other');
  const text = await page.evaluate(() => document.querySelector('.c0 p').textContent);
  check(text === si.testSentence, 'test sentence is verbatim, joiners intact');
  await checkNoOverlap(page, 'caption preview');
  await page.close();
}

// ---------- 5. brand sheet ----------
{
  const W = 2400;
  const H = 1600;
  const M = 72;
  const G = 32;
  const col = (W - 2 * M - 2 * G) / 3;
  const { dark, light } = config.sheet;
  const wm = safeZones.vertical_1080x1920.watermark;
  const logoW = { a: 520, b: 500, c: 480 };
  const X = (i) => M + i * (col + G);
  const pv = { y: 976, h: 552 };
  const bw = (pv.h * 2560) / 1440;
  const vw = (pv.h * 1080) / 1920;
  const cropX = M + bw + G + vw + G;
  const cropW = W - M - cropX;
  const stripH = Math.round((cropW * 423) / 2560);
  const k = vw / 1080;
  const frame = (id) => `<div class="fr" style="width:1080px;height:1920px">${scene(id)}<img src="${svgUri('exports/omnis-watermark.svg')}" style="position:absolute;left:${wm.x}px;top:${wm.y}px;height:${wm.height}px"></div>`;

  const columns = IDS.map((id, i) => {
    const c = concepts[id];
    const av = dataUri('image/png', read(`concepts/concept-${id}-avatar-1080.png`));
    return `
    <div class="t" data-box="title ${id}" style="left:${X(i)}px;top:140px;width:${col}px"><b>${id.toUpperCase()}</b>${c.name}</div>
    <div class="pn" data-box="dark ${id}" style="left:${X(i)}px;top:196px;background:${dark}"><img style="width:${logoW[id]}px" src="${svgUri(`concepts/concept-${id}-logo.svg`)}"></div>
    <div class="pn" data-box="light ${id}" style="left:${X(i)}px;top:456px;background:${light}"><img style="width:${logoW[id]}px" src="${svgUri(`concepts/concept-${id}-logo-on-light.svg`)}"></div>
    <div class="strip" data-box="strip ${id}" style="left:${X(i)}px;top:740px;width:${col}px">
      <img class="av" src="${av}" style="width:128px"><img class="av" src="${av}" style="width:64px"><img class="av" src="${av}" style="width:32px">
      <div class="sw">${['dark', 'light', 'accent'].map((n) => `<div><s style="background:${c.palette[n]}"></s><span>${c.paletteNames[n]}</span><code>${c.palette[n]}</code></div>`).join('')}</div>
    </div>`;
  }).join('');

  const page = await open(W, H, page$(W, H, `${UI_FONTS}
    body{background:#262930;color:#F2F2F0}
    [data-box]{position:absolute}
    .h{left:${M}px;top:66px;font:500 34px/1.2 Jost}
    .t{font:400 28px/1.3 Jost}.t b{font-weight:500;margin-right:18px;opacity:.6}
    .pn{width:${col}px;height:260px;display:grid;place-items:center}
    .strip{height:140px;display:flex;align-items:center;gap:24px}
    .av{border-radius:50%;box-shadow:0 0 0 1px rgba(255,255,255,.16)}
    .sw{margin-left:auto;display:grid;gap:10px;font:400 20px/1.2 Jost}
    .sw div{display:grid;grid-template-columns:24px 190px 92px;gap:14px;align-items:center}.sw s{width:24px;height:24px;border-radius:50%;box-shadow:0 0 0 1px rgba(255,255,255,.22)}
    .sw code{font:400 20px Jost;opacity:.7}
    .l{top:928px;font:400 24px/1.3 Jost;white-space:nowrap}
    .pv{top:${pv.y}px;height:${pv.h}px;overflow:hidden}.pv>img{width:100%;height:100%}
    .fr{position:relative;transform-origin:0 0}.fr svg{position:absolute;inset:0}`,
    `<div class="h" data-box="head">OMNIS brand sheet</div>${columns}
    <div class="l" data-box="l1" style="left:${M}px">YouTube banner, concept ${rec.toUpperCase()}</div>
    <div class="pv" data-box="banner" style="left:${M}px;width:${bw}px"><img src="${dataUri('image/png', banner)}"></div>
    <div class="l" data-box="l2" style="left:${M + bw + G}px">9:16 watermark</div>
    <div class="pv" data-box="vertical" style="left:${M + bw + G}px;width:${vw}px"><div style="transform:scale(${k});transform-origin:0 0">${frame('v')}</div></div>
    <div class="l" data-box="l3" style="left:${cropX}px">Banner as desktop crops it</div>
    <div class="pv" data-box="strip" style="left:${cropX}px;width:${cropW}px;height:${stripH}px"><img style="object-fit:cover" src="${dataUri('image/png', banner)}"></div>
    <div class="l" data-box="l4" style="left:${cropX}px;top:${pv.y + stripH + 32}px">Watermark at actual size</div>
    <div class="pv" data-box="crop" style="left:${cropX}px;width:${cropW}px;top:${pv.y + stripH + 80}px;height:${pv.h - stripH - 80}px"><div style="margin-top:-60px">${frame('z')}</div></div>`));
  await save(page, 'omnis-brand-sheet.png', W, H);
  await checkNoOverlap(page, 'brand sheet');
  await page.close();
}

await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log('\nAll brand checks passed');
