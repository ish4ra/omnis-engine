// Draws every social media asset and one review sheet. Fails on a wrong size,
// cut lettering, or anything that strays outside a platform's safe zone.
// With a design name (ring, line, stone) it only draws that design's banners,
// into archive/banners-<design>.
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { BRAND, check, checkNoOverlap, config, dataUri, face, finish, fmt, inkBox, inside, open, page$, read, save, svgUri } from './browser.mjs';
import { backdrop } from './backdrop.mjs';
import { lockup } from './lockup.mjs';
import { DESIGNS, SHARE } from './siyalla.mjs';

const { palette } = config.concepts[config.activeConcept];
const spare = process.argv[2];
const design = spare ?? config.identity.tagline.treatment;
if (!DESIGNS[design]) throw new Error(`Unknown design ${design}. Use: ${Object.keys(DESIGNS).join(', ')}`);
const zones = config.safeZones;
const UI = face('Jost', 400, 'Jost-400.ttf') + face('Jost', 500, 'Jost-500.ttf');
const OUT = spare ? `archive/banners-${spare}` : 'exports/social';
mkdirSync(path.join(BRAND, OUT), { recursive: true });

const BG = `body{background:${palette.dark}}.bg{position:absolute;inset:0}`;
// ---------- 1. profile pictures ----------
const shots = {};
async function profile(name, body, css, selector, limit) {
  const page = await open(1080, 1080, page$(1080, 1080, `${BG}.m{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)}${css}`, body));
  shots[name] = await save(page, `${OUT}/omnis-pfp-${name}-1080x1080.png`, 1080, 1080);
  const b = await inkBox(page, selector);
  const reach = Math.hypot(Math.max(540 - b.x1, b.x2 - 540), selector === '.logo' ? Math.max(540 - b.y1, b.y2 - 540) : 0) / 540;
  check(reach < limit && Math.abs(b.x1 + b.x2 - 1080) <= 2 && Math.abs(b.y1 + b.y2 - 1080) <= 2, `profile ${name}: centred, reaches ${(reach * 100).toFixed(0)}% of the circle`);
  await page.close();
}
if (!spare) {
  const disc = await backdrop(1080, 1080, 540, 540, [[900, 640], [620, 470]], { warm: 0.6 });
  await Promise.all([
    profile('icon', `${disc}<img class="m mark" src="${svgUri('exports/omnis-mark.svg')}">`, '.mark{height:800px}', '.mark', 0.75),
    profile('wordmark', `${disc}<img class="m logo" src="${svgUri('exports/omnis-logo.svg')}">`, '.logo{width:780px}', '.logo', 0.8),
  ]);
}

// ---------- 2. banners ----------
/** at: centre of the lockup. zone: where logo and tagline must stay. keepOut: covered by the platform. */
async function banner(name, w, h, { logo, at, rings, zone, keepOut }) {
  const page = await open(w, h, page$(w, h, `${BG}.core{position:absolute;left:${at[0]}px;top:${at[1]}px;transform:translate(-50%,-50%)}`,
    `${await backdrop(w, h, at[0], at[1], rings)}<div class="core">${lockup(design, logo)}</div>`));
  const file = `omnis-${name}-${w}x${h}.png`;
  shots[name] = await save(page, `${OUT}/${file}`, w, h);
  check(shots[name].length < 6e6, `${name} is under 6 MB`);
  for (const s of ['.logo', '.word']) {
    const b = await inkBox(page, s);
    check(inside(b, zone, 10), `${name} ${s} inside its safe zone (${fmt(b)})`);
    if (keepOut) check(b.x1 > keepOut.x + keepOut.w || b.y2 < keepOut.y, `${name} ${s} clear of the profile photo`);
  }
  const { box } = DESIGNS[design];
  const b = await inkBox(page, '.word');
  const width = logo * SHARE;
  const off = Math.max(Math.abs(b.x2 - b.x1 - width), Math.abs(b.y2 - b.y1 - (width * box.h) / box.w), Math.abs((b.x1 + b.x2) / 2 - at[0]));
  check(off <= 2, `${name}: සියල්ල is whole, centred and a third of the logo`);
  await page.close();
}
const fb = zones.facebookCover_1640x924;
const x = zones.xHeader_1500x500;
await Promise.all([
  banner('youtube-banner', 2560, 1440, { logo: 900, at: [1280, 720], rings: [[1720, 1290], [1250, 930], [890, 690]], zone: zones['youtubeBanner_2560x1440'] }),
  banner('facebook-cover', 1640, 924, { logo: 740, at: [820, 385], rings: [[1130, 850], [820, 610], [585, 455]], zone: fb, keepOut: fb.avatar }),
  banner('x-header', 1500, 500, { logo: 560, at: [750, 248], rings: [[1010, 750], [720, 530], [505, 385]], zone: x, keepOut: x.avatar }),
  banner('tiktok-banner', 1080, 1920, { logo: 580, at: [540, 720], rings: [[1230, 950], [910, 700], [665, 440]], zone: zones.vertical_1080x1920.tiktok.clearArea }),
]);

// ---------- 3. transparent watermarks ----------
// Each comes three ways: light on transparent, light on the brand's dark, and
// dark on transparent for light backgrounds.
const marks = [
  ['watermark-full', 'logo', 2400, 640, 'width:2200px'],
  ['watermark-icon', 'mark', 1024, 1024, 'height:960px'],
  ['lockup', 'lockup', 2400, 1100, 'width:2200px'],
  ['siyalla', 'siyalla', 2400, 1000, 'width:2200px'],
];
const versions = [
  { suffix: '', behind: '#000' },
  { suffix: '-on-dark', solid: palette.dark, css: 'transform:scale(.84);' },
  { suffix: '-on-light', behind: '#fff' },
];
async function transparent([name, drawing, w, h, size], { suffix, behind, solid, css = '' }) {
  const svg = suffix === '-on-light' ? `${drawing}-on-light` : name;
  const page = await open(w, h, page$(w, h, `body{display:grid;place-items:center;${solid ? `background:${solid}` : ''}}img{${css}${size}}`, `<img src="${svgUri(`exports/omnis-${svg}.svg`)}">`));
  await save(page, `exports/omnis-${name}${suffix}.png`, w, h, solid ? {} : { omitBackground: true });
  if (behind) await page.addStyleTag({ content: `body{background:${behind}}` });
  const b = await inkBox(page, 'img');
  check(inside(b, { x: 0, y: 0, w, h }, 20), `${name}${suffix} is not cut off (${fmt(b)})`);
  check(b.x2 - b.x1 > w * 0.75 || b.y2 - b.y1 > h * 0.75, `${name}${suffix} fills its canvas`);
  await page.close();
}
if (!spare) for (const mark of marks) await Promise.all(versions.map((v) => transparent(mark, v)));

// ---------- 4. review sheet ----------
if (!spare) {
  const [W, H, M, G] = [2400, 1900, 72, 40];
  const png = (n) => dataUri('image/png', shots[n]);
  const [yt, fbW, tk] = [{ w: 1240, h: 697.5 }, 860, { w: 360, h: 640 }];
  const cell = (id, left, top, w, h, body, label) =>
    `<div class="l" data-box="label ${id}" style="left:${left}px;top:${top}px">${label}</div><div class="c" data-box="${id}" style="left:${left}px;top:${top + 44}px;width:${w}px;height:${h}px">${body}</div>`;
  const img = (n) => `<img src="${png(n)}" style="width:100%;height:100%">`;
  const circles = (n) => [240, 120, 64, 48].map((s) => `<img class="o" src="${png(n)}" style="width:${s}px;height:${s}px">`).join('');
  const r2 = 140 + 44 + yt.h + 48;
  const r3 = r2 + 44 + 484.5 + 48;
  const page = await open(W, H, page$(W, H, `${UI}body{background:#2A2E37;color:#F2F2F0}
    h1{position:absolute;left:${M}px;top:56px;font:500 36px/1.2 Jost}.l,.c{position:absolute}.l{font:400 24px/1.3 Jost;white-space:nowrap}
    .set{display:flex;align-items:center;gap:28px;height:100%}.o{border-radius:50%}
    .wm{display:grid;place-items:center;height:100%;background:repeating-conic-gradient(#3A3F4A 0 25%,#323640 0 50%) 0 0/32px 32px}`,
    `<h1 data-box="head">OMNIS social kit</h1>
    ${cell('youtube', M, 140, yt.w, yt.h, img('youtube-banner'), 'YouTube banner')}
    ${cell('tiktok', M + yt.w + G, 140, tk.w * 1.09, tk.h * 1.09, img('tiktok-banner'), 'TikTok, vertical card')}
    ${cell('icon', M + yt.w + G * 2 + tk.w * 1.09, 140, 560, 240, `<div class="set">${circles('icon')}</div>`, 'Profile icon, as circles down to 48px')}
    ${cell('word', M + yt.w + G * 2 + tk.w * 1.09, 470, 560, 240, `<div class="set">${circles('wordmark')}</div>`, 'Profile wordmark, as circles')}
    ${cell('facebook', M, r2, fbW, (fbW * 924) / 1640, img('facebook-cover'), 'Facebook cover')}
    ${cell('x', M + fbW + G, r2, W - 2 * M - fbW - G, ((W - 2 * M - fbW - G) * 500) / 1500, img('x-header'), 'X header')}
    ${cell('wfull', M, r3, 860, 280, `<div class="wm"><img src="${svgUri('exports/omnis-watermark-full.svg')}" style="width:560px"></div>`, 'Watermark, full (transparent)')}
    ${cell('wicon', M + fbW + G, r3, 400, 280, `<div class="wm"><img src="${svgUri('exports/omnis-watermark-icon.svg')}" style="height:190px"></div>`, 'Watermark, icon (transparent)')}
    ${cell('square1', M + fbW + 2 * G + 400, r3, 280, 280, img('icon'), 'Profile icon, square')}
    ${cell('square2', M + fbW + 3 * G + 680, r3, 280, 280, img('wordmark'), 'Profile wordmark, square')}`));
  await save(page, `${OUT}/omnis-social-kit-preview.png`, W, H);
  await checkNoOverlap(page, 'review sheet');
  await page.close();
}
await finish('social kit');
