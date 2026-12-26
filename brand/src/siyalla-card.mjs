// Draws the three hand-drawn සියල්ල designs side by side, large and at phone size.
import { check, config, face, finish, fmt, inkBox, inside, open, page$, save } from './browser.mjs';
import { lockup } from './lockup.mjs';
import { DESIGNS } from './siyalla.mjs';

const { palette } = config.concepts[config.activeConcept];
const [W, H, col] = [2700, 1000, 900];
const page = await open(W, H, page$(W, H, `${face('Jost', 500, 'Jost-500.ttf')}body{background:${palette.dark};color:${palette.light}}
  section{position:absolute;top:0;width:${col}px;height:${H}px;border-left:1px solid rgba(245,247,250,.12)}
  h2{position:absolute;left:60px;top:48px;font:500 32px/1.2 Jost}
  .big{position:absolute;inset:130px 0 280px;display:grid;place-items:center}
  .small{position:absolute;left:0;right:0;bottom:80px;display:flex;justify-content:center}`,
  Object.entries(DESIGNS).map(([id, d], i) =>
    `<section id="${id}" style="left:${i * col}px"><h2>${i + 1}. ${d.name}</h2><div class="big">${lockup(id, 640)}</div><div class="small">${lockup(id, 170)}</div></section>`).join('')));
await save(page, 'exports/siyalla-lockup-variants.png', W, H);
for (const [i, [id, d]] of Object.entries(DESIGNS).entries()) {
  const b = await inkBox(page, `#${id} .big .word`);
  const tall = (640 * d.box.h) / d.box.w;
  check(inside(b, { x: i * col, y: 130, w: col, h: H - 410 }, 40) && Math.abs(b.x2 - b.x1 - 640) <= 2 && Math.abs(b.y2 - b.y1 - tall) <= 2, `${d.name}: nothing cut off (${fmt(b)})`);
}
await finish('drawing');
