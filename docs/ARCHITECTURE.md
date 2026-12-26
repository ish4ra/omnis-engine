# OMNIS Studio v1 architecture

> **Status: engine built, first pilot rendered.** The pilot (`videos/bisokotuwa`) is complete and awaits the owner's check by ear. Particle and glass science scenes are specified but not built yet.

## Using it

| Command | Result |
|---|---|
| `npm run omnis -- check <video>` | Validates the plan, script, fonts and artwork |
| `npm run omnis -- draft <video>` | 720x1280 draft with a tone in place of the voice, marked DRAFT |
| `npm run speak -- <video>` | Reads the script aloud with the plan's AI voice. `--replace` overwrites an earlier take |
| `npm run compose -- <video>` | Composes a quiet instrumental bed in code and saves it as `media/music.wav`, free of any licence |
| `npm run omnis -- render <video> --provider <name>` | Final 1080x1920 video and both thumbnails |
| `npm run omnis -- thumbs <video>` | Both thumbnails only |
| `npm run omnis -- stills <video> --at 2.5,14` | Draft frames at those seconds |
| `npm test` and `npm run typecheck` | Engine tests and type checks |

Results go to `out/<video>/`, which is not committed.

## A video is one folder

```
videos/<video>/
  script.si.txt   verified script, one sentence per line, numbers as words
  plan.json       scenes, camera moves, caption font, thumbnail, music
  sources.md      where each claim comes from
  art/<scene>/    painted planes as .webp with transparency
  media/          voice and music. Never committed: this repository is public
```

The pilot's artwork is painted in code, in a flat painted style: `npm run paint` repaints it exactly. A plane saved as `name.placeholder.webp` works in drafts, but a final render refuses it.

To use other artwork, run `npm run art -- <video> <scene>/<plane> <image>`. It fits the image to size, checks it, saves it as WebP and removes the placeholder.

## Pipeline

```
verified Sinhala script ──┬─> voice: human recording or named AI voice
                          │            │
                          └─> proportional word alignment <┘
                                       │
              scene plan ──> Remotion 4 composition ──> 9:16 master
                 │                                          │
                 ├─ 2.5D painterly engine                   ├─ Shorts thumbnail
                 └─ @remotion/three (restricted)            └─ TikTok thumbnail
```

## 1. Rendering: Remotion 4

Every video is a Remotion 4 composition at 1080x1920. Colours, safe zones and caption settings come from `brand/brand-config.json`. Compositions must not hard-code them.

### Which engine draws what

| Subject | Engine |
|---|---|
| Glowing particle or glass science: cells, atoms, fields, light | `@remotion/three` |
| Clean geometric mechanical cutaways: valves, pumps, engines, sluices | `@remotion/three` |
| Real landmarks, heritage sites, nature, animals, people | Painterly 2.5D parallax |
| Anything else | Painterly 2.5D parallax |

**3D is the exception.** If a subject is a real place or a living thing, it is never modelled in Three.js.

### Painterly 2.5D engine

- Each scene is a stack of painted planes: background, midground, subject, foreground, atmosphere.
- A virtual camera moves slowly, and each plane shifts in proportion to its depth.
- Planes are painted 15% past every edge (1404x2496). The plan is refused if a camera move would still expose an edge.
- Motion is driven by the Remotion frame number, never by wall-clock time, so renders repeat exactly.

## 2. Voice: human or AI, always declared

The studio began as human voice only. The owner later chose to allow AI Sinhala voices as well.

| `voice.provider` | Voice | Also needed |
|---|---|---|
| `external` | A human recording saved as `media/voice.wav` | Nothing |
| `gemini` | Google `gemini-3.8-flash-tts` | `name`, optional `style`, and `GEMINI_API_KEY` |
| `elevenlabs` | ElevenLabs `eleven_v4` | `name` (a voice id), and `ELEVENLABS_API_KEY` |

- An AI voice is sent the approved script word for word, in one take.
- `--provider` must repeat what the plan says, so a video never gets a different kind of voice by accident.
- There is no fallback. If the voice file is missing, the build stops.
- Listen to every AI take in full. The timing checks notice skipped or repeated sentences, not mispronounced words.
- Turn on the platform's AI-content label when posting.

## 3. Captions: exact script, no transcription

`faster-whisper` is bypassed. The verified script is the only source of caption text, so captions cannot contain recognition errors.

1. Take the verified script and the finished recording.
2. Give each word a share of the speech time in proportion to its length.
3. Measure length in **written letters**, not code points. `ක්‍රි` is one letter made of five code points. JavaScript's own `Intl.Segmenter` wrongly splits it in two, so `src/captions/clusters.ts` rejoins it.
4. Keep zero-width joiners (U+200D) intact at every step. Removing one breaks රකාරාංශය and යංසය.
5. Each video may set `captionFont` to any font id in `brand/brand-config.json`. If it sets none, the default is `gemunu-800`.
6. Highlight whole words only. Never split a word into separately styled letters.

**Known risk: drift.** Proportional timing assumes a steady pace, and people pause. So `src/captions/align.ts` times each sentence separately:

- ffmpeg finds the pauses, and each sentence is pinned to one.
- Words share only the time spent speaking. Breaths inside a sentence are skipped.
- A sentence read more than 1.5x faster or slower than the typical one stops the build and is named. This usually means the recording and script differ.
- A less certain match prints a warning to check by ear.
- `"anchors": { "4": 12.6 }` under `voice` in the plan pins sentence 4 to an exact second.

## 4. Thumbnails: two per video

Every video ships two 1080x1920 thumbnails, because the platforms cover different areas.

| Output | Rule |
|---|---|
| YouTube Shorts | Title and subject clear of the lower overlay area |
| TikTok | Title and subject clear of the right 22% and bottom 28% |

## 5. Sound

- `ticking-doomsday` music is banned. It must not appear in the music library, presets or defaults.
- Music is placed relative to the voice, 18 dB under it by default (`gainDb`), and dips further whenever the voice speaks. Loud and quiet tracks therefore end up alike.
- A track shorter than the video repeats, with a warning to check the join by ear.
- The mix is brought to -14 LUFS with one fixed gain and a peak limiter, so pauses stay quiet. A final whose peaks pass -1 dB is refused.

## 6. Isolation

This repository stands alone. It carries no names, watermarks, assets or code from any other brand.

## Fixed rules

| Rule | How it is enforced |
|---|---|
| The kind of voice is declared | AI voices must be named in the plan, and `--provider` must match it |
| No `faster-whisper` | Not a dependency |
| Captions equal the script | Joined caption words are compared with the script on every run |
| Captions stay readable | Every caption group is rendered and measured against the TikTok-safe area |
| No borrowed glyphs | The chosen font must contain every letter in the script |
| Three.js only for the two allowed subjects | Each 3D scene must declare its purpose |
| No `ticking-doomsday` music | Any file name containing it is refused |
| No placeholder art in a final | The final render lists the missing planes and stops |
| Two thumbnails | Both are rendered with every final video |
