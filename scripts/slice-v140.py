#!/usr/bin/env python3
"""Slice v1.4.0 AI sheets: projection segmentation + border flood chroma-key."""
import glob, os
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

SRC = os.path.expanduser('~/workspace/sheru-bhai/assets-src')
OUT = os.path.expanduser('~/workspace/sheru-bhai/www/assets')

def pure_green(a):
    r, g, b = a[...,0].astype(int), a[...,1].astype(int), a[...,2].astype(int)
    return (g > 170) & (g - r > 90) & (g - b > 90)

def segments(mask1d, min_gap=18, min_len=30):
    segs, start = [], None
    gap = 0
    for i, v in enumerate(mask1d):
        if v:
            if start is None: start = i
            gap = 0
        elif start is not None:
            gap += 1
            if gap >= min_gap:
                segs.append((start, i - gap + 1)); start = None; gap = 0
    if start is not None: segs.append((start, len(mask1d)))
    return [(s, e) for s, e in segs if e - s >= min_len]

def cells(path):
    im = Image.open(path).convert('RGB')
    a = np.array(im)
    content = ~pure_green(a)
    rows = segments(content.any(axis=1))
    out = []
    for (y0, y1) in rows:
        cols = segments(content[y0:y1].any(axis=0))
        merged=[]
        for c in cols:
            if merged and c[0]-merged[-1][1] < 70 and (c[1]-c[0] < 80 or merged[-1][1]-merged[-1][0] < 80):
                merged[-1]=(merged[-1][0], c[1])
            else: merged.append(c)
        cols=merged
        for (x0, x1) in cols:
            out.append((x0, y0, x1, y1))
    return im, out

def keyed(im, box, pad=6):
    x0, y0, x1, y1 = box
    x0 = max(0, x0 - pad); y0 = max(0, y0 - pad)
    x1 = min(im.width, x1 + pad); y1 = min(im.height, y1 + pad)
    crop = im.crop((x0, y0, x1, y1))
    a = np.array(crop).astype(int)
    r, g, b = a[...,0], a[...,1], a[...,2]
    greenish = (g > 110) & (g - r > 45) & (g - b > 45)
    lab, n = ndimage.label(greenish)
    border = set(np.unique(np.concatenate([lab[0,:], lab[-1,:], lab[:,0], lab[:,-1]]))) - {0}
    bg = np.isin(lab, list(border)) if border else np.zeros_like(greenish)
    # soft alpha near bg via distance-ish: erode bg for feather band
    alpha = np.where(bg, 0, 255).astype(np.uint8)
    alpha_img = Image.fromarray(alpha).filter(ImageFilter.GaussianBlur(1.2))
    alpha = np.array(alpha_img)
    # despill fringe pixels
    fringe = (alpha > 0) & (alpha < 250)
    a[...,1] = np.where(fringe, np.minimum(g, np.maximum(r, b) + 12), g)
    rgba = np.dstack([a.astype(np.uint8), alpha])
    out = Image.fromarray(rgba, 'RGBA')
    bbox = out.getchannel('A').getbbox()
    return out.crop(bbox) if bbox else out

def save(im, name, max_w):
    if im.width > max_w:
        im = im.resize((max_w, round(im.height * max_w / im.width)), Image.LANCZOS)
    p = os.path.join(OUT, name + '.webp')
    im.save(p, 'WEBP', quality=86, method=6)
    print(f"{name}: {im.width}x{im.height} {os.path.getsize(p)//1024}KB")
    return p

jobs = [
    ('media-generation-nav-buttons-sheet-*.webp',
     ['btn-upgrade','btn-missions','btn-leaderboard','btn-daily','btn-profile','btn-settings'], 440),
    ('media-generation-play-buttons-sheet-*.webp',
     ['btn-play','btn-pause','btn-back','btn-plus','btn-gear','btn-claim','btn-again'], 560),
    ('media-generation-settings-icons-sheet-*.webp',
     ['set-music','set-sfx','set-vibration','set-graphics','set-language','set-trophy','set-book','set-reset'], 200),
    ('media-generation-mode-cards-sheet-*.webp',
     ['mode-classic','mode-time','mode-goldrush','mode-survival'], 400),
]
for pat, names, max_w in jobs:
    path = sorted(glob.glob(os.path.join(SRC, pat)))[-1]
    im, boxes = cells(path)
    print(pat, im.size, 'cells', len(boxes), boxes)
    assert len(boxes) == len(names), (pat, len(boxes), names)
    for box, name in zip(boxes, names):
        save(keyed(im, box), name, max_w)
print('done')
