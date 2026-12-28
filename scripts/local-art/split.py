"""Cuts whole paintings into parallax planes by depth. See README.md."""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np
import torch
from huggingface_hub import hf_hub_download
from spandrel import ModelLoader
from transformers import AutoImageProcessor, AutoModelForDepthEstimation

ROOT = Path(__file__).resolve().parents[2]
W, H = 1404, 2496  # the engine's plane size

args = argparse.ArgumentParser()
args.add_argument("video")
args.add_argument("--only", help="comma-separated names")
a = args.parse_args()
config = json.loads((ROOT / "videos" / a.video / "art-prompts.json").read_text())["paintings"]
art = ROOT / "out" / a.video / "art"


def enlarge(picture, name):
    """Real-ESRGAN in overlapping tiles, kept beside the painting for the next run."""
    kept = art / f"{name}-large.png"
    if kept.exists() and kept.stat().st_mtime > (art / f"{name}.png").stat().st_mtime:
        return cv2.imread(str(kept))
    model = ModelLoader().load_from_file(hf_hub_download("ai-forever/Real-ESRGAN", "RealESRGAN_x2.pth")).eval().model
    x = torch.from_numpy(picture[:, :, ::-1].copy()).permute(2, 0, 1)[None].float() / 255
    size, pad, scale = 256, 16, 2
    h, w = x.shape[2:]
    big = torch.zeros(3, h * scale, w * scale)
    padded = torch.nn.functional.pad(x, (pad, pad, pad, pad), mode="reflect")
    with torch.no_grad(), torch.autocast("cpu", torch.bfloat16):
        for y in range(0, h, size):
            for z in range(0, w, size):
                th, tw = min(size, h - y), min(size, w - z)
                tile = model(padded[:, :, y : y + th + 2 * pad, z : z + tw + 2 * pad])[0].float()
                big[:, y * scale : (y + th) * scale, z * scale : (z + tw) * scale] = tile[:, pad * scale : (pad + th) * scale, pad * scale : (pad + tw) * scale]
    sharp = (big.clamp(0, 1).permute(1, 2, 0).numpy()[:, :, ::-1] * 255).astype(np.uint8)
    out = cv2.addWeighted(cv2.resize(sharp, (W, H), interpolation=cv2.INTER_AREA if sharp.shape[1] > W else cv2.INTER_CUBIC), 0.65,
                          cv2.resize(picture, (W, H), interpolation=cv2.INTER_LANCZOS4), 0.35, 0)
    cv2.imwrite(str(kept), out)
    return out


def brush(picture, radius=8, sharp=9.0):
    """Lays paint in short, crisp dabs: a smooth eight-sector Kuwahara filter, then a hint of bristle and canvas."""
    img = picture.astype(np.float32) / 255
    y, x = np.mgrid[-radius : radius + 1, -radius : radius + 1].astype(np.float32)
    soft = np.exp(-(x**2 + y**2) / (2 * (radius * 0.5) ** 2))
    angle = np.arctan2(y, x)
    top, bottom = np.zeros_like(img), np.zeros(img.shape[:2], np.float32)
    for k in range(8):
        turn = np.abs(np.angle(np.exp(1j * (angle - k * np.pi / 4))))
        kernel = (soft * np.clip(1.25 - turn / (np.pi / 8), 0, 1)).astype(np.float32)
        kernel[radius, radius] = soft[radius, radius] / 8
        kernel /= kernel.sum()
        mean = cv2.filter2D(img, -1, kernel, borderType=cv2.BORDER_REFLECT)
        spread = np.maximum(cv2.filter2D(img * img, -1, kernel, borderType=cv2.BORDER_REFLECT) - mean * mean, 0).sum(2)
        weight = 1 / (1e-4 + np.sqrt(spread)) ** sharp
        weight /= 1e30
        top += mean * weight[..., None]
        bottom += weight
    paint = top / bottom[..., None]
    # Bristle marks follow the picture's own contours.
    grey = cv2.GaussianBlur(cv2.cvtColor(paint, cv2.COLOR_BGR2GRAY), (0, 0), 4)
    gx, gy = cv2.Sobel(grey, cv2.CV_32F, 1, 0), cv2.Sobel(grey, cv2.CV_32F, 0, 1)
    size = np.sqrt(gx**2 + gy**2) + 1e-5
    flow_x, flow_y = cv2.GaussianBlur(-gy / size, (0, 0), 6), cv2.GaussianBlur(gx / size, (0, 0), 6)
    rough = np.random.default_rng(4).normal(0, 1, img.shape[:2]).astype(np.float32)
    rows, cols = np.mgrid[0 : img.shape[0], 0 : img.shape[1]].astype(np.float32)
    streak = sum(cv2.remap(rough, cols + flow_x * t, rows + flow_y * t, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT) for t in range(-9, 10, 2)) / 10
    out = paint * 0.88 + img * 0.12 + streak[..., None] * 0.028 * (0.35 + paint)
    return (np.clip(out, 0, 1) * 255).astype(np.uint8)


def depth_of(big):
    """0 is farthest, 1 nearest, with edges snapped to the painting's own edges."""
    repo = "depth-anything/Depth-Anything-V2-Small-hf"
    read, model = AutoImageProcessor.from_pretrained(repo), AutoModelForDepthEstimation.from_pretrained(repo)
    small = cv2.cvtColor(cv2.resize(big, (756, 1344), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB)
    with torch.no_grad():
        d = model(**read(images=small, return_tensors="pt", do_resize=False)).predicted_depth[0].numpy()
    d = cv2.resize(d, (W, H), interpolation=cv2.INTER_CUBIC)
    # Zero is the sky along the top, so the cuts mean the same in every painting.
    sky = np.percentile(d[: H // 12], 90)
    d = np.clip((d - sky) / (d.max() - sky), 0, 1)
    guide = cv2.cvtColor(big, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
    box = lambda v: cv2.blur(v, (17, 17))
    mg, md = box(guide), box(d)
    k = (box(guide * d) - mg * md) / (box(guide * guide) - mg * mg + 3e-4)
    return np.clip(box(k) * guide + box(md - k * mg), 0, 1)


def fill(picture, hidden):
    """Continues the picture into the hidden area, from coarse to fine."""
    known = (~hidden).astype(np.float32)[..., None]
    levels = [(picture.astype(np.float32) * known, known)]
    while min(levels[-1][1].shape[:2]) > 4:
        c, k = (cv2.pyrDown(v) for v in levels[-1])
        levels.append((c, k[..., None] if k.ndim == 2 else k))
    out = levels[-1][0] / np.maximum(levels[-1][1], 1e-4)
    for c, k in reversed(levels[:-1]):
        up = cv2.pyrUp(out, dstsize=(c.shape[1], c.shape[0]))
        out = c + up * (1 - k) if k is levels[0][1] else np.where(k > 1e-3, c / np.maximum(k, 1e-3) * np.minimum(k * 4, 1) + up * (1 - np.minimum(k * 4, 1)), up)
    grain = np.random.default_rng(1).normal(0, 2.2, (H // 2, W // 2, 1)).astype(np.float32)
    return np.where(hidden[..., None], out + cv2.resize(grain, (W, H))[..., None], picture)


def land(picture, line, start):
    """Rock and trees that stand against the sea or sky: darker or warmer than both."""
    soft = cv2.GaussianBlur(picture, (0, 0), 1.2).astype(np.float32)
    mask = (~((soft[..., 0] - soft[..., 2] > 4) & (soft.mean(2) > 50))).astype(np.uint8)
    mask[:, : int(W * start)] = 0
    mask[: line - 170] = 0
    for value, least in ((0, 2500), (1, 1500)):
        _, label, stats, _ = cv2.connectedComponentsWithStats((mask == value).astype(np.uint8))
        mask[np.isin(label, [i for i in range(1, len(stats)) if stats[i, 4] < least])] = 1 - value
    return mask.astype(bool)


def save(name, spec, plane, colour, alpha):
    """Writes one plane, after the small changes of layout that a painting may need."""
    colour, alpha = colour.astype(np.float32), alpha.astype(np.float32)
    subject = spec.get("subject")
    if subject and subject["plane"] == plane:
        # Animals above their own foot line are lifted off the ground and made smaller.
        foot, k = int(H * subject["foot"]), subject["scale"]
        rows = np.arange(H, dtype=np.float32)[:, None]
        tufts = np.random.default_rng(3).normal(0, 1, (1, W)).astype(np.float32)
        tufts = cv2.GaussianBlur(tufts, (0, 0), 2.6)[0] * 14 + cv2.GaussianBlur(tufts, (0, 0), 24)[0] * 60
        ground = np.clip((rows - foot + tufts[None]) / 16 + 0.5, 0, 1)
        body = alpha * np.clip((foot + 16 - rows) / 14 + 0.5, 0, 1)
        # Around their legs, depth also catches the ground, so only the dark animal is kept.
        light = cv2.GaussianBlur(colour, (0, 0), 0.6).mean(2) - np.clip((foot - rows) / 90, 0, 1) * 16
        legs = np.clip((rows - foot + H * 0.044) / 24, 0, 1)
        body = body * (1 - legs * ramp(light, subject["dark"], 9))
        move = np.float32([[k, 0, W / 2 * (1 - k)], [0, k, foot * (1 - k)]])
        small = cv2.warpAffine(np.dstack([colour, body]), move, (W, H), flags=cv2.INTER_AREA)
        over = small[..., 3]
        base = fill(np.clip(colour, 0, 255).astype(np.uint8), rows.repeat(W, 1) < foot + 18)
        colour = base * (1 - over[..., None]) + small[..., :3] * over[..., None]
        alpha = np.maximum(alpha * ground, over)
    move = spec.get("shift", {}).get(plane)
    if move:
        # The gap that a moved picture leaves is filled with its own mirror image.
        by = np.float32([[1, 0, move[0]], [0, 1, move[1]]])
        colour, alpha = (cv2.warpAffine(v, by, (W, H), borderMode=cv2.BORDER_REFLECT) for v in (colour, alpha))
    haze = spec.get("haze", {}).get(plane)
    if haze:
        # Sinks a plane into mist: its own light and dark, but the mist's colour.
        grey = colour.mean(2, keepdims=True) * 0.55 + 46
        misty = grey / 75 * np.float32(haze["bgr"])
        colour = colour * (1 - haze["amount"]) + misty * haze["amount"]
    tint = spec.get("tint", {}).get(plane)
    if tint:
        # Cools the top of the plane, fading out by the given height.
        amount = np.clip(1 - np.arange(H, dtype=np.float32) / (H * tint["until"]), 0, 1)[:, None, None] ** 0.8
        colour = colour * (1 - amount + amount * np.float32(tint["bgr"]))
    cv2.imwrite(str(art / name / f"{plane}.png"), np.dstack([np.clip(colour, 0, 255), alpha * 255]).astype(np.uint8))


ramp = lambda v, mid, soft: np.clip((v - mid) / (2 * soft) + 0.5, 0, 1)
grow = lambda m, r: cv2.dilate(m.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))).astype(bool)

for name, spec in config.items():
    if a.only and name not in a.only.split(","):
        continue
    crisp = enlarge(cv2.imread(str(art / f"{name}.png")), name)
    big = brush(crisp)
    cv2.imwrite(str(art / f"{name}-painted.png"), big)
    if "planes" not in spec:
        continue
    depth = depth_of(big)
    cv2.imwrite(str(art / f"{name}-depth.png"), (depth * 255).astype(np.uint8))
    (art / name).mkdir(exist_ok=True)
    # planes: far to near, each with the depth it starts at. "birds" lifts small
    # shapes off the sky, and "swell" adds a low dark wave standing on the horizon.
    planes = list(spec["planes"].items())
    cuts = [(n, v) for n, v in planes if not isinstance(v, str)]
    sky_edge = cuts[1][1]
    if "horizon" in spec and "landFrom" not in spec:
        # A hazy horizon: the ground is parted from the sky by a soft row instead.
        line = int(H * spec["horizon"])
        depth[line:] = np.maximum(depth[line:], sky_edge * 1.5)
        depth[:line] = np.where(depth[:line] > cuts[2][1], depth[:line], 0)
    elif "horizon" in spec:
        # Open sea is as far away as the sky, so depth alone cannot part them.
        line = int(H * spec["horizon"])
        solid = land(big, line, spec["landFrom"])
        far = 1 - cv2.GaussianBlur(solid.astype(np.float32), (0, 0), 1)
        depth[line:] = np.maximum(depth[line:], sky_edge + 0.03)
        depth[:line] = np.where(solid[:line], np.maximum(depth[:line], sky_edge + 0.05), 0)
    speck = np.zeros((H, W), np.float32)
    if any(v == "birds" for _, v in planes):
        # Brushwork smears shapes this small, so birds come from the picture before it.
        contrast = np.abs(crisp.astype(np.float32) - cv2.medianBlur(crisp, 61).astype(np.float32)).max(2)
        clear = (~grow(depth > sky_edge, 12)).astype(np.float32)
        clear[int(H * spec.get("birdsAbove", 0.4)) :] = 0
        speck = ramp(cv2.GaussianBlur(contrast, (0, 0), 0.8), 13, 5) * clear
    for i, (n, start) in enumerate(cuts):
        hidden = grow(depth > cuts[i + 1][1], 9) if i + 1 < len(cuts) else np.zeros((H, W), bool)
        if i == 0:
            hidden |= grow(speck > 0.08, 7) | grow(depth > cuts[1][1] * 0.6, 14)
        colour = np.clip(fill(big, hidden), 0, 255)
        alpha = np.ones((H, W)) if i == 0 else ramp(cv2.erode(depth, np.ones((3, 3))), start, min(0.018, start * 0.45))
        if i == 1 and "horizon" in spec and "landFrom" not in spec:
            alpha = np.repeat(ramp(np.arange(H, dtype=np.float32), line, 0.012 * H)[:, None], W, 1)
        dark = spec.get("matte", {})
        if dark.get("plane") == n:
            # Leaves and branches against a bright sky are cut out by their darkness.
            top = int(H * dark["above"])
            light = cv2.GaussianBlur(big, (0, 0), 0.7).astype(np.float32).mean(2)[:top]
            alpha[:top] = np.minimum(grow(depth[:top] > start * 0.6, 12), 1 - ramp(light, dark["light"], 16))
        if i == 1 and any(v == "swell" for _, v in planes):
            # Far water fades out toward the horizon, so the wave behind has no hard foot.
            fade = np.clip((np.arange(H, dtype=np.float32) - line) / 90, 0, 1)[:, None]
            alpha = alpha * (1 - far * (1 - fade * fade * (3 - 2 * fade)))
        save(name, spec, n, colour, alpha)
    for n in (n for n, v in planes if v == "swell"):
        x = np.arange(W, dtype=np.float32)
        rows = np.arange(H, dtype=np.float32)[:, None]
        chop = cv2.GaussianBlur(np.random.default_rng(7).normal(0, 1, (1, W)).astype(np.float32), (0, 0), 16)[0]
        rise = 30 + 6 * np.sin(x / 420 + 0.4) + 2.5 * np.sin(x / 150) + chop * 8
        body = ramp(rows, line - rise[None, :], 2.2) * (rows < line + 140)
        # The wave wears the sea's own paint: darkest at its face, the sea's colour at its foot.
        water = cv2.GaussianBlur(big[line + 60 : line + 130, : int(W * 0.3)].astype(np.float32), (0, 0), 3)
        height = int(line + 140 - (line - 60))
        paint = cv2.resize(np.hstack([water, water[:, ::-1], water, water[:, ::-1]]), (W, height), interpolation=cv2.INTER_CUBIC)
        sea = np.zeros((H, W, 3), np.float32)
        sea[line - 60 : line + 140] = paint
        deep = np.clip((rows - line + 30) / 90, 0, 1)
        sea *= (0.66 + 0.34 * deep)[..., None]
        save(name, spec, n, np.clip(sea, 0, 255), body)
    if speck.any():
        n = next(n for n, v in planes if v == "birds")
        save(name, spec, n, crisp, speck)
    print(f"split {name}: {', '.join(n for n, _ in planes)}", flush=True)
