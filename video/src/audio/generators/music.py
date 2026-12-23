"""Composes the music bed to the timeline, so there is nothing to license.

    python music.py src/script/timings.json bed.wav

At 96 beats per minute a bar lasts exactly 2.5 seconds, so with the default
scene windows every scene change falls on a bar line. Each scene has its own
harmony and instruments, and the rhythm drops out under the lines in HUSH.
"""
import json
import sys
from dataclasses import dataclass
from functools import lru_cache

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, oaconvolve, sosfilt

SR = 48_000
BEAT = 60 / 96
BAR = 4 * BEAT
RELEASE = 1.4
TABLE = 4096
rng = np.random.default_rng(11)

# Name: bass note, then the pad voicing, as MIDI notes.
CHORDS = {
    "Dm9": (38, (53, 57, 60, 64)),
    "Bbmaj7": (34, (53, 57, 62, 65)),
    "Gm7": (31, (53, 58, 62, 65)),
    "A": (33, (52, 57, 61, 64)),
    "F": (29, (53, 57, 60, 67)),
    "C/E": (28, (55, 60, 62, 67)),
    "C": (36, (52, 55, 60, 62)),
    "Csus": (36, (53, 55, 60, 62)),
    "G": (31, (50, 55, 59, 62)),
    "F/A": (33, (53, 57, 60, 65)),
}


@dataclass(frozen=True)
class Section:
    chords: tuple[str, ...]
    cutoff: float  # brightness of the pad, in Hz
    pad: float
    bass: float
    pulse: bool = False  # bass in eighths instead of one long note
    kicks: tuple[float, ...] = ()  # beats of the bar
    hat: float = 0.0
    arp: tuple[int, ...] = ()  # chord tones, spread evenly over the bar
    arp_level: float = 0.0
    bell: float = 0.0
    drone: float = 0.0
    build: int = 0  # bars before the rhythm joins in
    gain_db: float = 0.0  # against the other sections


SECTIONS = {
    # Tense and ticking.
    "hook": Section(
        ("Dm9", "Bbmaj7", "Gm7", "A"), 700, pad=0.7, bass=0.75, pulse=True,
        kicks=(0, 1.5, 3), hat=0.55,
    ),
    # Curious. The first melodic figure appears.
    "setup": Section(
        ("Dm9", "Bbmaj7", "F", "C"), 850, pad=0.8, bass=0.65, pulse=True,
        kicks=(0, 2.5), hat=0.4, arp=(0, 2, 1, 3), arp_level=0.4,
    ),
    # Warm and open.
    "street": Section(
        ("F", "C/E", "Dm9", "Bbmaj7"), 1100, pad=0.9, bass=0.7,
        kicks=(0, 2), hat=0.25, arp=(0, 2, 1, 3, 2, 1, 3, 2), arp_level=0.55, build=2,
    ),
    # The engine room: running sixteenths over a steady kick.
    "machine": Section(
        ("Dm9", "F", "C", "G"), 1000, pad=0.7, bass=0.7, pulse=True,
        kicks=(0, 1, 2, 3), hat=0.6,
        arp=(0, 1, 2, 3, 1, 2, 3, 4, 2, 3, 4, 3, 2, 1, 3, 2), arp_level=0.5, build=2,
        gain_db=0.5,
    ),
    # Low, slow, uneasy.
    "trap": Section(
        ("Dm9", "Dm9", "Bbmaj7", "A"), 560, pad=0.85, bass=0.6,
        kicks=(0, 2.75), hat=0.3, arp=(0, 3), arp_level=0.35, drone=0.55, build=2,
        gain_db=-0.5,
    ),
    # Nearly nothing: room for the one idea to land.
    "swap": Section(
        ("Bbmaj7", "F/A", "Gm7", "Csus"), 900, pad=0.9, bass=0.5, bell=0.6,
        gain_db=-1,
    ),
    # Everything resolves.
    "outro": Section(
        ("F", "C/E", "Dm9", "Bbmaj7"), 1500, pad=1.0, bass=0.75,
        kicks=(0, 1, 2, 3), hat=0.45, arp=(0, 2, 1, 3, 2, 1, 3, 2), arp_level=0.6, bell=0.4,
        gain_db=1,
    ),
}

# The lines that carry the argument. The rhythm holds its breath for them.
HUSH = ("b7", "c11", "d7")


def hz(note: float) -> float:
    return 440 * 2 ** ((note - 69) / 12)


def ticks(length: float) -> np.ndarray:
    return np.arange(int(length * SR)) / SR


def highpass(signal: np.ndarray, cutoff: float) -> np.ndarray:
    return sosfilt(butter(2, cutoff, "highpass", fs=SR, output="sos"), signal, axis=0)


@lru_cache(maxsize=None)
def filtered_saw(freq: float, cutoff: float) -> np.ndarray:
    """One cycle of a sawtooth that has already been through a low-pass filter."""
    phase = 2 * np.pi * np.arange(TABLE) / TABLE
    wave = np.zeros(TABLE)
    for n in range(1, int(6000 / freq) + 1):
        wave += np.sin(n * phase) / n / np.sqrt(1 + (n * freq / cutoff) ** 5)
    return wave.astype(np.float32)


@lru_cache(maxsize=None)
def pad(notes: tuple[int, ...], length: float, cutoff: float) -> np.ndarray:
    t = ticks(length + RELEASE)
    out = np.zeros((len(t), 2), np.float32)
    for note in notes:
        wave = filtered_saw(hz(note), cutoff)
        for cents, left, right in ((-7, 0.9, 0.3), (0, 0.6, 0.6), (7, 0.3, 0.9)):
            phase = rng.random() + t * hz(note + cents / 100)
            voice = wave[(phase * TABLE).astype(np.int64) % TABLE]
            out[:, 0] += voice * left
            out[:, 1] += voice * right
    swell = np.sin(np.pi / 2 * np.minimum(1, t / 0.55)) ** 2
    fall = np.cos(np.pi / 2 * np.clip((t - length) / RELEASE, 0, 1)) ** 2
    return out * (swell * fall)[:, None].astype(np.float32) / len(notes)


@lru_cache(maxsize=None)
def pluck(note: float) -> np.ndarray:
    t = ticks(0.9)
    tone = sum(
        level * np.sin(2 * np.pi * hz(note) * n * t) * np.exp(-t * decay)
        for n, level, decay in ((1, 1.0, 5.5), (2, 0.38, 9), (3, 0.16, 15), (4, 0.07, 24))
    )
    return (tone * np.minimum(1, t / 0.004)).astype(np.float32)


@lru_cache(maxsize=None)
def bell(note: float) -> np.ndarray:
    t = ticks(3.0)
    tone = sum(
        level * np.sin(2 * np.pi * hz(note) * n * t) * np.exp(-t * decay)
        for n, level, decay in ((1, 1.0, 1.7), (2.0, 0.3, 2.8), (2.76, 0.15, 5), (5.4, 0.04, 9))
    )
    return (tone * np.minimum(1, t / 0.006)).astype(np.float32)


@lru_cache(maxsize=None)
def bass(note: float, length: float, soft: bool) -> np.ndarray:
    t = ticks(length + 0.12)
    tone = sum(level * np.sin(2 * np.pi * hz(note) * n * t) for n, level in ((1, 1.0), (2, 0.4), (3, 0.12)))
    rise = np.minimum(1, t / (0.12 if soft else 0.008))
    fall = np.clip((t[-1] - t) / 0.12, 0, 1)
    decay = np.exp(-t * (0.25 if soft else 5.0))
    return (np.tanh(tone) * rise * fall * decay).astype(np.float32)


@lru_cache(maxsize=None)
def kick() -> np.ndarray:
    t = ticks(0.32)
    return (np.sin(2 * np.pi * np.cumsum(46 + 85 * np.exp(-t * 34)) / SR) * np.exp(-t * 11)).astype(np.float32)


@lru_cache(maxsize=None)
def hat() -> np.ndarray:
    t = ticks(0.06)
    return (highpass(rng.standard_normal(len(t)), 7500) * np.exp(-t * 85)).astype(np.float32)


class Bus:
    def __init__(self, samples: int) -> None:
        self.audio = np.zeros((samples, 2), np.float32)

    def add(self, at: float, sound: np.ndarray, level: float, pan: float = 0.0) -> None:
        start = int(at * SR)
        room = len(self.audio) - start
        if start < 0 or room <= 0:
            return
        sound = sound[:room]
        if sound.ndim == 1:
            angle = (pan + 1) * np.pi / 4
            sound = sound[:, None] * np.array([np.cos(angle), np.sin(angle)], np.float32)
        self.audio[start : start + len(sound)] += sound * level


def play(section: Section, start: float, end: float, hushed, dry: Bus, wet: Bus) -> None:
    bars = int(np.ceil((end - start) / BAR - 1e-6))
    for bar in range(bars):
        at = start + bar * BAR
        length = min(BAR, end - at)
        root, notes = CHORDS[section.chords[bar % len(section.chords)]]
        # The pad opens and closes slowly, so long scenes keep moving.
        cutoff = round(section.cutoff * (1 + 0.3 * np.sin(2 * np.pi * bar / 12)), -2)
        dry.add(at, pad(notes, round(length, 3), cutoff), 0.20 * section.pad)
        wet.add(at, pad(notes, round(length, 3), cutoff), 0.13 * section.pad)

        if section.drone:
            dry.add(at, bass(26, round(length + 0.2, 3), True), 0.22 * section.drone)

        rhythm = bar >= section.build
        closing = bar == bars - 1
        if section.pulse and rhythm:
            for step in range(8):
                when = at + step * BEAT / 2
                if when < end and not hushed(when):
                    dry.add(when, bass(root + 12, 0.2, False), 0.26 * section.bass * (1 if step % 4 == 0 else 0.72))
        else:
            dry.add(at, bass(root + 12, round(length, 3), True), 0.24 * section.bass)

        for beat in section.kicks if rhythm else ():
            when = at + beat * BEAT
            # The last half bar stays open for the next scene to drop into.
            if when < end and not hushed(when) and not (closing and beat >= 2):
                dry.add(when, kick(), 0.42)

        if section.hat and rhythm:
            for step in range(16):
                when = at + step * BEAT / 4
                accent = (0.35, 0.18, 1.0, 0.25)[step % 4]
                if when < end and not hushed(when) and not closing:
                    dry.add(when, hat(), 0.055 * section.hat * accent * rng.uniform(0.8, 1.1), 0.25)

        for step, tone in enumerate(section.arp if rhythm else ()):
            when = at + step * BAR / len(section.arp)
            if when >= end or hushed(when):
                continue
            note = notes[tone % len(notes)] + 12 + 12 * (tone // len(notes))
            level = 0.15 * section.arp_level * rng.uniform(0.75, 1.05)
            side = 0.45 if step % 2 else -0.45
            dry.add(when, pluck(note), level, side)
            wet.add(when, pluck(note), level * 0.7, side)
            for echo in (1, 2, 3):  # dotted-eighth ping-pong
                side = -side
                dry.add(when + echo * 0.75 * BEAT, pluck(note), level * 0.42**echo, side)

        if section.bell:
            for beat, tone in ((0, 3), (1.5, 1), (2.5, 2)) if bar % 2 == 0 else ((0, 2),):
                when = at + beat * BEAT
                if when < end:
                    dry.add(when, bell(notes[tone] + 12), 0.085 * section.bell, 0.3 * (tone - 1.5))
                    wet.add(when, bell(notes[tone] + 12), 0.12 * section.bell)


def reverb(audio: np.ndarray, seconds: float = 2.6) -> np.ndarray:
    t = ticks(seconds)
    sides = []
    for channel in range(2):
        tail = sosfilt(butter(1, 3800, fs=SR, output="sos"), rng.standard_normal(len(t)))
        tail *= np.exp(-5.5 * t / seconds) * np.minimum(1, t / 0.02)
        tail /= np.sqrt(np.sum(tail**2))
        sides.append(oaconvolve(audio[:, channel], tail.astype(np.float32))[: len(audio)])
    return np.stack(sides, axis=1)


def level_sections(mix: np.ndarray, spans: list[tuple[int, int, float]]) -> np.ndarray:
    """Bring every scene to the same loudness (plus its own offset), so one
    ducking curve suits all of them. Gains glide over a second at each border."""
    points, gains = [], []
    for start, end, offset_db in spans:
        rms = np.sqrt(np.mean(highpass(mix[start:end], 90) ** 2))
        gain = 0.1 * 10 ** (offset_db / 20) / rms
        margin = min(SR // 2, (end - start) // 4)
        points += [start + margin, end - margin]
        gains += [gain, gain]
    return mix * np.interp(np.arange(len(mix)), points, gains)[:, None]


def main() -> None:
    timings_file, out = sys.argv[1:3]
    with open(timings_file) as handle:
        timings = json.load(handle)
    fps = timings["fps"]
    samples = round(timings["durationInFrames"] / fps * SR)
    beats = {beat["id"]: beat for scene in timings["scenes"] for beat in scene["beats"]}
    quiet = [
        (beats[name]["from"] / fps - 0.05, (beats[name]["from"] + beats[name]["durationInFrames"]) / fps - 0.05)
        for name in HUSH
        if name in beats
    ]

    def hushed(when: float) -> bool:
        return any(start <= when < end for start, end in quiet)

    dry, wet, spans = Bus(samples), Bus(samples), []
    for scene in timings["scenes"]:
        section = SECTIONS.get(scene["id"], SECTIONS["street"])
        start, end = scene["from"] / fps, (scene["from"] + scene["durationInFrames"]) / fps
        play(section, start, end, hushed, dry, wet)
        spans.append((round(start * SR), round(end * SR), section.gain_db))

    mix = level_sections(highpass(dry.audio + reverb(wet.audio), 32), spans)
    mix = np.tanh(mix * 1.1)  # soft ceiling
    fade_in, fade_out = int(0.02 * SR), int(2.2 * SR)
    mix[:fade_in] *= np.linspace(0, 1, fade_in)[:, None]
    mix[-fade_out:] *= (np.cos(np.linspace(0, np.pi / 2, fade_out)) ** 2)[:, None]
    wavfile.write(out, SR, (mix / np.abs(mix).max() * 0.8 * 32767).astype(np.int16))
    print(f"Composed {samples / SR:.0f}s of music for {len(spans)} scenes")


main()
