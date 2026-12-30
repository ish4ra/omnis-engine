// OMNIS command line. Run "npm run omnis" for help.
import { bundle } from '@remotion/bundler';
import { openBrowser, renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { diffBox } from '../brand/src/image-diff.mjs';
import { safe } from '../src/brand.ts';
import { align } from '../src/captions/align.ts';
import { spokenLength } from '../src/captions/clusters.ts';
import { buildTimeline, FPS, type Timeline } from '../src/timeline.ts';
import type { VideoProps } from '../src/Video.tsx';
import { ffmpeg, findSilences, loudnessFaults, measureLoudness, mix, prepareVoice, probe } from './audio.ts';
import { loadProject, publicDir, ROOT, stage, type Project } from './project.ts';
import { engine } from './browser.ts';
import { effectsTrack } from './sfx.ts';
import { readSceneStarts } from './speak.ts';
import { toneTrack } from './tone.ts';

const HELP = `Usage: npm run omnis -- <command> <video>

  check   <video>                      Validate the plan, script and artwork
  draft   <video>                      Watchable draft with a tone in place of the voice
  render  <video> --provider <name>    Final video and both thumbnails. <name> must match the plan's voice
          [--keep <seconds>]           Reuses the last render up to here, if nothing before it was retimed
  thumbs  <video>                      Both thumbnails only
  stills  <video> --at 2.5,14          Frames at these seconds, for inspection. Uses the real voice once there is one`;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { provider: { type: 'string' }, keep: { type: 'string' }, at: { type: 'string' } },
});
const [command, slug] = positionals;

// ---------- rendering ----------
const makeBundle = (p: Project) => bundle({ entryPoint: path.join(ROOT, 'src/index.ts'), publicDir: publicDir(p) });

/** Drafts are 720x1280 so they render in a fraction of the time. */
const DRAFT_SCALE = 2 / 3;

/** Frames in each separately rendered part of a video. */
const PART = 60;

/**
 * One browser draws all its tabs on a single thread, so each core gets a browser
 * of its own. They render short parts, which are then joined without re-encoding.
 */
async function renderVideo(serveUrl: string, p: Project, inputProps: VideoProps, output: string, scale = 1, keep = 0) {
  const composition = await selectComposition({ serveUrl, id: 'video', inputProps, ...engine });
  const { frames } = inputProps.timeline;
  const dir = path.join(p.out, 'parts');
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  // Every part starts on a frame of its own, so the old video can be cut there without re-encoding.
  const kept = path.join(dir, 'kept.mp4');
  if (keep) {
    ffmpeg(['-i', output, '-map', '0:v', '-c', 'copy', '-frames:v', String(keep), kept]);
    const n = Number(probe(kept).streams[0]?.nb_frames);
    if (n !== keep) throw new Error(`Kept ${n} frames of the last render instead of ${keep}.`);
  }
  const parts = Array.from({ length: Math.ceil(frames / PART) }, (_, i) => ({ from: i * PART, to: Math.min(frames, (i + 1) * PART) - 1, file: path.join(dir, `${String(i).padStart(4, '0')}.mp4`) })).filter((x) => x.from >= keep);
  const queue = [...parts];
  let [done, shown] = [0, -1];
  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(4, cpus().length)) }, async () => {
      const browser = await openBrowser('chrome', engine);
      for (let part = queue.shift(); part; part = queue.shift()) {
        await renderMedia({
          composition,
          serveUrl,
          inputProps,
          codec: 'h264',
          muted: true,
          frameRange: [part.from, part.to],
          scale,
          crf: 17,
          jpegQuality: 94,
          pixelFormat: 'yuv420p',
          colorSpace: 'bt709',
          outputLocation: part.file,
          concurrency: 1,
          puppeteerInstance: browser,
          ...engine,
        });
        const percent = Math.floor((++done / parts.length) * 10) * 10;
        if (percent > shown) console.log(`  ${(shown = percent)}%`);
      }
      await browser.close({ silent: true });
    }),
  );
  const list = path.join(dir, 'list.txt');
  writeFileSync(list, [...(keep ? [kept] : []), ...parts.map((x) => x.file)].map((x) => `file '${path.basename(x)}'`).join('\n'));
  const sound = inputProps.audio ? ['-i', path.join(publicDir(p), inputProps.audio), '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '256k'] : [];
  ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, ...sound, '-c:v', 'copy', '-t', String(frames / FPS), '-movflags', '+faststart', output]);
  const drawn = Number(probe(output).streams.find((x) => x.codec_type === 'video')?.nb_frames);
  if (drawn !== frames) throw new Error(`The joined video has ${drawn} frames instead of ${frames}.`);
  rmSync(dir, { recursive: true, force: true });
}

/** How many frames of the last render still hold. The caller vouches that the pictures themselves have not changed. */
function keepable(last: Timeline | null, now: Timeline, seconds: number) {
  if (!last) throw new Error('There is no earlier render to keep.');
  const keep = Math.floor((seconds * FPS) / PART) * PART;
  const before = (t: Timeline) => JSON.stringify([t.scenes.filter((s) => s.from < keep), t.chunks.filter((c) => c.start * FPS < keep + FPS)]);
  if (!(keep > 0) || before(last) !== before(now)) throw new Error(`Something before ${seconds}s was retimed, so nothing can be kept. Render without --keep.`);
  console.log(`keeping the first ${keep} frames of the last render`);
  return keep;
}

async function renderThumbnails(serveUrl: string, p: Project, art: Record<string, string>, prefix = '') {
  await Promise.all(
    (['shorts', 'tiktok'] as const).map(async (platform) => {
      const inputProps = { plan: p.plan, art, platform };
      const composition = await selectComposition({ serveUrl, id: 'thumbnail', inputProps, ...engine });
      const output = path.join(p.out, `${prefix}thumbnail-${platform}.png`);
      await renderStill({ composition, serveUrl, inputProps, output, ...engine });
      console.log(`wrote ${path.relative(ROOT, output)}`);
    }),
  );
}

/** Renders every caption group with and without captions, and measures the ink. */
async function checkCaptionLayout(serveUrl: string, props: VideoProps) {
  const area = safe.tiktok.clearArea;
  const [remotion, pw] = await Promise.all([openBrowser('chrome', engine), chromium.launch()]);
  const composition = await selectComposition({ serveUrl, id: 'video', inputProps: props, puppeteerInstance: remotion, ...engine });
  const shot = async (frame: number, captions: boolean) => {
    // Remotion draws from the props resolved into the composition, not inputProps.
    const variant = { ...composition, props: { ...composition.props, captions } };
    const { buffer } = await renderStill({ composition: variant, serveUrl, inputProps: { ...props, captions }, frame, puppeteerInstance: remotion, ...engine });
    return buffer!;
  };
  const queue = [...props.timeline.chunks];
  const problems: string[] = [];
  await Promise.all(
    Array.from({ length: Math.min(4, cpus().length) }, async () => {
      const page = await pw.newPage();
      for (let c = queue.shift(); c; c = queue.shift()) {
        const text = c.words.map((w) => w.text).join(' ');
        const frame = Math.min(Math.round(((c.start + c.end) / 2) * FPS), props.timeline.frames - 20);
        const b = await diffBox(page, await shot(frame, true), await shot(frame, false));
        if (b.x2 < 0) problems.push(`"${text}" is not visible`);
        else if (b.x1 < 8 || b.x2 > area.w - 4 || b.y2 > area.h - 4 || b.y1 < 900)
          problems.push(`"${text}" leaves the safe area: x ${b.x1}-${b.x2}, y ${b.y1}-${b.y2}`);
      }
    }),
  );
  await Promise.all([remotion.close({ silent: true }), pw.close()]);
  if (problems.length) throw new Error(`Caption layout problems:\n  - ${problems.join('\n  - ')}`);
  console.log(`ok  all ${props.timeline.chunks.length} caption groups sit inside the TikTok-safe area`);
}

// ---------- timing ----------
function timed(p: Project, voice: string, silenceDb: number, sceneStarts: Record<string, number> | null = null): Timeline {
  const { duration } = probe(voice);
  const silences = findSilences(voice, silenceDb);
  const anchors = { ...p.plan.voice.anchors };
  if (sceneStarts) {
    // Scenes recorded as separate takes start at known times. The lead-in added
    // by prepareVoice moves them all by the length of the first silence.
    const shift = silences.find((s) => s.start < 0.05)?.end ?? 0;
    p.plan.scenes.forEach((s, i) => i && (anchors[String(s.sentences[0])] ??= sceneStarts[s.id]! + shift));
  }
  const a = align({ sentences: p.sentences, silences, duration, anchors });
  a.warnings.forEach((w) => console.warn(`WARNING  ${w}`));
  const timeline = buildTimeline(p.plan, a, duration);
  if (timeline.chunks.flatMap((c) => c.words.map((w) => w.text)).join(' ') !== p.sentences.join(' '))
    throw new Error('Captions do not match the script exactly.');
  writeFileSync(path.join(p.out, 'timeline.json'), JSON.stringify({ duration, ...timeline }, null, 1));
  return timeline;
}

function draftProps(p: Project): VideoProps {
  const tone = path.join(p.out, 'tone.wav');
  toneTrack(p.sentences, tone);
  const timeline = timed(p, tone, -38);
  const { art, audio } = stage(p, tone);
  return { plan: p.plan, timeline, art, audio, draft: true, captions: true };
}

/** Voice, timing and full sound mix for the finished video. */
function finalProps(p: Project): VideoProps {
  const { silenceDb } = p.plan.voice;
  const voice = path.join(p.out, 'voice.wav');
  const mixed = path.join(p.out, 'mix.wav');
  prepareVoice(p.voice, voice, silenceDb);
  const timeline = timed(p, voice, silenceDb, readSceneStarts(p.voice));
  const music = p.music && existsSync(p.music) ? p.music : null;
  if (music && probe(music).duration < probe(voice).duration)
    console.warn(`WARNING  The music lasts ${probe(music).duration.toFixed(1)}s and the video ${probe(voice).duration.toFixed(1)}s, so it will repeat. Check the join by ear.`);
  const effects = path.join(p.out, 'effects.wav');
  mix(voice, music ? { file: music, gainDb: p.plan.music!.gainDb } : null, mixed, effectsTrack(p.plan, timeline, effects) ? effects : null);
  const { art, audio } = stage(p, mixed);
  return { plan: p.plan, timeline, art, audio, draft: false, captions: true };
}

/** Extra copies under the names the plan asks for, directly in out/. */
function deliver(p: Project, files: (keyof NonNullable<Project['plan']['deliver']>)[]) {
  const from = { video: `${p.plan.slug}.mp4`, shorts: 'thumbnail-shorts.png', tiktok: 'thumbnail-tiktok.png' };
  for (const f of p.plan.deliver ? files : []) {
    const to = path.join(ROOT, 'out', p.plan.deliver![f]);
    copyFileSync(path.join(p.out, from[f]), to);
    console.log(`wrote ${path.relative(ROOT, to)}`);
  }
}

// ---------- commands ----------
async function main() {
  if (!command || !slug) return void console.log(HELP);
  const p = loadProject(slug);
  mkdirSync(p.out, { recursive: true });
  const letters = p.sentences.reduce((s, x) => s + spokenLength(x), 0);
  console.log(`${slug}: ${p.sentences.length} sentences, ${letters} letters, ${p.plan.scenes.length} scenes, ${p.placeholders.length} placeholder layers`);

  if (command === 'check') {
    console.log(`voice    ${p.plan.voice.provider}, ${existsSync(p.voice) ? 'found' : 'missing'}`);
    console.log(`music    ${p.music ? (existsSync(p.music) ? 'found' : 'missing') : 'none'}`);
  } else if (command === 'draft') {
    const props = draftProps(p);
    const serveUrl = await makeBundle(p);
    await checkCaptionLayout(serveUrl, props);
    const output = path.join(p.out, 'draft.mp4');
    await renderVideo(serveUrl, p, props, output, DRAFT_SCALE);
    await renderThumbnails(serveUrl, p, props.art, 'draft-');
    console.log(`wrote ${path.relative(ROOT, output)} (${(props.timeline.frames / FPS).toFixed(1)}s)`);
  } else if (command === 'stills') {
    const props = existsSync(p.voice) ? finalProps(p) : draftProps(p);
    const serveUrl = await makeBundle(p);
    const composition = await selectComposition({ serveUrl, id: 'video', inputProps: props, ...engine });
    await Promise.all(
      (values.at ?? '1').split(',').map((s) =>
        renderStill({ composition, serveUrl, inputProps: props, frame: Math.min(Math.round(Number(s) * FPS), props.timeline.frames - 1), output: path.join(p.out, `still-${s}.png`), ...engine }),
      ),
    );
  } else if (command === 'thumbs') {
    const { art } = stage(p, null);
    await renderThumbnails(await makeBundle(p), p, art, p.placeholders.length ? 'draft-' : '');
    if (!p.placeholders.length) deliver(p, ['shorts', 'tiktok']);
  } else if (command === 'render') {
    const { provider } = p.plan.voice;
    if (values.provider !== provider) throw new Error(`This plan's voice is "${provider}". Confirm it with --provider ${provider}`);
    if (!existsSync(p.voice))
      throw new Error(`No voice at ${path.relative(ROOT, p.voice)}. ${provider === 'external' ? 'Add the recording there.' : `Make it with: npm run speak -- ${slug}`}`);
    if (p.music && !existsSync(p.music)) throw new Error(`Music file not found: ${path.relative(ROOT, p.music)}`);
    if (p.placeholders.length) throw new Error(`These layers are still placeholders: ${p.placeholders.join(', ')}`);
    const timing = path.join(p.out, 'timeline.json');
    const last = values.keep && existsSync(timing) ? (JSON.parse(readFileSync(timing, 'utf8')) as Timeline) : null;
    const props = finalProps(p);
    const keep = values.keep ? keepable(last, props.timeline, Number(values.keep)) : 0;
    const serveUrl = await makeBundle(p);
    await checkCaptionLayout(serveUrl, props);
    const output = path.join(p.out, `${slug}.mp4`);
    await renderVideo(serveUrl, p, props, output, 1, keep);
    await renderThumbnails(serveUrl, p, props.art);
    checkMaster(output, props.timeline.frames / FPS);
    console.log(`wrote ${path.relative(ROOT, output)}`);
    deliver(p, ['video', 'shorts', 'tiktok']);
  } else throw new Error(`Unknown command "${command}".\n\n${HELP}`);
}

function checkMaster(file: string, seconds: number) {
  const { duration, streams } = probe(file);
  const v = streams.find((s) => s.codec_type === 'video')!;
  const a = streams.find((s) => s.codec_type === 'audio');
  const loudness = measureLoudness(file);
  const faults = [
    v.width === 1080 && v.height === 1920 ? '' : `size is ${v.width}x${v.height}`,
    v.codec_name === 'h264' && v.r_frame_rate === `${FPS}/1` ? '' : `video is ${v.codec_name} at ${v.r_frame_rate}`,
    a?.codec_name === 'aac' ? '' : 'audio is not AAC',
    Math.abs(duration - seconds) < 0.15 ? '' : `length is ${duration}s, expected ${seconds}s`,
    ...loudnessFaults(loudness),
  ].filter(Boolean);
  if (faults.length) throw new Error(`The finished file is wrong: ${faults.join('; ')}`);
  console.log(`ok  master is 1080x1920, ${FPS}fps, ${duration.toFixed(1)}s, ${loudness.lufs} LUFS, peak ${loudness.truePeak} dB`);
}

main().catch((e: unknown) => {
  console.error(`\nSTOPPED  ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
