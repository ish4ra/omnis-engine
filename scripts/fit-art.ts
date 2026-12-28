// Fits one finished image to a scene plane, checks it, and retires the placeholder.
// npm run art -- <video> <scene>/<plane> <image> [--loose]
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Page } from 'playwright';
import { PLANE, planeFaults, type PlaneFacts } from '../src/engines/parallax/art-rules.ts';
import { parsePlan } from '../src/plan/schema.ts';
import { ROOT } from './project.ts';

/** Fits, checks and saves one plane. Throws, saving nothing, if it is not usable. */
export async function installPlane(page: Page, slug: string, key: string, image: Buffer, loose = false) {
  const dir = path.join(ROOT, 'videos', path.basename(slug));
  const plan = parsePlan(JSON.parse(readFileSync(path.join(dir, 'plan.json'), 'utf8')));
  const [sceneId, plane] = key.split('/');
  const scene = plan.scenes.find((s) => s.id === sceneId);
  const index = scene?.engine === 'parallax' ? scene.layers.findIndex((l) => l.art === plane) : -1;
  const thumbnail = sceneId === 'thumbnail' && Object.values(plan.thumbnail.art ?? {}).includes(plane!);
  if (index < 0 && !thumbnail) throw new Error(`The plan has no painted plane "${key}".`);
  const { facts, webp } = await page.evaluate(
    async ({ data, W, H }) => {
      const img = new Image();
      img.src = `data:;base64,${data}`;
      await img.decode();
      const c = document.createElement('canvas');
      [c.width, c.height] = [W, H];
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.imageSmoothingQuality = 'high';
      // Fill the plane, trimming whichever side is too long.
      const k = Math.max(W / img.width, H / img.height);
      g.drawImage(img, (W - img.width * k) / 2, (H - img.height * k) / 2, img.width * k, img.height * k);
      const px = g.getImageData(0, 0, W, H).data;
      let [clear, solid, x1, x2, y2] = [0, 0, W, -1, -1];
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const a = px[(y * W + x) * 4 + 3]!;
          if (a < 10) clear++;
          if (a > 250) solid++;
          if (a > 40) [x1, x2, y2] = [Math.min(x1, x), Math.max(x2, x), y];
        }
      const n = W * H;
      return {
        facts: { width: img.width, height: img.height, clear: clear / n, solid: solid / n, gap: { left: x1 / W, right: (W - 1 - x2) / W, bottom: (H - 1 - y2) / H } },
        webp: c.toDataURL('image/webp', 0.9).split(',')[1]!,
      };
    },
    { data: image.toString('base64'), W: PLANE.width, H: PLANE.height },
  );
  const faults = planeFaults(facts satisfies PlaneFacts, thumbnail || index === 0, loose);
  if (faults.length) throw new Error(`${key} was not accepted: ${faults.join('; ')}.`);
  const base = path.join(dir, 'art', key);
  mkdirSync(path.dirname(base), { recursive: true });
  writeFileSync(`${base}.webp`, Buffer.from(webp, 'base64'));
  rmSync(`${base}.placeholder.webp`, { force: true });
  console.log(`ok  ${key} (${Math.round((webp.length * 0.75) / 1024)} KB)`);
}

async function main() {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { loose: { type: 'boolean' } } });
  const [slug, key, image] = positionals;
  if (!slug || !key || !image) throw new Error('Usage: npm run art -- <video> <scene>/<plane> <image> [--loose]');
  if (!existsSync(image)) throw new Error(`No image at ${image}`);

  const browser = await chromium.launch();
  try {
    await installPlane(await browser.newPage(), slug, key, readFileSync(image), values.loose);
  } finally {
    await browser.close();
  }
}

if (process.argv[1] === import.meta.filename)
  main().catch((e: unknown) => {
  console.error(`STOPPED  ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
