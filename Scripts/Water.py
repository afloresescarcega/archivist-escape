"""Synthesize the sounds of the flooded archive. Run at the repository root."""
from math import exp, pi, sin, tau, tanh
from pathlib import Path
from random import Random
from struct import pack
from subprocess import run

RNG = Random(24601)
RATE = 32000


def render(name, seconds, wash, sprays, resonances, *, loop=False):
    samples = [0.0] * int(RATE * seconds)
    # Band-limited rushing water, with slower eddies below the hiss.
    low = mid = high = 0.0
    for i in range(len(samples)):
        t = i / RATE
        noise = RNG.uniform(-1, 1)
        low += 0.023 * (noise - low)
        mid += 0.17 * (noise - mid)
        high += 0.53 * (noise - high)
        swell = 0.78 + 0.16 * sin(4.3 * t) + 0.1 * sin(8.73 * t + 2)
        samples[i] = (low * 2.1 + mid * 0.61 + (high - mid) * 0.19) * wash(t) * swell

    # Tiny rising chirps of different sizes, like bubbles breaking in succession.
    for start, span, count, minimum, maximum, level in sprays:
        for _ in range(count):
            offset = round(RATE * (start + span * RNG.random() ** 1.55))
            hz = RNG.uniform(minimum, maximum)
            life = RNG.uniform(0.018, 0.074) * min(1, 1100 / hz)
            gain = RNG.uniform(0.34, 1.0) * level
            for j in range(min(int(life * RATE * 3), len(samples) - offset)):
                t = j / RATE
                tone = sin(tau * hz * (1 + 0.14 * t / life) * t)
                samples[offset + j] += tone * gain * min(1, t * 1300) * exp(-2.75 * t / life)

    for start, hz, gain, decay in resonances:
        offset = int(RATE * start)
        for i in range(offset, len(samples)):
            t = (i - offset) / RATE
            samples[i] += gain * min(t * 680, 1) * exp(-t * decay) * sin(tau * hz * t)

    data = bytearray()
    for i, sample in enumerate(samples):
        fade = 0.004 if loop else 0.02
        envelope = min(1, i / (RATE * 0.003), (len(samples) - i) / (RATE * fade))
        data.extend(pack("<h", int(29600 * tanh(sample * envelope))))
    path = Path("Game/Resources") / (name + ".m4a")
    run(["ffmpeg", "-loglevel", "error", "-y", "-f", "s16le", "-ar", str(RATE), "-ac", "1",
         "-i", "-", "-c:a", "aac", "-b:a", "80k", str(path)], input=data, check=True)


render("chassis", 2.8, lambda t: 0.57 * exp(-3.0 * t) + 0.09 * exp(-1.4 * t),
       [(0, 0.52, 62, 110, 760, 0.087), (0.24, 0.96, 17, 1540, 3540, 0.051)],
       [(0.013, 109, 0.21, 3.4), (0.03, 326.7, 0.127, 2.91), (0.1, 437, 0.093, 2.1),
        (0.198, 1318, 0.028, 3), (0.41, 2638, 0.039, 5), (0.53, 659, 0.039, 2)])
render("fingertip", 0.82, lambda t: 0.26 * exp(-12 * t),
       [(0, 0.12, 7, 460, 1510, 0.119), (0.04, 0.27, 4, 2010, 3510, 0.051)],
       [(0.02, 1760, 0.051, 7), (0.04, 884, 0.044, 8)])
render("sweep", 0.89, lambda t: 0.95 * min(1, t * 17) * exp(-5.1 * t),
       [(0, 0.29, 48, 270, 1609, 0.092), (0.04, 0.51, 28, 1000, 3300, 0.062)], [])
render("droplets", 1.24, lambda t: 0.14 * exp(-8 * t),
       [(0, 0.074, 7, 470, 1300, 0.12), (0.14, 0.27, 5, 1030, 2240, 0.097),
        (0.58, 0.08, 3, 1790, 3200, 0.052)],
       [(0.14, 1568, 0.055, 11), (0.39, 1174, 0.045, 10), (0.63, 1760, 0.038, 14)])
render("submergedBell", 1.93, lambda t: 0.48 * exp(-6.4 * t),
       [(0, 0.23, 31, 116, 670, 0.13), (0.08, 0.43, 19, 960, 2050, 0.067)],
       [(0, 204, 0.23, 4), (0.029, 401, 0.15, 3.3), (0.03, 587, 0.068, 5), (0.11, 980, 0.052, 4.4)])
render("wetGlass", 1.78, lambda t: 0.45 * exp(-6.8 * t),
       [(0, 0.49, 39, 420, 1800, 0.092)],
       [(0.014, 660, 0.136, 3.8), (0.054, 1398, 0.067, 4.6), (0.12, 1976, 0.05, 3.9)])
render("swell", 12, lambda t: 0.205 + 0.076 * sin(pi * t / 3) + 0.052 * sin(pi * t / 2),
       [(0, 11.96, 360, 144, 850, 0.039), (0, 11.6, 188, 980, 2870, 0.017)], [], loop=True)
render("sluice", 2.1, lambda t: 0.69 * min(1, t * 6) * exp(-2.1 * t),
       [(0, 0.63, 70, 159, 657, 0.079), (0.13, 1.19, 54, 707, 2720, 0.043)],
       [(0.014, 92, 0.11, 8), (0.19, 347, 0.056, 9)])
render("ebb", 1.86, lambda t: 0.5 * min(1, 4 * t) * exp(-1.92 * t),
       [(0, 1.17, 102, 112, 449, 0.091), (0.9, 0.45, 14, 83, 269, 0.13)],
       [(0.18, 97, 0.132, 3), (0.27, 60, 0.097, 2.7)])
