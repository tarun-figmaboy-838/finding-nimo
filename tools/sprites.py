"""Sprite pipeline for AI-generated sheets (Figma AI / Gemini).

1. Chroma-key the flat green (or magenta) background into real alpha, with
   soft edges and colour despill (no green fringes on outlines or glass).
2. Find every separate drawing on the sheet (connected components).
3. Crop, register frames of an animation so they do not jitter, and pack each
   character into one WebP atlas + JSON frame table.

Usage:
  python3 tools/sprites.py slice <sheet.png> <outdir> [--key green|magenta] [--min-area N] [--merge PX]
  python3 tools/sprites.py pack <spec.json>
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image


def key_alpha(rgb: np.ndarray, key: str = 'green'):
    """Return (rgba float image 0..1) with alpha from chroma distance + despill."""
    f = rgb.astype(np.float32) / 255.0
    r, g, b = f[..., 0], f[..., 1], f[..., 2]
    if key == 'green':
        spill = g - np.maximum(r, b)
    else:  # magenta
        spill = np.minimum(r, b) - g
    # alpha: fully opaque below t0 of "keyness", transparent above t1
    t0, t1 = 0.10, 0.42
    a = 1.0 - np.clip((spill - t0) / (t1 - t0), 0, 1)
    # despill: clamp the key channel so semi-transparent edges and glass lose the tint
    out = f.copy()
    if key == 'green':
        lim = np.maximum(r, b)
        out[..., 1] = np.where(g > lim, lim + (g - lim) * 0.15, g)
    else:
        lim = g
        m = np.minimum(r, b)
        excess = np.clip(m - lim, 0, None)
        out[..., 0] = r - excess * 0.85
        out[..., 2] = b - excess * 0.85
    # unpremultiply-ish brighten of semi transparent pixels is not needed for cartoon art
    rgba = np.dstack([out, a])
    return rgba


def components(alpha: np.ndarray, min_area=1500, merge=6):
    m = (alpha > 0.35).astype(np.uint8)
    if merge:
        k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (merge * 2 + 1, merge * 2 + 1))
        m = cv2.dilate(m, k)
    n, lab, stats, cent = cv2.connectedComponentsWithStats(m, 8)
    boxes = []
    for i in range(1, n):
        x, y, w, h, area = stats[i]
        if area < min_area:
            continue
        boxes.append([int(x), int(y), int(w), int(h), int(area), i])
    return boxes, lab


def order_rows(boxes, row_tol=0.5):
    """Sort boxes into reading order (rows top->bottom, then left->right)."""
    boxes = sorted(boxes, key=lambda b: b[1] + b[3] / 2)
    rows = []
    for b in boxes:
        cy = b[1] + b[3] / 2
        for row in rows:
            rc = np.mean([r[1] + r[3] / 2 for r in row])
            rh = np.mean([r[3] for r in row])
            if abs(cy - rc) < rh * row_tol:
                row.append(b)
                break
        else:
            rows.append([b])
    out = []
    for row in rows:
        out += sorted(row, key=lambda b: b[0])
    return out


def slice_sheet(sheet, outdir, key='green', min_area=1500, merge=6, pad=6):
    im = Image.open(sheet).convert('RGB')
    rgb = np.array(im)
    rgba = key_alpha(rgb, key)
    boxes, lab = components(rgba[..., 3], min_area, merge)
    boxes = order_rows(boxes)
    outdir = Path(outdir)
    outdir.mkdir(parents=True, exist_ok=True)
    H, W = rgb.shape[:2]
    meta = []
    for i, (x, y, w, h, area, li) in enumerate(boxes):
        x0, y0 = max(0, x - pad), max(0, y - pad)
        x1, y1 = min(W, x + w + pad), min(H, y + h + pad)
        crop = rgba[y0:y1, x0:x1].copy()
        # keep only pixels that belong to this component's (dilated) region
        region = (lab[y0:y1, x0:x1] == li).astype(np.float32)
        crop[..., 3] *= region
        img = Image.fromarray((np.clip(crop, 0, 1) * 255).astype(np.uint8))
        name = f'{i:02d}.png'
        img.save(outdir / name)
        meta.append({'i': i, 'file': name, 'x': x0, 'y': y0, 'w': x1 - x0, 'h': y1 - y0})
    (outdir / 'slices.json').write_text(json.dumps(meta, indent=1))
    # contact sheet for review
    thumbs = [Image.open(outdir / m['file']) for m in meta]
    if thumbs:
        th = 220
        cells = []
        for t in thumbs:
            k = th / t.height
            cells.append(t.resize((max(1, int(t.width * k)), th)))
        cw = sum(c.width for c in cells) + 20 * len(cells)
        cs = Image.new('RGBA', (min(cw, 4000), th + 40), (60, 60, 70, 255))
        xx = 10
        from PIL import ImageDraw
        d = ImageDraw.Draw(cs)
        for i, c in enumerate(cells):
            if xx + c.width > cs.width:
                break
            cs.alpha_composite(c, (xx, 30))
            d.text((xx + 4, 6), str(i), fill=(255, 255, 0, 255))
            xx += c.width + 20
        cs.convert('RGB').save(outdir / '_contact.jpg', quality=85)
    print(f'{sheet}: {len(meta)} sprites -> {outdir}')
    return meta


def register(frames, mode):
    """Compute an anchor (ax, ay) per frame so an animation does not jitter.
    mode 'feet': y = lowest opaque row, x = centroid of the upper 40% (head/torso).
    mode 'head-right': align on the right 45% (fish head when facing right).
    mode 'head-left': align on the left 45% (shark head when facing left).
    mode 'center': bbox centre.
    """
    anchors = []
    ref = None
    for im in frames:
        a = np.array(im)[..., 3].astype(np.float32) / 255
        ys, xs = np.nonzero(a > 0.5)
        if mode == 'feet':
            bottom = ys.max()
            top = ys.min()
            sel = ys < top + (bottom - top) * 0.4
            ax = xs[sel].mean()
            anchors.append((float(ax), float(bottom)))
        elif mode in ('head-right', 'head-left'):
            x0, x1 = xs.min(), xs.max()
            if mode == 'head-right':
                sel = xs > x0 + (x1 - x0) * 0.55
            else:
                sel = xs < x0 + (x1 - x0) * 0.45
            anchors.append((float(xs[sel].mean()), float(ys[sel].mean())))
        else:
            anchors.append((im.width / 2, im.height / 2))
    # refine with template matching of the anchor region against the first frame
    if mode in ('feet', 'head-right', 'head-left') and len(frames) > 1:
        g0 = np.array(frames[0].convert('L')).astype(np.float32)
        a0x, a0y = anchors[0]
        for j in range(1, len(frames)):
            gj = np.array(frames[j].convert('L')).astype(np.float32)
            ajx, ajy = anchors[j]
            # template: region around frame-0 anchor (upper body / head)
            if mode == 'feet':
                ty0 = 0
                ty1 = int(frames[0].height * 0.35)
                tx0 = int(max(0, a0x - frames[0].width * 0.3))
                tx1 = int(min(frames[0].width, a0x + frames[0].width * 0.3))
            else:
                ty0 = int(max(0, a0y - frames[0].height * 0.3))
                ty1 = int(min(frames[0].height, a0y + frames[0].height * 0.3))
                tx0 = int(max(0, a0x - frames[0].width * 0.18))
                tx1 = int(min(frames[0].width, a0x + frames[0].width * 0.18))
            tpl = g0[ty0:ty1, tx0:tx1]
            if tpl.size == 0 or tpl.shape[0] >= gj.shape[0] or tpl.shape[1] >= gj.shape[1]:
                continue
            res = cv2.matchTemplate(gj, tpl, cv2.TM_CCOEFF_NORMED)
            _, score, _, loc = cv2.minMaxLoc(res)
            if score > 0.55:
                dx = loc[0] - tx0
                if mode == 'feet':
                    anchors[j] = (a0x + dx, ajy)  # keep each frame's own feet baseline
                else:
                    dy = loc[1] - ty0
                    anchors[j] = (a0x + dx, a0y + dy)
    return anchors


def pack(spec_path):
    """spec: {"out": "public/assets/sprites/girl", "scale": 1.0, "anims": {name: {"src": dir, "frames": [i..], "anchor": mode}}}"""
    spec = json.loads(Path(spec_path).read_text())
    root = Path(spec_path).parent
    scale = spec.get('scale', 1.0)
    items = []
    for name, a in spec['anims'].items():
        src = root / a['src']
        frames = [Image.open(src / f'{i:02d}.png').convert('RGBA') for i in a['frames']]
        if a.get('flip'):
            frames = [f.transpose(Image.FLIP_LEFT_RIGHT) for f in frames]
        anchors = register(frames, a.get('anchor', 'center'))
        for k, (fr, (ax, ay)) in enumerate(zip(frames, anchors)):
            if scale != 1.0:
                fr = fr.resize((round(fr.width * scale), round(fr.height * scale)), Image.LANCZOS)
                ax, ay = ax * scale, ay * scale
            # trim fully transparent borders (keep 2px)
            bb = fr.getbbox()
            if bb:
                x0, y0 = max(0, bb[0] - 2), max(0, bb[1] - 2)
                x1, y1 = min(fr.width, bb[2] + 2), min(fr.height, bb[3] + 2)
                fr = fr.crop((x0, y0, x1, y1))
                ax -= x0
                ay -= y0
            items.append({'anim': name, 'k': k, 'img': fr, 'ax': ax, 'ay': ay})
    # shelf packing
    items.sort(key=lambda it: -it['img'].height)
    maxw = spec.get('atlasWidth', 2048)
    x = y = shelf = 0
    for it in items:
        w, h = it['img'].size
        if x + w + 2 > maxw:
            x = 0
            y += shelf + 2
            shelf = 0
        it['x'], it['y'] = x, y
        x += w + 2
        shelf = max(shelf, h)
    H = y + shelf
    atlas = Image.new('RGBA', (maxw, H), (0, 0, 0, 0))
    for it in items:
        atlas.alpha_composite(it['img'], (it['x'], it['y']))
    out = Path(spec['out'])
    out.parent.mkdir(parents=True, exist_ok=True)
    atlas.save(str(out) + '.webp', 'WEBP', quality=spec.get('quality', 88), method=6, alpha_quality=90)
    table = {'image': out.name + '.webp', 'w': maxw, 'h': H, 'anims': {}}
    for it in sorted(items, key=lambda it: (it['anim'], it['k'])):
        table['anims'].setdefault(it['anim'], []).append(
            [it['x'], it['y'], it['img'].width, it['img'].height, round(it['ax'], 1), round(it['ay'], 1)]
        )
    Path(str(out) + '.json').write_text(json.dumps(table, separators=(',', ':')))
    print(f'packed {len(items)} frames -> {out}.webp ({maxw}x{H}, {Path(str(out) + ".webp").stat().st_size // 1024} KB)')


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'slice':
        args = sys.argv[2:]
        opts = {'key': 'green', 'min_area': 1500, 'merge': 6}
        pos = []
        i = 0
        while i < len(args):
            if args[i] == '--key':
                opts['key'] = args[i + 1]; i += 2
            elif args[i] == '--min-area':
                opts['min_area'] = int(args[i + 1]); i += 2
            elif args[i] == '--merge':
                opts['merge'] = int(args[i + 1]); i += 2
            else:
                pos.append(args[i]); i += 1
        slice_sheet(pos[0], pos[1], **opts)
    elif cmd == 'pack':
        pack(sys.argv[2])
