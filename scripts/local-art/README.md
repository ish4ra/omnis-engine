# Local painter

Paints a video's keyframes on this machine's processor with [Z-Image-Turbo](https://huggingface.co/Tongyi-MAI/Z-Image-Turbo) (Apache 2.0), then cuts them into planes for the parallax engine. It needs no API key and costs nothing. It does need about 16 GB of memory, 25 GB of disk and patience: 5-10 minutes a painting on a 4-core processor with AMX, and far longer without.

```bash
python3 -m venv .venv
```
```bash
.venv/bin/pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
```
```bash
.venv/bin/pip install -r scripts/local-art/requirements.txt
```
```bash
.venv/bin/python scripts/local-art/paint.py <video>
```
```bash
.venv/bin/python scripts/local-art/split.py <video>
```

Glibc returns memory to the system after every step, which slows painting by about a third. These settings stop that:

```bash
export MALLOC_MMAP_THRESHOLD_=4294967296 MALLOC_TRIM_THRESHOLD_=17179869184 MALLOC_TOP_PAD_=268435456 GLIBC_TUNABLES=glibc.malloc.hugetlb=1
```

Everything is set in `videos/<video>/art-prompts.json`, one entry a painting. All output goes to `out/<video>/art/`.

- `paint.py` makes whole paintings from `prompt` and `seed`. `--only 01-shore:12` paints one picture with another seed. **Look at every painting before using it.** Image models still get legs, trunks, tusks and trees wrong.
- `repair.py` mends small mistakes, in painting pixels. `heal` fills thin marks, `clone` covers a shape with paint from beside it, `calm` dims glare, and `repaint` paints one area again from its own prompt. `--heal-only` skips `repaint`, which is the slow one. The first painting is kept as `<name>-first.png`; delete it after painting that picture again.
- `split.py` enlarges the painting, adds brushwork, measures depth, cuts the planes and fills in what nearer planes were hiding. `planes` lists them from far to near with the depth each starts at, from 0 to 1. `<name>-depth.png` shows the depth.
- Then install each plane with `npm run art -- <video> <scene>/<plane> <image>`, or a thumbnail with `thumbnail/shorts` or `thumbnail/tiktok`. It checks the image first.

`split.py` also takes these, for scenes that depth alone cannot cut:

| Setting | Use |
|---|---|
| `horizon` | Row, from 0 to 1, where sea or hazy land meets the sky |
| `landFrom` | Column where rock and trees stand in front of the sea |
| `"swell"` as a plane | Adds a low dark wave along the horizon |
| `"birds"` as a plane, `birdsAbove` | Lifts small birds off the sky above that row |
| `matte` | Cuts leaves and branches out of a bright sky by their darkness |
| `subject` | Shrinks animals toward their foot line, without touching the ground |
| `shift`, `haze`, `tint` | Moves a plane, sinks it into mist, or cools the top of it |

`OMNIS_ZIMAGE` may name a folder that already holds the model: `zit/` with the parts and `zit-bf16.safetensors`.
