# OMNIS brand guidelines

**Two choices are still open for the owner:** the logo concept and the caption font. The recommendations are Concept B and Yaldevi 700. Machine-readable values live in [`brand-config.json`](brand-config.json).

## Logo concepts

| | A: The Aperture O | B: The Monolith Split (recommended) | C: Editorial Wordmark + Micro-Dot |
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

| Use | Font | Why |
|---|---|---|
| Captions (recommended) | Yaldevi 700 | Conjuncts stay open at phone size, and it is the narrowest of the four |
| Thumbnail titles (recommended) | Gemunu Libre 800 | Strongest character at large sizes, but dense conjuncts fill in when small |
| Caption alternative | Noto Sans Sinhala 800 | Very clear, but the widest, so fewer words fit per line |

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
