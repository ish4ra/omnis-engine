// The "tragic-requiem" bed, modelled in code: slow low strings, a wordless choir
// and a distant bell in B minor. It ends on a chord that never comes home, under
// the closing question. No beat, no ticking and no samples, so no licence.
const RATE = 48000;
const TAU = Math.PI * 2;
const hz = (semitone: number) => 220 * 2 ** (semitone / 12); // from A3
const smooth = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };

/** Seconds each chord is aimed at; the real length divides the track evenly. */
const CHORD = 7.5;
/** Bass, then three upper voices that move as little as they can. Semitones from A3. */
const LAMENT = [[-22, -10, -7, 2], [-26, -10, -7, 2], [-27, -12, -7, 5], [-15, -12, -8, 4], [-17, -10, -5, 2], [-19, -10, -7, 5]]; // Bm, G, D/F#, F#m, Em, Bm/D
const CLOSE = [[-26, -10, -3, 2], [-24, -10, -5, 4]]; // Gadd9 lifts to an open A that never resolves
/** Two notes for each chord of a high, distant voice: share of the chord, semitone. */
const VOICE = [[0.2, 14], [0.25, 17], [0.18, 16], [0.3, 11], [0.2, 10], [0.25, 14], [0.15, 17], [0.1, 19]] as const;

const TABLE = 4096;
/** One cycle of a tone whose overtones follow `gain`, so a rich sound costs one lookup. */
function cycle(f: number, gain: (hz: number, k: number) => number, random: () => number): Float32Array {
  const out = new Float32Array(TABLE + 1);
  for (let k = 1; k <= Math.min(40, 7000 / f); k++) {
    const [g, p] = [gain(f * k, k), random() * TAU];
    for (let i = 0; i <= TABLE; i++) out[i]! += g * Math.sin((TAU * k * (i % TABLE)) / TABLE + p);
  }
  const power = Math.sqrt(out.reduce((s, v) => s + v * v, 0) / TABLE);
  return out.map((v) => v / power);
}
const peak = (f: number, centre: number, width: number) => Math.exp(-(((f - centre) / width) ** 2));
const strings = (f: number, k: number) => (0.4 + peak(f, 260, 180) + 0.7 * peak(f, 520, 220) + 0.35 * peak(f, 1300, 500)) / k ** 1.35;
/** An open "ah" that is half closed: the resonances of a throat, not of a string. */
const choir = (f: number, k: number) => (0.12 + 1.2 * peak(f, 560, 170) + 0.7 * peak(f, 960, 190) + 0.16 * peak(f, 2600, 420)) / k ** 0.75;

export function requiem(seconds: number): [Float32Array, Float32Array] {
  const n = Math.round(seconds * RATE);
  const dry = [new Float32Array(n), new Float32Array(n)] as const;
  let seed = 61;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const count = Math.max(CLOSE.length, Math.round(seconds / CHORD));
  const long = seconds / count;

  const sing = (from: number, length: number, note: number, tone: typeof strings, gain: number, pan: number, rise: number, vibrato: number) => {
    const f = hz(note) * (1 + (random() - 0.5) * 0.004);
    const wave = cycle(f, tone, random);
    const [rate, turn, sway] = [4.7 + random() * 0.9, random() * TAU, random() * TAU];
    let phase = random();
    for (let i = Math.max(0, Math.round(from * RATE)); i < Math.min(n, (from + length) * RATE); i++) {
      const u = i / RATE - from;
      const env = smooth(u / rise) * smooth((length - u) / rise) * (0.84 + 0.16 * Math.sin(0.9 * u + sway));
      phase += (f * (1 + vibrato * smooth((u - 0.8) / 1.4) * Math.sin(TAU * rate * u + turn))) / RATE;
      const at = (phase - Math.floor(phase)) * TABLE;
      const j = Math.floor(at);
      const v = (wave[j]! + (wave[j + 1]! - wave[j]!) * (at - j)) * env * gain;
      dry[0][i]! += v * (1 - pan);
      dry[1][i]! += v * pan;
    }
  };

  for (let c = 0; c < count; c++) {
    const last = count - c;
    const chord = last <= CLOSE.length ? CLOSE[CLOSE.length - last]! : LAMENT[c % LAMENT.length]!;
    const from = c * long - 1.6;
    const length = long + 3.2;
    // The whole piece leans forward: quiet at first, fullest on the last lift.
    const grow = 0.72 + 0.28 * smooth(c / Math.max(1, count - 1));
    chord.forEach((note, k) => {
      for (const side of [-1, 0, 1]) sing(from + 0.12 * k, length, note + side * 0.05, strings, (k ? 0.03 : 0.05) * grow, 0.5 + side * (0.12 + 0.08 * k), 2.6, 0.0022);
      if (k) for (const side of [-1, 1]) sing(from + 0.5, length - 0.5, note + (k === 3 ? 0 : 12) + side * 0.07, choir, 0.017 * grow * (0.7 + 0.3 * smooth(c / 3)), 0.5 + side * (0.36 - 0.07 * k), 3, 0.0042);
    });
    const [share, note] = VOICE[(last <= CLOSE.length ? VOICE.length - last : c % (VOICE.length - CLOSE.length))]!;
    sing((c + share) * long, long * 0.72, note, choir, 0.021 * grow, 0.42 + 0.16 * (c % 2), 1.5, 0.006);
  }

  // A great bell, far away: once at each second chord, and never as a pulse.
  for (let c = 0; c < count; c += 2) {
    const first = Math.round((c * long + 0.6) * RATE);
    [[0.5, 0.5, 5.5], [1, 0.8, 4.5], [1.19, 0.5, 3.6], [1.5, 0.3, 2.8], [2, 0.42, 2.6], [2.67, 0.18, 1.6], [3.01, 0.14, 1.2], [4.1, 0.07, 0.8]].forEach(([ratio, g, fall]) => {
      const f = hz(-10) * ratio!;
      const p = random() * TAU;
      for (let i = first; i < Math.min(n, first + 9 * RATE); i++) {
        const u = (i - first) / RATE;
        const v = 0.045 * g! * Math.sin(TAU * f * u + p) * smooth(u / 0.02) * Math.exp(-u / (fall! * 0.55)) * smooth((9 - u) / 2);
        dry[0][i]! += v * (0.9 + 0.2 * Math.sin(u * ratio!));
        dry[1][i]! += v * (0.9 + 0.2 * Math.cos(u * ratio!));
      }
    });
  }

  // A stone nave: long damped echoes, different on each side.
  return dry.map((input, side) => {
    const wet = new Float32Array(n);
    for (const ms of [[71.9, 83.3, 97.1, 118.7, 137.3, 158.9], [74.3, 86.9, 101.3, 113.9, 133.1, 163.7]][side]!) {
      const line = new Float32Array(Math.round((ms / 1000) * RATE));
      const back = 10 ** ((-3 * ms) / 1000 / 4.2);
      let soft = 0;
      for (let i = 0; i < n; i++) {
        const echo = line[i % line.length]!;
        soft += 0.34 * (echo - soft);
        line[i % line.length] = input[i]! + soft * back;
        wet[i]! += echo * 0.15;
      }
    }
    return Float32Array.from(input, (v, i) => (v * 0.62 + wet[i]! * 0.6) * smooth(i / RATE / 1.5) * smooth((n - i) / RATE / 3));
  }) as [Float32Array, Float32Array];
}
