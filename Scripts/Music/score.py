"""Compose and render the music for both versions of the game.

Every piece shares one tempo (60 BPM), one key (D) and one 12-bar chord cycle, so
any two of them stay in step and in tune while the game crossfades between them.
One melody, THEME, runs through all of them.

GarageBand plays every note. This script writes a MIDI file per piece, GarageBand.swift
opens each one and exports it, and then this script trims the export to a seamless loop.
Run it from the repository root on a Mac with GarageBand and the screen unlocked:

    uv run --with numpy,scipy,soundfile,pyloudnorm,mido Scripts/Music/score.py [name ...]
"""
import random
import subprocess
import sys
import tempfile
from pathlib import Path

import mido
import numpy as np
import pyloudnorm
import soundfile as sf
from scipy import signal

RATE = 44100
BAR = 4  # Seconds, and beats.
CYCLE = 12 * BAR
PAD = 0.25  # Extra loop on each end of the file, to hide the encoder's padding.
HERE = Path(__file__).parent
OUT = Path("Game/Music")

EXPORTS = Path.home() / "Music/GarageBand"

# General MIDI program, how far the patch sounds above the written note, how long a note
# rings (None holds), and its measured loudness in GarageBand at notes 38, 50, 62, 74, 86.
INSTRUMENTS = {
    "piano": (0, 0, 1.5, [-29, -28, -30, -32, -32]),  # Steinway Grand Piano
    "celesta": (8, 24, 1.5, [-34, -31, -30, -30, -35]),  # Delicate Bells
    "glock": (9, 12, 1.5, [-26, -29, -32, -35, -35]),  # Glockenspiel
    "vibes": (11, 0, 2.5, [-28, -30, -29, -25, -23]),  # Vibraphone
    "marimba": (12, 0, 0.5, [-20, -21, -25, -29, -29]),  # Marimba
    "bowl": (14, 0, 3, [-18, -18, -17, -18, -24]),  # Soft Synth Bells
    "harp": (46, 0, 1.5, [-24, -25, -27, -31, -29]),  # Harp
    "strings": (48, 0, None, [-23, -28, -26, -29, -31]),  # String Ensemble
    "choir": (52, 0, None, [-29, -21, -20, -15, -21]),  # Classical Ensemble
    "horn": (60, 0, None, [-26, -26, -26, -20, -20]),  # French Horns
    "clarinet": (71, 0, None, [-26, -24, -21, -21, -21]),  # Clarinet Solo
    "oboe": (68, 0, None, [-27, -26, -24, -24, -21]),  # Oboe
    "flute": (73, 0, None, [-28, -26, -26, -26, -23]),  # Flute Solo
    "sub": (89, 0, None, [-17, -16, -16, -16, -16]),  # Classic Analog Pad
    "drift": (95, 0, None, [-15, -15, -16, -17, -18]),  # Slow Drift
    "glass": (98, 0, None, [-21, -24, -23, -26, -28]),  # Glass Sky
    "sky": (99, 0, None, [-23, -23, -22, -22, -21]),  # Stratosphere
}

D, E, Fs, G, A, B, Cs = 2, 4, 6, 7, 9, 11, 1
KEY = [Cs, D, E, Fs, G, A, B]
# Bass note, then the chord above it, for each bar.
CHORDS = [
    (D, [D, Fs, A, E]),
    (D, [D, Fs, A, Cs]),
    (B, [B, D, Fs, A]),
    (B, [B, D, Fs, E]),
    (G, [G, B, D, Fs]),
    (G, [G, B, D, A]),
    (E, [E, G, B, D]),
    (E, [E, G, B, Fs]),
    (Fs, [D, Fs, A, E]),
    (G, [G, B, D, E]),
    (A, [A, D, E, G]),
    (A, [A, Cs, E, G]),
]
# (beat, pitch, length). It climbs out of the archive, falls back, then climbs again.
THEME = [
    (0, 69, 2), (2, 74, 1), (3, 76, 1), (4, 78, 3), (7, 76, 1),
    (8, 74, 2), (10, 71, 1), (11, 73, 1), (12, 74, 4),
    (16, 71, 2), (18, 74, 1), (19, 78, 1), (20, 81, 3), (23, 78, 1),
    (24, 79, 2), (26, 78, 1), (27, 76, 1), (28, 71, 4),
    (32, 69, 2), (34, 74, 1), (35, 76, 1), (36, 78, 2), (38, 79, 1), (39, 78, 1),
    (40, 76, 3), (43, 74, 1), (44, 73, 3.5),
]  # fmt: skip


def chord(time):
    return CHORDS[int(time // BAR) % 12]


def near(pitch_class, target):
    """The pitch of this class closest to a target pitch."""
    return target + (pitch_class - target + 6) % 12 - 6


def fit(notes):
    """Moves long notes to the nearest chord tone, so a changed melody still agrees."""
    out = []
    for time, pitch, length in notes:
        if length >= 2 or time % BAR == 0:
            pitch = min((near(c, pitch) for c in chord(time)[1]), key=lambda p: (abs(p - pitch), p))
        out.append((time, pitch, length))
    return out


SCALE = [p for p in range(24, 109) if p % 12 in KEY]


def mirror(notes, axis=74):
    """The theme upside down: every step up becomes the same step down."""
    center = SCALE.index(axis)
    return fit([(t, SCALE[2 * center - SCALE.index(p)], n) for t, p, n in notes])


def backwards(notes):
    return fit([(CYCLE - t - n, p, n) for t, p, n in notes][::-1])


def slow(notes):
    return fit([(2 * t, p, 2 * n) for t, p, n in notes])


def shift(notes, by=0, octaves=0):
    return [(t + by, p + 12 * octaves, n) for t, p, n in notes]


def within(notes, start, end):
    return [n for n in notes if start <= n[0] < end]


class Piece:
    def __init__(self, seconds, seed):
        self.seconds = seconds
        self.reversed = False
        self.tracks = []
        self.rng = random.Random(seed)

    def add(self, instrument, level, notes, velocity=60, pan=0.0, legato=1.0, loose=0.012):
        """Adds a part. `level` is its loudness against the others, in decibels."""
        rng = self.rng
        played = []
        for time, pitch, length, *accent in notes:
            v = velocity + (accent[0] if accent else 0) + rng.uniform(-5, 5)
            played.append([max(0, time + rng.uniform(0, loose)), pitch, length * legato, max(8, min(120, v))])
        self.tracks.append(dict(instrument=instrument, level=level, notes=played, pan=pan))

    def bars(self, start=0, end=None):
        return [bar * BAR for bar in range(start, end or self.seconds // BAR)]

    def pad(self, instrument, level, centers, start=0, end=None, **kw):
        """Sustained chords. Each voice moves as little as it can, and holds notes that repeat."""
        chords = []
        for index, center in enumerate(centers):
            held, last = [], center
            for time in self.bars(start, end):
                tones = chord(time)[1]
                pitch = min((near(c, center) for c in tones if index < 3 or c != tones[0]),
                            key=lambda p: abs(p - last) + 0.6 * abs(p - center) + 3 * (p % 12 == held[-1][1] % 12 if held and index % 2 else 0))
                if held and held[-1][1] == pitch and held[-1][2] < 8:
                    held[-1][2] += BAR
                else:
                    held.append([time, pitch, BAR])
                last = pitch
            chords += held
        self.add(instrument, level, chords, legato=1.04, loose=0.05, **kw)

    def bass(self, instrument, level, center, start=0, end=None, **kw):
        notes = []
        for time in self.bars(start, end):
            pitch = near(chord(time)[0], center)
            if notes and notes[-1][1] == pitch and notes[-1][2] < 8:
                notes[-1][2] += BAR
            else:
                notes.append([time, pitch, BAR])
        self.add(instrument, level, notes, legato=1.03, **kw)

    def figure(self, instrument, level, base, pattern, step, start=0, end=None, length=2.0, skip=0.0, **kw):
        """Broken chords. The pattern counts chord tones up from the one nearest `base`."""
        notes = []
        for time in self.bars(start, end):
            _, tones = chord(time)
            ladder = [p for p in range(base - 5, base + 40) if p % 12 in {t % 12 for t in tones}]
            for i in range(round(BAR / step)):
                rung = pattern[i % len(pattern)]
                if rung is None or (i and self.rng.random() < skip):
                    continue
                notes.append((time + i * step, ladder[rung], length, 10 if i == 0 else 0))
        self.add(instrument, level, notes, **kw)


def title():
    p = Piece(48, 1)
    p.pad("strings", -3, [50, 57, 66], velocity=45)
    p.bass("sub", -9, 38)
    p.figure("harp", -2, 50, [0, None, 2, None, 4, None, 5, None], 0.5, skip=0.2, pan=-0.3, velocity=50)
    p.add("piano", 0, within(THEME, 0, 16) + within(THEME, 32, 48), 58, 0.1)
    p.add("celesta", -5, shift(within(THEME, 20, 30), 0, 1), 45, 0.4)
    return p


def scriptorium():
    """Paper, brass and dust. Harp and an old piano turn the pages."""
    p = Piece(96, 2)
    p.pad("strings", -9, [50, 57, 66, 69], velocity=45)
    p.figure("harp", -4, 50, [0, 2, 4, 5, 6, 5, 4, 2], 0.5, end=12, pan=-0.35, velocity=55)
    p.figure("harp", -5, 50, [0, 2, 4, 6, 7, 6, 5, 3], 0.5, start=12, pan=-0.35, velocity=58, skip=0.12)
    p.add("clarinet", -2, THEME, 55, 0.2, 0.98)
    p.add("piano", -1, shift(THEME, 48) + shift(within(THEME, 16, 48), 48, -1), 60, 0.1)
    # The flute answers wherever the melody rests.
    p.add("flute", -6, [(53, 81, 1), (54, 78, 1), (55, 76, 1), (60, 78, 1), (61, 81, 1), (62, 83, 2), (76, 83, 1), (77, 81, 1),
                        (78, 79, 1), (79, 78, 1), (92, 76, 1), (93, 73, 1), (94, 69, 2)], 50, 0.45)
    p.add("celesta", -9, [(t + d, near(chord(t)[1][i], 88), 1) for t in p.bars() if t % 8 == 4 for i, d in enumerate((1.5, 2, 2.75))], 45, 0.5)
    p.bass("strings", -11, 38, start=12, velocity=45)
    p.pad("glass", -16, [69], velocity=40)
    return p


def cistern():
    """Deep water. The theme sinks to half speed, under rings that never line up."""
    p = Piece(96, 3)
    p.bass("sub", -8, 38)
    p.pad("choir", -8, [50, 57, 62], velocity=42)
    p.bass("drift", -10, 50, velocity=45)
    p.figure("vibes", -4, 57, [0, 2, 4, 5, 3, 1], BAR / 6, pan=0.35, velocity=48, skip=0.25, length=3)
    p.figure("harp", -7, 62, [4, 3, 2, 1, 0], 0.8, start=8, pan=-0.45, velocity=45, skip=0.3, length=3)
    p.add("horn", 0, shift(slow(THEME), 0, -1), 50, -0.1, 1.0)
    p.add("bowl", -9, [(t, near(chord(t)[0], 62), 7) for t in p.bars() if t % 16 == 0], 55, 0.1)
    p.add("choir", -12, shift(within(THEME, 16, 32), 48), 38, 0.2, 1.05)
    p.add("celesta", -12, [(t + d, near(chord(t)[1][int(d) % 4], 86), 1) for t in p.bars() for d in (p.rng.choice([1, 1.5, 3.25]),)], 40, -0.5)
    return p


def meridian():
    """A clock hung from its own floor. The theme plays in a mirror, then in reverse."""
    p = Piece(96, 4)
    upside_down = mirror(THEME, 76)
    p.pad("choir", -11, [66, 69, 74], velocity=38)
    # Threes against fours: the escapement and the pendulum meet once a bar.
    p.figure("marimba", -5, 62, [0, 2, 4], 0.5, pan=-0.25, velocity=50, length=0.4, loose=0.0)
    p.figure("glock", -13, 74, [2, None, None], BAR / 12, pan=0.55, velocity=40, length=1, loose=0.0)
    p.figure("harp", -8, 50, [0, None, None, 2, None, None, 4, None], 0.5, pan=0.3, velocity=55, start=12)
    p.add("celesta", 1, shift(upside_down, 0, 1), 58, 0.1)
    p.add("oboe", 2, shift(backwards(upside_down), 48), 50, -0.1, 0.98)
    p.add("celesta", -2, shift(upside_down, 48, 1), 48, 0.45)
    p.pad("glass", -7, [62, 74], velocity=42)
    p.bass("sub", -14, 50)
    return p


def confluence():
    """Both machines at once: water, clockwork, and the theme against its reflection."""
    p = Piece(96, 5)
    reflection = mirror(THEME, 71)
    p.pad("strings", -5, [50, 57, 62, 69], velocity=58)
    p.bass("strings", -7, 38, velocity=60)
    p.bass("sub", -12, 38)
    p.figure("harp", -6, 50, [0, 2, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1], BAR / 12, pan=-0.4, velocity=52)
    p.figure("marimba", -11, 62, [0, 2, 4], 0.5, pan=0.35, velocity=50, length=0.4, loose=0.0)
    p.add("horn", -1, shift(THEME, 0, -1), 60, 0.1, 1.0)
    p.add("clarinet", -5, reflection, 52, -0.3, 0.98)
    p.add("strings", 0, shift(THEME, 48) + shift(THEME, 48, 1), 62, 0.1, 1.04)
    p.add("horn", -5, shift(reflection, 48, -1), 55, -0.2, 1.0)
    p.pad("choir", -9, [66, 69, 74], start=12, velocity=50)
    p.figure("vibes", -11, 69, [0, 3, 1, 4, 2, 5], BAR / 6, pan=0.5, velocity=45, start=12, length=2)
    p.add("bowl", -12, [(t, 50, 7) for t in (0, 48)], 60)
    return p


def table():
    """The starting table, one size too large. The theme on the smallest thing in the room."""
    p = Piece(48, 6)
    p.add("celesta", 0, shift(within(THEME, 0, 16) + within(THEME, 32, 48), 0, 1), 50, 0.1)
    p.add("glock", -5, shift(within(THEME, 16, 32), 0, 0), 38, -0.3)
    p.pad("choir", -3, [69, 74], velocity=35)
    p.pad("strings", -6, [78, 86], velocity=30)
    p.figure("harp", -4, 62, [0, None, None, 3, None, None, 5, None], 0.5, pan=-0.3, velocity=40)
    return p


def beyond():
    """Outside. The theme arrives whole, and everyone who learned it joins in."""
    p = Piece(96, 7)
    p.pad("strings", -6, [50, 57, 66, 69], velocity=52)
    p.figure("piano", -5, 50, [0, 2, 4, 5, 6, 5, 4, 2], 0.5, pan=-0.15, velocity=50)
    p.add("piano", 0, THEME, 64, 0.1)
    p.add("clarinet", -8, shift(mirror(THEME, 71), 0, 0), 42, -0.35)
    p.pad("choir", -7, [66, 69, 74], start=12, velocity=52)
    p.pad("choir", -9, [50, 57], start=12, velocity=50)
    p.add("strings", -1, shift(THEME, 48) + shift(THEME, 48, 1), 62, 0.1, 1.04)
    p.add("horn", -4, shift(THEME, 48, -1), 58, -0.1)
    p.figure("harp", -8, 50, [0, 2, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1], BAR / 12, start=12, pan=0.4, velocity=52)
    p.add("celesta", -8, shift(THEME, 48, 1), 45, 0.4)
    p.bass("strings", -9, 38, start=8, velocity=52)
    return p


# Layers that rise and fall over any room as its state changes.


def flood():
    """High water: low voices, bowls and a slow swell."""
    p = Piece(48, 8)
    p.pad("choir", 0, [45, 50, 57], velocity=50)
    p.bass("sub", -3, 38)
    p.add("bowl", -4, [(t + 2, near(chord(t)[1][2], 57), 6) for t in p.bars() if t % 8 == 0], 55, 0.3)
    p.figure("vibes", -6, 50, [0, 1, 2, 3, 4, 3, 2, 1], 0.25, velocity=38, pan=-0.4, length=1.5, loose=0.02)
    return p


def inverted():
    """Reversed gravity: chords that arrive before they're struck.

    Written back to front. The recording is flipped afterward, which puts each chord's
    strike on its own downbeat with its echo running up to it."""
    p = Piece(48, 9)
    p.reversed = True
    harp, bells = [], []
    for time in p.bars():
        flipped = (CYCLE - time) % CYCLE
        harp += [(flipped + i * 0.05, near(t, 69 - 12 * (i % 2)), 3) for i, t in enumerate(chord(time)[1])]
        if time % 8 == 4:
            bells += [(flipped + 0.5 + i * 0.25, near(t, 86), 3) for i, t in enumerate(chord(time)[1])]
    p.add("harp", 0, sorted(harp), 62, -0.3)
    p.add("celesta", -4, sorted(bells), 52, 0.4)
    p.add("glass", -3, [(((CYCLE - t - BAR) % CYCLE), near(chord(t)[1][2], 69), 4) for t in p.bars()], 45)
    return p


def tension():
    """A spring running down: plucked eighths over a pulse that won't sit still."""
    p = Piece(48, 10)
    p.figure("marimba", 0, 50, [0, 0, 2, 0, 0, 3, 0, 1], 0.25, velocity=60, length=0.16, loose=0.0)
    p.figure("harp", -2, 38, [0, None, 0, None, 0, None, 0, 1], 0.5, velocity=75, length=0.8, loose=0.0)
    p.add("strings", -4, [(t, near(A, 81), 4) for t in p.bars()], 40, 0.2, 1.05)
    return p


def sealed():
    """An archive saved. It lingers as the arch opens."""
    p = Piece(48, 11)
    p.pad("choir", 0, [66, 69, 74, 78], velocity=55)
    p.pad("sky", -8, [62], velocity=45)
    p.pad("strings", -4, [74, 81], velocity=45)
    p.add("horn", -4, shift(within(THEME, 0, 8) + within(THEME, 32, 40), 0, -1), 50, -0.2)
    p.figure("glock", -12, 74, [4, None, 2, None, 5, None, 3, None], 0.5, velocity=38, pan=0.4, length=2)
    return p


# Loudness of each file. Layers sit under the rooms.
PIECES = {
    title: -23, scriptorium: -22, cistern: -22, meridian: -23, confluence: -20.5, table: -25, beyond: -20.5,
    flood: -27, inverted: -28, tension: -27, sealed: -25,
}  # fmt: skip


def reverb():
    """A tall stone room: stereo noise that dies away over five seconds, dark at the end."""
    rng = np.random.default_rng(304)
    n = 5 * RATE
    t = np.arange(n) / RATE
    noise = rng.standard_normal((n, 2))
    b, a = signal.butter(2, 1400 / (RATE / 2))
    dark = signal.lfilter(b, a, noise, axis=0)
    wet = 0.35 * noise * np.exp(-t * 4.2)[:, None] + dark * np.exp(-t * 1.7)[:, None]
    b, a = signal.butter(2, [160 / (RATE / 2), 7000 / (RATE / 2)], "band")
    wet = signal.lfilter(b, a, wet, axis=0) * np.minimum(1, t / 0.03)[:, None]
    return wet / np.sqrt((wet**2).sum(0))


def wrap(x, n):
    """Folds whatever rings past the end back over the start, so the loop has no seam."""
    out = x[:n].copy()
    rest = x[n:]
    while len(rest):
        k = min(n, len(rest))
        out[:k] += rest[:k]
        rest = rest[k:]
    return out


def loudness(x):
    return pyloudnorm.Meter(RATE).integrated_loudness(x)


def export(make):
    return EXPORTS / f"last-index-{make.__name__}.wav"


def gains(piece):
    """How far to turn each part down so it lands at its level against the others."""
    found = []
    for track in piece.tracks:
        _, _, ring, table = INSTRUMENTS[track["instrument"]]
        energy = 0
        for _, pitch, length, velocity in track["notes"]:
            db = np.interp(pitch, [38, 50, 62, 74, 86], table) + (velocity - 50) * 0.25
            energy += 10 ** (db / 10) * (min(length, ring) if ring else length)
        found.append(track["level"] - 10 * np.log10(energy / piece.seconds))
    return [g - max(found) for g in found]


def midi(piece, path):
    # GarageBand's volume is 0 dB at 90 and moves 12 dB each time the value doubles.
    file = mido.MidiFile(ticks_per_beat=480)
    file.tracks.append(mido.MidiTrack([
        mido.MetaMessage("set_tempo", tempo=1000000),
        mido.MetaMessage("time_signature", numerator=4, denominator=4),
        mido.MetaMessage("key_signature", key="D")]))
    for i, (part, gain) in enumerate(zip(piece.tracks, gains(piece), strict=True)):
        program, above, *_ = INSTRUMENTS[part["instrument"]]
        channel = i + (i >= 9)  # Channel 10 is drums.
        track = mido.MidiTrack([
            mido.MetaMessage("track_name", name=part["instrument"]),
            mido.Message("program_change", channel=channel, program=program),
            mido.Message("control_change", channel=channel, control=7, value=max(1, round(90 * 10 ** (gain / 40)))),
            mido.Message("control_change", channel=channel, control=10, value=round(64 + 63 * part["pan"]))])
        # A note that repeats while it still sounds is cut just before the repeat.
        notes, sounding = [], {}
        for time, pitch, length, velocity in sorted(part["notes"]):
            note = [round(time * 480), round((time + length) * 480), pitch - above, round(velocity)]
            if pitch in sounding:
                sounding[pitch][1] = min(sounding[pitch][1], note[0] - 1)
            sounding[pitch] = note
            notes.append(note)
        events = [(on, 1, p, v) for on, off, p, v in notes if off > on] + [(off, 0, p, 0) for on, off, p, v in notes if off > on]
        now = 0
        for tick, on, pitch, velocity in sorted(events):
            track.append(mido.Message("note_on" if on else "note_off", channel=channel, note=pitch, velocity=velocity, time=tick - now))
            now = tick
        file.tracks.append(track)
    file.save(path)


def master(make):
    name, piece = make.__name__, make()
    x, rate = sf.read(export(make))
    assert rate == RATE and len(x) >= piece.seconds * RATE, f"{name}: unexpected export"
    n = piece.seconds * RATE
    mix = wrap(x, n)
    # One shared room over GarageBand's own reverbs. Working on two copies of the loop
    # keeps the echo and the filter seamless too.
    twice = np.concatenate([mix, mix])
    echo = signal.oaconvolve(twice, reverb(), axes=0)[n : 2 * n]
    mix = mix + 0.3 * echo
    if piece.reversed:
        mix = mix[::-1]
    b, a = signal.butter(1, 30 / (RATE / 2), "high")
    mix = signal.lfilter(b, a, np.concatenate([mix, mix]), axis=0)[n:]
    mix *= 10 ** ((PIECES[make] - loudness(mix)) / 20)
    # Round off only the tallest peaks.
    over = np.abs(mix) > 0.6
    mix[over] = np.sign(mix[over]) * (0.6 + 0.29 * np.tanh((np.abs(mix[over]) - 0.6) / 0.29))
    pad = round(PAD * RATE)
    with tempfile.TemporaryDirectory() as folder:
        wav = Path(folder) / "mix.wav"
        sf.write(wav, np.concatenate([mix[-pad:], mix, mix[:pad]]), RATE, subtype="PCM_24")
        subprocess.run(["afconvert", "-f", "m4af", "-d", "aac", "-b", "80000", "-q", "127", "-s", "2", wav, OUT / f"{name}.m4a"], check=True)
    size = (OUT / f"{name}.m4a").stat().st_size / 1e6
    print(f"{name:12} {piece.seconds}s  {loudness(mix):6.1f} LUFS  peak {np.abs(mix).max():.2f}  {over.mean():.4%} rounded  {size:.2f} MB")


def main():
    chosen = [f for f in PIECES if not sys.argv[1:] or f.__name__ in sys.argv[1:]]
    OUT.mkdir(exist_ok=True)
    files = []
    for make in chosen:
        files.append(HERE / f"{export(make).stem}.mid")
        midi(make(), files[-1])
    with tempfile.TemporaryDirectory() as folder:
        driver = Path(folder) / "garageband"
        subprocess.run(["swiftc", "-O", HERE / "GarageBand.swift", "-o", driver], check=True)
        subprocess.run([driver, *files], check=True)
    for make in chosen:
        master(make)
        export(make).unlink()


if __name__ == "__main__":
    main()
