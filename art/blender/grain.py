"""Atlas de microrrelieve repetible: tejido, metal, quitina, goma, pelaje, carne y pintura.

Rojo y verde guardan la normal y azul la cavidad, que oscurece el color y sube la rugosidad.
Genera un PNG por capa para Blender y la tira que carga el juego (grano.webp).
"""
import os

import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

N = 512
ROOT = os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(13)
yy, xx = np.mgrid[0:N, 0:N] / N


def spectrum(power, lo=1, hi=200, sx=1.0, sy=1.0):
    fx = np.fft.fftfreq(N, 1 / N)[None, :] * sx
    fy = np.fft.fftfreq(N, 1 / N)[:, None] * sy
    r = np.hypot(fx, fy)
    a = np.where((r >= lo) & (r <= hi), 1 / np.maximum(r, 1) ** power, 0)
    h = np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * a).real
    return (h - h.mean()) / h.std()


def cells(n, stretch=1.0):
    p = rng.random((n, 2))
    q = np.concatenate([p + (i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)])
    s = np.array([1, stretch])
    t = cKDTree(q * s)
    d, i = t.query(np.stack([xx.ravel(), yy.ravel()], 1) * s, k=2)
    return d[:, 0].reshape(N, N), d[:, 1].reshape(N, N), (i[:, 0] % n).reshape(N, N)


def norm01(h):
    return (h - h.min()) / (h.max() - h.min())


def scratches(count, length=(0.05, 0.3), width=1):
    im = np.zeros((N, N))
    for _ in range(count):
        a = rng.random() * np.pi if rng.random() < 0.4 else rng.normal(0.3, 0.25)
        l = rng.uniform(*length) * N
        x0, y0 = rng.random(2) * N
        t = np.arange(0, l)
        c = rng.normal(0, 0.0006)
        x = (x0 + t * np.cos(a) - c * t * t * np.sin(a)).astype(int) % N
        y = (y0 + t * np.sin(a) + c * t * t * np.cos(a)).astype(int) % N
        im[y, x] = np.maximum(im[y, x], np.sin(np.pi * t / l) * rng.uniform(0.3, 1))
    return im


def pack(name, h, strength, cavity):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.stack([-gx, gy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    rgb = np.stack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, np.clip(cavity, 0, 1)], -1)
    blue = n[..., 2] * 0.5 + 0.5
    os.makedirs(os.path.join(ROOT, 'grano'), exist_ok=True)
    Image.fromarray((np.stack([rgb[..., 0], rgb[..., 1], blue], -1) * 255).astype(np.uint8)).save(os.path.join(ROOT, 'grano', name + '.png'))
    return (rgb * 255 + 0.5).astype(np.uint8)


def layers():
    T = 2 * np.pi
    # tejido de sarga con costuras de hilo
    u, v = xx * 40, yy * 40
    warp = np.abs(np.sin(np.pi * (u + v * 0.5)))
    weft = np.abs(np.sin(np.pi * v * 1.0)) * 0.5
    cloth = warp * 0.7 + weft * 0.5 + spectrum(1.2, 2, 90) * 0.10
    big = spectrum(2.2, 1, 9)
    yield 'tela', cloth * 0.9 + big * 0.55, 1.5, 0.80 + 0.13 * norm01(cloth) + 0.05 * big * 0.6
    # chapa cepillada con golpes
    brush = spectrum(0.6, 4, 250, 0.12, 1.0)
    sc = scratches(170)
    dents = np.minimum(0, spectrum(2.0, 3, 22) + 1.5)
    yield 'metal', brush * 0.10 - sc * 1.0 + dents * 1.3, 1.4, 0.88 + 0.035 * brush - 0.05 * np.abs(dents) + 0.12 * sc
    # placas de quitina con poros
    a, b, _ = cells(70, 0.55)
    edge = np.clip((b - a) * 26, 0, 1)
    pores = np.clip(1 - cells(900)[0] * 95, 0, 1)
    ridg = np.sin((yy * 26 + spectrum(2, 1, 8) * 0.25) * T) * 0.5
    ch = edge ** 0.6 * 2.6 + ridg * 0.35 - pores * 0.9 + spectrum(1.6, 3, 60) * 0.16
    yield 'quitina', ch, 1.4, 0.55 + 0.38 * edge ** 0.7 - 0.16 * pores
    # goma moldeada
    k = 26
    dots = np.maximum(0, np.sin(xx * k * T) * np.sin(yy * k * T)) ** 0.7
    yield 'goma', dots * 1.4 + spectrum(1.1, 4, 160) * 0.12, 1.2, 0.80 + 0.14 * dots
    # pelo: mechones en sentido V con remolinos
    flow = spectrum(2.2, 1, 7) * 0.028
    hair = np.zeros((N, N))
    base = spectrum(0.35, 6, 256, 1.0, 0.075)
    ix = ((xx + flow) * N).astype(int) % N
    iy = (yy * N).astype(int) % N
    hair = base[iy, ix]
    clump = spectrum(1.0, 3, 40, 1.0, 0.25)[iy, ix]
    yield 'pelaje', hair * 0.95 + clump * 1.1, 1.3, 0.70 + 0.09 * hair + 0.10 * clump
    # carne: arrugas, poros y venas
    a, b, _ = cells(260)
    wr = np.clip((b - a) * 40, 0, 1)
    vein = np.clip(1 - np.abs(spectrum(1.9, 2, 14)) * 7, 0, 1)
    fl = wr ** 0.8 * 1.5 + spectrum(1.7, 3, 90) * 0.35 + vein * 1.3
    yield 'carne', fl, 1.4, 0.72 + 0.22 * wr - 0.10 * vein
    # pintura industrial: piel de naranja, roces y saltados
    chips = np.clip((spectrum(1.2, 10, 120) - 2.75) * 3, 0, 1)
    sc = scratches(110, (0.03, 0.2))
    yield 'pintura', spectrum(0.9, 20, 120) * 0.045 - chips * 0.7 - sc * 0.55 + spectrum(2.4, 1, 6) * 0.25, 1.3, 0.93 - 0.22 * chips + 0.05 * sc + 0.022 * spectrum(1.8, 1, 30)


if __name__ == '__main__':
    strip = [np.full((N, N, 3), (128, 128, 255), np.uint8)]
    for name, h, s, c in layers():
        strip.append(pack(name, h, s, c))
    out = os.path.normpath(os.path.join(ROOT, '..', '..', 'src', 'gfx', 'deck', 'models'))
    os.makedirs(out, exist_ok=True)
    im = Image.fromarray(np.concatenate(strip))
    im.save(os.path.join(out, 'grano.webp'), quality=88, method=6)
    print('grano.webp', im.size, os.path.getsize(os.path.join(out, 'grano.webp')) // 1024, 'KB')
