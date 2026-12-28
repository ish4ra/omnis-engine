"""Loads Z-Image-Turbo's two halves. They do not fit in 16 GB together, so take turns."""
import ctypes
import gc
import json
import os
from pathlib import Path

import torch
from diffusers import AutoencoderKL, FlowMatchEulerDiscreteScheduler, ZImagePipeline, ZImageTransformer2DModel
from huggingface_hub import hf_hub_download, snapshot_download
from transformers import AutoModel, AutoTokenizer

ROOT = Path(__file__).resolve().parents[2]


def paintings(video):
    return json.loads((ROOT / "videos" / video / "art-prompts.json").read_text())["paintings"]


def folder(video):
    out = ROOT / "out" / video / "art"
    out.mkdir(parents=True, exist_ok=True)
    return out


def files():
    """OMNIS_ZIMAGE may name a folder that already holds the model."""
    local = os.environ.get("OMNIS_ZIMAGE")
    if local:
        return Path(local) / "zit", str(Path(local) / "zit-bf16.safetensors")
    base = snapshot_download("Tongyi-MAI/Z-Image-Turbo", ignore_patterns=["transformer/*.safetensors", "assets/*"])
    return Path(base), hf_hub_download("Comfy-Org/z_image_turbo", "split_files/diffusion_models/z_image_turbo_bf16.safetensors")


def read_prompts(prompts):
    base, _ = files()
    text = AutoModel.from_pretrained(base / "text_encoder", dtype=torch.bfloat16)
    reader = ZImagePipeline(scheduler=None, vae=None, transformer=None, text_encoder=text, tokenizer=AutoTokenizer.from_pretrained(base / "tokenizer"))
    with torch.no_grad():
        embeds = {k: reader.encode_prompt(v, device="cpu", do_classifier_free_guidance=False)[0] for k, v in prompts.items()}
    del text, reader
    gc.collect()
    ctypes.CDLL("libc.so.6").malloc_trim(0)
    return embeds


def load_painter(pipeline=ZImagePipeline):
    base, weights = files()
    painter = ZImageTransformer2DModel.from_single_file(weights, config=str(base / "transformer"), torch_dtype=torch.bfloat16)
    vae = AutoencoderKL.from_pretrained(base / "vae", torch_dtype=torch.float32)
    vae.enable_tiling()
    scheduler = FlowMatchEulerDiscreteScheduler.from_pretrained(base / "scheduler")
    return pipeline(scheduler=scheduler, vae=vae, text_encoder=None, tokenizer=None, transformer=painter)


def develop(pipe, latents):
    with torch.no_grad():
        image = pipe.vae.decode(latents.float() / pipe.vae.config.scaling_factor + pipe.vae.config.shift_factor).sample
    return pipe.image_processor.postprocess(image, output_type="pil")[0]
