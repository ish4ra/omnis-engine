// ffmpeg work: measuring, pause detection, mixing and loudness.
import { spawnSync } from 'node:child_process';
import type { Silence } from '../src/captions/align.ts';

export const LOUDNESS = { lufs: -14, truePeak: -1.5 };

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

function loudnorm(file: string, target: { lufs: number; truePeak: number }) {
  const spec = `loudnorm=I=${target.lufs}:TP=${target.truePeak}:LRA=11`;
  const log = ffmpeg(['-i', file, '-af', `${spec}:print_format=json`, '-f', 'null', '-']);
  const m = JSON.parse(log.slice(log.lastIndexOf('{'), log.lastIndexOf('}') + 1)) as Record<string, string>;
  return { m, filter: `${spec}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true` };
}

export const measureLoudness = (file: string) => Number(loudnorm(file, LOUDNESS).m.input_i);

/** Trims dead air, sets an even level and adds a short lead-in and tail. */
export function prepareVoice(input: string, output: string, silenceDb: number, lead = 0.4, tail = 1.2) {
  const trim = `silenceremove=start_periods=1:start_threshold=${silenceDb}dB`;
  const level = loudnorm(input, { lufs: -16, truePeak: -2 }).filter;
  ffmpeg(['-i', input, '-af', `aresample=48000,aformat=channel_layouts=mono,${level},aresample=48000,${trim},areverse,${trim},areverse,adelay=${lead * 1000},apad=pad_dur=${tail}`, '-c:a', 'pcm_s16le', output]);
}

/** Voice on top, music dipping under it, whole mix brought to the delivery loudness. */
export function mix(voice: string, music: { file: string; gainDb: number } | null, output: string) {
  const { duration } = probe(voice);
  const raw = output.replace(/\.wav$/, '.raw.wav');
  if (music)
    ffmpeg([
      '-i', voice, '-stream_loop', '-1', '-i', music.file, '-filter_complex',
      `[0:a]aresample=48000,aformat=channel_layouts=stereo,asplit=2[v][key];` +
        `[1:a]aresample=48000,aformat=channel_layouts=stereo,volume=${music.gainDb}dB,atrim=0:${duration},afade=t=in:d=1,afade=t=out:st=${Math.max(0, duration - 1.5)}:d=1.5[m];` +
        `[m][key]sidechaincompress=threshold=0.03:ratio=6:attack=40:release=450[duck];[v][duck]amix=inputs=2:normalize=0:duration=first[out]`,
      '-map', '[out]', '-t', String(duration), raw,
    ]);
  else ffmpeg(['-i', voice, '-af', 'aresample=48000,aformat=channel_layouts=stereo', raw]);
  ffmpeg(['-i', raw, '-af', `${loudnorm(raw, LOUDNESS).filter},aresample=48000`, '-c:a', 'pcm_s16le', output]);
}
