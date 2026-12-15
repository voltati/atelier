#!/usr/bin/env python3
"""Fast recursive visual photo triage for Phase 0 intake.
python3 triage-photos.py <srcDir> --out <outDir>

Walks <srcDir> recursively, generates
<outDir>/contact-sheet.jpg (one labeled contact sheet for single-read inspection), and prints
resolution, orientation, sharpness (normalized against image brightness so dark nocturnal photos
aren't falsely marked SOFT), and quality flags (OK / SOFT / CARD-ONLY width < 1000px / LOW-RES width < 480px).
"""
import argparse, json, math, pathlib
from PIL import Image, ImageDraw, ImageFilter, ImageOps, ImageStat


def sharpness_score(im: Image.Image) -> float:
    gray = im.convert("L")
    gray.thumbnail((600, 600))
    # Auto-contrast gently before edge detection so moody/dark nocturnal shots are scored fairly
    norm = ImageOps.autocontrast(gray, cutoff=2)
    edges = norm.filter(ImageFilter.FIND_EDGES)
    w, h = edges.size
    if w > 12 and h > 12:
        edges = edges.crop((4, 4, w - 4, h - 4))
    return round(ImageStat.Stat(edges).stddev[0], 1)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("src", help="Directory containing source photos (e.g. SITE/img/src)")
    ap.add_argument("--out", required=True, help="Output directory (e.g. SITE/_work)")
    args = ap.parse_args()

    src = pathlib.Path(args.src)
    out = pathlib.Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    exts = {".jpg", ".jpeg", ".png", ".webp", ".avif"}
    files = sorted(
        p for p in src.rglob("*")
        if p.is_file() and p.suffix.lower() in exts and not any(part.startswith(".") for part in p.relative_to(src).parts)
    )
    if not files:
        print(f"No photos in {src}")
        return

    cols, cw, ch, hdr = 4, 380, 285, 52
    per_page = 80
    report = []
    for idx, p in enumerate(files):
        rel = p.relative_to(src).as_posix()
        page, slot = divmod(idx, per_page)
        if slot == 0:
            if page:
                sheet.save(sheet_path, quality=88)
            sheet_path = out / ('contact-sheet.jpg' if not page else f'contact-sheet-{page+1}.jpg')
            rows = math.ceil(min(per_page, len(files)-idx) / cols)
            sheet = Image.new('RGB', (cols*cw,rows*(ch+hdr)),(22,20,19))
            draw = ImageDraw.Draw(sheet)
        try:
            with Image.open(p) as source:
                im = ImageOps.exif_transpose(source).convert('RGB')
        except (OSError, ValueError, Image.DecompressionBombError) as error:
            report.append({'file':rel,'verdict':'ERROR','error':str(error)})
            continue
        ow, oh = im.size
        orient = "LAND" if ow > oh * 1.08 else ("PORT" if oh > ow * 1.08 else "SQ")
        sharp = sharpness_score(im)
        flags = []
        if ow < 480:
            flags.append("LOW-RES")
        elif ow < 1000:
            flags.append("CARD-ONLY")
        if sharp < 18.0:
            flags.append("SOFT")
        verdict = "/".join(flags) if flags else "OK"

        thumb = ImageOps.contain(im, (cw - 20, ch - 16))
        r, c = divmod(slot, cols)
        x0, y0 = c * cw, r * (ch + hdr)
        sheet.paste(thumb, (x0 + (cw - thumb.width) // 2, y0 + (ch - thumb.height) // 2))
        col_txt = (232, 162, 74) if verdict == "OK" else (235, 95, 75)
        label = rel if len(rel) <= 36 else "..." + rel[-33:]
        draw.text((x0 + 10, y0 + ch + 4), label, fill=(242, 236, 225))
        draw.text((x0 + 10, y0 + ch + 22), f"{ow}x{oh} {orient} | sharp={sharp} | {verdict}", fill=col_txt)
        report.append({"file": rel, "sheet": sheet_path.name, "w": ow, "h": oh, "orient": orient, "sharpness": sharp, "verdict": verdict})

    sheet.save(sheet_path, quality=88)
    (out / "triage.json").write_text(json.dumps(report, indent=2) + "\n")
    print(f"Saved {sheet_path} ({len(report)} photos):")
    for r in report:
        if "error" in r:
            print(r["file"], r["error"])
            continue
        print(f"  [{r['verdict']:12s}] {r['file']:40s} {r['w']}x{r['h']} ({r['orient']}) sharp={r['sharpness']}")


if __name__ == "__main__":
    main()
