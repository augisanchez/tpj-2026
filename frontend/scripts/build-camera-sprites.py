#!/usr/bin/env python3
"""
Camera sign-off sprites (components/CameraSignoff.tsx).

Source: AI-generated sheets of one camera seen from many angles on
white (~/Downloads/Sprites). The views are in mixed order and at mixed
sizes, so this script:
  1. finds every view on a sheet (white bands split rows, then columns),
  2. takes the views listed for that sheet in camera-sprites.json, in
     that order (a turn around the camera),
  3. scales them to one height and centres them on a shared baseline in
     square cells,
  4. writes one horizontal WebP strip per camera to public/cameras/ and
     a manifest the component reads.

  python3 scripts/build-camera-sprites.py index  <sheets-dir> <out-dir>
      numbered contact sheets, for choosing the views
  python3 scripts/build-camera-sprites.py build  <sheets-dir> [review-dir]
      strips + manifest (and a review contact sheet when review-dir is given)

White stays white: the page sets the strip with mix-blend-mode: multiply,
which drops it on the site's light grounds.
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

HERE = Path(__file__).resolve().parent
PICKS = HERE / "camera-sprites.json"
OUT = HERE.parent / "public" / "cameras"

CELL = 144          # px per frame: 2x the 72px display size
PAD = 10            # px of air inside each cell
INK = 238           # anything darker than this counts as camera (not paper)
MIN_GAP = 12        # px of white that separates two views


def runs(profile, min_gap):
    """[start, end) spans where profile is True, merging gaps < min_gap."""
    spans, start, gap = [], None, 0
    for i, on in enumerate(profile):
        if on:
            if start is None:
                start = i
            gap = 0
        elif start is not None:
            gap += 1
            if gap >= min_gap:
                spans.append((start, i - gap + 1))
                start, gap = None, 0
    if start is not None:
        spans.append((start, len(profile)))
    return spans


def find_views(img):
    """Bounding boxes of each view, row by row, left to right."""
    g = ImageOps.grayscale(img)
    w, h = g.size
    px = g.load()
    step = 2  # sample every other pixel; plenty at 2752x1536
    row_on = [any(px[x, y] < INK for x in range(0, w, step)) for y in range(h)]
    boxes = []
    for y0, y1 in runs(row_on, MIN_GAP):
        if y1 - y0 < 40:
            continue
        col_on = [any(px[x, y] < INK for y in range(y0, y1, step)) for x in range(w)]
        for x0, x1 in runs(col_on, MIN_GAP):
            if x1 - x0 < 40:
                continue
            # Tighten vertically within this column span.
            ys = [y for y in range(y0, y1) if any(px[x, y] < INK for x in range(x0, x1, step))]
            boxes.append((x0, ys[0], x1, ys[-1] + 1))
    return boxes


def sheets(src):
    seen, out = set(), []
    for p in sorted(Path(src).glob("*.jp*g")):
        key = p.stat().st_size, p.read_bytes()[:4096]
        if key in seen:  # byte-identical "(1)" copies
            continue
        seen.add(key)
        out.append(p)
    return out


def sheet_id(p):
    return p.stem.replace("Gemini_Generated_Image_", "")[:6]


def index(src, out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    for p in sheets(src):
        img = Image.open(p).convert("RGB")
        boxes = find_views(img)
        d = ImageDraw.Draw(img)
        for i, b in enumerate(boxes):
            d.rectangle(b, outline=(255, 0, 0), width=4)
            d.rectangle((b[0], b[1], b[0] + 70, b[1] + 50), fill=(255, 0, 0))
            d.text((b[0] + 8, b[1] + 4), str(i), fill=(255, 255, 255), font_size=40)
        img.thumbnail((1400, 1400))
        img.save(out / f"{sheet_id(p)}.jpg", quality=80)
        print(sheet_id(p), len(boxes), "views")


def loop_of(spec):
    """
    The full turn from a half turn. `half` runs front -> back with the
    camera's front turning to the viewer's left, as view numbers from
    `index`; "m7" is view 7 mirrored (used where the sheet only has the
    other side). The way back is the same views mirrored, so the loop
    goes round. `closed: false` means the half ends before the back.
    """
    half = spec["half"]
    flip = lambda v: v[1:] if isinstance(v, str) and v.startswith("m") else f"m{v}"
    back = half[1:-1] if spec.get("closed", True) else half[1:]
    return half + [flip(v) for v in reversed(back)]


def view(img, boxes, ref):
    mirrored = isinstance(ref, str) and ref.startswith("m")
    i = int(ref[1:]) if mirrored else int(ref)
    v = img.crop(boxes[i])
    return ImageOps.mirror(v) if mirrored else v


def build(src, review=None):
    picks = json.loads(PICKS.read_text())
    OUT.mkdir(parents=True, exist_ok=True)
    by_id = {sheet_id(p): p for p in sheets(src)}
    manifest, strips = [], []
    inner = CELL - 2 * PAD
    for n, (sid, spec) in enumerate(picks.items(), start=1):
        img = Image.open(by_id[sid]).convert("RGB")
        boxes = find_views(img)
        views = [view(img, boxes, r) for r in loop_of(spec)]
        # A camera turning on its vertical axis keeps its height, so every
        # view gets the same height; the widest view sets how big that
        # can be and still fit the cell.
        widest = max(v.width / v.height for v in views)
        height = min(inner, int(inner / widest))
        strip = Image.new("RGB", (CELL * len(views), CELL), (255, 255, 255))
        for i, v in enumerate(views):
            v = v.resize((max(1, round(v.width * height / v.height)), height), Image.LANCZOS)
            # Shared centre; every camera stands on the cell's bottom
            # edge (less PAD), so the page can overlap it onto the type.
            strip.paste(v, (i * CELL + (CELL - v.width) // 2, CELL - PAD - height))
        name = f"{n:02d}.webp"
        strip.save(OUT / name, "WEBP", quality=82, method=6)
        # "top": empty px above the camera in each cell, so the page can
        # measure its spacing from the camera, not the cell.
        manifest.append({"src": f"/cameras/{name}", "frames": len(views), "cell": CELL, "top": CELL - PAD - height})
        strips.append(strip)
        print(name, sid, len(views), "frames", (OUT / name).stat().st_size // 1024, "KB")
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=1) + "\n")
    if review:
        w = max(s.width for s in strips)
        sheet = Image.new("RGB", (w, CELL * len(strips)), (242, 242, 242))
        for i, s in enumerate(strips):
            sheet.paste(s, (0, i * CELL))
        Path(review).mkdir(parents=True, exist_ok=True)
        sheet.save(Path(review) / "camera-strips.png")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "index" and len(sys.argv) == 4:
        index(sys.argv[2], sys.argv[3])
    elif cmd == "build" and len(sys.argv) in (3, 4):
        build(sys.argv[2], sys.argv[3] if len(sys.argv) == 4 else None)
    else:
        print(__doc__)
        sys.exit(1)
