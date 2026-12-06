"""Временные пиксельные иконки этапа 4 (бан-хаммер, мьют, бонусы), пока GPT не нарисует свои.
Стиль как у weapon-*.png: белый корпус, красный, неоновый циан, золото, тёмный контур. 32x32 -> 128x128."""
from PIL import Image, ImageDraw
import sys, os
OUT = sys.argv[1] if len(sys.argv) > 1 else 'vverh-po-chatu/assets'
K, W, G, R, D, C, Y = (16,18,22,255), (242,242,242,255), (184,184,184,255), (168,24,24,255), (37,43,50,255), (46,242,242,255), (200,150,30,255)
R2 = (229,72,77,255)

def save(name, draw):
    im = Image.new('RGBA', (32, 32), (0,0,0,0)); d = ImageDraw.Draw(im); draw(d)
    # контур 1px
    px = im.load(); o = im.copy(); op = o.load()
    for y in range(32):
        for x in range(32):
            if px[x, y][3] == 0 and any(0 <= x+dx < 32 and 0 <= y+dy < 32 and px[x+dx, y+dy][3] and px[x+dx, y+dy] != K for dx, dy in ((1,0),(-1,0),(0,1),(0,-1))):
                op[x, y] = K
    o.resize((128, 128), Image.NEAREST).save(os.path.join(OUT, name + '.png'))

def hammer(d):
    d.rectangle([14, 13, 17, 29], fill=G); d.rectangle([15, 13, 15, 29], fill=W)         # рукоять
    d.rectangle([14, 25, 17, 26], fill=R)
    d.rectangle([5, 4, 26, 12], fill=W); d.rectangle([5, 10, 26, 12], fill=G)             # боёк
    d.rectangle([5, 7, 26, 8], fill=R)                                                     # красная полоса
    d.rectangle([3, 5, 4, 11], fill=C); d.rectangle([27, 5, 28, 11], fill=C)               # неоновые торцы
    d.rectangle([14, 5, 17, 6], fill=C); d.point([(15, 30), (16, 30)], fill=Y)
def mute(d):
    d.rectangle([4, 12, 9, 20], fill=W); d.polygon([(9, 12), (17, 5), (17, 27), (9, 20)], fill=W)
    d.rectangle([4, 18, 9, 20], fill=G); d.rectangle([14, 8, 15, 24], fill=C)
    for i in range(8):
        d.rectangle([20+i, 11+i, 21+i, 12+i], fill=R2); d.rectangle([27-i, 11+i, 28-i, 12+i], fill=R2)
def shield(d):
    d.polygon([(16, 3), (27, 7), (26, 18), (16, 29), (6, 18), (5, 7)], fill=W)
    d.polygon([(16, 7), (23, 10), (22, 17), (16, 25), (10, 17), (9, 10)], fill=C)
    d.rectangle([15, 9, 16, 22], fill=W); d.rectangle([11, 13, 21, 14], fill=W)
def magnet(d):
    d.rectangle([5, 6, 11, 22], fill=R); d.rectangle([21, 6, 27, 22], fill=R)
    d.rectangle([5, 20, 27, 27], fill=R); d.rectangle([11, 20, 21, 21], fill=(0,0,0,0))
    d.rectangle([12, 6, 20, 19], fill=(0,0,0,0))
    d.rectangle([5, 3, 11, 6], fill=W); d.rectangle([21, 3, 27, 6], fill=W)
    d.rectangle([7, 9, 8, 18], fill=R2); d.point([(13, 4), (19, 4), (16, 2)], fill=C)
def jump(d):
    d.rectangle([7, 18, 22, 25], fill=W); d.rectangle([17, 13, 22, 18], fill=W)           # кроссовок
    d.rectangle([7, 24, 25, 26], fill=R); d.rectangle([18, 15, 21, 16], fill=C)
    for i, y in enumerate((5, 9, 13)):                                                     # крыло
        d.rectangle([22 - i*3, y, 29, y + 2], fill=C if i % 2 == 0 else W)
def wipe(d):
    d.rectangle([9, 9, 23, 28], fill=W); d.rectangle([7, 6, 25, 8], fill=W); d.rectangle([13, 3, 19, 5], fill=G)
    for x in (12, 16, 20): d.rectangle([x, 12, x+1, 25], fill=R)
    d.rectangle([9, 26, 23, 28], fill=G); d.point([(5, 4), (27, 4), (4, 12), (28, 12)], fill=C)

for n, f in (('weapon-banhammer', hammer), ('weapon-mute', mute), ('bonus-shield', shield), ('bonus-magnet', magnet), ('bonus-jump', jump), ('bonus-wipe', wipe)):
    save(n, f)
print('ok')
