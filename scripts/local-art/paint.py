"""Paints a video's keyframes with Z-Image-Turbo on the processor. See README.md."""
import argparse
import time

import torch

from model import develop, folder, load_painter, paintings, read_prompts

args = argparse.ArgumentParser()
args.add_argument("video")
args.add_argument("--only", help="comma-separated names, each with an optional :seed")
args.add_argument("--size", default="768x1360")
args.add_argument("--steps", type=int, default=8)
a = args.parse_args()

config, out = paintings(a.video), folder(a.video)
jobs = {name: p["seed"] for name, p in config.items()}
if a.only:
    jobs = {n: int(s) if s else config[n]["seed"] for n, _, s in (j.partition(":") for j in a.only.split(","))}
embeds = read_prompts({n: config[n]["prompt"] for n in jobs})
pipe = load_painter()
width, height = map(int, a.size.split("x"))
for name, seed in jobs.items():
    began = time.time()
    latents = pipe(prompt_embeds=embeds[name], width=width, height=height, num_inference_steps=a.steps, guidance_scale=0.0,
                   generator=torch.Generator().manual_seed(seed), output_type="latent").images
    develop(pipe, latents).save(out / f"{name}.png")
    print(f"painted {name} with seed {seed} in {time.time() - began:.0f}s", flush=True)
