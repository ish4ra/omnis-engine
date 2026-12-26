// Draws the සියල්ල comparison card, every social media asset and one review
// sheet. Fails on a wrong size, a substituted font, cut lettering, or anything
// that strays outside a platform's safe zone.
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { BRAND, browser, check, checkFonts, checkNoOverlap, config, dataUri, face, finish, fmt, inkBox, inside, open, page$, read, save, svgUri } from './browser.mjs';
import { lockup, LOCKUP_FONTS, VARIANTS } from './lockup.mjs';

const { palette } = config.concepts[config.activeConcept];
const { tagline } = config.brand;
const { treatment } = config.identity.tagline;
const zones = config.safeZones;
const UI = face('Jost', 400, 'Jost-400.ttf') + face('Jost', 500, 'Jost-500.ttf');
const OUT = 'exports/social';
mkdirSync(path.join(BRAND, OUT), { recursive: true });

/**
 * The mark at giant scale: nested split rings, each a slab lying on the one
 * below. Their opening is left clear for the logo. Computed per pixel and
 * dithered, because 8-bit gradients this dark break into tinted bands.
 */
async function backdrop(w, h, cx, cy, radii, { step = 0.09, warm = 1 } = {}) {
  const painter = await browser.newPage();
  const data = await painter.evaluate(
    ({ w, h, cx, cy, radii, step, warm, dark, light, accent }) => {
      const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      const [D, L, A] = [dark, light, accent].map(rgb);
      const mix = (p, q, k) => [0, 1, 2].map((i) => p[i] + (q[i] - p[i]) * k);
      const smooth = (lo, hi, v) => { const k = Math.min(1, Math.max(0, (v - lo) / (hi - lo))); return k * k * (3 - 2 * k); };
      const reach = radii[0][0];
      const far = Math.hypot(w, h) * 0.6;
      const soft = reach * 0.05;
      let seed = 1;
      const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
      // Distance to one half ring: negative inside.
      const edge = (x, y, R, r, side) => {
        const d = Math.hypot(x - cx, y - cy - side * R * step);
        return Math.max(d - R, r - d, side * (cx - x));
      };
      const out = new ImageData(w, h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const k = Math.hypot(x - cx, y - cy) / far;
          let c = k < 0.45 ? mix([22, 26, 35], D, k / 0.45) : mix(D, [6, 7, 9], Math.min(1, (k - 0.45) / 0.55));
          const down = Math.min(1, Math.max(0, (y - cy + reach) / (2 * reach)));
          const across = Math.min(1, Math.abs(x - cx) / reach);
          radii.forEach(([R, r], i) => {
            const depth = 1 - i / (radii.length + 0.5);
            for (const side of [-1, 1]) {
              const shade = 1 - smooth(-soft * 0.4, soft, edge(x, y - soft * 0.4, R, r, side));
              c = mix(c, [3, 4, 5], 0.6 * shade);
            }
            for (const side of [-1, 1]) {
              const d = edge(x + 0.5, y + 0.5, R, r, side);
              if (d > 2) continue;
              // Bone side catches light from above, amber side glows from below.
              const lit = side < 0 ? 0.045 + 0.075 * (1 - down) * across : 0.035 + 0.15 * down * across * warm;
              const face = mix(D, side < 0 ? L : A, lit * (0.45 + 0.55 * depth));
              const rim = mix(face, side < 0 ? L : A, (side < 0 ? 0.1 : 0.34 * warm) * depth);
              const cover = Math.min(1, Math.max(0, 0.5 - d));
              c = mix(c, mix(face, rim, 1 - smooth(0.6, 2.2, -d)), cover);
            }
          });
          // One shared offset for all channels keeps the grain neutral.
          const grain = random() + random() - 1;
          const at = (y * w + x) * 4;
          for (let i = 0; i < 3; i++) out.data[at + i] = Math.round(c[i] + grain * 0.9);
          out.data[at + 3] = 255;
        }
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [w, h];
      canvas.getContext('2d').putImageData(out, 0, 0);
      return canvas.toDataURL('image/png');
    },
    { w, h, cx, cy, radii, step, warm, dark: palette.dark, light: palette.light, accent: palette.accent },
  );
  await painter.close();
  return `<img class="bg" src="${data}">`;
}

const BG = `body{background:${palette.dark}}.bg{position:absolute;inset:0}`;
/** Gradient lettering must cover the same area as plain lettering, or a sign was cut off. */
async function checkLettering(page, scope, font, label) {
  await checkFonts(page, `${scope} .word`, font);
  const a = await inkBox(page, `${scope} .word`);
  const probe = await page.addStyleTag({ content: `${scope} .word{background:none!important;color:#fff!important;-webkit-text-fill-color:#fff;overflow:visible!important}` });
  const b = await inkBox(page, `${scope} .word`);
  await probe.evaluate((e) => e.remove());
  const off = Math.max(...['x1', 'x2', 'y1', 'y2'].map((k) => Math.abs(a[k] - b[k])));
  check(off <= 1, `${label}: සියල්ල is complete, no sign cut off (${fmt(a)})`);
}

// ---------- 1. comparison card ----------
{
  const [W, H, col] = [2400, 1000, 800];
  const parts = Object.entries(VARIANTS).map(([id, v], i) => {
    const l = lockup(id, 560, tagline);
    const s = lockup(id, 150, tagline);
    return {
      css: l.css.replaceAll('.lockup', `.${id} .big .lockup`) + s.css.replaceAll('.lockup', `.${id} .small .lockup`),
      html: `<section class="${id}${id === treatment ? ' won' : ''}" style="left:${i * col}px"><h2>${i + 1}. ${v.name}${id === treatment ? '<b>Chosen</b>' : ''}</h2><div class="big">${l.html}</div><div class="small">${s.html}</div><p>${v.font}, and at phone size</p></section>`,
    };
  });
  const page = await open(W, H, page$(W, H, `${UI}${LOCKUP_FONTS}body{background:${palette.dark}}
    section{position:absolute;top:0;width:${col}px;height:${H}px;color:${palette.light};border-left:1px solid rgba(245,247,250,.1)}
    .won{background:#151922}h2{position:absolute;left:56px;top:52px;font:500 30px/1.2 Jost}h2 b{margin-left:20px;font-weight:500;color:${palette.accent}}
    .big{position:absolute;inset:150px 0 330px;display:grid;place-items:center}.small{position:absolute;left:0;right:0;top:720px;display:grid;place-items:center}
    p{position:absolute;left:0;right:0;bottom:56px;text-align:center;font:400 24px/1.3 Jost;color:#A9AFBC}${parts.map((p) => p.css).join('')}`, parts.map((p) => p.html).join('')));
  await save(page, 'exports/siyalla-lockup-variants.png', W, H);
  for (const [id, v] of Object.entries(VARIANTS)) await checkLettering(page, `.${id} .big`, v.font, `variant ${id}`);
  await page.close();
}

// ---------- 2. profile pictures ----------
const shots = {};
async function profile(name, body, css, selector, limit) {
  const page = await open(1080, 1080, page$(1080, 1080, `${BG}.m{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)}${css}`, body));
  shots[name] = await save(page, `${OUT}/omnis-pfp-${name}-1080x1080.png`, 1080, 1080);
  const b = await inkBox(page, selector);
  const reach = Math.hypot(Math.max(540 - b.x1, b.x2 - 540), selector === '.logo' ? Math.max(540 - b.y1, b.y2 - 540) : 0) / 540;
  check(reach < limit && Math.abs(b.x1 + b.x2 - 1080) <= 2 && Math.abs(b.y1 + b.y2 - 1080) <= 2, `profile ${name}: centred, reaches ${(reach * 100).toFixed(0)}% of the circle`);
  await page.close();
}
const disc = await backdrop(1080, 1080, 540, 540, [[900, 640], [620, 470]], { warm: 0.6 });
await Promise.all([
  profile('icon', `${disc}<img class="m mark" src="${svgUri('exports/omnis-mark.svg')}">`, '.mark{height:800px}', '.mark', 0.75),
  profile('wordmark', `${disc}<img class="m logo" src="${svgUri('exports/omnis-logo.svg')}">`, '.logo{width:780px}', '.logo', 0.8),
]);

// ---------- 3. banners ----------
/** at: centre of the lockup. zone: where logo and tagline must stay. keepOut: covered by the platform. */
async function banner(name, w, h, { logo, at, rings, zone, keepOut }) {
  const l = lockup(treatment, logo, tagline);
  const page = await open(w, h, page$(w, h, `${LOCKUP_FONTS}${BG}${l.css}.core{position:absolute;left:${at[0]}px;top:${at[1]}px;transform:translate(-50%,-50%)}`,
    `${await backdrop(w, h, at[0], at[1], rings)}<div class="core">${l.html}</div>`));
  // Centre what is drawn, not its box: Sinhala fonts carry empty line space.
  const ink = await inkBox(page, '.lockup');
  const nudge = [at[0] - (ink.x1 + ink.x2) / 2, at[1] - (ink.y1 + ink.y2) / 2].map(Math.round);
  await page.addStyleTag({ content: `.core{margin:${nudge[1]}px 0 0 ${nudge[0]}px}` });
  const file = `omnis-${name}-${w}x${h}.png`;
  shots[name] = await save(page, `${OUT}/${file}`, w, h);
  check(shots[name].length < 6e6, `${name} is under 6 MB`);
  for (const s of ['.logo', '.row']) {
    const b = await inkBox(page, s);
    check(inside(b, zone, 10), `${name} ${s} inside its safe zone (${fmt(b)})`);
    if (keepOut) check(b.x1 > keepOut.x + keepOut.w || b.y2 < keepOut.y, `${name} ${s} clear of the profile photo`);
  }
  await checkLettering(page, '.core', VARIANTS[treatment].font, name);
  await page.close();
}
const fb = zones.facebookCover_1640x924;
const x = zones.xHeader_1500x500;
await Promise.all([
  banner('youtube-banner', 2560, 1440, { logo: 820, at: [1280, 720], rings: [[1720, 1290], [1250, 930], [890, 690]], zone: zones['youtubeBanner_2560x1440'] }),
  banner('facebook-cover', 1640, 924, { logo: 700, at: [820, 385], rings: [[1130, 850], [820, 610], [585, 455]], zone: fb, keepOut: fb.avatar }),
  banner('x-header', 1500, 500, { logo: 520, at: [750, 248], rings: [[1010, 750], [720, 530], [505, 385]], zone: x, keepOut: x.avatar }),
  banner('tiktok-banner', 1080, 1920, { logo: 580, at: [540, 720], rings: [[1230, 950], [910, 700], [665, 440]], zone: zones.vertical_1080x1920.tiktok.clearArea }),
]);

// ---------- 4. transparent watermarks ----------
for (const [name, w, h, css] of [['full', 2400, 640, 'width:2200px'], ['icon', 1024, 1024, 'height:960px']]) {
  const page = await open(w, h, page$(w, h, `body{display:grid;place-items:center}img{${css}}`, `<img src="${svgUri(`exports/omnis-watermark-${name}.svg`)}">`));
  await save(page, `exports/omnis-watermark-${name}.png`, w, h, { omitBackground: true });
  await page.addStyleTag({ content: 'body{background:#000}' });
  const b = await inkBox(page, 'img');
  check(inside(b, { x: 0, y: 0, w, h }, 20), `watermark ${name} is not cut off (${fmt(b)})`);
  check(b.x2 - b.x1 > w * 0.75 || b.y2 - b.y1 > h * 0.75, `watermark ${name} fills its canvas`);
  await page.close();
}

// ---------- 5. review sheet ----------
{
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
