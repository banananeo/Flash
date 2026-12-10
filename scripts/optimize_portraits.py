import json
import os
import sys
from PIL import Image, ImageOps


def has_real_transparency(img: Image.Image) -> bool:
    if img.mode not in ("RGBA", "LA", "PA"):
        return False
    rgba = img.convert("RGBA")
    alpha = rgba.getchannel("A")
    # Check corners + overall transparent pixel ratio
    w, h = rgba.size
    corners = [
        alpha.getpixel((0, 0)),
        alpha.getpixel((w - 1, 0)),
        alpha.getpixel((0, h - 1)),
        alpha.getpixel((w - 1, h - 1)),
    ]
    transparent_corners = sum(1 for c in corners if c < 30)
    if transparent_corners >= 2:
        return True
    hist = alpha.histogram()
    total = w * h
    trans = sum(hist[:30])
    return (trans / max(1, total)) > 0.08


def trim_transparent_padding(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA")
    bbox = rgba.getbbox()
    if not bbox:
        return rgba
    x0, y0, x1, y1 = bbox
    # Keep a tiny top margin (4%) so heads aren't cramped at the top edge
    h = y1 - y0
    y0 = max(0, y0 - int(h * 0.04))
    return rgba.crop((x0, y0, x1, y1))


def process_one(raw_path: str, out_path: str):
    with Image.open(raw_path) as im:
        im = ImageOps.exif_transpose(im)
        is_cutout = has_real_transparency(im)
        if is_cutout:
            im = trim_transparent_padding(im)
            im.thumbnail((420, 420), Image.Resampling.LANCZOS)
            im.save(out_path, "WEBP", quality=84, method=5, lossless=False)
            w, h = im.size
            return {"kind": "cutout", "width": w, "height": h}
        else:
            rgb = im.convert("RGB")
            rgb.thumbnail((420, 420), Image.Resampling.LANCZOS)
            rgb.save(out_path, "WEBP", quality=84, method=5)
            w, h = rgb.size
            return {"kind": "photo", "width": w, "height": h}


def main():
    # Reads JSON list of {slug, rawPath, outPath} from stdin, writes JSON results to stdout
    jobs = json.loads(sys.stdin.read())
    results = {}
    for job in jobs:
        slug = job["slug"]
        try:
            meta = process_one(job["rawPath"], job["outPath"])
            meta["bytes"] = os.path.getsize(job["outPath"])
            results[slug] = meta
        except Exception as exc:
            results[slug] = {"error": str(exc)}
    print(json.dumps(results))


if __name__ == "__main__":
    main()
