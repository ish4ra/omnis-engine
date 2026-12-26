# Design archive

Every earlier version of the `සියල්ල` tagline. Nothing here is the current design. The current one, **Cut Stone**, is in [`../exports/`](../exports).

| Folder | What it holds |
|---|---|
| `banners-ring/` | **Split Ring**, small: finished banners for YouTube, Facebook, X and TikTok |
| `banners-line/` | **One Line**, small: the same four banners |
| `3-drawn-large/` | The first drawings, as wide as `OMNIS`: comparison card, vector files and the code that draws them |
| `2-font-taglines/` | The font versions (Abhaya Libre with amber lines, Gemunu Libre, pill badge) and their finished banners |
| `1-first-tagline/` | The first YouTube banner and profile picture |
| `fonts/` | The fonts the old taglines used, with their licences |

Vector files of all three small designs, for dark and light backgrounds, are in [`../concepts/`](../concepts) as `siyalla-ring`, `siyalla-line` and `siyalla-stone`.

## Go back to another small design

1. In `brand/brand-config.json`, change `identity.tagline.treatment` to `ring`, `line` or `stone`.
2. Run `npm run brand`. Every banner is redrawn.

To refresh one design's spare banners without changing the official one, run `npm run brand:social -- ring`.

## Go back to an older version

The finished images here can be uploaded as they are. The complete project at each stage is also in the git history of `main`:

| Commit | Stage |
|---|---|
| `f501e5f` | First tagline |
| `f7c170c` | Font taglines |
| `05a7af2` | Large drawings |
| `8edb50d` | Small drawings, before the choice |
