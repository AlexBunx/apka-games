#!/usr/bin/env python3
"""Критик графики: автопроверки пиксель-арта и лист сравнения для иконок, оружия, бонусов и прочих ассетов.

Запуск: python3 critic/art_check.py [папка_ассетов ...]
  по умолчанию vverh-po-chatu/assets (+ design/v3/assets, если есть)
Результат:
  critic/out/art-report.md  — таблица автопроверок по каждому файлу
  critic/out/art-sheet.png  — каждый ассет: в игровом размере на тёмном фоне и на белом пузыре,
                              крупно ×4 и «родная» пиксельная сетка ×8
  (если есть critic/out/art-ingame-*.png от critic/art_ingame.js — они идут нижним рядом листа)
Оценку по рубрике ставит критик глазами: critic/ART_CRITIC.md.
Героя проверяет отдельный критик (HERO_CRITIC.md), фоновые обои тут не проверяются.
"""
import sys, os, glob, math, warnings
warnings.filterwarnings('ignore', category=DeprecationWarning)
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'critic', 'out'); os.makedirs(OUT, exist_ok=True)
dirs = sys.argv[1:] or [os.path.join(ROOT, 'vverh-po-chatu', 'assets'), os.path.join(ROOT, 'design', 'v3', 'assets')]
SKIP = ('hero', 'bg-tile', 'cover')
GAME_DARK, BUBBLE = (31, 36, 41), (255, 255, 255)
# палитра проекта (REFERENCES.md): белый, серые, красный, циан, золото, тёмный контур
PALETTE = {'white': (242, 242, 242), 'grey': (184, 184, 184), 'dark': (37, 43, 50), 'outline': (16, 18, 22),
           'red': (168, 24, 24), 'red2': (229, 72, 77), 'cyan': (46, 242, 242), 'gold': (200, 150, 30)}
# в каком размере ассет стоит в игре (px по большей стороне)
GAME_SIZE = {'weapon': 32, 'bonus': 32, 'heart': 22, 'star': 24, 'upgrade': 16, 'ach': 48, 'shot': 12,
             'pickup': 40, 'fire': 88, 'gift': 48, 'streak': 32, 'quest': 32, 'revive': 48, 'subscribe': 32}

def luma(c): return .299 * c[0] + .587 * c[1] + .114 * c[2]

def grid_scale(im):
    """Самый крупный k, при котором картинка состоит из одноцветных блоков k×k (пиксель-арт, увеличенный ×k)."""
    w, h = im.size; px = im.load()
    for k in (8, 6, 5, 4, 3, 2):
        if w % k or h % k: continue
        bad = tot = 0
        for by in range(0, h, k):
            for bx in range(0, w, k):
                c = px[bx, by]; tot += 1
                if any(px[bx + i, by + j] != c for i in range(k) for j in range(k)): bad += 1
        if bad / tot < .02: return k
    return 1

def check(path):
    im = Image.open(path).convert('RGBA'); w, h = im.size; px = im.load()
    alphas = [px[x, y][3] for y in range(h) for x in range(w)]
    opaque = sum(a == 255 for a in alphas); semi = sum(0 < a < 255 for a in alphas)
    k = grid_scale(im)
    native = im.resize((w // k, h // k), Image.NEAREST) if k > 1 else im
    cols = {p[:3] for p in native.getdata() if p[3] >= 128}
    # контур: доля краевых непрозрачных пикселей, которые тёмные
    n = native.load(); nw, nh = native.size; edge = dark = 0
    for y in range(nh):
        for x in range(nw):
            if n[x, y][3] < 128: continue
            if any(not (0 <= x + dx < nw and 0 <= y + dy < nh) or n[x + dx, y + dy][3] < 128 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                edge += 1; dark += luma(n[x, y]) < 60
    outline = dark / edge if edge else 0
    # палитра: доля непрозрачных пикселей, близких к цветам проекта
    near = tot = 0; has_cyan = False
    for p in native.getdata():
        if p[3] < 128: continue
        tot += 1
        d = min(math.dist(p[:3], c) for c in PALETTE.values()); near += d < 70
        has_cyan |= math.dist(p[:3], PALETTE['cyan']) < 80
    pal = near / tot if tot else 0
    # динамика (подсказка): наклон главной оси силуэта. 0° — плоско лежит, 15–45° — диагональ
    pts = [(x, y) for y in range(nh) for x in range(nw) if n[x, y][3] >= 128]
    if pts:
        mx = sum(p[0] for p in pts) / len(pts); my = sum(p[1] for p in pts) / len(pts)
        sxx = sum((p[0] - mx) ** 2 for p in pts); syy = sum((p[1] - my) ** 2 for p in pts); sxy = sum((p[0] - mx) * (p[1] - my) for p in pts)
        ang = abs(math.degrees(.5 * math.atan2(2 * sxy, sxx - syy)))
        ang = min(ang, 180 - ang); ecc = (max(sxx, syy) + 1) / (min(sxx, syy) + 1)
    else: ang, ecc = 0, 1
    # контраст силуэта с фонами игры
    mean = sum(luma(p) for p in native.getdata() if p[3] >= 128) / max(1, tot)
    return dict(name=os.path.basename(path), size=f'{w}×{h}', semi=semi / (w * h), k=k, native=f'{nw}×{nh}', colors=len(cols),
                outline=outline, pal=pal, cyan=has_cyan, angle=ang, ecc=ecc, cdark=abs(mean - luma(GAME_DARK)), clight=abs(mean - luma(BUBBLE)), im=im)

files, seen = [], set()   # одинаковые имена: берём из первой папки (ассеты игры важнее копий в design/)
for d in dirs:
    for f in sorted(glob.glob(os.path.join(d, '*.png'))):
        b = os.path.basename(f)
        if b.startswith(SKIP) or '.before-' in b or b in seen: continue
        seen.add(b); files.append(f)
res = [check(f) for f in files]

ok = lambda b: '✅' if b else '❌'
lines = ['# Автопроверки графики (critic/art_check.py)', '',
         '| файл | размер | жёсткие края | пиксельная сетка | цвета | тёмный контур | палитра проекта | циан | наклон оси | контраст тёмн./бел. |',
         '|---|---|---|---|---|---|---|---|---|---|']
fails = []
for r in res:
    e = r['semi'] < .01; g = r['k'] >= 2; c = r['colors'] <= 32; o = r['outline'] >= .6; p = r['pal'] >= .6
    diag = 12 <= r['angle'] <= 78 and r['ecc'] > 1.6
    lines.append(f"| {r['name']} | {r['size']} | {ok(e)} {r['semi']:.0%} | {ok(g)} ×{r['k']} ({r['native']}) | {ok(c)} {r['colors']} | {ok(o)} {r['outline']:.0%} | {ok(p)} {r['pal']:.0%} | {'да' if r['cyan'] else 'нет'} | {r['angle']:.0f}°{' диагональ' if diag else ''} | {r['cdark']:.0f} / {r['clight']:.0f} |")
    f = [n for n, b in (('полупрозрачные края', e), ('нет пиксельной сетки', g), ('больше 32 цветов', c), ('нет тёмного контура', o), ('мало цветов палитры', p)) if not b]
    if f: fails.append(f"- **{r['name']}**: " + ', '.join(f))
scales = sorted({r['k'] for r in res if r['k'] > 1})
lines += ['', f"Масштаб пикселя в наборе: {', '.join('×%d' % s for s in scales) or '—'} (в одном наборе должен быть один, рубрика п.5).", '',
          '## Провалы автопроверок', ''] + (fails or ['Нет.']) + ['',
          'Пороги: полупрозрачных пикселей < 1%, сетка ×2 и крупнее, ≤ 32 цветов, тёмный контур ≥ 60% края, ≥ 60% пикселей близки к палитре проекта.',
          'Наклон оси — подсказка для п.4 «Динамика»: оружие, лежащее ровно горизонтально (0°), обычно выглядит статично.']
open(os.path.join(OUT, 'art-report.md'), 'w').write('\n'.join(lines) + '\n')

# лист: строка на ассет
ROW = 150; W = 1100
sheet = Image.new('RGB', (W, 30 + ROW * len(res)), (20, 22, 26)); d = ImageDraw.Draw(sheet)
d.text((10, 8), 'ART SHEET: game size on dark bg | on white bubble | x4 | native grid x8', fill=(200, 200, 200))
for i, r in enumerate(res):
    y = 30 + i * ROW; im = r['im']
    key = next((k for k in GAME_SIZE if r['name'].startswith(k)), None); gs = GAME_SIZE.get(key, 32)
    sc = gs / max(im.size); small = im.resize((max(1, round(im.width * sc)), max(1, round(im.height * sc))), Image.NEAREST)
    d.rectangle([10, y, 140, y + ROW - 10], fill=GAME_DARK); sheet.paste(small, (75 - small.width // 2, y + 70 - small.height // 2), small)
    d.rounded_rectangle([150, y, 280, y + ROW - 10], 14, fill=BUBBLE); sheet.paste(small, (215 - small.width // 2, y + 70 - small.height // 2), small)
    big = im.copy(); big.thumbnail((130, 130), Image.NEAREST)
    d.rectangle([290, y, 430, y + ROW - 10], fill=(60, 66, 72)); sheet.paste(big, (360 - big.width // 2, y + 70 - big.height // 2), big)
    nat = im.resize((im.width // r['k'], im.height // r['k']), Image.NEAREST) if r['k'] > 1 else im
    z = max(1, min(8, 130 // max(nat.size))); nz = nat.resize((nat.width * z, nat.height * z), Image.NEAREST)
    if max(nz.size) > 130: nz.thumbnail((130, 130), Image.NEAREST)
    d.rectangle([440, y, 580, y + ROW - 10], fill=(60, 66, 72)); sheet.paste(nz, (510 - nz.width // 2, y + 70 - nz.height // 2), nz)
    d.text((595, y + 10), r['name'], fill=(240, 240, 240))
    d.text((595, y + 32), f"grid x{r['k']}  colors {r['colors']}  soft-edge {r['semi']:.0%}  outline {r['outline']:.0%}  palette {r['pal']:.0%}", fill=(170, 170, 170))
    d.text((595, y + 52), f"axis {r['angle']:.0f} deg  in game {gs}px", fill=(170, 170, 170))
ing = sorted(glob.glob(os.path.join(OUT, 'art-ingame-*.png')))
if ing:
    shots = [Image.open(f).convert('RGB') for f in ing]
    pos, x, y, rh = [], 10, 30, 0                     # раскладываем снимки в несколько строк
    for s in shots:
        if x + s.width > W: x, y, rh = 10, y + rh + 10, 0
        pos.append((x, y)); x += s.width + 10; rh = max(rh, s.height)
    full = Image.new('RGB', (W, sheet.height + y + rh + 10), (20, 22, 26)); full.paste(sheet, (0, 0))
    d2 = ImageDraw.Draw(full); d2.text((10, sheet.height + 8), 'IN-GAME (real size)', fill=(200, 200, 200))
    for s, (x, y) in zip(shots, pos): full.paste(s, (x, sheet.height + y))
    sheet = full
sheet.save(os.path.join(OUT, 'art-sheet.png'))
print(os.path.join(OUT, 'art-report.md'), len(res), 'assets,', len(fails), 'with auto-fails')
