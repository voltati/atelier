#!/usr/bin/env python3
"""Colours the shop already owns, read from its own photos (sign, van, awning, cups, bags, labels).

python3 palette.py --out <dir> img/src/insegna.jpg img/src/furgone.jpg ...
  --per 4     chromatic colours kept per photo (default 4)
  --crop f.jpg=x,y,w,h   read only part of a photo (pixels of the original), repeatable

Writes <out>/palette.png (each photo beside the colours found in it, then the merged list) and
<out>/palette.json. Every colour carries the photo it came from, so DESIGN.md can name the source
("--livrea: oklch(0.52 0.20 27), the van's red, foto-6"). Greys, skin and sky are reported apart:
they are rarely the brand. Whole photos report their backdrop (a yellow wall, the sky): crop
to the mark itself (the sign, the livery stripe, the cup) with --crop. Needs Pillow (python3 -m pip install --user pillow if missing).
"""
import argparse, json, math, os, sys
from PIL import Image, ImageDraw, ImageFont, ImageOps

def lin(c):
    c /= 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def oklch(rgb):
    r, g, b = (lin(v) for v in rgb)
    l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
    m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
    s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b
    l, m, s = (math.copysign(abs(v) ** (1 / 3), v) for v in (l, m, s))
    L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s
    A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s
    B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
    return L, math.hypot(A, B), (math.degrees(math.atan2(B, A)) + 360) % 360

def kind(L, C, H):
    if C < 0.035: return 'neutral'
    if 20 <= H <= 75 and C < 0.12 and 0.55 < L < 0.85: return 'skin/wood'
    if 200 <= H <= 260 and L > 0.7 and C < 0.12: return 'sky'
    return 'colour'

def colours(img, per):
    small = img.convert('RGB')
    small.thumbnail((220, 220))
    q = small.quantize(colors=24, method=Image.Quantize.MEDIANCUT)
    pal = q.getpalette()
    counts = sorted(q.getcolors(), reverse=True)
    total = sum(c for c, _ in counts)
    out = []
    for n, i in counts:
        rgb = tuple(pal[i * 3:i * 3 + 3])
        L, C, H = oklch(rgb)
        out.append({'rgb': rgb, 'hex': '#%02x%02x%02x' % rgb, 'share': round(n / total, 3),
                    'oklch': 'oklch(%.2f %.2f %.0f)' % (L, C, H), 'L': L, 'C': C, 'H': H, 'kind': kind(L, C, H)})
    chroma = [c for c in out if c['kind'] == 'colour']
    # Rank brand candidates by how saturated and how present they are.
    chroma.sort(key=lambda c: -(c['C'] ** 2 * math.sqrt(c['share'])))
    return chroma[:per], [c for c in out if c['kind'] != 'colour'][:3]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('photos', nargs='+')
    ap.add_argument('--out', required=True)
    ap.add_argument('--per', type=int, default=4)
    ap.add_argument('--crop', action='append', default=[])
    a = ap.parse_args()
    crops = {}  # several crops of one photo each become their own row (the sign AND the awning)
    for c in a.crop:
        parts = c.split('=')
        if len(parts) != 2 or not parts[0] or not parts[1]:
            ap.error('Invalid crop format (expected FILE=x,y,w,h): ' + c)
        f, box = parts
        raw = box.split(',')
        if len(raw) != 4:
            ap.error('Invalid crop box (expected 4 numbers): ' + c)
        try:
            vals = [float(v) for v in raw]
        except ValueError:
            ap.error('Invalid crop numbers: ' + c)
        if not all(map(math.isfinite, vals)):
            ap.error('Invalid crop numbers: ' + c)
        x, y, w, h = vals
        if x < 0 or y < 0 or w <= 0 or h <= 0 or (max(vals) <= 1.0 and (x + w > 1.0 + 1e-9 or y + h > 1.0 + 1e-9)):
            ap.error('Invalid crop bounds: ' + c)
        matches = [p for p in a.photos if os.path.realpath(p)==os.path.realpath(f)]
        if not matches and f == os.path.basename(f):
            matches = [p for p in a.photos if os.path.basename(p)==f]
        if len(matches)!=1:
            ap.error('Invalid or ambiguous crop '+c)
        crops.setdefault(matches[0], []).append(tuple(vals))
    os.makedirs(a.out, exist_ok=True)
    rows, merged = [], []
    jobs = []
    for p in a.photos:
        base = p
        boxes = crops.get(base) or [None]
        for k, box in enumerate(boxes):
            jobs.append((p, box, base if len(boxes) == 1 else f'{base}#{k + 1}'))
    previous = None
    evidence = {}
    for p, box, name in jobs:
        if p != previous:
            with Image.open(p) as source:
                original = ImageOps.exif_transpose(source)
            previous = p
        img = original
        evidence[name] = {'source': p, 'crop': box}
        if box:
            x, y, w, h = box
            # Support both normalized 0..1 floats and pixel coordinates
            if max(box) <= 1.0:
                iw, ih = img.size
                x, y, w, h = int(x * iw), int(y * ih), int(w * iw), int(h * ih)
            else:
                x, y, w, h = int(x), int(y), int(w), int(h)
            if min(x,y)<0 or min(w,h)<1 or x+w>img.width or y+h>img.height:
                ap.error('Crop outside oriented photo '+p)
            evidence[name]['pixels'] = [x,y,w,h]
            img = img.crop((x, y, x + w, y + h))
        chroma, rest = colours(img, a.per)
        thumb = img.convert('RGB')
        thumb.thumbnail((260,240))
        rows.append((thumb, name, chroma, rest))
        for c in chroma:
            contrib = c['C'] * math.sqrt(c['share'])
            hit = next((m for m in merged if abs(m['L'] - c['L']) < 0.06 and abs(m['C'] - c['C']) < 0.05 and min(abs(m['H'] - c['H']), 360 - abs(m['H'] - c['H'])) < 14), None)
            if hit:
                if p not in hit['from']: hit['from'].append(p)
                hit['scores'][p] = max(hit['scores'].get(p, 0.0), contrib)
                hit['score'] = sum(hit['scores'].values())
            else:
                merged.append({**c, 'from': [p], 'scores': {p: contrib}, 'score': contrib})
    merged.sort(key=lambda m: (-len(m['from']), -m['score']))
    for m in merged:
        m.pop('scores', None)
    # Board
    W, rowH, sw = 1200, 200, 120
    for offset in range(0, len(rows), 24):
        batch = rows[offset:offset+24]
        H = 60 + rowH * len(batch) + 60 + 150
        board = Image.new('RGB', (W, H), (238, 238, 238))
        d = ImageDraw.Draw(board)
        try: font = ImageFont.truetype('DejaVuSans.ttf', 14)
        except OSError: font = ImageFont.load_default()
        d.text((20, 20), 'Colours found in the shop\'s photos (brand candidates; greys, skin and sky set apart)', fill=(30, 30, 30), font=font)
        y = 60
        for img, name, chroma, rest in batch:
            t = img.convert('RGB'); t.thumbnail((260, rowH - 30)); board.paste(t, (20, y))
            d.text((20, y + t.height + 4), name[:34], fill=(60, 60, 60), font=font)
            x = 300
            for c in chroma + rest:
                d.rectangle([x, y, x + sw - 10, y + 120], fill=c['rgb'])
                d.text((x, y + 126), c['hex'], fill=(30, 30, 30), font=font)
                d.text((x, y + 144), '%d%% %s' % (round(c['share'] * 100), '' if c['kind'] == 'colour' else c['kind']), fill=(90, 90, 90), font=font)
                x += sw
                if x > W - sw: break
            y += rowH
        d.text((20, y + 20), 'Merged: most photos first (a colour seen on the sign AND the van is the brand)', fill=(30, 30, 30), font=font)
        x = 20
        for m in merged[:8]:
            d.rectangle([x, y + 50, x + 130, y + 140], fill=m['rgb'])
            d.text((x, y + 146), '%s x%d' % (m['hex'], len(m['from'])), fill=(30, 30, 30), font=font)
            x += 145
        board.save(os.path.join(a.out, 'palette.png' if not offset else f'palette-{offset//24+1}.png'))
    clean = lambda c: {k: c[k] for k in ('hex', 'oklch', 'share', 'kind')}
    json.dump({'photos': [{'file': n, **evidence[n], 'colours': [clean(c) for c in ch], 'other': [clean(c) for c in r]} for _, n, ch, r in rows],
               'merged': [{'hex': m['hex'], 'oklch': m['oklch'], 'from': m['from']} for m in merged]},
              open(os.path.join(a.out, 'palette.json'), 'w'), indent=2)
    print('palette: %d photos -> %s' % (len(rows), os.path.join(a.out, 'palette.png')))
    for m in merged[:6]: print('  %s  %s  from %s' % (m['hex'], m['oklch'], ', '.join(m['from'])))

if __name__ == '__main__':
    main()
