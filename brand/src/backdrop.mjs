import { browser, config } from './browser.mjs';

const { palette } = config.concepts[config.activeConcept];

/**
 * The mark at giant scale: nested split rings, each a slab lying on the one
 * below. Their opening is left clear for the logo. Computed per pixel and
 * dithered, because 8-bit gradients this dark break into tinted bands.
 */
export async function backdrop(w, h, cx, cy, radii, { step = 0.09, warm = 1 } = {}) {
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
