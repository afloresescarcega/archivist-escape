"""Build the original loop and short instrument cues with Python and ffmpeg."""
import math
import random
import struct
import subprocess
from pathlib import Path

rate = 24000
out = Path("Game/Resources")
rng = random.Random(304)
tau = math.tau


def write(name, duration, sample, stereo=False):
    data = bytearray()
    for i in range(round(duration * rate)):
        time = i / rate
        for side in range(2 if stereo else 1):
            value = sample(time, side)
            data.extend(struct.pack("<h", int(30000 * math.tanh(value))))
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "s16le", "-ar", str(rate),
                    "-ac", "2" if stereo else "1", "-i", "-", "-c:a", "aac",
                    "-b:a", "112k" if stereo else "56k", str(out / (name + ".m4a"))],
                   input=data, check=True)


def bell(time, frequency, decay=2.8):
    return math.exp(-time*decay) * min(1, time*100) * (
        math.sin(time*tau*frequency) + 0.23*math.sin(time*tau*frequency*2.008)
        + 0.12*math.sin(time*tau*frequency*3.24))


def drone(t, side):
    phase = tau*t/40
    value = 0.0
    for i, pitch in enumerate([73.425, 110, 146.825, 184.975, 220.025, 329.625]):
        p = phase * (i + 1) + 0.3*side + i
        value += (0.025 + 0.014*math.sin(p)) * math.sin(tau*pitch*t + math.sin(p)*0.9 + i*side)
    for start, pitch in [(3,440), (5.5,554.37), (11,329.63), (18,659.25), (19,880), (24,554.37), (31,293.66)]:
        delta = (t - start - 0.06*side) % 40
        value += 0.05 * bell(delta,pitch,0.46) * min(1,delta*3)
    return value


write("Drift",40,drone,True)
for name, chord, duration in [
        ("lift",[440,659.25],0.9), ("tick",[880],0.3), ("socket",[293.66,440],1.2),
        ("transfer",[293.66,440,554.37,659.25,880],2.8), ("blocked",[146.83,138.59],0.45),
        ("passage",[220,329.63,440,554.37],2.4), ("gravity",[329.63,220,146.83],1.6),
        ("water",[220,293.66,329.63],2.2)]:
    def note(t, _):
        value = 0
        for i, hz in enumerate(chord):
            delta = t-i*duration*0.105
            if delta >= 0:
                value += 0.2*bell(delta,hz,5/duration)
        if name == "water":
            value += rng.uniform(-0.028,0.028)*math.sin(math.pi*t/duration)
            value += 0.055*math.sin(tau*(120+30*math.sin(t*14))*t)
        if name in ("gravity","passage"):
            value += 0.13*math.sin(tau*t*(98-21*t))
        return value * min(1,t*80,(duration-t)*10)
    write(name,duration,note)
