"""Причёска героя (issue #11): короткие гладкие тёмные волосы, зачёсанные назад и чуть набок.
Перекрашивает волосы над лбом в холодный почти чёрный, срезает торчащие пиксели силуэта и
добавляет блик-«пробор» вдоль линии зачёса. Головы задаются коробками по кадрам."""
import sys
from PIL import Image

OUT, BASE, MID, HI = (2, 1, 1, 255), (24, 23, 28, 255), (34, 33, 40, 255), (58, 58, 68, 255)

def is_skin(p):
    r, g, b, a = p
    return a >= 128 and r > 120 and r > g + 12 and g > b and g > 55

def fix(path, boxes, out):
    im = Image.open(path).convert('RGBA'); px = im.load()
    for fr, (x0, x1, y1) in enumerate(boxes):
        ox = fr * 44
        top = {}
        for x in range(x0, x1 + 1):
            col = [y for y in range(0, y1 + 1) if px[ox + x, y][3] >= 128]
            face = next((y for y in range(0, y1 + 8) if is_skin(px[ox + x, y])), y1 + 1)
            hair = [y for y in col if y < face]
            if hair: top[x] = hair[0]
            for y in hair:
                L = sum(px[ox + x, y][:3])
                if L < 25: continue
                px[ox + x, y] = MID if L > 75 else BASE
        xs = sorted(top)
        # срезаем одиночные торчащие пиксели сверху (кудри) — силуэт ровный
        for _ in range(2):
            for i in range(1, len(xs) - 1):
                x, l, r = xs[i], top[xs[i - 1]], top[xs[i + 1]]
                if top[x] < min(l, r):
                    for y in range(top[x], min(l, r)): px[ox + x, y] = (0, 0, 0, 0)
                    top[x] = min(l, r); px[ox + x, top[x]] = OUT
                elif top[x] > max(l, r) + 0:
                    for y in range(max(l, r), top[x]): px[ox + x, y] = OUT if y == max(l, r) else BASE
                    top[x] = max(l, r)
        # блик зачёса: диагональ от макушки назад-вбок
        n = len(xs)
        for i, x in enumerate(xs[1:-1], 1):
            y = top[x] + 1 + (i * 3) // n
            if px[ox + x, y][3] >= 128 and not is_skin(px[ox + x, y]) and sum(px[ox + x, y][:3]) >= 25 and i < n * 0.7:
                px[ox + x, y] = HI
    im.save(out)

if __name__ == '__main__':
    fix(sys.argv[1], eval(sys.argv[2]), sys.argv[3])
