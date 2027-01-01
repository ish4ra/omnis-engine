# Audio favourites

The voice and music of `ep02-yala-infrasound`, saved as quality benchmarks. The same settings are in [`config/audio_favorites.json`](../config/audio_favorites.json).

**Read the rotation rule before reusing either one.**

## Rotation rule

- These are benchmarks, **not defaults**. **DO NOT** use the same voice, or the same music preset, in two consecutive episodes.
- Actively test and rotate other Sri Lankan Sinhala voices and other cinema music presets.
- **NEVER** use `ticking-doomsday`.
- The owner approves each new voice by ear before it is used.

Rotation keeps the channel fresh and avoids the repetitive content that YouTube Partner Program (YPP) reviews look for. It does not guarantee approval by itself. The engine does not block a repeat, so check this table first and add each new episode to it and to the JSON.

| Episode | Voice | Music |
|---|---|---|
| `bisokotuwa` | Charon | default bed |
| `ep02-yala-infrasound` | Charon | `melancholic-cello` |
| Episode 3 (not in this repository) | Charon | `deep-ocean-abyss` |
| `ep04-viper-venom-blood` | Fenrir | `minimal-heartbeat-pad` |
| `ep05-davinci-cursed-genius` | Algenib on `gemini-3.8-flash-lite-tts` (owner's approval by ear is pending; an Orus version also exists) | `tragic-requiem` |
| `ep06-sleep-paralysis-brain` | Charon (chosen by the owner; approval of the finished read by ear is pending) | `deep-ocean-abyss` |
| **Next** | **not Charon** | **not `deep-ocean-abyss`** |

**Daily limit:** the free Gemini tier allows 3 requests a minute and 10 a day for each speech model. `voice.model` in the plan can name `gemini-3.8-flash-lite-tts`, which accepted requests after `gemini-3.8-flash-tts` had run out. A six-scene episode takes 6, so plan samples and retakes around it.

**Too slow?** Set `voice.tempo` (up to 1.1) to speed takes up without changing their pitch, then run `npm run speak -- <video> --join`. It uses no request. Algenib on the lighter model reads about 25% slower than Orus. Episode 6 needed tempo 1.1, a 0.3 s `sceneGap` and retakes of two scenes to bring Charon under 49 seconds.

**Music ready now:** `melancholic-cello` (below), or the default bed (leave `music.preset` out of the plan). `minimal-heartbeat-pad` (`scripts/heartbeat.ts`) is a dark pad over a soft, slow pulse. `tragic-requiem` (`scripts/requiem.ts`: slow strings, wordless choir and a far bell in B minor, ending unresolved) was used in episode 5. `deep-ocean-abyss` (darker, no cello melody) was just used. To add a preset, extend `MUSIC_PRESETS` in `src/plan/schema.ts` and `scripts/compose.ts`.

## Voice: Charon

| Setting | Value |
|---|---|
| Model | `gemini-3.8-flash-tts` |
| Voice name | `Charon` |
| API | `v1beta`, `POST /v1beta/interactions`, key in `GEMINI_API_KEY` |
| Style sent as | `speech_metadata` annotation |
| Pace | 135-140 wpm requested. Measured: 122 wpm while speaking, 107 wpm over the whole video |
| Takes | One request per scene, blank line between sentences, 0.75 s between scenes |
| Level | 48 kHz mono, -16 LUFS, -2 dB peak limit (5 ms attack, 60 ms release) |
| Trimming | Pauses below -38 dB, take ends below -50 dB, fades 10 ms in and 30 ms out |
| Padding | 0.4 s before, 1.2 s after |
| EQ and compression | None |

Style prompt, word for word:

> Native Sri Lankan Sinhala (si-LK) male documentary narrator from Colombo. Deep, calm, resonant, authoritative Netflix-documentary voice. Authentic Sri Lankan Sinhala pronunciation of rounded vowels, prenasalized consonants (ඬ, ඳ, ඟ), and soft natural spoken cadence (~135–140 wpm). Strictly ZERO Tamil, Hindi, or South-Indian accent drift. Steady, clear vocal projection (no whispering), with natural dramatic pauses between sentences.

The owner has not yet confirmed the accent by ear.

```bash
npm run speak -- <video> --sample Orus --scene <scene> --out out/sample.wav
```

Code: `scripts/speak.ts` and `scripts/audio.ts`.

## Music: melancholic-cello

| Setting | Value |
|---|---|
| Preset | `melancholic-cello` |
| Generator | `bed('melancholic-cello', seconds)` in `scripts/cello.ts` |
| Origin | Synthesised in code: no samples and no outside licence |
| Key | D minor, tuned to A3 = 220 Hz |
| Chords | Dm, Bb, Gm, A: 8 s each, 32 s loop |
| Tempo | Free time: no BPM, no beat, no percussion |
| Melody | D3 F3 E3 C3 A2 D3 G3 F3 |
| Instruments | Solo bowed cello, three bowed harmony voices, low sine pad (D1, A1, D2), large dark hall |
| Output | 48 kHz stereo, 32 Hz high-pass, 2 s fade in, 3 s fade out. Episode 2 used 76 s |
| Level | 18 dB under the voice, about -34 LUFS before ducking |
| Ducking | Threshold 0.03 (-30.5 dB), ratio 6:1, 40 ms attack, 450 ms release |
| Final mix | -14 LUFS, -1.5 dB peak limit |

In a plan:

```json
"music": { "file": "music.wav", "preset": "melancholic-cello", "gainDb": -18 }
```

```bash
npm run compose -- <video> --seconds 76
```

**On another project:** copy `scripts/cello.ts`, which imports nothing. `bed()` returns the left and right channels at 48 kHz. `writeStereo` in `scripts/sfx.ts` shows how to save them as a WAV.
