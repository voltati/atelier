#!/usr/bin/env python3
"""Standalone pure-Pillow responsive WebP & Open Graph image generator for /atelier.

Zero ImageMagick dependency. Auto-orients EXIF, strips metadata, and writes responsive
WebP variants (480 / 800 / 1200 px wide, without upscaling) or a 1200x630 cover-cropped og.jpg.

Usage:
  python3 scripts/prep-images.py <src> <out-dir>/<slug> [--ratio 4:3] [--widths 480,800,1200] [--quality 80]
  python3 scripts/prep-images.py <src> <site-dir>/og.jpg --og
"""
import argparse
from pathlib import Path
from PIL import Image, ImageOps


def center_crop_ratio(im: Image.Image, rw: float, rh: float, focus) -> Image.Image:
    w, h = im.size
    target = rw / rh
    cur = w / h
    if abs(cur - target) < 0.01:
        return im
    if cur > target:
        nw = max(1, int(round(h * target)))
        x0 = min(w-nw, max(0, round(w*focus[0]-nw/2)))
        return im.crop((x0, 0, x0 + nw, h))
    nh = max(1, int(round(w / target)))
    y0 = min(h-nh, max(0, round(h*focus[1]-nh/2)))
    return im.crop((0, y0, w, y0 + nh))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("src", help="Source image path (e.g. SITE/img/src/photo.jpg)")
    ap.add_argument("dest", help="Output stem (SITE/img/hero) or og.jpg path with --og")
    ap.add_argument("--ratio", default="", help="Optional aspect ratio crop, e.g. 16:9, 4:3, 3:4, 1:1")
    ap.add_argument("--widths", default="480,800,1200", help="Comma-separated responsive widths")
    ap.add_argument("--quality", type=int, default=80, help="WebP/JPEG quality (default 80)")
    ap.add_argument("--og", action="store_true", help="Write 1200x630 cover-cropped JPEG for og:image")
    ap.add_argument('--focus',default='0.5,0.5')
    args = ap.parse_args()
    focus = [float(v) for v in args.focus.split(',')]
    if len(focus)!=2 or not all(0<=v<=1 for v in focus):
        ap.error('Use --focus x,y in 0..1')

    im = ImageOps.exif_transpose(Image.open(args.src)).convert("RGB")
    dest = Path(args.dest)
    dest.parent.mkdir(parents=True, exist_ok=True)

    if args.og:
        og = ImageOps.fit(im, (1200, 630), method=Image.LANCZOS, centering=(0.5, 0.45))
        og_path = dest if dest.suffix.lower() in {".jpg", ".jpeg"} else dest.with_suffix(".jpg")
        og.save(og_path, "JPEG", quality=82, optimize=True, progressive=True)
        kb = og_path.stat().st_size // 1024
        print(f"prep-images: {og_path} (1200x630, {kb} KB)")
        return

    if args.ratio:
        rw, rh = (float(x) for x in args.ratio.split(":"))
        im = center_crop_ratio(im, rw, rh, focus)

    widths = [int(x) for x in args.widths.split(",") if x.strip()]
    ow, oh = im.size
    written = []
    widths = sorted({min(w, ow) for w in widths})
    for w in widths:
        out = Path(f"{dest}-{w}.webp")
        if ow > w:
            nh = max(1, int(round(oh * (w / ow))))
            resized = im.resize((w, nh), Image.LANCZOS)
        else:
            resized = im
        resized.save(out, "WEBP", quality=args.quality, method=5)
        kb = out.stat().st_size // 1024
        written.append(f"{out.name} ({resized.width}x{resized.height}, {kb} KB)")

    print(f"usable {ow}x{oh}, focus {focus}")
    print("srcset=" + ", ".join(f"{dest.name}-{w}.webp {w}w" for w in widths))
    print("prep-images: " + " | ".join(written))


if __name__ == "__main__":
    main()
