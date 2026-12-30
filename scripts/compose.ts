// Composes a quiet instrumental bed in code: slow string-like chords, a soft
// low hand drum and a few distant notes. No samples, so there is no licence.
// A plan may name a music preset instead: see cello.ts, heartbeat.ts and requiem.ts.
// npm run compose -- <video> [--seconds 60] [--replace]
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { bed } from './cello.ts';
import { heartbeatPad } from './heartbeat.ts';
import { loadProject, ROOT } from './project.ts';
import { requiem } from './requiem.ts';
import { writeStereo } from './sfx.ts';

const RATE = 48000;
const CHORD = 8; // seconds each chord lasts
// Notes as semitones from A3 (220 Hz): Am, F, C, G, Dm, E, Am, F. Home returns at 48s.
const CHORDS = [[-12, -5, 0, 3, 7], [-16, -4, 0, 3, 8], [-9, -2, 3, 7, 10], [-14, -2, 2, 5, 10], [-19, -7, 0, 5, 8], [-17, -5, -1, 2, 7], [-12, -5, 0, 3, 7], [-16, -9, 0, 3, 8]];
const DISTANT = [[3, 19], [11, 15], [20, 22], [28.5, 17], [37, 20], [44, 19], [49.5, 24], [61, 15]]; // second, semitone; each belongs to its chord
const hz = (semitone: number) => 220 * 2 ** (semitone / 12);
const smooth = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };

export function compose(seconds: number): Float32Array[] {
  const n = Math.round(seconds * RATE);
  const dry = [new Float32Array(n), new Float32Array(n)] as const;
  let seed = 7;
  const random = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

  // Strings: each note is three slightly detuned voices with soft overtones.
  for (let c = 0; c * CHORD < seconds; c++) {
    const notes = CHORDS[c % CHORDS.length]!;
    const from = c * CHORD - 1.5;
    const to = (c + 1) * CHORD + 1.5;
    notes.forEach((note, k) => {
      for (const side of [-1, 0, 1]) {
        const f = hz(note) * (1 + side * 0.0028);
        const start = random() * Math.PI * 2;
        const [left, right] = [0.5 - side * 0.28, 0.5 + side * 0.28];
        for (let i = Math.max(0, Math.round(from * RATE)); i < Math.min(n, to * RATE); i++) {
          const t = i / RATE;
          const swell = smooth((t - from) / 3) * smooth((to - t) / 3) * (0.82 + 0.18 * Math.sin(t * 0.7 + k));
          const a = 2 * Math.PI * f * t + start + 0.05 * Math.sin(2 * Math.PI * 4.6 * t + k);
          const s = Math.sin(a) + 0.42 * Math.sin(2 * a) + 0.2 * Math.sin(3 * a) + 0.09 * Math.sin(4 * a) + 0.04 * Math.sin(5 * a);
          const v = s * swell * (k === 0 ? 0.05 : 0.028);
          dry[0][i]! += v * left;
          dry[1][i]! += v * right;
        }
      }
    });
  }

  // Hand drum: low, sparse and uneven on purpose, so it never sounds like a clock.
  for (let bar = 1; bar * 4 < seconds - 5; bar++)
    for (const [at, power] of bar % 2 ? [[0, 1]] as const : [[0, 0.8], [2.6, 0.45]] as const) {
      const start = Math.round((bar * 4 + at + (random() - 0.5) * 0.05) * RATE);
      let low = 0;
      for (let i = 0; i < RATE * 0.9 && start + i < n; i++) {
        const t = i / RATE;
        low += 0.06 * (random() * 2 - 1 - low);
        const v = power * (0.2 * Math.sin(2 * Math.PI * (72 * t + 2.2 * (1 - Math.exp(-t * 22)))) * Math.exp(-t * 6) + 0.25 * low * Math.exp(-t * 30)) * smooth(t / 0.006);
        dry[0][start + i]! += v;
        dry[1][start + i]! += v;
      }
    }

  // Distant notes, soft as a flute heard over water.
  for (const [at, note] of DISTANT as [number, number][])
    for (let i = Math.round(at * RATE), first = i; i < Math.min(n, first + 4 * RATE); i++) {
      const t = (i - first) / RATE;
      const a = 2 * Math.PI * hz(note) * t + 0.06 * Math.sin(2 * Math.PI * 4.9 * t) * smooth(t);
      const v = 0.03 * (Math.sin(a) + 0.18 * Math.sin(2 * a)) * smooth(t / 0.5) * Math.exp(-t * 1.1);
      dry[0][i]! += v * 0.7;
      dry[1][i]! += v;
    }

  // Room: four echoes per side feeding back through a gentle low-pass.
  return dry.map((input, side) => {
    const out = Float32Array.from(input);
    for (const ms of [[89, 113, 149, 197], [97, 127, 139, 211]][side]!) {
      const size = Math.round((ms / 1000) * RATE);
      const line = new Float32Array(size);
      let soft = 0;
      for (let i = 0; i < n; i++) {
        const echo = line[i % size]!;
        soft += 0.28 * (echo - soft);
        line[i % size] = input[i]! + soft * 0.8;
        out[i]! += echo * 0.16;
      }
    }
    for (let i = 0; i < n; i++) out[i]! *= smooth(i / RATE / 2) * smooth((n - i) / RATE / 3);
    return out;
  });
}

function main() {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { seconds: { type: 'string', default: '60' }, replace: { type: 'boolean' } } });
  if (!positionals[0]) throw new Error('Usage: npm run compose -- <video> [--seconds 60] [--replace]');
  const seconds = Number(values.seconds);
  if (!(seconds >= 10 && seconds <= 600)) throw new Error('--seconds must be between 10 and 600');
  const p = loadProject(positionals[0], false);
  const preset = p.plan.music?.preset;
  const file = path.join(p.dir, 'media', 'music.wav');
  const shown = path.relative(ROOT, file);
  if (existsSync(file) && !values.replace) throw new Error(`${shown} already exists. Add --replace to overwrite it.`);
  mkdirSync(path.dirname(file), { recursive: true });
  writeStereo(file, preset === 'minimal-heartbeat-pad' ? heartbeatPad(seconds) : preset === 'tragic-requiem' ? requiem(seconds) : preset ? bed(preset, seconds) : (compose(seconds) as [Float32Array, Float32Array]), `highpass=f=${preset ? 32 : 45}`);
  console.log(`wrote ${shown} (${seconds}s${preset ? `, ${preset}` : ''})`);
}

if (process.argv[1] === import.meta.filename)
  try {
    main();
  } catch (e) {
    console.error(`STOPPED  ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  }
