#!/usr/bin/env python3
"""Критик героя: собирает лист сравнения спрайта с фото-референсами.

Запуск: python3 critic/hero_check.py [папка_с_фото] [путь_к_спрайту]
  папка_с_фото — референсы Сани (по умолчанию /mnt/project-files/design-refs/hero,
                 в публичный репозиторий их не кладём)
  путь_к_спрайту — по умолчанию vverh-po-chatu/assets/hero.png (4 кадра 44×68)
Результат: critic/out/hero-compare.png — сверху фото, снизу кадры героя крупно (×6),
в натуральную величину (22×34, как в игре) и на светлом/тёмном фоне игры.
Оценку ставит критик глазами по critic/HERO_CRITIC.md.
"""
import sys, glob, os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
refs_dir = sys.argv[1] if len(sys.argv) > 1 else '/mnt/project-files/design-refs/hero'
sprite = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, 'vverh-po-chatu', 'assets', 'hero.png')
out = os.path.join(ROOT, 'critic', 'out'); os.makedirs(out, exist_ok=True)

W = 1400
refs = [Image.open(f).convert('RGB') for f in sorted(glob.glob(os.path.join(refs_dir, '*.png')) + glob.glob(os.path.join(refs_dir, '*.jpg')))]
row_h = 300
ref_row = Image.new('RGB', (W, row_h), '#20252a'); x = 10
for r in refs:
    im = r.copy(); im.thumbnail((W, row_h - 20))
    if x + im.width > W: break
    ref_row.paste(im, (x, 10)); x += im.width + 10

sp = Image.open(sprite).convert('RGBA')
frames = [sp.crop((i * 44, 0, i * 44 + 44, 68)) for i in range(4)]
big = Image.new('RGB', (W, 68 * 6 + 20), '#6b7074'); x = 10
for f in frames:
    big.paste(f.resize((44 * 6, 68 * 6), Image.NEAREST), (x, 10), f.resize((44 * 6, 68 * 6), Image.NEAREST)); x += 44 * 6 + 30
# лицо крупно: верхняя треть первого кадра ×12
face = frames[0].crop((12, 0, 40, 26)).resize((28 * 12, 26 * 12), Image.NEAREST)
big.paste(face, (x, 10), face)

small = Image.new('RGB', (W, 120), '#6b7074'); d = ImageDraw.Draw(small)
for k, bg in enumerate(['#6b7074', '#5f676c', '#2a3038', '#161b21']):
    d.rectangle((k * 200, 0, k * 200 + 199, 119), fill=bg)
    for i, f in enumerate(frames):
        s = f.resize((32, 50), Image.NEAREST); small.paste(s, (k * 200 + 10 + i * 46, 35), s)   # как в игре: 32×50

# кадры героя из настоящей игры (critic/playtest.js кладёт hero-ingame-*.png), ×3
shots = sorted(glob.glob(os.path.join(out, 'hero-ingame-*.png')))[:8]
game = Image.new('RGB', (W, 84 * 3 + 20), '#111'); x = 10
for f in shots:
    g = Image.open(f).convert('RGB'); g = g.resize((g.width // 2 * 3, g.height // 2 * 3), Image.NEAREST)  # скриншоты @2x
    if x + g.width > W: break
    game.paste(g, (x, 10)); x += g.width + 10
sheet = Image.new('RGB', (W, row_h + big.height + small.height + game.height + 80), '#111')
dr = ImageDraw.Draw(sheet)
dr.text((10, 2), 'REFERENCE PHOTOS', fill='#ccc'); sheet.paste(ref_row, (0, 14))
dr.text((10, row_h + 18), 'SPRITE x6 + FACE x12', fill='#ccc'); sheet.paste(big, (0, row_h + 30))
dr.text((10, row_h + big.height + 34), 'IN-GAME SIZE 32x50 ON GAME BACKGROUNDS', fill='#ccc'); sheet.paste(small, (0, row_h + big.height + 46))
y0 = row_h + big.height + small.height + 50
dr.text((10, y0), f'IN-GAME SCREENSHOTS x1.5 ({len(shots)})', fill='#ccc'); sheet.paste(game, (0, y0 + 12))
p = os.path.join(out, 'hero-compare.png'); sheet.save(p); print(p, f'refs={len(refs)}')
