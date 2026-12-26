/**
 * Bounding box of the pixels that differ between two PNGs of equal size.
 * @param {import('playwright').Page} page any blank Playwright page
 * @param {Buffer} a @param {Buffer} b
 * @returns {Promise<{x1:number,y1:number,x2:number,y2:number}>} x2 is -1 when identical
 */
export const diffBox = (page, a, b) => {
  const uri = (buf) => `data:image/png;base64,${Buffer.from(buf).toString('base64')}`;
  return page.evaluate(async ([ua, ub]) => {
    const load = async (u) => {
      const i = new Image();
      i.src = u;
      await i.decode();
      const c = new OffscreenCanvas(i.width, i.height).getContext('2d');
      c.drawImage(i, 0, 0);
      return c.getImageData(0, 0, i.width, i.height);
    };
    const [A, B] = [await load(ua), await load(ub)];
    let [x1, y1, x2, y2] = [1e9, 1e9, -1, -1];
    for (let y = 0; y < A.height; y++)
      for (let x = 0; x < A.width; x++) {
        const k = (y * A.width + x) * 4;
        const d = Math.abs(A.data[k] - B.data[k]) + Math.abs(A.data[k + 1] - B.data[k + 1]) + Math.abs(A.data[k + 2] - B.data[k + 2]);
        if (d > 40) [x1, y1, x2, y2] = [Math.min(x1, x), Math.min(y1, y), Math.max(x2, x + 1), Math.max(y2, y + 1)];
      }
    return { x1, y1, x2, y2 };
  }, [uri(a), uri(b)]);
};
