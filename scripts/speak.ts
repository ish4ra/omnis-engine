// Reads a video's script aloud with the AI voice named in its plan.
// npm run speak -- <video> [--replace]
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import type { Plan } from '../src/plan/schema.ts';
import { probe } from './audio.ts';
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
        model: 'gemini-3.8-flash-tts',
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
  const reply = await send(url, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(300_000) });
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

async function main() {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { replace: { type: 'boolean' } } });
  if (!positionals[0]) throw new Error('Usage: npm run speak -- <video> [--replace]');
  const p = loadProject(positionals[0]);
  const shown = path.relative(ROOT, p.voice);
  if (existsSync(p.voice) && !values.replace) throw new Error(`${shown} already exists. Add --replace to overwrite it.`);
  const variable = p.plan.voice.provider === 'gemini' ? 'GEMINI_API_KEY' : 'ELEVENLABS_API_KEY';
  // A proxy may add the ElevenLabs key itself, so only a missing Gemini key is fatal here.
  const key = process.env[variable] ?? '';
  if (!key && p.plan.voice.provider === 'gemini') throw new Error(`Set ${variable} first.`);
  const sound = await speak(p.plan.voice, p.sentences, key || 'none');

  mkdirSync(path.dirname(p.voice), { recursive: true });
  const raw = `${p.voice}.part`;
  writeFileSync(raw, sound);
  const r = spawnSync('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-i', raw, '-c:a', 'pcm_s16le', p.voice], { encoding: 'utf8' });
  rmSync(raw, { force: true });
  if (r.status !== 0) throw new Error(`The reply was not usable audio: ${r.error?.message ?? r.stderr}`);
  console.log(`wrote ${shown} (${probe(p.voice).duration.toFixed(1)}s, ${p.plan.voice.provider} ${p.plan.voice.name}). Listen to all of it before rendering.`);
}

if (process.argv[1] === import.meta.filename)
  main().catch((e: unknown) => {
    console.error(`STOPPED  ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  });
