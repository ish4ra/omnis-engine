// The "minimal-heartbeat-pad" bed, modelled in code: a slow, felt heartbeat under
// a dark, almost still pad. No melody, no ticking and no samples, so no licence.
const RATE = 48000;
const TAU = Math.PI * 2;
const hz = (semitone: number) => 220 * 2 ** (semitone / 12); // from A3
const smooth = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };

/** Seconds between beats: 50 a minute, slower than a resting heart. */
const BEAT = 1.2;
const CHORD = 9.6; // eight beats
/** C minor, held low: Cm, Ab, Fm, G without its third. Semitones from A3. */
const CHORDS = [[-21, -14, -9, -6], [-25, -13, -9, -6], [-28, -16, -9, -4], [-26, -14, -7, -2]];

export function heartbeatPad(seconds: number): [Float32Array, Float32Array] {
  const n = Math.round(seconds * RATE);
  const dry = [new Float32Array(n), new Float32Array(n)] as const;
  let seed = 41;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;

  // Pad: soft-edged voices, each a detuned pair whose overtones open and close slowly.
  for (let c = 0; c * CHORD < seconds; c++) {
    const from = c * CHORD - 1.8;
    const length = CHORD + 3.6;
    CHORDS[c % CHORDS.length]!.forEach((note, k) => {
      for (const side of [-1, 1]) {
        const f = hz(note) * (1 + side * 0.0019);
        const [p1, p2, p3, slow] = [random() * TAU, random() * TAU, random() * TAU, random() * TAU];
        const pan = 0.5 + side * (0.08 + 0.1 * k);
        const gain = [0.16, 0.1, 0.075, 0.05][k]!;
        for (let i = Math.max(0, Math.round(from * RATE)); i < Math.min(n, (from + length) * RATE); i++) {
          const t = i / RATE;
          const u = t - from;
          const env = smooth(u / 2.8) * smooth((length - u) / 2.8);
          const open = 0.5 + 0.5 * Math.sin((TAU * t) / 13 + slow);
          const w = TAU * f * t;
          const v = (Math.sin(w + p1) + (0.34 + 0.2 * open) * Math.sin(2 * w + p2) + 0.2 * open * Math.sin(3 * w + p3) + 0.07 * open * Math.sin(5 * w)) * env * gain;
          dry[0][i]! += v * (1 - pan);
          dry[1][i]! += v * pan;
        }
      }
    });
  }

  // Heartbeat: two soft falling thuds. Overtones let phone speakers carry them.
  const thud = (at: number, power: number, low: number) => {
    const first = Math.round(at * RATE);
    for (let i = Math.max(0, first); i < Math.min(n, first + 0.6 * RATE); i++) {
      const t = (i - first) / RATE;
      const phase = TAU * (low * t + (low * 0.9) / 22 * (1 - Math.exp(-22 * t)));
      const v = (Math.sin(phase) + 0.42 * Math.sin(2 * phase) + 0.16 * Math.sin(3 * phase)) * smooth(t / 0.014) * Math.exp(-t * 11) * power * 0.3;
      dry[0][i]! += v;
      dry[1][i]! += v;
    }
  };
  for (let at = BEAT; at < seconds - 2; at += BEAT) {
    thud(at, 1, 48);
    thud(at + 0.3, 0.62, 56);
  }

  // A long, dim room: damped echoes, different on each side.
  return dry.map((input, side) => {
    const wet = new Float32Array(n);
    for (const ms of [[67.3, 79.1, 91.7, 113.3, 131.9, 149.7], [70.9, 82.7, 95.9, 109.1, 128.3, 153.1]][side]!) {
      const line = new Float32Array(Math.round((ms / 1000) * RATE));
      const back = 10 ** ((-3 * ms) / 1000 / 3);
      let soft = 0;
      for (let i = 0; i < n; i++) {
        const echo = line[i % line.length]!;
        soft += 0.22 * (echo - soft);
        line[i % line.length] = input[i]! + soft * back;
        wet[i]! += echo * 0.14;
      }
    }
    return Float32Array.from(input, (v, i) => (v * 0.7 + wet[i]! * 0.5) * smooth(i / RATE / 1.5) * smooth((n - i) / RATE / 3));
  }) as [Float32Array, Float32Array];
}
