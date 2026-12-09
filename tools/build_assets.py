"""Build every runtime art asset from the AI-generated sources in art-source/.

  python3 tools/sprites.py slice ...   (already run: art-source/slices/*)
  python3 tools/build_assets.py        -> public/assets/{bg,sprites,ui} + src/core/manifest.js

What it does
- Backgrounds: soil plates are softened and lowered in contrast so the tank and
  the maths always stay the focus (no busy texture behind learning content).
- Named sprites: every prop / pipe / machine / VFX / UI piece -> its own WebP.
- Character atlases (frame animation, no cut-out rigs):
  * girl: walk cycle, idle + talk + blink (face-swapped onto the idle frame so
    only the face changes), slip / flail / sit / worried poses.
  * fish: 12 expressions; swim frames generated from each expression with a
    smooth tail-wave warp, so the fish always looks identical between states.
  * shark: 7 poses, tail-wave swim frames.
"""
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SL = ROOT / 'art-source' / 'slices'
SH = ROOT / 'art-source' / 'sheets'
GEN = ROOT / 'art-source' / 'generated'
OUT = ROOT / 'public' / 'assets'
MANIFEST = {'bg': {}, 'sprites': {}, 'atlases': {}, 'ui': {}}


def save_webp(img, path, q=86):
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, 'WEBP', quality=q, method=6, alpha_quality=92)
    return path.stat().st_size


def load(group, i):
    return Image.open(SL / group / f'{i:02d}.png').convert('RGBA')


def trim(img, pad=2):
    bb = img.getbbox()
    if not bb:
        return img, (0, 0)
    x0, y0 = max(0, bb[0] - pad), max(0, bb[1] - pad)
    x1, y1 = min(img.width, bb[2] + pad), min(img.height, bb[3] + pad)
    return img.crop((x0, y0, x1, y1)), (x0, y0)


def glassify(arr):
    """Front layer of painted glass: the cyan body becomes mostly clear, highlights stay."""
    a = arr.copy()
    r, g_, b = a[..., 0], a[..., 1], a[..., 2]
    body = (g_ >= 190) & (b >= 190) & (r >= 115) & (r <= 236)
    hi = (r > 236) & (g_ > 236) & (b > 236)
    a[..., 3] = np.where(body, a[..., 3] * 0.22, np.where(hi, a[..., 3] * 0.8, a[..., 3]))
    return a


# ------------------------------------------------------------------ backgrounds
def calm_soil(src, name, contrast=0.72, toward=None, blur=1.1, bright=1.04, clean=False):
    im = Image.open(src).convert('RGB')
    if clean:
        # remove stray pale objects (marble, bone) so nothing in the soil competes with the tank
        import cv2
        rgb = np.asarray(im)
        hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
        m = ((hsv[..., 1] < 70) & (hsv[..., 2] > 120)).astype(np.uint8)
        m = cv2.dilate(m, np.ones((9, 9), np.uint8))
        im = Image.fromarray(cv2.inpaint(rgb, m * 255, 9, cv2.INPAINT_TELEA))
    a = np.asarray(im).astype(np.float32)
    mean = a.reshape(-1, 3).mean(0) if toward is None else np.array(toward, np.float32)
    a = mean + (a - mean) * contrast  # lower contrast: quiet behind the tank
    a = np.clip(a * bright, 0, 255).astype(np.uint8)
    im = Image.fromarray(a).filter(ImageFilter.GaussianBlur(blur))
    size = save_webp(im, OUT / 'bg' / f'{name}.webp', 82)
    MANIFEST['bg'][name] = [im.width, im.height]
    if name != 'soil1':
        # feathered copy: the top 40% fades in, so one stratum blends into the next
        rgba = im.convert('RGBA')
        ramp = np.clip(np.arange(im.height) / (im.height * 0.4), 0, 1)
        ramp = ramp * ramp * (3 - 2 * ramp)
        al = np.repeat((ramp * 255).astype(np.uint8)[:, None], im.width, axis=1)
        rgba.putalpha(Image.fromarray(al))
        save_webp(rgba, OUT / 'bg' / f'{name}_fade.webp', 80)
        MANIFEST['bg'][name + '_fade'] = [im.width, im.height]
    return size


def backgrounds():
    calm_soil(SH / 'soil_1_shallow.png', 'soil1', contrast=0.56, blur=1.5, clean=True)
    calm_soil(SH / 'soil_2_clay.png', 'soil2', contrast=0.54, blur=1.4)
    calm_soil(SH / 'soil_3_rock.png', 'soil3', contrast=0.56, bright=1.1, blur=1.4)
    calm_soil(SH / 'soil_4_seaside.png', 'soil4', contrast=0.54, blur=1.4)
    for name, src, q in [('bathroom', GEN / 'bathroom.png', 84), ('ocean', GEN / 'ocean.png', 84), ('sky', SH / 'map_sky.png', 80), ('earth', SH / 'map_earth.png', 80)]:
        im = Image.open(src).convert('RGB')
        if name == 'earth':
            # the painting has a flat white sky above the grass: key it out so the map's
            # own sky shows through (no white band at the horizon)
            from scipy import ndimage as nd
            a = np.array(im).astype(np.int16)
            white = (a.min(-1) > 214) & ((a.max(-1) - a.min(-1)) < 26)
            lab, _ = nd.label(white)
            top = np.setdiff1d(np.unique(lab[:3]), [0])
            sky = np.isin(lab, top)
            alpha = 1 - nd.gaussian_filter(nd.binary_dilation(sky, iterations=1).astype(np.float32), 0.8)
            im = Image.fromarray(np.dstack([np.array(im), (alpha.clip(0, 1) * 255).astype(np.uint8)]), 'RGBA')
        save_webp(im, OUT / 'bg' / f'{name}.webp', q)
        MANIFEST['bg'][name] = [im.width, im.height]


# ------------------------------------------------------------------ named sprites
NAMED = {
    'props_bath': ['toilet', 'bowl', 'duck', 'puddle', 'mat'],
    'pipe_kit': ['glass_straight', 'glass_elbow', 'metal_straight', 'metal_elbow', 'valve', 'outlet', 'spout', 'tee'],
    'machinery': ['gear_gold', 'gear_teal', 'gauge', 'needle', 'lever', 'platform', 'lift', 'floodgate', 'bolt', 'lamp_red', 'lamp_green', 'pump'],
    'vfx': ['bubble_big', 'bubble', 'bubbles', 'splash', 'droplets', 'drop', 'ripple', 'vortex', 'puff', 'sparkle', 'stream', 'waterfall', 'foam'],
    'fg_under': [None, 'roots', None, 'ferns', None, None, 'pebbles', None, None, None, None],
    'fg_ocean': ['coral', 'tube_coral', 'kelp', 'seagrass', 'rock_star', 'fish_school', 'tropical_fish', 'shells', 'ledge_outlet'],
}


# The painted elbows end one arm (the 'w' arm, pointing left) in an open mouth seen at an angle,
# which no draw order can seat on a straight pipe. Rebuild that end from the other arm's flat
# bolted collar, turned a quarter (so the light still comes from the top left): both ends then
# match and the elbow sits over the straight at every joint.
ELBOW_C = {'metal_elbow': (145, 69), 'glass_elbow': (172, 78)}  # centreline corner (pipes.js KIT.eC)


def flat_collar_ends():
    for name, (cx, cy) in ELBOW_C.items():
        path = OUT / 'sprites' / f'{name}.webp'
        a = np.array(Image.open(path).convert('RGBA'))
        h, w = a.shape[:2]
        s_len, w_len = h - cy, cx
        out = a.copy()
        seam = int(round(cx * 0.40))  # the collar and a little pipe body beyond it
        for x in range(seam + 1):
            for y in range(h):
                tx, ty = x - cx, y - cy
                sx, sy = cx + ty, cy + (-tx + (s_len - w_len))
                out[y, x] = a[sy, sx] if 0 <= sx < w and 0 <= sy < h else 0
        # blend the last few columns into the original body so no seam line shows
        f = 8
        for i, x in enumerate(range(seam - f + 1, seam + 1)):
            k = (i + 1) / (f + 1)
            out[:, x] = (out[:, x].astype(np.float32) * (1 - k) + a[:, x].astype(np.float32) * k).astype(np.uint8)
        save_webp(Image.fromarray(out), path, 92)


def named_sprites():
    for group, names in NAMED.items():
        for i, n in enumerate(names):
            if not n:
                continue
            img, _ = trim(load(group, i))
            save_webp(img, OUT / 'sprites' / f'{n}.webp')
            MANIFEST['sprites'][n] = [img.width, img.height]
    # house: keep the biggest component (house + garden), interior room is transparent
    from sprites import key_alpha, components
    rgb = np.array(Image.open(SH / 'map_house.png').convert('RGB'))
    rgba = key_alpha(rgb, 'magenta')
    boxes, lab = components(rgba[..., 3], 2000, 10)
    big = max(boxes, key=lambda b: b[4])
    mask = (lab == big[5]).astype(np.float32)
    rgba[..., 3] *= mask
    img = Image.fromarray((np.clip(rgba, 0, 1) * 255).astype(np.uint8))
    img, _ = trim(img)
    # the ground-floor room was left empty (transparent): it is the BATHROOM the fish is
    # flushed from, so paint the bathroom in (same bathroom painting the intro uses)
    from scipy import ndimage as nd
    ha = np.array(img)
    lab, n = nd.label(ha[..., 3] < 40)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])))
    holes = [i for i in range(1, n + 1) if i not in edge and (lab == i).sum() > 500]
    if holes:
        ys, xs = np.where(np.isin(lab, holes))
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        bath = Image.open(GEN / 'bathroom.png').convert('RGBA')
        bw_ = 768 * (x1 - x0 + 6) / (y1 - y0 + 6)
        bx = 300
        bath = bath.crop((bx, 0, int(bx + bw_), 768)).resize((x1 - x0 + 6, y1 - y0 + 6), Image.LANCZOS)
        under = Image.new('RGBA', img.size, (0, 0, 0, 0))
        under.paste(bath, (x0 - 3, y0 - 3))
        ha[y0:y1, x0:x1, 3] = 0  # drop the thin perspective guide lines inside the empty room
        img = Image.alpha_composite(under, Image.fromarray(ha))
        MANIFEST['houseRoom'] = [int(x0), int(y0), int(x1), int(y1)]
    save_webp(img, OUT / 'sprites' / 'house.webp')
    MANIFEST['sprites']['house'] = [img.width, img.height]
    # The toilet: flat 2D side view facing left (toilet_side.png, Figma AI / Gemini).
    # Metrics (px in the trimmed sprite): pedestal centre (waste pipe), base line, bowl water.
    from sprites import key_alpha as _k2
    src = np.array(Image.open(SH / 'toilet_side.png').convert('RGB'))
    full = Image.fromarray((np.clip(_k2(src, 'magenta'), 0, 1) * 255).astype(np.uint8))
    img, (ox, oy) = trim(full)
    save_webp(img, OUT / 'sprites' / 'toilet.webp', 90)
    MANIFEST['sprites']['toilet'] = [img.width, img.height]
    MANIFEST['toilet'] = {'pedX': 420 - ox, 'baseY': 911 - oy, 'water': [405.5 - ox, 516.5 - oy, 121, 9]}
    # inside the bowl, seen from straight above (bowl_top.png): the close-up insert shot
    bowl = Image.open(SH / 'bowl_top.png').convert('RGB')
    bowl.save(OUT / 'bg' / 'bowl_top.webp', 'WEBP', quality=84, method=6)
    MANIFEST['bg']['bowl_top'] = [bowl.width, bowl.height]
    MANIFEST['bowlTop'] = {'w': bowl.width, 'h': bowl.height, 'water': [687.5, 363.5, 226.5, 284.5]}
    # The buried tank WITH its pipes: ONE flat 2D side-view painting
    # (tank_assembly2.png, Figma AI / Gemini), used identically in every level so
    # no pipe ever moves or joins differently. Metrics measured on the painting (px).
    from sprites import key_alpha as _key
    src = np.array(Image.open(SH / 'tank_assembly2.png').convert('RGB'))
    rgba = _key(src, 'magenta')
    full = Image.fromarray((np.clip(rgba, 0, 1) * 255).astype(np.uint8))
    bb = full.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    img = full.crop((0, 0, full.width, bb[3] + 2))  # pipes run off the top/left/right edges
    # the outlet is NOT fixed: it sits at each level's target line. Keep its painted
    # wall flange as a sprite and clear the painted outlet stub from the tank.
    flange = img.crop((820, 699, 840, 822))
    save_webp(flange, OUT / 'sprites' / 'exit_flange.webp', 92)
    MANIFEST['sprites']['exit_flange'] = [flange.width, flange.height]
    painted = img  # keep the painted outlet: the straight glass texture is cut from it
    arr = np.array(img)
    arr[696:836, 822:, 3] = 0
    img = Image.fromarray(arr)
    save_webp(img, OUT / 'sprites' / 'tank.webp', 90)
    # front copy: the glass stubs become see-through glass (the fish shows inside)
    front = np.array(img).astype(np.float32)
    for (x0, y0, x1, y1) in [(322, 0, 432, 262), (826, 706, img.width, 816)]:
        front[y0:y1, x0:x1] = glassify(front[y0:y1, x0:x1])
    save_webp(Image.fromarray(front.astype(np.uint8)), OUT / 'sprites' / 'tank_front.webp', 90)
    MANIFEST['sprites']['tank'] = [img.width, img.height]
    MANIFEST['sprites']['tank_front'] = [img.width, img.height]
    MANIFEST['tank'] = {
        'interior': [278, 337, 470, 495],   # inner faces of the cut walls = exact maths area
        'inlet': [376.5, 98],               # glass fish pipe: centre x, thickness
        'fill': [670, 63],                  # metal fill pipe: centre x, thickness
        'roofTop': 259, 'socketTop': 245,
        'drain': [756, 81],                 # metal drain: centre y, thickness (leaves the left edge)
        'exit': [760.5, 96],                # glass outlet thickness (its height is set per level)
        'exitFlange': [820, 699, 840, 822],  # flange sprite box in the painting
        'walls': [203, 821], 'base': int(bb[3]),
    }
    # straight pipe textures cut from the SAME painting, so every run continues
    # the tank's own stubs seamlessly (no rotation: light always comes from the top-left)
    tex = {
        'pipe_glass_v': (328, 40, 426, 200), 'pipe_glass_h': (850, 713, 1010, 809),
        'pipe_metal_v': (639, 40, 702, 200), 'pipe_metal_h': (20, 716, 180, 797),
    }
    for n, box in tex.items():
        piece = painted.crop(box)
        if n.endswith('_v'):  # make the piece perfectly uniform along its length
            arr = np.array(piece).astype(np.float32)
            arr[:] = np.median(arr, axis=0, keepdims=True)
        else:
            arr = np.array(piece).astype(np.float32)
            arr[:] = np.median(arr, axis=1, keepdims=True)
        save_webp(Image.fromarray(arr.astype(np.uint8)), OUT / 'sprites' / f'{n}.webp', 92)
        MANIFEST['sprites'][n] = [piece.width, piece.height]
        if 'glass' in n:
            save_webp(Image.fromarray(glassify(arr).astype(np.uint8)), OUT / 'sprites' / f'{n}_f.webp', 92)
            MANIFEST['sprites'][n + '_f'] = [piece.width, piece.height]
    flat_collar_ends()
    el = np.array(Image.open(OUT / 'sprites' / 'glass_elbow.webp').convert('RGBA')).astype(np.float32)
    save_webp(Image.fromarray(glassify(el).astype(np.uint8)), OUT / 'sprites' / 'glass_elbow_f.webp', 92)
    MANIFEST['sprites']['glass_elbow_f'] = MANIFEST['sprites']['glass_elbow']
    print('tank metrics', MANIFEST['tank'], img.size)
    # pipe metrics: body thickness of straight pieces (centre column)
    for n, grp, i in [('glass_straight', 'pipe_kit', 0), ('metal_straight', 'pipe_kit', 2)]:
        p = np.array(trim(load(grp, i))[0])[..., 3]
        h, w = p.shape
        c = np.nonzero(p[:, w // 2] > 128)[0]
        # flange width: columns near the left end whose opaque height exceeds the body
        body = c.max() - c.min()
        heights = np.array([(p[:, x] > 128).sum() for x in range(w)])
        flange = int(np.argmax(heights[: w // 3] < body * 1.04 + 2)) if (heights[: w // 3] > body * 1.04 + 2).any() else 0
        MANIFEST.setdefault('pipes', {})[n] = {'body': [int(c.min()), int(c.max())], 'flange': flange, 'w': w, 'h': h}
    print('pipe metrics', MANIFEST['pipes'])


# ------------------------------------------------------------------ UI
UI_PLATES = ['btn_gold', 'btn_cyan', None, 'btn_teal', 'btn_square', 'btn_round', 'panel_cream', 'panel_navy', 'bubble', 'progress', 'flag_target', 'arrow_water']
UI_ICONS = ['play', 'pause', 'sound_on', 'sound_off', 'replay', 'restart', 'home', 'map', 'help', 'add_water', 'drain_water', 'check', 'skip', 'settings', 'fish', 'lock']


def ui():
    for i, n in enumerate(UI_PLATES):
        if not n:
            continue
        img = load('ui_plates', i)
        if n == 'panel_navy':
            # the generated check badge sits under this panel: split it off
            a = np.array(img)[..., 3]
            rows = (a > 100).sum(1)
            gap = [y for y in range(int(img.height * 0.5), img.height) if rows[y] < img.width * 0.35]
            cut = gap[0] if gap else img.height
            badge, _ = trim(img.crop((0, cut, img.width, img.height)))
            ba = np.asarray(badge)[..., 3] > 20
            rows = ba.any(1)
            gaps = [i for i in range(1, len(rows)) if rows[i - 1] and not rows[i]]
            if gaps and gaps[0] < badge.height * 0.2:  # drop a stray sliver above the badge
                badge, _ = trim(badge.crop((0, gaps[0], badge.width, badge.height)))
            img = img.crop((0, 0, img.width, cut))
            save_webp(badge, OUT / 'ui' / 'badge_check.webp')
            MANIFEST['ui']['badge_check'] = [badge.width, badge.height]
        img, _ = trim(img)
        save_webp(img, OUT / 'ui' / f'{n}.webp', 90)
        MANIFEST['ui'][n] = [img.width, img.height]
    for i, n in enumerate(UI_ICONS):
        img, _ = trim(load('ui_icons', i))
        img.thumbnail((128, 128), Image.LANCZOS)
        save_webp(img, OUT / 'ui' / 'icons' / f'{n}.webp', 90)
        MANIFEST['ui']['icon_' + n] = [img.width, img.height]
    spk = Image.open(OUT / 'ui' / 'icons' / 'sound_on.webp').convert('RGBA')
    spk = spk.crop((0, 0, int(spk.width * 0.56), spk.height))
    arr_ = np.array(spk)
    cols = (arr_[..., 3] > 40).sum(0)
    cut = next((x for x in range(int(spk.width * 0.6), spk.width) if cols[x] == 0), spk.width)
    spk, _ = trim(spk.crop((0, 0, cut, spk.height)))
    rs = Image.open(OUT / 'ui' / 'icons' / 'restart.webp').convert('RGBA')
    rs.thumbnail((int(spk.height * 0.66), int(spk.height * 0.66)), Image.LANCZOS)
    W_ = spk.width + rs.width + 6
    icon = Image.new('RGBA', (W_, spk.height))
    icon.alpha_composite(spk, (0, 0))
    icon.alpha_composite(rs, (spk.width + 6, (spk.height - rs.height) // 2))
    icon.thumbnail((128, 128), Image.LANCZOS)
    save_webp(icon, OUT / 'ui' / 'icons' / 'replay.webp', 90)
    MANIFEST['ui']['icon_replay'] = [icon.width, icon.height]


def ui_kit2():
    """AI-generated game button kit (ui_kit3.png, simple: outline + fill + lip),
    drawn seam-free at runtime by src/core/plates.js. Also the exit ball valve (valve_kit.png)."""
    from sprites import key_alpha
    def keyed(name):
        src = np.array(Image.open(SH / name).convert('RGB'))
        return Image.fromarray((np.clip(key_alpha(src, 'magenta'), 0, 1) * 255).astype(np.uint8))
    rgba = keyed('ui_kit3.png')
    boxes = {
        'btn_gold': (41, 52, 484, 206), 'btn_grey': (540, 52, 983, 206),
        'btn_cyan': (41, 241, 484, 394), 'btn_teal': (540, 241, 983, 394),
        'btn_square': (41, 429, 244, 632), 'btn_round': (285, 429, 484, 632),
        'panel_cream': (41, 666, 983, 812), 'panel_navy': (41, 846, 983, 992),
    }
    MANIFEST['plates'] = {}
    for n, (x0, y0, x1, y1) in boxes.items():
        img = rgba.crop((x0 - 3, y0 - 3, x1 + 3, y1 + 3))
        save_webp(img, OUT / 'ui' / f'{n}.webp', 92)
        MANIFEST['ui'][n] = [img.width, img.height]
        w, h = img.size
        if n.startswith('btn_') and n not in ('btn_square', 'btn_round'):
            s = [round(h * 0.3), round(h * 0.5), round(h * 0.36), round(h * 0.5)]
        elif n == 'btn_square':
            s = [round(h * 0.24), round(w * 0.27), round(h * 0.32), round(w * 0.27)]
        else:
            s = [round(h * 0.3), round(h * 0.3), round(h * 0.36), round(h * 0.3)]
        MANIFEST['plates'][n] = {'size': [w, h], 'slice': s}
    # vivid game colours for the dock, recoloured from the SAME painted gold plate (same
    # bevel and outline): blue = add water, orange = drain water, green = confirm
    gold = np.array(Image.open(OUT / 'ui' / 'btn_gold.webp').convert('RGBA')).astype(np.float32) / 255
    hsv = cv2.cvtColor(gold[..., :3], cv2.COLOR_RGB2HSV)
    body = (hsv[..., 1] > 0.22) & (hsv[..., 2] > 0.38)  # painted colour, not the dark outline
    h0 = float(np.median(hsv[..., 0][body & (gold[..., 3] > 0.5)]))
    for n, hue, sm, vm in [('btn_blue', 207, 1.0, 0.97), ('btn_orange', 26, 1.08, 1.0), ('btn_green', 116, 0.8, 0.8)]:
        out = hsv.copy()
        out[..., 0] = np.where(body, (hue + (hsv[..., 0] - h0)) % 360, hsv[..., 0])
        out[..., 1] = np.where(body, np.clip(hsv[..., 1] * sm, 0, 1), hsv[..., 1])
        out[..., 2] = np.where(body, np.clip(hsv[..., 2] * vm, 0, 1), hsv[..., 2])
        rgb = cv2.cvtColor(out, cv2.COLOR_HSV2RGB)
        img = Image.fromarray((np.dstack([rgb, gold[..., 3:]]) * 255).clip(0, 255).astype(np.uint8))
        save_webp(img, OUT / 'ui' / f'{n}.webp', 92)
        MANIFEST['ui'][n] = [img.width, img.height]
        MANIFEST['plates'][n] = dict(MANIFEST['plates']['btn_gold'])
    # selected fraction tile: the cream square repainted gold (same shape as its neighbours)
    sq = np.array(Image.open(OUT / 'ui' / 'btn_square.webp').convert('RGBA')).astype(np.float32) / 255
    hs = cv2.cvtColor(sq[..., :3], cv2.COLOR_RGB2HSV)
    body = hs[..., 2] > 0.45
    hs[..., 0] = np.where(body, 44, hs[..., 0])
    hs[..., 1] = np.where(body, 0.74, hs[..., 1])
    hs[..., 2] = np.where(body, np.clip(hs[..., 2] * 0.99, 0, 1), hs[..., 2])
    rgb = cv2.cvtColor(hs, cv2.COLOR_HSV2RGB)
    img = Image.fromarray((np.dstack([rgb, sq[..., 3:]]) * 255).clip(0, 255).astype(np.uint8))
    save_webp(img, OUT / 'ui' / 'btn_square_gold.webp', 92)
    MANIFEST['ui']['btn_square_gold'] = [img.width, img.height]
    MANIFEST['plates']['btn_square_gold'] = dict(MANIFEST['plates']['btn_square'])
    bw, bh = MANIFEST['ui']['bubble']
    MANIFEST['plates']['bubble'] = {'size': [bw, bh], 'slice': [50, 50, 72, 112]}
    # the outlet's gate: an inline brass ball valve (valve_kit.png) + its red quarter-turn lever
    kit = keyed('valve_kit.png')
    body = np.array(kit.crop((53 - 3, 188 - 3, 669 + 3, 605 + 3)))
    A = body[..., 3] > 40
    ext = np.array([(np.nonzero(A[:, x])[0].min(), np.nonzero(A[:, x])[0].max()) if A[:, x].any() else (0, 0) for x in range(body.shape[1])])
    n0, n1 = ext[len(ext) // 4]  # a column on the left neck
    neck = [x for x in range(body.shape[1]) if abs(ext[x][0] - n0) <= 2 and abs(ext[x][1] - n1) <= 2]
    runs, cur = [], [neck[0]]
    for x in neck[1:]:
        if x == cur[-1] + 1: cur.append(x)
        else: runs.append(cur); cur = [x]
    runs.append(cur)
    runs = [r for r in runs if len(r) > 20]
    # shorten both necks (uniform columns, so the cut is invisible)
    cut = set()
    for r in runs:
        m = len(r) // 2; k = int(len(r) * 0.32)
        cut.update(r[m - k: m + k])
    keep = [x for x in range(body.shape[1]) if x not in cut]
    body = body[:, keep]
    nut_x = (307 + 407) / 2 - 50 - sum(1 for x in cut if x < (307 + 407) / 2 - 50)
    # drop the bulky bolted flanges: keep neck + ball + nut only. In the game the neck is
    # exactly the glass pipe's width and the tank painting's own slim brass collars cover
    # both joints, so the valve joins the pipe like every other joint.
    A2 = body[..., 3] > 40
    necks = [x for x in range(body.shape[1]) if A2[:, x].any() and abs(np.nonzero(A2[:, x])[0].min() - n0) <= 2 and abs(np.nonzero(A2[:, x])[0].max() - n1) <= 2]
    c0, c1 = int(min(necks)), int(max(necks)) + 1
    body = body[:, c0:c1]
    nut_x -= c0
    gap = [0, c1 - c0]
    vb = Image.fromarray(body)
    save_webp(vb, OUT / 'sprites' / 'valve_body.webp', 92)
    lever = kit.crop((717 - 3, 364 - 3, 1211 + 3, 484 + 3))
    save_webp(lever, OUT / 'sprites' / 'valve_lever.webp', 92)
    MANIFEST['sprites']['valve_body'] = [vb.width, vb.height]
    MANIFEST['sprites']['valve_lever'] = [lever.width, lever.height]
    MANIFEST['valve'] = {'neck': [float((n0 + n1) / 2), int(n1 - n0)], 'pivot': [float(nut_x), 212 - 185], 'lever': [761.1 - 714, 423.7 - 361], 'gap': gap}
    print('valve', MANIFEST['valve'], vb.size, 'neck runs', [(r[0], r[-1]) for r in runs])


# ------------------------------------------------------------------ atlases
def feet_anchor(img):
    a = np.array(img)[..., 3] > 128
    ys, xs = np.nonzero(a)
    top, bottom = ys.min(), ys.max()
    sel = ys < top + (bottom - top) * 0.45
    return float(xs[sel].mean()), float(bottom)


def body_anchor(img, facing='right'):
    a = np.array(img)[..., 3] > 128
    ys, xs = np.nonzero(a)
    x0, x1 = xs.min(), xs.max()
    sel = xs > x0 + (x1 - x0) * 0.4 if facing == 'right' else xs < x0 + (x1 - x0) * 0.6
    return float(xs[sel].mean()), float(ys[sel].mean())


def align_offset(ref, img, box):
    """Translation that best aligns `img` to `ref` inside box (template match)."""
    g0 = np.array(ref.convert('L')).astype(np.float32)
    g1 = np.array(img.convert('L')).astype(np.float32)
    x0, y0, x1, y1 = box
    tpl = g0[y0:y1, x0:x1]
    res = cv2.matchTemplate(g1, tpl, cv2.TM_CCOEFF_NORMED)
    _, score, _, loc = cv2.minMaxLoc(res)
    return loc[0] - x0, loc[1] - y0, score


def face_swap(base, other, head_box):
    """Paste only the changed face pixels of `other` onto `base` (aligned)."""
    dx, dy, score = align_offset(base, other, head_box)
    W, H = base.size
    canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    canvas.alpha_composite(other, (-dx, -dy)) if dx <= 0 and dy <= 0 else canvas.paste(other, (-dx, -dy), other)
    b = np.array(base).astype(np.float32)
    o = np.array(canvas).astype(np.float32)
    x0, y0, x1, y1 = head_box
    diff = np.abs(b[..., :3] - o[..., :3]).sum(-1)
    m = np.zeros((H, W), np.float32)
    region = diff[y0:y1, x0:x1] > 60
    m[y0:y1, x0:x1] = region
    m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    # keep the face area only (largest changed blobs inside the head)
    m = cv2.GaussianBlur(m, (0, 0), 2.2)
    m = np.clip(m * 1.4, 0, 1)[..., None]
    out = b * (1 - m) + o * m
    out[..., 3] = b[..., 3]
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)), score


def tail_warp(img, phase, facing='right', amp=0.085, fast=False):
    """Smooth swimming wave on the tail half of a fish/shark sprite (frame generation)."""
    a = np.array(img)
    H, W = a.shape[:2]
    alpha = a[..., 3] > 100
    heights = alpha.sum(0).astype(np.float32)
    if facing == 'right':
        lo, hi = int(W * 0.18), int(W * 0.55)
        xj = lo + int(np.argmin(heights[lo:hi]))  # caudal peduncle (narrowest point)
    else:
        lo, hi = int(W * 0.45), int(W * 0.85)
        xj = lo + int(np.argmin(heights[lo:hi]))
    pad = int(H * amp * 1.6) + 4
    src = np.zeros((H + pad * 2, W, 4), np.uint8)
    src[pad:pad + H] = a
    Hp = H + pad * 2
    xs = np.arange(W, dtype=np.float32)
    if facing == 'right':
        t = np.clip((xj + W * 0.06 - xs) / (xj + W * 0.06), 0, 1)
    else:
        t = np.clip((xs - (xj - W * 0.06)) / (W - (xj - W * 0.06)), 0, 1)
    A = H * amp
    dy = A * (t ** 1.7) * np.sin(phase) + A * 0.35 * (t ** 2.5) * np.sin(phase - 1.3)
    map_x = np.tile(xs, (Hp, 1))
    if fast:  # stretch a little along the body
        cx = W / 2
        map_x = cx + (map_x - cx) * 0.94
    map_y = np.arange(Hp, dtype=np.float32)[:, None] - dy[None, :]
    out = cv2.remap(src, map_x.astype(np.float32), map_y.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
    return Image.fromarray(out), pad


def pack_atlas(name, frames, maxw=2048, q=88):
    """frames: list of (anim, k, img, ax, ay) -> atlas webp + manifest entry."""
    items = sorted(frames, key=lambda f: -f[2].height)
    x = y = shelf = 0
    placed = []
    for anim, k, img, ax, ay in items:
        img, (ox, oy) = trim(img)
        ax, ay = ax - ox, ay - oy
        w, h = img.size
        if x + w + 2 > maxw:
            x, y, shelf = 0, y + shelf + 2, 0
        placed.append((anim, k, img, x, y, ax, ay))
        x += w + 2
        shelf = max(shelf, h)
    H = y + shelf
    atlas = Image.new('RGBA', (maxw, H), (0, 0, 0, 0))
    table = {}
    for anim, k, img, px, py, ax, ay in placed:
        atlas.alpha_composite(img, (px, py))
        table.setdefault(anim, {})[k] = [px, py, img.width, img.height, round(ax, 1), round(ay, 1)]
    table = {a: [v[k] for k in sorted(v)] for a, v in table.items()}
    size = save_webp(atlas, OUT / 'sprites' / f'{name}.webp', q)
    MANIFEST['atlases'][name] = {'w': maxw, 'h': H, 'anims': table}
    print(f'atlas {name}: {len(frames)} frames, {maxw}x{H}, {size // 1024} KB')


def scale_img(img, k):
    return img.resize((max(1, round(img.width * k)), max(1, round(img.height * k))), Image.LANCZOS)


def girl_atlas():
    walk = [load('girl_walk', i) for i in range(6)]
    poses = [load('girl_poses', i) for i in range(8)]
    hw = np.median([feet_anchor(f)[1] - np.nonzero(np.array(f)[..., 3] > 128)[0].min() for f in walk])
    hp = feet_anchor(poses[0])[1] - np.nonzero(np.array(poses[0])[..., 3] > 128)[0].min()
    target = 360.0
    kw, kp = target / hw, target / hp
    frames = []
    for i, f in enumerate(walk):
        f = scale_img(f, kw)
        ax, ay = feet_anchor(f)
        frames.append(('walk', i, f, ax, ay))
    base = scale_img(poses[0], kp)
    ax0, ay0 = feet_anchor(base)
    W, H = base.size
    head = (int(W * 0.18), 0, int(W * 0.95), int(H * 0.36))
    frames.append(('idle', 0, base, ax0, ay0))
    talk, s1 = face_swap(base, scale_img(poses[1], kp).resize(base.size), head)
    blink, s2 = face_swap(base, scale_img(poses[2], kp).resize(base.size), head)
    print('girl face-swap scores', round(s1, 3), round(s2, 3))
    frames.append(('talk', 0, talk, ax0, ay0))
    frames.append(('blink', 0, blink, ax0, ay0))
    for name, i in [('slip', 3), ('flail', 4), ('sit', 5), ('cheeks', 6), ('reach', 7)]:
        f = scale_img(poses[i], kp)
        ax, ay = feet_anchor(f)
        if name == 'sit':
            a = np.array(f)[..., 3] > 128
            ys, xs = np.nonzero(a)
            ax = float(xs.mean())
        frames.append((name, 0, f, ax, ay))
    pack_atlas('girl', frames)


FISH_EXPR = ['normal', 'happy', 'confused', 'shocked', 'worried', 'excited', 'thinking', 'celebrating', 'up', 'puff', 'dizzy', 'talk']


def fish_atlas():
    frames = []
    target_h = 150.0  # body height in atlas px (keeps the atlas light; the fish is small on screen)
    ref = load('fish_expr', 0)
    k = target_h / ref.height
    for i, name in enumerate(FISH_EXPR):
        img = scale_img(load('fish_expr', i), k)
        if name == 'celebrating':
            ax, ay = img.width / 2, img.height / 2
            frames.append((name, 0, img, ax, ay))
            continue
        ax, ay = body_anchor(img, 'right')
        nfr = 4
        for f in range(nfr):
            w, pad = tail_warp(img, f / nfr * np.pi * 2, 'right')
            frames.append((name, f, w, ax, ay + pad))
    # fast swim: stretched, bigger amplitude, from the excited face
    img = scale_img(load('fish_expr', 5), k)
    ax, ay = body_anchor(img, 'right')
    for f in range(4):
        w, pad = tail_warp(img, f / 4 * np.pi * 2, 'right', amp=0.13, fast=True)
        frames.append(('fast', f, w, ax, ay + pad))
    pack_atlas('fish', frames, maxw=2048)


SHARK = ['normal', 'sneaky', 'open', 'happy', 'surprised', 'burp', 'full']


def shark_atlas():
    frames = []
    ref = load('shark', 0)
    k = 300.0 / ref.height
    for i, name in enumerate(SHARK):
        img = scale_img(load('shark', i), k)
        ax, ay = body_anchor(img, 'left')
        for f in range(4 if name in ('normal', 'sneaky', 'happy') else 1):
            if name in ('normal', 'sneaky', 'happy'):
                w, pad = tail_warp(img, f / 4 * np.pi * 2, 'left', amp=0.06)
                frames.append((name, f, w, ax, ay + pad))
            else:
                frames.append((name, 0, img, ax, ay))
    pack_atlas('shark', frames)


def write_manifest():
    js = '// Generated by tools/build_assets.py — sizes, anchors and atlas frames of every art asset.\n'
    js += f'export const MANIFEST = {json.dumps(MANIFEST, separators=(",", ":"))};\n'
    (ROOT / 'src' / 'core' / 'manifest.js').write_text(js)



def title_art():
    """Start-screen title logo + the juicy Play button (Figma AI, painted on magenta)."""
    from sprites import key_alpha, components
    rgb = np.array(Image.open(SH / 'title_play.png').convert('RGB'))
    rgba = key_alpha(rgb, 'magenta')
    a = rgba.copy()
    a[430:, :, 3] = 0  # the logo (letters + splash drops) is the top half of the sheet
    img = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    img, _ = trim(img)
    save_webp(img, OUT / 'ui' / 'title_logo.webp', 92)
    MANIFEST['ui']['title_logo'] = [img.width, img.height]
    rgb = np.array(Image.open(SH / 'play_button.png').convert('RGB'))
    rgba = key_alpha(rgb, 'magenta')
    img = Image.fromarray((np.clip(rgba, 0, 1) * 255).astype(np.uint8))
    img, _ = trim(img)
    save_webp(img, OUT / 'ui' / 'btn_play.webp', 92)
    MANIFEST['ui']['btn_play'] = [img.width, img.height]

if __name__ == '__main__':
    import sys
    sys.path.insert(0, str(ROOT / 'tools'))
    backgrounds()
    named_sprites()
    ui()
    ui_kit2()
    title_art()
    girl_atlas()
    fish_atlas()
    shark_atlas()
    write_manifest()
    total = sum(p.stat().st_size for p in OUT.rglob('*') if p.is_file() and p.suffix in ('.webp',))
    print(f'art total: {total / 1024 / 1024:.2f} MB')
