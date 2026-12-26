# OMNIS brand guidelines

**Caption font:** Gemunu Libre 800 by default, and any of the four bundled fonts can be chosen per video. **Logo:** Concept B, The Monolith Split. Machine-readable values live in [`brand-config.json`](brand-config.json).

## Official logo

The OMNIS logo is **The Monolith Split**. Use these files for all published work:

| File in `exports/` | Use |
|---|---|
| `omnis-logo.svg`, `omnis-logo-on-light.svg` | Full logo on dark or light backgrounds |
| `omnis-mark.svg`, `omnis-mark-on-light.svg` | The O alone |
| `omnis-avatar-1080.png` | Profile picture on every platform |
| `omnis-youtube-banner-2560x1440.png` | YouTube channel banner |
| `omnis-watermark.svg`, `omnis-watermark.png` | Video watermark |

## Logo concepts

Concepts A and C are kept for reference only. Do not publish them.

| | A: The Aperture O | B: The Monolith Split (official) | C: Editorial Wordmark + Micro-Dot |
|---|---|---|---|
| Idea | A thick wall bored off-axis, with light on its inner lip | One O seen on two planes at once | A tilted editorial O whose thinnest point is a copper dot |
| Lockup | Mark beside the wordmark | Mark is the O of the wordmark | Mark is the O of the wordmark |
| Dark | Deep Obsidian `#0A0B0E` | Void Charcoal `#0D0F14` | Pure Carbon `#08090C` |
| Light | Warm Platinum `#F2EFE9` | Crisp Bone White `#F5F7FA` | Alabaster `#FFFFFF` |
| Accent | Burnished Gold `#D4A853` | Electric Amber `#F59E0B` | Terracotta Copper `#E06D44` |

### Files per concept

- `concepts/concept-{a,b,c}-logo.svg`: full logo for dark backgrounds
- `concepts/concept-{a,b,c}-logo-on-light.svg`: full logo for light backgrounds
- `concepts/concept-{a,b,c}-mark.svg` and `-mark-on-light.svg`: the O alone
- `concepts/concept-{a,b,c}-avatar-1080.png`: profile picture, safe in a circular crop

### Rules

- Leave clear space around the logo of at least half the height of the O.
- Below 120px wide, use the mark alone. Do not use the mark below 24px.
- Do not recolour, rotate, stretch, outline or add effects.
- Accents are for graphics, not small text on light backgrounds, where their contrast is too low.

## Safe zones

### Vertical video, 1080x1920

| Zone | Size | Pixels |
|---|---|---|
| TikTok right rail, keep clear | right 22% | x beyond 842 |
| TikTok caption area, keep clear | bottom 28% | y beyond 1382 |
| **Usable area** | | x 0-842, y 0-1382 |

Captions, faces and key details stay inside the usable area. Keep a further 20px gutter, because the caption outline adds width.

### YouTube banner, 2560x1440

The logo and tagline stay inside the central **1546x423** area: x 507-2053, y 508.5-931.5. Everything outside is background only. Tagline: `සියල්ල`.

## Watermark

- **Position:** top-left, at x 64, y 176, 84px high on a 1080x1920 frame.
- **Why there:** it sits below the platform's top tabs and away from the right-hand buttons.
- **Look:** one colour at 60% opacity, already built into the files. Do not lower it again.
- **Bright scenes:** add a soft dark shadow behind it when compositing.
- **Motion:** none. No pulsing, spinning or moving between corners.
- **Files:** `exports/omnis-watermark.svg` and the transparent `exports/omnis-watermark.png`.

## Sinhala typography

All four fonts are in use. Pick one per video by its id. If a video names none, it gets the default.

| Font | Id | Character |
|---|---|---|
| **Gemunu Libre 800 (default)** | `gemunu-800` | Boldest and most distinctive. Also the default for thumbnail titles |
| Gemunu Libre 700 | `gemunu-700` | Same shapes, slightly lighter and more open |
| Yaldevi 700 | `yaldevi-700` | Conjuncts stay the most open at phone size, and it is the narrowest |
| Noto Sans Sinhala 800 | `noto-800` | Very clear and neutral, but the widest, so fewer words fit per line |

- Use one caption font for the whole of a video. Never mix them.
- Gemunu Libre 800 fills in on dense conjuncts such as ක්‍රි and ශ්‍රී when small. Show a few words at a time so it can run larger than the 70px used in the comparison image.

### Caption style

- White text, with the active word in `#F59E0B`.
- 6px black outline with rounded corners, plus a soft shadow.
- Build the outline from hard text-shadows. Chromium's `-webkit-text-stroke` leaves spikes on letters such as ර් and ණ.
- Letter-spacing is always 0. Sinhala letters are shaped together, and spacing pulls them apart.
- Font sizes differ between families on purpose. The values in `brand-config.json` give every font the same drawn height.
- Line height is 90px on every font at those sizes, so ඉස්පිල්ල and පාපිල්ල never collide between lines.

### Never

- Strip zero-width joiners (U+200D) from Sinhala text.
- Style part of a word separately.
- Let a missing font fall back silently. The brand build fails if that happens.
