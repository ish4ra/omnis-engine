// Shows the three hand-drawn සියල්ල designs: close up, on the real YouTube
// banner, and as small as a phone shows them.
import { backdrop } from './backdrop.mjs';
import { check, config, face, finish, fmt, inkBox, inside, open, page$, save } from './browser.mjs';
import { lockup } from './lockup.mjs';
import { DESIGNS, SHARE } from './siyalla.mjs';

const { palette } = config.concepts[config.activeConcept];
const [W, H, col, logo] = [2700, 1420, 900, 700];
const bannerScale = 780 / 2560;
const bg = await backdrop(2560, 1440, 1280, 720, [[1720, 1290], [1250, 930], [890, 690]]);
const page = await open(W, H, page$(W, H, `${face('Jost', 500, 'Jost-500.ttf')}body{background:${palette.dark};color:${palette.light}}
  section{position:absolute;top:0;width:${col}px;height:${H}px;border-left:1px solid rgba(245,247,250,.12)}
  h2{position:absolute;left:60px;top:48px;font:500 32px/1.2 Jost}
  h2 b{margin-left:20px;font-weight:500;color:${palette.accent}}
  .big{position:absolute;inset:120px 0 800px;display:grid;place-items:center}
  .banner{position:absolute;left:60px;top:640px;width:2560px;height:1440px;transform:scale(${bannerScale});transform-origin:0 0;display:grid;place-items:center}
  .bg{position:absolute;inset:0}.banner .lockup{position:relative}
  .small{position:absolute;left:0;right:0;top:1110px;bottom:20px;display:grid;place-items:center}`,
  Object.entries(DESIGNS).map(([id, d], i) =>
    `<section id="${id}" style="left:${i * col}px"><h2>${i + 1}. ${d.name}${id === config.identity.tagline.treatment ? '<b>Chosen</b>' : ''}</h2><div class="big">${lockup(id, logo)}</div>
     <div class="banner">${bg}${lockup(id, 880)}</div><div class="small">${lockup(id, 220)}</div></section>`).join('')));
await save(page, 'exports/siyalla-lockup-variants.png', W, H);
for (const [i, [id, d]] of Object.entries(DESIGNS).entries()) {
  const b = await inkBox(page, `#${id} .big .word`);
  const w = logo * SHARE;
  const off = Math.max(Math.abs(b.x2 - b.x1 - w), Math.abs(b.y2 - b.y1 - (w * d.box.h) / d.box.w), Math.abs((b.x1 + b.x2) / 2 - (i + 0.5) * col));
  check(inside(b, { x: i * col, y: 120, w: col, h: 460 }, 20) && off <= 2, `${d.name}: whole, centred, a third of the logo (${fmt(b)})`);
}
await finish('drawing');
