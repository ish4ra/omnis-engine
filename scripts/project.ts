// Loads and checks one video folder, and prepares the files Remotion serves.
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import opentype from 'opentype.js';
import { fontById } from '../src/brand.ts';
import { parsePlan, parseScript, type Plan } from '../src/plan/schema.ts';

export const ROOT = path.resolve(import.meta.dirname, '..');
/** Files Remotion serves for one video. */
export const publicDir = (p: Project) => path.join(p.out, 'public');

export type Project = {
  dir: string;
  out: string;
  plan: Plan;
  sentences: string[];
  /** "scene/layer" to its source file. */
  art: Record<string, string>;
  placeholders: string[];
  voice: string;
  music: string | null;
};

/** Voice and music can be made before the artwork exists, so those tools pass needArt = false. */
export function loadProject(slug: string, needArt = true): Project {
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`"${slug}" is not a valid video name.`);
  const dir = path.join(ROOT, 'videos', slug);
  if (!existsSync(path.join(dir, 'plan.json'))) throw new Error(`No plan at videos/${slug}/plan.json`);
  const plan = parsePlan(JSON.parse(readFileSync(path.join(dir, 'plan.json'), 'utf8')));
  if (plan.slug !== slug) throw new Error(`The plan says slug "${plan.slug}" but the folder is "${slug}".`);

  const sentences = parseScript(readFileSync(path.join(dir, 'script.si.txt'), 'utf8'));
  const planned = plan.scenes.flatMap((s) => s.sentences).length;
  if (planned !== sentences.length) throw new Error(`The script has ${sentences.length} sentences but the scenes cover ${planned}.`);
  checkGlyphs(plan.captionFont, sentences.join(' '));
  checkGlyphs('gemunu-800', plan.thumbnail.title);

  const art: Record<string, string> = {};
  const placeholders: string[] = [];
  const wanted = plan.scenes.flatMap((s) => (s.engine === 'parallax' ? s.layers.map((l) => `${s.id}/${l.art}`) : []));
  if (plan.thumbnail.art) wanted.push(`thumbnail/${plan.thumbnail.art.shorts}`, `thumbnail/${plan.thumbnail.art.tiktok}`);
  for (const key of wanted) {
    const base = path.join(dir, 'art', key);
    if (existsSync(`${base}.webp`)) art[key] = `${base}.webp`;
    else if (existsSync(`${base}.placeholder.webp`)) {
      art[key] = `${base}.placeholder.webp`;
      placeholders.push(key);
    } else if (needArt) throw new Error(`Missing artwork: videos/${slug}/art/${key}.webp`);
  }
  return {
    dir,
    out: path.join(ROOT, 'out', slug),
    plan,
    sentences,
    art,
    placeholders,
    voice: path.join(dir, 'media', plan.voice.file),
    music: plan.music && path.join(dir, 'media', plan.music.file),
  };
}

/** Every letter must exist in the chosen font, or the browser would borrow another. */
function checkGlyphs(fontId: string, text: string) {
  const buf = readFileSync(path.join(ROOT, 'brand/fonts', fontById(fontId).file));
  const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
  const missing = [...new Set(text)].filter((ch) => ch !== '\u200d' && ch !== ' ' && font.charToGlyphIndex(ch) === 0);
  if (missing.length) throw new Error(`Font ${fontId} has no glyph for: ${missing.map((c) => `${c} (U+${c.codePointAt(0)!.toString(16)})`).join(', ')}`);
}

/** Copies fonts, logos, artwork and audio into the video's public folder. Returns served art paths. */
export function stage(p: Project, audio: string | null) {
  const PUBLIC = publicDir(p);
  rmSync(PUBLIC, { recursive: true, force: true });
  mkdirSync(PUBLIC, { recursive: true });
  cpSync(path.join(ROOT, 'brand/fonts'), path.join(PUBLIC, 'fonts'), { recursive: true });
  for (const f of ['omnis-watermark.svg', 'omnis-mark.svg']) copyFileSync(path.join(ROOT, 'brand/exports', f), path.join(PUBLIC, f));
  const served: Record<string, string> = {};
  for (const [key, file] of Object.entries(p.art)) {
    served[key] = `art/${key}.webp`;
    mkdirSync(path.dirname(path.join(PUBLIC, served[key])), { recursive: true });
    copyFileSync(file, path.join(PUBLIC, served[key]));
  }
  if (audio) copyFileSync(audio, path.join(PUBLIC, 'mix.wav'));
  return { art: served, audio: audio ? 'mix.wav' : null };
}
