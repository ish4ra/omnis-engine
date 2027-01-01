# OMNIS Studio v1 architecture

> **Status: engine built.** The pilot (`videos/bisokotuwa`) is approved. Episode 2 (`videos/ep02-yala-infrasound`) adds the first glowing science scenes, per-scene voice takes and sound effects. Episode 4 (`videos/ep04-viper-venom-blood`) is the first made entirely in 3D. Episode 5 (`videos/ep05-davinci-cursed-genius`) adds hard-surface machines. Episode 6 (`videos/ep06-sleep-paralysis-brain`) adds the glass brain and spine.

## Using it

| Command | Result |
|---|---|
| `npm run omnis -- check <video>` | Validates the plan, script, fonts and artwork |
| `npm run omnis -- draft <video>` | 720x1280 draft with a tone in place of the voice, marked DRAFT |
| `npm run speak -- <video>` | Reads the script aloud with the plan's AI voice. `--replace` overwrites an earlier take, `--only <scene>` retakes one scene |
| `npm run speak -- <video> --sample <voice> --scene <scene> --out <file>` | One scene in another voice, to compare |
| `npm run compose -- <video>` | Composes a quiet instrumental bed in code and saves it as `media/music.wav`, free of any licence. A plan may name a `preset`: `melancholic-cello`, `deep-ocean-abyss`, `minimal-heartbeat-pad` or `tragic-requiem` |
| `npm run omnis -- render <video> --provider <name>` | Final 1080x1920 video and both thumbnails |
| `npm run omnis -- thumbs <video>` | Both thumbnails only |
| `npm run omnis -- stills <video> --at 2.5,14` | Frames at those seconds: with the real voice once there is one, otherwise as a draft |
| `npm test` and `npm run typecheck` | Engine tests and type checks |

Results go to `out/<video>/`, which is not committed. A plan's `deliver` names copies to place directly in `out/`.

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

`scripts/local-art/` paints detailed keyframes on the processor with an open model and cuts them into planes, with no API key. Prompts, seeds and cuts are kept in `videos/<slug>/art-prompts.json`. See its [README](../scripts/local-art/README.md).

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

A render is split into two-second parts, with one browser for each core, and then joined without re-encoding. Frames depend only on their number, so the parts always match. Episode 5 (1,699 frames) takes about 25 minutes on four cores without a GPU.

### Which engine draws what

| Subject | Engine |
|---|---|
| Glowing particle or glass science: cells, atoms, fields, light | `@remotion/three` |
| Clean geometric mechanical cutaways: valves, pumps, engines, sluices | `@remotion/three` |
| Real landmarks, heritage sites, nature, animals, people | Painterly 2.5D parallax |
| Anything else | Painterly 2.5D parallax |

**3D is the exception.** If a subject is a real place or a living thing, it is never modelled in Three.js. The owner made one exception for episode 4: microscopic and medical anatomy (blood, vessels, proteins, organs, and the fangs that reach them) is 3D.

### Bloodstream engine

`src/engines/three/blood/` holds the scenes `blood-artery`, `blood-fangs`, `blood-enzyme`, `blood-fibrin` and `blood-organs`.

- Each scene is a `World`: it is built once, then `update(frame, frames)` places everything for that frame. Nothing is simulated step by step, because Remotion draws frames out of order.
- `organic.ts` is the one wet material, `vessel.ts` the artery wall, `cells.ts` the red cells and `implicit.ts` the sculpting tool for proteins, clot and organs.
- `Cinema.tsx` films every world: focus blur, bloom, light shafts, vignette and a filmic colour curve.
- Red cells use the measured biconcave shape. Never replace them with spheres.
- No transmission materials or shadow maps in these scenes: there is no GPU, and a 1080x1920 frame must stay near a second.

### Machine engine

`src/engines/three/davinci/` holds the scenes `davinci-codex`, `davinci-screw`, `davinci-tank`, `davinci-knight`, `davinci-parachute` and `davinci-constellation`. They use the same `World` pattern and the same `Cinema.tsx`.

- `materials.ts` makes every finish in code: bronze, brass, oak, iron, steel, linen, rope and glass, lit by a small studio to reflect.
- Each machine has a `Phase`. `uDraw` inks its blueprint lines, `uFront` sweeps it from drawing to solid, and `uGone` turns it to dust.
- `kit.ts` merges the parts of a machine by finish, so hundreds of parts cost a few draw calls. It also collects the edges that become the blueprint.
- `gears.ts` cuts real teeth. Any two wheels with the same module mesh, and `meshTurn` gives the angle that puts a tooth in a gap.
- Each machine is built by its own function (`tankModel`, `knightModel` and so on), so the last scene can use them all again.
- These scenes switch on contact shadows (`lens.ao`) and one shadow map (`world.shadows`) in `Cinema.tsx`. Both are off elsewhere.
- No portraits: never model the face of a real person.

### Neuro engine

`src/engines/three/neuro/` holds the scenes `neuro-awakening`, `neuro-switch`, `neuro-lock`, `neuro-fear` and `neuro-release`. They use the same `World` pattern and the same `Cinema.tsx`.

- `anatomy.ts` builds one body (brain, brainstem, cord, bones, nerves, rings and air) for every scene. A scene only sets its `State`, such as how far each ring has shut, so a cross-fade joins two views of the same thing.
- Each scene's camera starts where the last one ended. Keep that when you change a shot, or the join will show.
- `glass.ts` is the one glass. It draws depth first and then only the front surface, so folds stay readable without transmission materials.
- `brain.ts` sculpts the cortex, cerebellum, brainstem and amygdala, and `spine.ts` the vertebrae and discs.
- `tracts.ts` makes the nerves. Each point on a nerve knows its distance from where the signal starts, so pulses travel, stop at a ring and bounce back.
- `SNAPS` in `scenes.ts` lists when the rings shut, as shares of the scene. The `crisp-click` times in the plan must match it, and a test checks episode 6.
- No faces, figures or monsters. Fear is shown only as light and abstract tendrils.

### Painterly 2.5D engine

- Each scene is a stack of painted planes: background, midground, subject, foreground, atmosphere.
- A virtual camera moves slowly, and each plane shifts in proportion to its depth.
- Planes are painted 15% past every edge (1404x2496). The plan is refused if a camera move would still expose an edge.
- A plane may also move by itself: `travel` drifts it across the scene (birds, a herd) and `swell` lifts it slowly (the sea). The edge check includes both.
- Motion is driven by the Remotion frame number, never by wall-clock time, so renders repeat exactly.

## 2. Voice: human or AI, always declared

The studio began as human voice only. The owner later chose to allow AI Sinhala voices as well.

| `voice.provider` | Voice | Also needed |
|---|---|---|
| `external` | A human recording saved as `media/voice.wav` | Nothing |
| `gemini` | Google `gemini-3.8-flash-tts` | `name`, optional `style`, and `GEMINI_API_KEY` |
| `elevenlabs` | ElevenLabs `eleven_v4` | `name` (a voice id), and `ELEVENLABS_API_KEY` |

- An AI voice is sent the approved script word for word: in one take, or in one per scene with `"takes": "per-scene"`.
- Per-scene takes all use the same voice and style. They are levelled, trimmed and joined with a fixed pause (`sceneGap`, 0.75 s by default), so every scene's start is known exactly.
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
6. Groups hold 2-4 words, or 2-3 with `"captionMaxWords": 3`. The 2-3 setting also keeps every group on one line, so no word is left alone below another. A word is only alone if it is the whole sentence.
7. Highlight whole words only. Never split a word into separately styled letters.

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

By default both show a scene from the video. `thumbnail.art` gives each platform its own painting from `art/thumbnail/`, `thumbnail.at` picks the moment of the scene (0 to 1), and `thumbnail.watermark` shows the faint corner watermark instead of the large mark.

## 5. Sound

- Never use the same voice or music preset in two consecutive episodes. See the rotation rule in [AUDIO_FAVORITES.md](AUDIO_FAVORITES.md).
- `ticking-doomsday` music is banned. It must not appear in the music library, presets or defaults.
- Music is placed relative to the voice, 18 dB under it by default (`gainDb`), and dips further whenever the voice speaks. Loud and quiet tracks therefore end up alike.
- Scenes may list effects under `sfx`: `ocean-swell`, `dawn-breeze`, `infrasound-hum`, `earth-rumble`, `arterial-flow`, `hydraulic-hiss`, `enzyme-pulse`, `fibrin-tension`, `gear-ratchet`, `metal-clank`, `cable-snap`, `air-whoosh`, `midnight-resonance`, `crisp-click`, `dread-shimmer`. An effect tied to one moment also takes `from` (share of the scene) and `length` (seconds). They are made in code, levelled against the voice, and blended across scene changes.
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
