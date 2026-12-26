// OMNIS with the drawn සියල්ල centred beneath it.
import { config, svgUri } from './browser.mjs';
import { DESIGNS } from './siyalla.mjs';

const { light, accent } = config.concepts[config.activeConcept].palette;
const FILL = { ink: light, accent };
/** Width of the word, and the space above it, as shares of the logo width. */
export const SHARE = 1 / 3;
const SPACE = 0.062;

export const siyalla = (id, style = '') => {
  const { parts, box: b } = DESIGNS[id];
  return `<svg class="word" style="${style}" viewBox="${b.x} ${b.y} ${b.w} ${b.h}">${parts.map((p) => `<path fill="${FILL[p.fill]}" d="${p.d}"/>`).join('')}</svg>`;
};

/** width: logo width in px. */
export const lockup = (id, width) =>
  `<div class="lockup" style="width:${width}px"><img class="logo" src="${svgUri('exports/omnis-logo.svg')}" style="display:block;width:100%">${siyalla(id, `display:block;width:${(width * SHARE).toFixed(2)}px;margin:${(width * SPACE).toFixed(2)}px auto 0`)}</div>`;
