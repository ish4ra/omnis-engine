// Reads a video's script aloud with the AI voice named in its plan.
// npm run speak -- <video> [--replace] [--only <scene>]
// npm run speak -- <video> --join   (joins the takes already recorded again, without any request)
// npm run speak -- <video> --sample <voice> --scene <scene> --out <file.wav>
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import type { Plan } from '../src/plan/schema.ts';
import { spokenLength } from '../src/captions/clusters.ts';
import { joinTakes, probe, trimTake } from './audio.ts';
import { loadProject, ROOT } from './project.ts';

type Voice = Plan['voice'];
type Request = { url: string; headers: Record<string, string>; body: unknown };

/** The script goes out word for word. A blank line asks for a full pause. */
export function speechRequest(voice: Voice, sentences: string[], key: string): Request {
  const text = sentences.join('\n\n');
  const json = { 'Content-Type': 'application/json' };
  if (voice.provider === 'elevenlabs')
    return {
      url: 'https://api.elevenlabs.io/v1/text-to-dialogue?output_format=mp3_44100_128',
      headers: { ...json, 'xi-api-key': key },
      body: { model_id: 'eleven_v4', language_code: 'si', inputs: [{ text, voice_id: voice.name }] },
    };
  if (voice.provider === 'gemini')
    return {
      url: 'https://generativelanguage.googleapis.com/v1beta/interactions',
      headers: { ...json, 'x-goog-api-key': key },
      body: {
        model: voice.model,
        input: [{ type: 'user_input', content: [{ type: 'text', text, ...(voice.style && { annotations: [{ type: 'speech_metadata', style: voice.style }] }) }] }],
        response_format: { type: 'audio' },
        generation_config: { speech_config: [{ voice: voice.name }] },
      },
    };
  throw new Error('This plan uses a human recording, so there is nothing to generate.');
}

type GeminiReply = { steps?: { type: string; content?: { type: string; data?: string }[] }[] };

export async function speak(voice: Voice, sentences: string[], key: string, send: typeof fetch = fetch): Promise<Buffer> {
  const { url, headers, body } = speechRequest(voice, sentences, key);
  const ask = () => send(url, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(300_000) });
  let reply = await ask();
  // Small plans allow only a few requests a minute, so wait as long as the reply says and ask again.
  for (let tries = 0; reply.status === 429 && tries < 6; tries++) {
    const wait = /retry in (\d+)/i.exec(await reply.clone().text());
    if (!wait || Number(wait[1]) > 120) break;
    await new Promise((done) => setTimeout(done, (Number(wait[1]) + 1 + Math.random() * 4) * 1000));
    reply = await ask();
  }
  if (!reply.ok) {
    const said = (await reply.text()).slice(0, 400);
    throw new Error(`${voice.provider} refused (${reply.status}): ${key ? said.replaceAll(key, '[key]') : said}`);
  }
  if (voice.provider === 'elevenlabs') return Buffer.from(await reply.arrayBuffer());
  const { steps = [] } = (await reply.json()) as GeminiReply;
  const audio = steps.filter((s) => s.type === 'model_output').flatMap((s) => s.content ?? []).findLast((c) => c.type === 'audio')?.data;
  if (!audio) throw new Error('gemini answered without any audio.');
  return Buffer.from(audio, 'base64');
}

function saveSound(sound: Buffer, file: string) {
  mkdirSync(path.dirname(file), { recursive: true });
  const raw = `${file}.part`;
  writeFileSync(raw, sound);
  const r = spawnSync('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-i', raw, '-c:a', 'pcm_s16le', file], { encoding: 'utf8' });
  rmSync(raw, { force: true });
  if (r.status !== 0) throw new Error(`The reply was not usable audio: ${r.error?.message ?? r.stderr}`);
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { replace: { type: 'boolean' }, join: { type: 'boolean' }, only: { type: 'string' }, sample: { type: 'string' }, scene: { type: 'string' }, out: { type: 'string' } },
  });
  if (!positionals[0]) throw new Error('Usage: npm run speak -- <video> [--replace | --join] [--only <scene>] | --sample <voice> --scene <scene> --out <file.wav>');
  const p = loadProject(positionals[0], false);
  const { voice } = p.plan;
  const shown = path.relative(ROOT, p.voice);
  const variable = voice.provider === 'gemini' ? 'GEMINI_API_KEY' : 'ELEVENLABS_API_KEY';
  // A proxy may add the ElevenLabs key itself, so only a missing Gemini key is fatal here.
  const key = process.env[variable] ?? '';
  if (!key && !values.join && voice.provider === 'gemini') throw new Error(`Set ${variable} first.`);
  const scene = (id: string) => {
    const s = p.plan.scenes.find((x) => x.id === id);
    if (!s) throw new Error(`No scene is called "${id}".`);
    return { id, lines: s.sentences.map((n) => p.sentences[n - 1]!) };
  };

  if (values.sample) {
    if (!values.scene || !values.out) throw new Error('A sample needs --scene and --out.');
    const file = path.resolve(ROOT, values.out);
    saveSound(await speak({ ...voice, name: values.sample }, scene(values.scene).lines, key || 'none'), file);
    trimTake(file, file, voice.silenceDb);
    return void console.log(`wrote ${path.relative(ROOT, file)} (${probe(file).duration.toFixed(1)}s, ${values.sample})`);
  }

  if (existsSync(p.voice) && !values.replace && !values.only && !values.join) throw new Error(`${shown} already exists. Add --replace to overwrite it.`);
  if (values.join && voice.takes === 'one') throw new Error('This plan has a single take, so there is nothing to join.');
  if (voice.takes === 'one') saveSound(await speak(voice, p.sentences, key || 'none'), p.voice);
  else {
    // Every request carries the same voice and style, so the takes match.
    const takes = p.plan.scenes.map((s) => ({ ...scene(s.id), file: path.join(p.dir, 'media/takes', `${s.id}.wav`) }));
    if (values.only) scene(values.only);
    await Promise.all(
      takes
        .filter((t) => (values.only ? t.id === values.only : true))
        .map(async (t) => {
          const raw = t.file.replace(/\.wav$/, '.raw.wav');
          if (!values.join) saveSound(await speak(voice, t.lines, key || 'none'), raw);
          trimTake(raw, t.file, voice.silenceDb, voice.tempo);
        }),
    );
    const starts = joinTakes(takes.map((t) => t.file), p.voice, voice.sceneGap);
    const { duration } = probe(p.voice);
    writeFileSync(sceneTimes(p.voice), JSON.stringify({ duration, starts: Object.fromEntries(takes.map((t, i) => [t.id, starts[i]])) }, null, 1));
    takes.forEach((t) => {
      const d = probe(t.file).duration;
      const letters = t.lines.reduce((n, l) => n + spokenLength(l), 0);
      console.log(`  ${t.id.padEnd(16)} ${d.toFixed(2)}s  ${(letters / d).toFixed(1)} letters/s`);
    });
  }
  console.log(`wrote ${shown} (${probe(p.voice).duration.toFixed(1)}s, ${voice.provider} ${voice.name}). Listen to all of it before rendering.`);
}

const sceneTimes = (voiceFile: string) => voiceFile.replace(/\.wav$/, '.scenes.json');

/** Exact second each scene starts in a per-scene voice file, or null if it was not made that way. */
export function readSceneStarts(voiceFile: string): Record<string, number> | null {
  if (!existsSync(sceneTimes(voiceFile))) return null;
  const { duration, starts } = JSON.parse(readFileSync(sceneTimes(voiceFile), 'utf8')) as { duration: number; starts: Record<string, number> };
  // A voice file replaced by hand no longer matches the old times.
  return Math.abs(duration - probe(voiceFile).duration) < 0.02 ? starts : null;
}

if (process.argv[1] === import.meta.filename)
  main().catch((e: unknown) => {
    console.error(`STOPPED  ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  });
