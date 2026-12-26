// Uses ffmpeg and made-up sound: a tone with gaps for the voice, noise for music.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { loudnessFaults, measureLoudness, mix, prepareVoice } from '../scripts/audio.ts';

const dir = mkdtempSync(path.join(tmpdir(), 'omnis-audio-'));
after(() => rmSync(dir, { recursive: true, force: true }));
const at = (name: string) => path.join(dir, name);
const ff = (...args: string[]) => {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
};
/** Loudness of one stretch of a file. */
const level = (file: string, from: number, seconds: number) => {
  const part = at(`part-${path.basename(file)}-${from}.wav`);
  ff('-ss', String(from), '-t', String(seconds), '-i', file, part);
  return measureLoudness(part).lufs;
};

// Speaks for 5 seconds, then rests for 5 so the music can be heard alone.
ff('-f', 'lavfi', '-i', 'sine=f=300:d=10:r=48000', '-af', "volume='if(lt(t,5),1,0)':eval=frame,volume=6dB", at('voice.wav'));
ff('-f', 'lavfi', '-i', 'anoisesrc=color=pink:d=12:r=48000:a=0.7:seed=4', at('loud.wav'));
ff('-i', at('loud.wav'), '-af', 'volume=-24dB', at('quiet.wav'));

test('loud and quiet tracks end up at the same level under the voice', () => {
  const [loud, quiet] = ['loud', 'quiet'].map((name) => {
    mix(at('voice.wav'), { file: at(`${name}.wav`), gainDb: -18 }, at(`mix-${name}.wav`));
    return level(at(`mix-${name}.wav`), 6, 2.4) - level(at(`mix-${name}.wav`), 1, 3);
  }) as [number, number];
  assert.ok(Math.abs(loud - quiet) < 1, `loud ${loud} dB, quiet ${quiet} dB`);
  assert.ok(loud < -12 && loud > -24, `music sits ${loud} dB from the voice`);
});

test('a finished mix meets the delivery loudness and peak', () => {
  assert.deepEqual(loudnessFaults(measureLoudness(at('mix-loud.wav'))), []);
});

test('levelling a voice keeps its pauses quiet', () => {
  // Uneven, peaky bursts over faint room noise, with pauses, like real speech.
  const talk = "highpass=f=150,lowpass=f=4000,volume='if(lt(mod(t,3),2.2),0.25+0.75*pow(abs(sin(9*t)),3),0.004)':eval=frame,volume=-8dB";
  ff('-f', 'lavfi', '-i', 'anoisesrc=color=pink:d=17:r=48000:a=0.5:seed=2', '-af', talk, at('talk.wav'));
  prepareVoice(at('talk.wav'), at('ready.wav'), -38);
  const { lufs, truePeak } = measureLoudness(at('ready.wav'));
  assert.ok(Math.abs(lufs + 16) < 1 && truePeak < -1.5, `voice is ${lufs} LUFS, peak ${truePeak} dB`);
  const rms = (file: string, from: number) => {
    const r = spawnSync('ffmpeg', ['-hide_banner', '-ss', String(from), '-t', '0.4', '-i', file, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' });
    return Number(/mean_volume: (-?[\d.]+)/.exec(r.stderr)![1]);
  };
  // The voice starts 0.4s later in the prepared file.
  const gap = (file: string, shift: number) => rms(file, 1 + shift) - rms(file, 2.4 + shift);
  const [before, now] = [gap(at('talk.wav'), 0), gap(at('ready.wav'), 0.4)];
  assert.ok(now > before - 3, `pauses were ${before} dB below speech, now ${now} dB`);
  mix(at('ready.wav'), { file: at('loud.wav'), gainDb: -18 }, at('mix-talk.wav'));
  assert.deepEqual(loudnessFaults(measureLoudness(at('mix-talk.wav'))), []);
});

test('silent music is refused', () => {
  ff('-f', 'lavfi', '-i', 'anullsrc=r=48000:d=12', at('silent.wav'));
  assert.throws(() => mix(at('voice.wav'), { file: at('silent.wav'), gainDb: -18 }, at('mix-silent.wav')), /music is silent/);
});

test('an over-loud file is refused for its peaks', () => {
  ff('-i', at('mix-loud.wav'), '-af', 'volume=20dB', at('hot.wav'));
  assert.match(loudnessFaults(measureLoudness(at('hot.wav'))).join(), /peaks reach/);
});
