// OMNIS with the drawn සියල්ල beneath it, exactly as wide as the logo.
import { config, svgUri } from './browser.mjs';
import { DESIGNS } from './siyalla.mjs';

const { light, accent } = config.concepts[config.activeConcept].palette;
const FILL = { ink: light, accent };

export const siyalla = (id) => {
  const { parts, box: b } = DESIGNS[id];
  return `<svg class="word" viewBox="${b.x} ${b.y} ${b.w} ${b.h}">${parts.map((p) => `<path fill="${FILL[p.fill]}" d="${p.d}"/>`).join('')}</svg>`;
};

/** width: logo width in px. */
export const lockup = (id, width) =>
  `<div class="lockup" style="width:${width}px"><img class="logo" src="${svgUri('exports/omnis-logo.svg')}" style="display:block;width:100%">${siyalla(id).replace('<svg', `<svg style="display:block;width:100%;margin-top:${(width * 0.065).toFixed(2)}px"`)}</div>`;
