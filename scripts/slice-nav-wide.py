#!/usr/bin/env python3
"""Slice wide nav button sheet (1 col x 6) replacing btn-*.webp. Reuses slice-v140 approach."""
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
    segs, start, gap = [], None, 0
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
    out = []
    for (y0, y1) in segments(content.any(axis=1)):
        cols = segments(content[y0:y1].any(axis=0))
        merged = []
        for c in cols:
            if merged and c[0]-merged[-1][1] < 70 and (c[1]-c[0] < 80 or merged[-1][1]-merged[-1][0] < 80):
                merged[-1] = (merged[-1][0], c[1])
            else: merged.append(c)
        for (x0, x1) in merged:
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
    alpha = np.where(bg, 0, 255).astype(np.uint8)
    alpha = np.array(Image.fromarray(alpha).filter(ImageFilter.GaussianBlur(1.2)))
    fringe = (alpha > 0) & (alpha < 250)
    a[...,1] = np.where(fringe, np.minimum(g, np.maximum(r, b) + 12), g)
    out = Image.fromarray(np.dstack([a.astype(np.uint8), alpha]), 'RGBA')
    bbox = out.getchannel('A').getbbox()
    return out.crop(bbox) if bbox else out

names = ['btn-upgrade','btn-missions','btn-leaderboard','btn-daily','btn-profile','btn-settings']
path = sorted(glob.glob(os.path.join(SRC, 'media-generation-nav-buttons-wide-*.webp')))[-1]
im, boxes = cells(path)
print(path, im.size, 'cells', len(boxes), boxes)
assert len(boxes) == len(names), (len(boxes), names)
for box, name in zip(boxes, names):
    btn = keyed(im, box)
    if btn.width > 560:
        btn = btn.resize((560, round(btn.height * 560 / btn.width)), Image.LANCZOS)
    p = os.path.join(OUT, name + '.webp')
    btn.save(p, 'WEBP', quality=86, method=6)
    print(f"{name}: {btn.width}x{btn.height} aspect {btn.width/btn.height:.2f} {os.path.getsize(p)}B")
print('done')
