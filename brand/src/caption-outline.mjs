/**
 * Round-cornered caption outline as a text-shadow value.
 * Chromium mitres -webkit-text-stroke corners, which leaves spikes on Sinhala
 * letters, so the outline is 24 hard shadows on a circle, behind the fill.
 * @param {number} px @param {string} color @param {string} softShadow
 * @returns {string}
 */
export const captionOutline = (px, color, softShadow) =>
  [
    ...Array.from({ length: 24 }, (_, i) => {
      const t = (i / 24) * 2 * Math.PI;
      return `${(Math.cos(t) * px).toFixed(2)}px ${(Math.sin(t) * px).toFixed(2)}px 0 ${color}`;
    }),
    softShadow,
  ].join(',');
