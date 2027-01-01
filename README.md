# OMNIS Engine

Studio repository for **OMNIS** ("everything"): cinematic documentaries in natural spoken Sinhala, on any subject. History, science, psychology, engineering, crime, culture, survival and human stories.

**Status: Phase 2.** The brand is final and the video engine works. The pilot, `videos/bisokotuwa`, is approved. Episode 2 is `videos/ep02-yala-infrasound`. Episode 4 is `videos/ep04-viper-venom-blood`, with every scene in procedural 3D. Episode 5 is `videos/ep05-davinci-cursed-genius`, with Leonardo's machines built in the same way. Episode 6 is `videos/ep06-sleep-paralysis-brain`, on sleep paralysis, set inside a 3D glass brain and spine.

| Where | What |
|---|---|
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | How the engine works, its commands and its rules |
| [`brand/BRAND_GUIDELINES.md`](brand/BRAND_GUIDELINES.md) | Logo, colour, safe-zone, watermark and type rules |
| [`brand/brand-config.json`](brand/brand-config.json) | The same rules as machine-readable tokens |
| [`brand/omnis-brand-sheet.png`](brand/omnis-brand-sheet.png) | The official logo (B) and the two reference concepts |
| [`brand/exports/`](brand/exports) | Production files: logo, mark and watermarks |
| [`brand/exports/social/`](brand/exports/social) | Profile pictures and banners for YouTube, Facebook, X and TikTok |
| [`brand/archive/`](brand/archive) | Every earlier tagline design, with finished banners and how to switch back |
| [`brand/sinhala-caption-preview.png`](brand/sinhala-caption-preview.png) | Sinhala caption font comparison |

## Set up

Needs Node 22.18 or later, ffmpeg, and Playwright's Chromium (`npx playwright install chromium`).

```bash
npm ci
```

## Make a video

```bash
npm run omnis -- draft bisokotuwa
```

Every command and the layout of a video folder are in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

Rendering uses [Remotion](https://www.remotion.dev/license), which is free for individuals and companies of up to three people. Larger companies need a paid licence.

## Rebuild the brand assets

```bash
npm run brand
```

This rebuilds every SVG and PNG from `brand/brand-config.json`. It exits with an error if any size is wrong, a Sinhala line falls back to another font, text overlaps, or anything leaves its safe zone. Fonts are bundled, so no network is needed.

## Fonts

Files in `brand/fonts/` are under the SIL Open Font License 1.1. Each family's licence sits beside it.
