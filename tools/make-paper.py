"""Makes the parchment: two seamless tiles, laid over each other at different sizes so that the repeat doesn't show.

    python3 tools/make-paper.py

public/img/paper.webp is fine grain with fibres, public/img/stains.webp soft see-through stains. Text and links must
keep a contrast of 4.5 on the darkest stain, so measure that after a change. Needs numpy and Pillow.
"""
from pathlib import Path

import numpy as np
from PIL import Image

out = Path(__file__).resolve().parent.parent / 'public/img'
rng = np.random.default_rng(7)


def noise(n, low, high, power):
    """Seamless noise: only waves that fit `low` to `high` times into the tile, the finer the fainter."""
    f = np.fft.fftfreq(n) * n
    k = np.hypot(*np.meshgrid(f, f))
    strength = np.where((k >= low) & (k <= high), 1 / np.maximum(k, 1) ** power, 0)
    x = np.real(np.fft.ifft2(np.fft.fft2(rng.standard_normal((n, n))) * strength))
    return x / x.std()


# The paper: grain, a slight unevenness, and light and dark fibres that wander across it.
n = 640
fibres = np.zeros((n, n))
for _ in range(520):
    x, y = rng.uniform(0, n, 2)
    angle, bend = rng.uniform(0, np.pi), rng.uniform(-.03, .03)
    shade = rng.choice([-1, 1]) * rng.uniform(.4, 1)
    for _ in range(int(rng.uniform(14, 60))):
        fibres[int(y) % n, int(x) % n] += shade
        x += np.cos(angle)
        y += np.sin(angle)
        angle += bend
f = np.fft.fftfreq(n) ** 2
soft = np.fft.ifft2(np.fft.fft2(fibres) * np.exp(-np.add.outer(f, f) * 22)).real
light = 2.6 * noise(n, 60, 320, .35) + 3 * noise(n, 10, 60, .9) + 14 * soft / np.abs(soft).max()
paper = np.array([239, 226, 194.]) + light[..., None] * np.array([1, 1.03, 1.15])
Image.fromarray(np.clip(paper, 0, 255).astype('uint8')).save(out / 'paper.webp', quality=72, method=6)

# The stains: soft patches, and the thin rings that dried water leaves.
m = 512
patches, rings = noise(m, 1, 14, 1.5), noise(m, 2, 30, 1.2)
alpha = np.clip(np.clip(patches - .35, 0, 2.2) / 2.2 * .24 + np.exp(-((rings - 1.25) / .09) ** 2) * .045, 0, .25)
stains = np.zeros((m, m, 4))
stains[..., :3] = [139, 96, 44]
stains[..., 3] = alpha * 255
Image.fromarray(stains.astype('uint8')).save(out / 'stains.webp', quality=70, method=6)
