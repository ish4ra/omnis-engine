// The OMNIS + සියල්ල lockup, in three treatments. Every size is a share of the
// logo width, so one drawing serves every platform.
import { config, face, svgUri } from './browser.mjs';

const { light, accent, dark } = config.concepts[config.activeConcept].palette;
const PLATINUM = '#D8D3C6'; // warm end of the bone gradient
const HONEY = '#FFC65C'; // bright end of the amber gradient

export const LOCKUP_FONTS = face('Abhaya Libre', 800, 'AbhayaLibre-800.ttf') + face('Gemunu Libre', 700, 'GemunuLibre-700.ttf');

export const VARIANTS = {
  editorial: { name: 'Editorial', font: 'Abhaya Libre' },
  architectural: { name: 'Architectural', font: 'Gemunu Libre' },
  seal: { name: 'Seal', font: 'Abhaya Libre' },
};

// A dot cut like the split O: left half up in bone, right half down in amber.
const splitDot = (x, y, r) =>
  `<path fill="${light}" d="M${x} ${y - r * 0.18 - r}a${r} ${r} 0 0 0 0 ${2 * r}z"/><path fill="${accent}" d="M${x} ${y + r * 0.18 - r}a${r} ${r} 0 0 1 0 ${2 * r}z"/>`;
// A hairline that swells towards the word and vanishes away from it.
const taper = (side) => {
  const parts = ['<i class="hair"></i>', `<svg class="dot" viewBox="-10 -10 20 20">${splitDot(0, 0, 8)}</svg>`];
  return `<span class="wing ${side < 0 ? 'left' : 'right'}">${(side < 0 ? parts : parts.reverse()).join('')}</span>`;
};

const css = (variant, w) => {
  const u = (share) => `${(w * share).toFixed(2)}px`;
  const word = {
    editorial: `font:800 ${u(0.198)}/1.3 'Abhaya Libre';letter-spacing:.035em;background-image:linear-gradient(180deg,#FFFFFF 22%,${light} 45%,${PLATINUM} 82%)`,
    architectural: `font:700 ${u(0.18)}/1.3 'Gemunu Libre';letter-spacing:.05em;color:${light}`,
    seal: `font:800 ${u(0.122)}/1.3 'Abhaya Libre';letter-spacing:.04em;background-image:linear-gradient(180deg,${HONEY} 20%,${accent} 78%)`,
  }[variant];
  return `
  .lockup{display:flex;flex-direction:column;align-items:center;width:max-content}
  .lockup .logo{width:${u(1)}}
  .lockup .row{display:flex;align-items:center;justify-content:center;gap:${u(variant === 'architectural' ? 0.004 : 0.012)};margin-top:${u({ editorial: 0.014, architectural: 0.042, seal: 0.05 }[variant])}}
  .lockup .full{width:${u(1)}}
  .lockup .word{${word};padding:0 .12em;margin-right:-.03em;white-space:nowrap${variant === 'architectural' ? '' : ';color:transparent;-webkit-background-clip:text;background-clip:text'}}
  .lockup .wing{flex:1;display:flex;align-items:center;gap:${u(0.014)}}
  .lockup .hair{flex:1;height:${u(0.0085)};background:${accent};clip-path:polygon(0 50%,100% 0,100% 100%)}
  .lockup .right .hair{clip-path:polygon(0 0,100% 50%,0 100%)}
  .lockup .dot{width:${u(0.034)};height:${u(0.034)}}
  .lockup .step{width:${u(1)};height:auto}
  .lockup .pill{padding:${u(0.008)} ${u(0.06)} ${u(0.012)};border-radius:${u(0.2)};border:${u(0.0022)} solid rgba(245,158,11,.5);
    background:linear-gradient(180deg,#262B36,${dark} 88%);box-shadow:inset 0 ${u(0.002)} 0 rgba(255,255,255,.16),0 ${u(0.012)} ${u(0.04)} rgba(0,0,0,.45)}`;
};

const row = {
  editorial: (t) => `<div class="row full">${taper(-1)}<span class="word">${t}</span>${taper(1)}</div>`,
  architectural: (t) =>
    `<div class="row" style="flex-direction:column"><svg class="step" viewBox="0 0 1000 28"><path fill="${light}" d="M340 0h160v14H340z"/><path fill="${accent}" d="M500 14h160v14H500z"/></svg><span class="word">${t}</span></div>`,
  seal: (t) => `<div class="row"><div class="pill"><span class="word">${t}</span></div></div>`,
};

/** width: logo width in px. */
export const lockup = (variant, width, tagline) => ({
  css: css(variant, width),
  html: `<div class="lockup"><img class="logo" src="${svgUri('exports/omnis-logo.svg')}">${row[variant](tagline)}</div>`,
});
