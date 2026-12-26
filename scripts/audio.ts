// ffmpeg work: measuring, pause detection, mixing and loudness.
import { spawnSync } from 'node:child_process';
import type { Silence } from '../src/captions/align.ts';

export const LOUDNESS = { lufs: -14, truePeak: -1.5 };
/** Level the voice is set to before mixing. Music is placed relative to this. */
const VOICE = { lufs: -16, truePeak: -2 };
/** AAC can overshoot the mixing target slightly, but never past this. */
const PEAK_LIMIT = -1;

function ffmpeg(args: string[]): string {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', '-y', ...args], { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.error) throw new Error(`ffmpeg could not start: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`ffmpeg failed:\n${r.stderr.split('\n').slice(-6).join('\n')}`);
  return r.stderr;
}

export function probe(file: string) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', file], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`Cannot read media file ${file}: ${r.stderr}`);
  const d = JSON.parse(r.stdout) as { format: { duration: string }; streams: Record<string, string | number>[] };
  return { duration: Number(d.format.duration), streams: d.streams };
}

export function findSilences(file: string, silenceDb: number, minLength = 0.16): Silence[] {
  const log = ffmpeg(['-i', file, '-af', `silencedetect=noise=${silenceDb}dB:d=${minLength}`, '-f', 'null', '-']);
  const out: Silence[] = [];
  for (const m of log.matchAll(/silence_(start|end): (-?[\d.]+)/g)) {
    if (m[1] === 'start') out.push({ start: Math.max(0, Number(m[2])), end: Infinity });
    else out.at(-1)!.end = Number(m[2]);
  }
  const { duration } = probe(file);
  return out.map((s) => ({ start: s.start, end: Math.min(s.end, duration) }));
}

/** Average loudness and true peak, of the whole file or its first seconds. */
export function measureLoudness(file: string, seconds?: number) {
  const log = ffmpeg([...(seconds ? ['-t', String(seconds)] : []), '-i', file, '-vn', '-af', 'loudnorm=print_format=json', '-f', 'null', '-']);
  const m = JSON.parse(log.slice(log.lastIndexOf('{'), log.lastIndexOf('}') + 1)) as Record<string, string>;
  return { lufs: Number(m.input_i), truePeak: Number(m.input_tp) };
}

/**
 * One fixed gain, then a limiter for stray peaks. ffmpeg's loudnorm is avoided
 * here: on speech with pauses it can start riding the level, which lifts room
 * noise and music in every gap. Limiting at 192 kHz catches peaks between samples.
 */
function levelTo(file: string, target: { lufs: number; truePeak: number }): string {
  const { lufs } = measureLoudness(file);
  if (!Number.isFinite(lufs)) throw new Error(`There is no sound in ${file}`);
  const limit = 10 ** (target.truePeak / 20);
  return `volume=${(target.lufs - lufs).toFixed(2)}dB,aresample=192000,alimiter=limit=${limit.toFixed(4)}:attack=5:release=60:level=disabled,aresample=48000`;
}

export function loudnessFaults({ lufs, truePeak }: { lufs: number; truePeak: number }): string[] {
  return [
    Math.abs(lufs - LOUDNESS.lufs) <= 1 ? '' : `loudness is ${lufs} LUFS`,
    truePeak <= PEAK_LIMIT ? '' : `peaks reach ${truePeak} dB, above ${PEAK_LIMIT} dB`,
  ].filter(Boolean);
}

/** Trims dead air, sets an even level and adds a short lead-in and tail. */
export function prepareVoice(input: string, output: string, silenceDb: number, lead = 0.4, tail = 1.2) {
  const trim = `silenceremove=start_periods=1:start_threshold=${silenceDb}dB`;
  const level = levelTo(input, VOICE);
  ffmpeg(['-i', input, '-af', `aresample=48000,aformat=channel_layouts=mono,${level},${trim},areverse,${trim},areverse,adelay=${lead * 1000},apad=pad_dur=${tail}`, '-c:a', 'pcm_s16le', output]);
}

/**
 * Voice on top, music dipping under it, whole mix brought to the delivery loudness.
 * gainDb is measured from the voice, so loud and quiet tracks end up alike.
 */
export function mix(voice: string, music: { file: string; gainDb: number } | null, output: string) {
  const { duration } = probe(voice);
  const raw = output.replace(/\.wav$/, '.raw.wav');
  if (music) {
    // Only the part that will be heard counts: a quiet intro is lifted to match.
    const { lufs } = measureLoudness(music.file, duration);
    if (!Number.isFinite(lufs)) throw new Error('The music is silent for the length of the video.');
    const gain = VOICE.lufs - lufs + music.gainDb;
    ffmpeg([
      '-i', voice, '-stream_loop', '-1', '-i', music.file, '-filter_complex',
      `[0:a]aresample=48000,aformat=channel_layouts=stereo,asplit=2[v][key];` +
        `[1:a]aresample=48000,aformat=channel_layouts=stereo,volume=${gain.toFixed(2)}dB,atrim=0:${duration},afade=t=in:d=1,afade=t=out:st=${Math.max(0, duration - 1.5)}:d=1.5[m];` +
        `[m][key]sidechaincompress=threshold=0.03:ratio=6:attack=40:release=450[duck];[v][duck]amix=inputs=2:normalize=0:duration=first[out]`,
      '-map', '[out]', '-t', String(duration), raw,
    ]);
  } else ffmpeg(['-i', voice, '-af', 'aresample=48000,aformat=channel_layouts=stereo', raw]);
  ffmpeg(['-i', raw, '-af', levelTo(raw, LOUDNESS), '-c:a', 'pcm_s16le', output]);
}
