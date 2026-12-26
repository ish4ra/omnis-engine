// A soft tone track standing in for a voice that has not been recorded yet.
// It is plainly not speech: one low pulse per word, with silence between sentences.
import { writeFileSync } from 'node:fs';
import { spokenLength } from '../src/captions/clusters.ts';

const RATE = 48000;

export type ToneOptions = {
  /** Seconds per written letter, for sentence i. */
  pace?: (sentence: number) => number;
  /** Silence after sentence i. */
  gap?: (sentence: number) => number;
  comma?: number;
  lead?: number;
  tail?: number;
};

export function toneTrack(sentences: string[], file: string, o: ToneOptions = {}) {
  const { pace = () => 0.165, gap = () => 0.45, comma = 0.2, lead = 0.4, tail = 1.2 } = o;
  const words: { start: number; end: number; sentence: number }[] = [];
  let t = lead;
  sentences.forEach((s, i) => {
    const texts = s.split(' ');
    texts.forEach((w, k) => {
      const len = spokenLength(w) * pace(i);
      words.push({ start: t, end: t + len, sentence: i });
      t += len + (/[,;:]$/.test(w) && k < texts.length - 1 ? comma : 0);
    });
    t += i < sentences.length - 1 ? gap(i) : 0;
  });
  const duration = t + tail;

  const pcm = new Int16Array(Math.ceil(duration * RATE));
  for (const w of words) {
    const from = Math.round(w.start * RATE);
    const count = Math.round((w.end - w.start) * RATE);
    for (let i = 0; i < count; i++) {
      const s = i / RATE;
      const left = (count - i) / RATE;
      const env = 0.25 + 0.75 * Math.min(1, s / 0.02) * Math.exp(-s * 5);
      const edge = Math.min(1, s / 0.004, left / 0.004);
      const f = w.sentence % 2 ? 196 : 174.6;
      pcm[from + i] = Math.round(env * edge * 5200 * (Math.sin(2 * Math.PI * f * s) + 0.3 * Math.sin(4 * Math.PI * f * s)));
    }
  }
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + pcm.byteLength, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(pcm.byteLength, 40);
  writeFileSync(file, Buffer.concat([head, Buffer.from(pcm.buffer)]));
  return { words, duration };
}
