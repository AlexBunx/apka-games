#!/usr/bin/env python3
"""Доводит спрайт героя до пиксель-арта по REFERENCES.md: чёткая альфа, ограниченная палитра,
тёмный контур 1 px. Запуск: python3 tools/hero_polish.py вход.png выход.png"""
import sys
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGBA'); W, H = im.size
px = im.load()
# 1) альфа без полупрозрачности
for y in range(H):
    for x in range(W):
        r, g, b, a = px[x, y]
        px[x, y] = (r, g, b, 255) if a >= 110 else (0, 0, 0, 0)
# 2) палитра: 18 цветов на непрозрачных пикселях, без дизеринга
rgb = Image.new('RGB', (W, H), (0, 0, 0)); rgb.paste(im, mask=im.split()[3])
q = rgb.quantize(colors=18, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
qp = q.load()
for y in range(H):
    for x in range(W):
        if px[x, y][3]: px[x, y] = qp[x, y] + (255,)
# 3) контур: прозрачный пиксель рядом с непрозрачным (4-связность) → тёмный
OUT = (16, 18, 22, 255)
edge = [(x, y) for y in range(H) for x in range(W) if px[x, y][3] == 0 and any(
    0 <= x + dx < W and 0 <= y + dy < H and px[x + dx, y + dy][3] == 255 and px[x + dx, y + dy] != OUT
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
    and (x % 44) not in (0, 43)]
for x, y in edge: px[x, y] = OUT
im.save(dst); print(dst, 'outline px', len(edge))
