# OMNIS Engine

Studio repository for **OMNIS** ("everything"): cinematic documentaries in natural spoken Sinhala, on any subject. History, science, psychology, engineering, crime, culture, survival and human stories.

**Status: Phase 1.** Brand identity and architecture are in place. The video engine is specified but not built yet.

| Where | What |
|---|---|
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | OMNIS Studio v1 specification |
| [`brand/BRAND_GUIDELINES.md`](brand/BRAND_GUIDELINES.md) | Logo, colour, safe-zone, watermark and type rules |
| [`brand/brand-config.json`](brand/brand-config.json) | The same rules as machine-readable tokens |
| [`brand/omnis-brand-sheet.png`](brand/omnis-brand-sheet.png) | The official logo (B) and the two reference concepts |
| [`brand/exports/`](brand/exports) | Production files: logo, mark, avatar, banner, watermark |
| [`brand/sinhala-caption-preview.png`](brand/sinhala-caption-preview.png) | Sinhala caption font comparison |

## Rebuild the brand assets

Needs Node 20 or later and Playwright's Chromium (`npx playwright install chromium`).

```bash
npm ci
```

```bash
npm run brand
```

This rebuilds every SVG and PNG from `brand/brand-config.json`. It exits with an error if any size is wrong, a Sinhala line falls back to another font, text overlaps, or anything leaves its safe zone. Fonts are bundled, so no network is needed.

## Fonts

Files in `brand/fonts/` are under the SIL Open Font License 1.1. Each family's licence sits beside it.
