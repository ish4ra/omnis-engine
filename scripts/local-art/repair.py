"""Mends small mistakes in a painting: heals thin marks, clones paint, calms glare, or repaints one area. See README.md."""
import argparse
import time

import cv2
import numpy as np
import torch
from PIL import Image

from model import folder, paintings

args = argparse.ArgumentParser()
args.add_argument("video")
args.add_argument("--only", help="comma-separated painting names")
args.add_argument("--heal-only", action="store_true", help="skip the repainting, which needs the model")
a = args.parse_args()
config, out = paintings(a.video), folder(a.video)
config = {n: p for n, p in config.items() if {"heal", "clone", "calm", "repaint"} & set(p) and (not a.only or n in a.only.split(","))}


def heal(img, marks):
    """Each mark is a line of points plus a width, filled from the paint around it."""
    big = cv2.resize(img, None, fx=4, fy=4, interpolation=cv2.INTER_CUBIC)
    for mark in marks:
        points = (np.array(mark["points"]) * 4).astype(np.int32)
        x0, y0 = points.min(0) - 80
        x1, y1 = points.max(0) + 80
        x0, y0 = max(x0, 0), max(y0, 0)
        area = big[y0:y1, x0:x1]
        mask = np.zeros(area.shape[:2], np.uint8)
        cv2.polylines(mask, [points - [x0, y0]], False, 255, int(mark["width"] * 4), cv2.LINE_AA)
        big[y0:y1, x0:x1] = cv2.inpaint(area, (mask > 60).astype(np.uint8), 6, cv2.INPAINT_TELEA)
    return cv2.resize(big, (img.shape[1], img.shape[0]), interpolation=cv2.INTER_AREA)


def clone(img, patches):
    """Covers a shape with paint copied from beside it."""
    for patch in patches:
        mask = np.zeros(img.shape[:2], np.uint8)
        cv2.fillPoly(mask, [np.array(patch["shape"], np.int32)], 255, cv2.LINE_AA)
        soft = cv2.GaussianBlur(mask, (0, 0), 1.2)[..., None] / 255
        # Mirroring at a column keeps the join invisible; otherwise copy from a distance.
        dx, dy = patch.get("from", [0, 0])
        turn = [[-1, 0, 2 * patch["mirrorAt"]], [0, 1, 0]] if "mirrorAt" in patch else [[1, 0, -dx], [0, 1, -dy]]
        source = cv2.warpAffine(img, np.float32(turn), img.shape[1::-1], borderMode=cv2.BORDER_REFLECT)
        img = (img * (1 - soft) + source * soft).astype(np.uint8)
    return img


def calm(img, boxes):
    """Dims glaring highlights inside each box, with soft edges."""
    for x, y, w, h in boxes:
        mask = np.zeros(img.shape[:2], np.float32)
        mask[y : y + h, x : x + w] = 1
        mask = cv2.GaussianBlur(mask, (0, 0), 14)[..., None]
        soft = img.astype(np.float32)
        light = soft.max(2, keepdims=True)
        dim = soft * np.where(light > 70, (70 + (light - 70) * 0.22) / np.maximum(light, 1), 1)
        dim = dim * 0.55 + dim.mean(2, keepdims=True) * 0.45
        dim = np.where(light > 70, dim, soft)
        img = (img * (1 - mask) + dim * mask).astype(np.uint8)
    return img


areas = {} if a.heal_only else {f"{n}/{i}": r for n, p in config.items() for i, r in enumerate(p.get("repaint", []))}
if areas:
    from diffusers import ZImageInpaintPipeline

    from model import develop, load_painter, read_prompts

    embeds = read_prompts({k: r["prompt"] for k, r in areas.items()})
    pipe = load_painter(ZImageInpaintPipeline)
    # The pipeline hands over pictures in the painter's number format, not the decoder's.
    encode = pipe.vae.encode
    pipe.vae.encode = lambda x, *rest, **more: encode(x.float(), *rest, **more)
for name, spec in config.items():
    # The first painting is kept, so a repair can be run again.
    first = out / f"{name}-first.png"
    if not first.exists():
        first.write_bytes((out / f"{name}.png").read_bytes())
    img = cv2.imread(str(first))
    img = calm(clone(heal(img, spec.get("heal", [])), spec.get("clone", [])), spec.get("calm", []))
    for i, r in enumerate(spec.get("repaint", []) if areas else []):
        began = time.time()
        x, y, w, h = r["box"]
        area = img[y : y + h, x : x + w]
        mask = np.zeros((h, w), np.uint8)
        cv2.fillPoly(mask, [np.array(r["shape"], np.int32) - [x, y]], 255)
        latents = pipe(prompt_embeds=embeds[f"{name}/{i}"], image=Image.fromarray(area[..., ::-1]), mask_image=Image.fromarray(mask),
                       width=w, height=h, strength=r.get("strength", 0.8), num_inference_steps=8, guidance_scale=0.0,
                       generator=torch.Generator().manual_seed(r["seed"]), output_type="latent").images
        new = np.asarray(develop(pipe, latents))[..., ::-1].astype(np.float32)
        soft = cv2.GaussianBlur(mask, (0, 0), 6)[..., None] / 255
        img[y : y + h, x : x + w] = (area * (1 - soft) + new * soft).astype(np.uint8)
        print(f"repainted an area of {name} in {time.time() - began:.0f}s", flush=True)
    cv2.imwrite(str(out / f"{name}.png"), img)
    print(f"mended {name}", flush=True)
