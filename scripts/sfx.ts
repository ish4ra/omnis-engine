// Quiet atmosphere made in code: sea, wind, a deep hum, a soft earth rumble, and
// the sounds of a bloodstream.
// Each scene names its sounds in the plan. No samples, so there is no licence.
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import type { Plan } from '../src/plan/schema.ts';
import { FPS, type Timeline } from '../src/timeline.ts';
import { ffmpeg, measureLoudness, VOICE } from './audio.ts';

type Sound = Plan['scenes'][number]['sfx'][number]['sound'];
const RATE = 48000;
const TAU = Math.PI * 2;
/** Seconds each sound overlaps into the scenes on either side. */
const BLEND = 1.1;

function noise(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 1073741823.5) - 1;
}
/** One-pole low-pass; the cutoff may change from sample to sample. */
const lowpass = () => {
  let y = 0;
  return (x: number, hz: number) => (y += (1 - Math.exp((-TAU * hz) / RATE)) * (x - y));
};

/** Each maker returns one channel's sample at time t. Channels differ only by seed. */
const MAKERS: Record<Sound, (seed: number) => (t: number) => number> = {
  // Long uneven swells: a low body of water, with hiss only as each one arrives.
  'ocean-swell': (seed) => {
    const [n, a, b, c, d] = [noise(seed), lowpass(), lowpass(), lowpass(), lowpass()];
    return (t) => {
      const wave = 0.5 + 0.5 * Math.sin((TAU * t) / 7.3 + 0.9 * Math.sin((TAU * t) / 17));
      const swell = 0.25 + 0.75 * wave ** 2.2;
      const x = n();
      const body = b(a(x, 260), 420) * 5 * swell;
      const hiss = (c(x, 2600 + 1500 * wave) - d(x, 700)) * 0.32 * wave ** 4;
      return body + hiss;
    };
  },
  // Leaves and moving air: band-limited noise with slow, irregular gusts.
  'dawn-breeze': (seed) => {
    const [n, a, b, c] = [noise(seed), lowpass(), lowpass(), lowpass()];
    return (t) => {
      const gust = 0.55 + 0.28 * Math.sin((TAU * t) / 5.7 + 1) + 0.17 * Math.sin((TAU * t) / 2.9 + seed);
      const x = b(a(n(), 900 + 900 * gust), 2400);
      return (x - c(x, 240)) * 2.2 * gust;
    };
  },
  // True infrasound cannot be heard, so this suggests it: a slow beat around
  // 41 Hz, with soft overtones so that phone speakers carry it too.
  'infrasound-hum': (seed) => {
    const side = (seed % 7) * 0.02;
    return (t) => {
      const pulse = 0.6 + 0.4 * Math.sin((TAU * t) / 2.6);
      const f = (hz: number, k: number) => k * Math.sin(TAU * hz * t + side);
      return (f(41, 0.5) + f(42.3, 0.34) + f(82, 0.26) + f(123, 0.13) + f(164.4, 0.07) + f(246, 0.03)) * pulse;
    };
  },
  'earth-rumble': (seed) => {
    const [n, a, b, c] = [noise(seed), lowpass(), lowpass(), lowpass()];
    return (t) => {
      const roll = 0.45 + 0.35 * Math.sin((TAU * t) / 3.7) + 0.2 * Math.sin((TAU * t) / 1.3 + 2);
      const x = n();
      return b(a(x, 95), 130) * 11 * roll + c(x, 340) * 0.35 * roll;
    };
  },
  // Blood heard from inside: a warm, muffled rush that surges with each heartbeat.
  'arterial-flow': (seed) => {
    const [n, a, b, c, d] = [noise(seed), lowpass(), lowpass(), lowpass(), lowpass()];
    return (t) => {
      const beat = (((t % 1.05) + 1.05) % 1.05) / 1.05;
      const surge = 0.42 + 0.58 * Math.sin(Math.PI * Math.min(1, beat / 0.42)) ** 2 * Math.exp(-beat * 1.2);
      const x = n();
      const body = b(a(x, 210 + 190 * surge), 360) * 5.2 * surge;
      const rush = (c(x, 900 + 700 * surge) - d(x, 380)) * 0.55 * surge ** 1.6;
      return body + rush;
    };
  },
  // Venom under pressure: a sharp opening burst, then a jet that thins out.
  'hydraulic-hiss': (seed) => {
    const [n, a, b, c] = [noise(seed), lowpass(), lowpass(), lowpass()];
    return (t) => {
      const u = Math.max(0, t);
      const burst = Math.exp(-u * 6) * 1.3 + 0.5 * Math.exp(-u * 1.05) * (0.85 + 0.15 * Math.sin(TAU * 11 * u + 2 * Math.sin(TAU * 1.7 * u)));
      const top = 3200 + 5200 * Math.exp(-u * 1.8);
      const x = n();
      return ((a(x, top) - b(x, 1100)) * 1.5 + c(x, 180) * 2.4 * Math.exp(-u * 3)) * burst;
    };
  },
  // Each enzyme strike: a low visceral thud whose pitch falls, with a faint wet tail.
  'enzyme-pulse': (seed) => {
    const [n, a, b] = [noise(seed), lowpass(), lowpass()];
    return (t) => {
      const u = ((t % 1.3) + 1.3) % 1.3;
      const phase = TAU * (46 * u + (52 / 13) * (1 - Math.exp(-13 * u)));
      const env = Math.min(1, u / 0.012) * Math.exp(-u * 5);
      const x = n();
      const wet = (a(x, 700) - b(x, 260)) * 1.1 * Math.min(1, u / 0.02) * Math.exp(-u * 8);
      return (Math.sin(phase) * 0.62 + Math.sin(phase * 2) * 0.24 + Math.sin(phase * 3) * 0.1) * env + wet + 0.04 * Math.sin(TAU * 58 * t);
    };
  },
  // Threads pulled tight: a slow rising strain, with small sticky creaks.
  'fibrin-tension': (seed) => {
    const [n, a, b, c] = [noise(seed), lowpass(), lowpass(), lowpass()];
    let phase = 0;
    let creak = 0;
    return (t) => {
      const rise = Math.min(1, Math.max(0, t) / 8);
      const f = 74 * 2 ** (rise * 0.75) * (1 + 0.004 * Math.sin(TAU * 4.3 * t));
      phase += (TAU * f) / RATE;
      const x = n();
      // A stick-slip rasp: narrow noise that catches and lets go unevenly.
      const grip = Math.max(0, Math.sin(TAU * (1.1 + rise) * t + 2.2 * Math.sin(TAU * 0.37 * t))) ** 6;
      creak += ((a(x, 1500) - b(x, 520)) * grip - creak) * 0.35;
      const strain = Math.sin(phase) * 0.34 + Math.sin(phase * 1.503) * 0.17 + Math.sin(phase * 2.01) * 0.1;
      return strain * (0.45 + 0.55 * rise) + creak * 1.3 + c(x, 160) * 1.2;
    };
  },
};

export function makeSound(sound: Sound, seconds: number): [Float32Array, Float32Array] {
  return [1009, 7019].map((seed) => {
    const next = MAKERS[sound](seed);
    // The filters settle for half a second before anything is kept.
    for (let i = -RATE / 2; i < 0; i++) next(0);
    return Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => next(i / RATE));
  }) as [Float32Array, Float32Array];
}

export function writeStereo(file: string, [left, right]: [Float32Array, Float32Array], filter = 'anull') {
  const both = new Float32Array(left.length * 2);
  left.forEach((v, i) => ((both[i * 2] = v), (both[i * 2 + 1] = right[i]!)));
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', 'pipe:0', '-af', filter, '-c:a', 'pcm_f32le', file], { input: Buffer.from(both.buffer), maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${r.error?.message ?? String(r.stderr)}`);
}

/** Writes one track holding every scene's sounds, each levelled against the voice. False if the plan has none. */
export function effectsTrack(plan: Plan, timeline: Timeline, file: string): boolean {
  const total = timeline.frames / FPS;
  const cues = plan.scenes.flatMap((s, i) => {
    const next = timeline.scenes[i + 1];
    const from = Math.max(0, timeline.scenes[i]!.from / FPS - BLEND / 2);
    const to = Math.min(total, (next ? next.from / FPS : total) + BLEND / 2);
    return s.sfx.map(({ sound, gainDb, from: share, length }) => {
      if (share === undefined && length === undefined) return { sound, gainDb, from, to, fadeIn: BLEND, fadeOut: BLEND };
      // Tied to a moment, so it starts at once instead of drifting in.
      const at = timeline.scenes[i]!.from / FPS + (share ?? 0) * (timeline.scenes[i]!.frames / FPS);
      const end = Math.min(total, length === undefined ? to : at + length);
      return { sound, gainDb, from: at, to: end, fadeIn: 0.03, fadeOut: Math.min(BLEND, (end - at) * 0.5) };
    });
  });
  if (!cues.length) return false;
  const inputs: string[] = [];
  const chains = cues.map(({ sound, gainDb, from, to, fadeIn, fadeOut }, i) => {
    const part = file.replace(/\.wav$/, `.${i}.wav`);
    writeStereo(part, makeSound(sound, to - from), 'highpass=f=28');
    inputs.push(part);
    const gain = VOICE.lufs - measureLoudness(part).lufs + gainDb;
    return `[${i}:a]volume=${gain.toFixed(2)}dB,afade=t=in:d=${fadeIn},afade=t=out:st=${(to - from - fadeOut).toFixed(3)}:d=${fadeOut},adelay=${Math.round(from * 1000)}:all=1[c${i}]`;
  });
  ffmpeg([...inputs.flatMap((f) => ['-i', f]), '-filter_complex', `${chains.join(';')};${cues.map((_, i) => `[c${i}]`).join('')}amix=inputs=${cues.length}:normalize=0:duration=longest,apad=whole_dur=${total},atrim=0:${total}[out]`, '-map', '[out]', '-c:a', 'pcm_f32le', file]);
  inputs.forEach((f) => rmSync(f, { force: true }));
  return true;
}
