// The "melancholic-cello" and "deep-ocean-abyss" beds, modelled in code: a bowed
// string (rich harmonics, delayed vibrato, bow noise) through the resonances of
// a cello body, over a low drone. No samples, so there is no licence.
const RATE = 48000;
const TAU = Math.PI * 2;
const hz = (semitone: number) => 220 * 2 ** (semitone / 12); // from A3
const smooth = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };

export type Preset = 'melancholic-cello' | 'deep-ocean-abyss';
type Note = { at: number; length: number; note: number; power?: number };

/** Broad peaks of a cello body: frequency, gain, width. */
const BODY = [[105, 1.0, 2.2], [185, 1.1, 2.6], [290, 0.8, 2.4], [440, 0.75, 2.6], [820, 0.5, 2.2], [1450, 0.34, 2], [2500, 0.2, 1.8]] as const;
const bodyGain = (f: number) => 0.18 + BODY.reduce((s, [c, g, w]) => s + g * Math.exp(-((Math.log2(f / c) * w) ** 2)), 0);

/** One slow D minor line that breathes, 32 seconds long. Rests are as important as notes. */
const LINE: Note[] = [
  { at: 1.5, length: 4.2, note: -7 }, { at: 5.4, length: 2.2, note: -4 }, { at: 7.4, length: 4.8, note: -5 },
  { at: 13.0, length: 3.0, note: -9 }, { at: 15.8, length: 5.0, note: -12 },
  { at: 21.6, length: 2.4, note: -7 }, { at: 23.8, length: 2.2, note: -2 }, { at: 25.8, length: 5.2, note: -4 },
];
/** Eight-second harmony under the line: Dm, Bb, Gm, A. */
const HARMONY = [[-19, -12, -7], [-23, -11, -7], [-26, -14, -11], [-24, -12, -8]];

function bow(out: readonly [Float32Array, Float32Array], n: Note, pan: number, gain: number, random: () => number, dark: number) {
  const f = hz(n.note);
  const count = Math.min(26, Math.floor(6500 / f));
  const partials = Array.from({ length: count }, (_, k) => ({ g: (bodyGain(f * (k + 1)) / (k + 1) ** dark) * (0.85 + random() * 0.3), p: random() * TAU }));
  const from = Math.max(0, Math.round(n.at * RATE));
  const to = Math.min(out[0].length, Math.round((n.at + n.length + 0.5) * RATE));
  const [vib, drift] = [5 + random() * 0.6, random() * TAU];
  let phase = 0;
  let air = 0;
  let air2 = 0;
  for (let i = from; i < to; i++) {
    const t = i / RATE - n.at;
    // The bow digs in slowly, swells, and leaves the string gently.
    const env = smooth(t / 0.55) * smooth((n.length + 0.5 - t) / 1.1) * (0.72 + 0.28 * Math.sin(Math.PI * Math.min(1, t / n.length)));
    const depth = 0.0042 * smooth((t - 0.7) / 1.1);
    const pitch = f * (1 + depth * Math.sin(TAU * vib * t) + 0.0011 * Math.sin(TAU * 0.7 * t + drift) - 0.012 * Math.exp(-t * 9));
    phase += (TAU * pitch) / RATE;
    // Pressing harder brightens the tone.
    const bright = 0.45 + 0.55 * env;
    let s = 0;
    for (let k = 0, b = 1; k < count; k++, b *= 0.9 + 0.1 * bright) s += partials[k]!.g * b * Math.sin(phase * (k + 1) + partials[k]!.p);
    const white = random() * 2 - 1;
    air += 0.22 * (white - air);
    air2 += 0.04 * (air - air2);
    const v = (s * 0.16 + (air - air2) * 0.055 * (1 + 0.6 * Math.sin(phase))) * env * gain * (n.power ?? 1);
    out[0][i]! += v * (0.5 - pan * 0.5);
    out[1][i]! += v * (0.5 + pan * 0.5);
  }
}

export function bed(preset: Preset, seconds: number): [Float32Array, Float32Array] {
  const n = Math.round(seconds * RATE);
  const dry = [new Float32Array(n), new Float32Array(n)] as const;
  let seed = 23;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const abyss = preset === 'deep-ocean-abyss';

  HARMONY.forEach((_, i) => {
    for (let at = i * 8; at < seconds; at += 32)
      HARMONY[i]!.forEach((note, k) => bow(dry, { at: at - 0.7, length: 8.6, note: note - (abyss ? 5 : 0) }, [-0.1, -0.5, 0.5][k]!, k ? 0.2 : 0.34, random, abyss ? 1.7 : 1.35));
  });
  if (!abyss)
    for (let start = 0; start < seconds; start += 32)
      for (const note of LINE) if (start + note.at + 1 < seconds - 3) bow(dry, { ...note, at: start + note.at }, 0.12, 0.85, random, 0.95);

  // The pad under everything: near-sine fifths that slowly beat.
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const swell = 0.6 + 0.4 * Math.sin((TAU * t) / (abyss ? 11 : 16) - 1);
    const pad = Math.sin(TAU * hz(-31) * t) * 0.09 + Math.sin(TAU * hz(-24) * t * 1.0009) * 0.05 + Math.sin(TAU * hz(-19) * t) * 0.035;
    dry[0][i]! += pad * swell * (abyss ? 1.8 : 1);
    dry[1][i]! += (pad * 0.9 + Math.sin(TAU * hz(-24) * t) * 0.02) * swell * (abyss ? 1.8 : 1);
  }

  // A large, dark hall: eight damped echoes into two diffusers, per side.
  return dry.map((input, side) => {
    const wet = new Float32Array(n);
    for (const ms of [[61.1, 71.3, 83.9, 97.7, 109.3, 127.1, 139.9, 151.3], [63.7, 74.1, 86.3, 95.3, 112.9, 124.7, 142.3, 149.1]][side]!) {
      const line = new Float32Array(Math.round((ms / 1000) * RATE));
      const back = 10 ** ((-3 * ms) / 1000 / 3.6);
      let soft = 0;
      for (let i = 0; i < n; i++) {
        const echo = line[i % line.length]!;
        soft += 0.32 * (echo - soft);
        line[i % line.length] = input[i]! + soft * back;
        wet[i]! += echo * 0.125;
      }
    }
    for (const ms of [5.3 + side * 0.4, 1.7]) {
      const line = new Float32Array(Math.round((ms / 1000) * RATE));
      for (let i = 0; i < n; i++) {
        const old = line[i % line.length]!;
        const x = wet[i]!;
        line[i % line.length] = x + old * 0.6;
        wet[i] = old - x * 0.6;
      }
    }
    return Float32Array.from(input, (v, i) => (v * 0.62 + wet[i]! * 0.6) * smooth(i / RATE / 2) * smooth((n - i) / RATE / 3));
  }) as [Float32Array, Float32Array];
}
