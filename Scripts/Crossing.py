"""Render the three mono spatial sources for Cross passage. Needs Python 3 and FFmpeg."""
from math import exp, sin, tanh, tau
from pathlib import Path
from random import Random
from struct import pack
from subprocess import run

RATE = 44100
rng = Random(729)


def write(name, seconds, voice):
    samples = [0.0] * round(RATE * seconds)
    low = middle = high = 0.0
    data = bytearray()
    for i in range(len(samples)):
        t = i / RATE
        n = rng.uniform(-1, 1)
        low += 0.009 * (n - low)
        middle += 0.047 * (n - middle)
        high += 0.38 * (n - high)
        sample = voice(t, 3.1 * low, middle - low, high - middle)
        for delay, gain in [(0.081, 0.17), (0.163, 0.11), (0.279, 0.075)]:
            offset = i - round(delay * RATE)
            if offset >= 0:
                sample += samples[offset] * gain
        samples[i] = sample
        fade = min(1, t * 120, (seconds - t) * 4)
        data.extend(pack("<h", int(29900 * tanh(sample) * fade)))
    path = Path("Game/Resources") / (name + ".m4a")
    run(["ffmpeg", "-loglevel", "error", "-y", "-f", "s16le", "-ar", str(RATE),
         "-ac", "1", "-i", "-", "-c:a", "aac", "-b:a", "112k", str(path)], input=data, check=True)


def chime(t, pitch, decay):
    if t < 0:
        return 0.0
    phase = t * tau * pitch
    body = sin(phase) + 0.32 * sin(phase * 2.007) + 0.15 * sin(phase * 3.87)
    return body * exp(-decay * t) * min(1, t * 185)


def gate(t, bass, mid, air):
    # Two catches, then the resonant shell of the whole brass arch.
    value = 0.16 * chime(t, 146.83, 3.2) + 0.078 * chime(t - 0.132, 440, 3.6)
    for hit in [0, 0.135, 0.37]:
        if t > hit:
            value += (air * 0.42 + bass * 1.5) * exp(-32 * (t-hit))
    value += 0.19 * chime(t - 0.37, 73.42, 1.63) + 0.06 * chime(t - 0.42, 659.25, 1.72)
    pull = exp(-4.9 * abs(t - 1.25))
    value += pull * (0.36 * sin(tau * (53*t + 23*t*t)) + bass * 0.8 + mid * 0.62)
    return value


# The center of each ring passes the listener at these offsets from the moving source's start.
times = [0.67, 1.23, 1.59, 1.90, 2.19, 2.48, 2.79, 3.15, 3.58]
pitches = [220, 293.66, 440, 659.25, 880, 554.37, 440, 329.63, 293.66]


def stream(t, bass, mid, air):
    envelope = min(1, t * 1.7, (4.05 - t) * 1.46)
    flow = 0.32 * bass + 0.13 * mid + 0.075 * sin(tau * (73.43*t + 0.38*sin(2.2*t)))
    for i, strike in enumerate(times):
        dt = t - strike
        if not -0.52 < dt < 0.9:
            continue
        pulse = exp(-abs(dt) * 10.3)
        whistle = sin(tau * (dt * (172 + i * 11) - 110 * dt * dt))
        flow += pulse * (0.34 * bass + 1.12 * mid + 0.12 * air + 0.093 * whistle)
        flow += 0.066 * chime(dt + 0.027, pitches[i], 5.2)
    return envelope * flow


def arrival(t, bass, mid, air):
    # Detuned harmonics of the city's chord bloom behind the glass and slowly die away.
    choir = 0
    for i, pitch in enumerate([146.83, 220, 293.66, 369.99, 440, 659.25]):
        phase = tau * pitch*t + 0.31 * sin(17*t + i)
        choir += sin(phase) + 0.43 * sin(phase * 1.003 + i) + 0.23 * sin(phase * 3.002)
    value = choir * 0.045 * exp(-1.9 * abs(t-0.39))
    value += (bass + 0.28 * mid) * exp(-6.8 * abs(t-0.47))
    value += 0.18 * chime(t-0.42, 110, 2.3) + 0.06 * chime(t-0.45, 880, 1.8)
    value += 0.132 * chime(t-1.22, 659.25, 2.18) + 0.048 * chime(t-1.29, 1318.5, 1.75)
    return value


write("unfold", 2.54, gate)
write("slipstream", 4.05, stream)
write("arrival", 3.59, arrival)
