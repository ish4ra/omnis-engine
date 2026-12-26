# OMNIS Studio v1 architecture

> **Status: specification.** Nothing here is implemented yet, apart from the brand assets in `brand/`.

## Pipeline

```
verified Sinhala script ──┬─> human voiceover (--provider external)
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
- Planes are painted past their visible edge, so movement never exposes a gap.
- Motion is driven by the Remotion frame number, never by wall-clock time, so renders repeat exactly.

## 2. Voice: human only

- Narration is a human Sinhala recording, passed in with `--provider external`.
- **No AI Sinhala text-to-speech**, including as a draft or fallback. If the recording is missing, the build stops.

## 3. Captions: exact script, no transcription

`faster-whisper` is bypassed. The verified script is the only source of caption text, so captions cannot contain recognition errors.

1. Take the verified script and the finished recording.
2. Give each word a share of the speech time in proportion to its length.
3. Measure length in **grapheme clusters**, not code points. `ක්‍රි` is one cluster made of five code points.
4. Keep zero-width joiners (U+200D) intact at every step. Removing one breaks රකාරාංශය and යංසය.
5. Each video may set `captionFont` to any font id in `brand/brand-config.json`. If it sets none, the default is `gemunu-800`.
6. Highlight whole words only. Never split a word into separately styled letters.

**Known risk: drift.** Proportional timing assumes a steady pace, and people pause. One proportion across a whole recording will slip out of sync. Alignment should therefore run per sentence, with each sentence anchored to silences detected in the audio.

## 4. Thumbnails: two per video

Every video ships two 1080x1920 thumbnails, because the platforms cover different areas.

| Output | Rule |
|---|---|
| YouTube Shorts | Title and subject clear of the lower overlay area |
| TikTok | Title and subject clear of the right 22% and bottom 28% |

## 5. Sound

- `ticking-doomsday` music is banned. It must not appear in the music library, presets or defaults.
- Music sits under the narration and never competes with it.

## 6. Isolation

This repository stands alone. It carries no names, watermarks, assets or code from any other brand.

## Fixed rules

| Rule | Enforcement to build |
|---|---|
| No AI Sinhala TTS | Accept only `external` as a provider |
| No `faster-whisper` | Not a dependency |
| Captions equal the script | Compare joined caption words with the script, exactly |
| Three.js only for the two allowed subjects | Scene type declared in the scene plan and validated |
| No `ticking-doomsday` music | Reject the track ID when the scene plan loads |
| Two thumbnails | Build fails if either is missing |
