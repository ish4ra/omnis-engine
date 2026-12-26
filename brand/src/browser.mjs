// Headless Chromium helpers and checks shared by every brand script.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright';
import { diffBox } from './image-diff.mjs';

export const BRAND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const read = (rel) => readFileSync(path.join(BRAND, rel));
export const config = JSON.parse(read('brand-config.json'));

export const failures = [];
export const check = (ok, msg) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!ok) failures.push(msg);
};

// ---------- assets ----------
export const dataUri = (mime, buf) => `data:${mime};base64,${Buffer.from(buf).toString('base64')}`;
export const svgUri = (rel) => dataUri('image/svg+xml', read(rel));
export const face = (family, weight, file) =>
  `@font-face{font-family:'${family}';font-weight:${weight};src:url(${dataUri('font/ttf', read(`fonts/${file}`))}) format('truetype')}`;

export const page$ = (w, h, css, body) => `<!doctype html><html lang="si"><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0;padding:0}html,body{width:${w}px;height:${h}px;overflow:hidden}
body{position:relative;font-family:Jost;-webkit-font-smoothing:antialiased}img,svg{display:block}
${css}</style><body>${body}</body></html>`;

// ---------- browser helpers ----------
export const browser = await chromium.launch();

export async function open(w, h, html) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(async () => {
    await Promise.all([...document.fonts].map((f) => f.load()));
    await document.fonts.ready;
  });
  return page;
}

export async function save(page, rel, w, h, opts = {}) {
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
export async function inkBox(page, selector) {
  const a = await page.screenshot();
  await page.evaluate((s) => document.querySelectorAll(s).forEach((e) => (e.style.visibility = 'hidden')), selector);
  const b = await page.screenshot();
  await page.evaluate((s) => document.querySelectorAll(s).forEach((e) => (e.style.visibility = '')), selector);
  return diffBox(probe, a, b);
}
export const inside = (b, z, pad = 0) => b.x1 >= z.x + pad && b.y1 >= z.y + pad && b.x2 <= z.x + z.w - pad && b.y2 <= z.y + z.h - pad;
export const fmt = (b) => `x ${b.x1}-${b.x2}, y ${b.y1}-${b.y2}`;

// Every glyph under each selector must come from the intended embedded font.
export async function checkFonts(page, selector, expected) {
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

export async function checkNoOverlap(page, label) {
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

export async function finish(label) {
  await browser.close();
  if (failures.length) {
    console.error(`\n${failures.length} check(s) failed`);
    process.exit(1);
  }
  console.log(`\nAll ${label} checks passed`);
}
