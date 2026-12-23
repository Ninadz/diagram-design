"""Procedural, royalty-free sound effects.

    python sfx.py public/audio/sfx

Everything is synthesised from noise and sine waves, so there is nothing to
license. `pop` and `click` come in a few variants because the same sample fired
thirty times in a row sounds like a machine gun.
"""
import sys
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, oaconvolve, sosfilt

SR = 48_000
rng = np.random.default_rng(7)


def seconds(length: float) -> np.ndarray:
    return np.arange(int(length * SR)) / SR


def noise(length: float) -> np.ndarray:
    return rng.standard_normal(int(length * SR))


def band(signal: np.ndarray, low: float, high: float, order: int = 2) -> np.ndarray:
    return sosfilt(butter(order, [low, high], "bandpass", fs=SR, output="sos"), signal)


def lowpass(signal: np.ndarray, cutoff: float, order: int = 2) -> np.ndarray:
    return sosfilt(butter(order, cutoff, "lowpass", fs=SR, output="sos"), signal)


def highpass(signal: np.ndarray, cutoff: float, order: int = 2) -> np.ndarray:
    return sosfilt(butter(order, cutoff, "highpass", fs=SR, output="sos"), signal)


def sweep(freqs: np.ndarray) -> np.ndarray:
    """Sine whose frequency follows `freqs`, sample by sample."""
    return np.sin(2 * np.pi * np.cumsum(freqs) / SR)


def swept_band(signal: np.ndarray, centres: np.ndarray, q: float) -> np.ndarray:
    """State-variable band-pass with a moving centre frequency."""
    low = mid = 0.0
    out = np.empty_like(signal)
    f = 2 * np.sin(np.pi * np.minimum(centres, SR / 6) / SR)
    damping = 1 / q
    for i, sample in enumerate(signal):
        low += f[i] * mid
        high = sample - low - damping * mid
        mid += f[i] * high
        out[i] = mid
    return out


def room(signal: np.ndarray, tail: float, wet: float, tone: float = 5000) -> np.ndarray:
    """Short synthetic reverb, returned in stereo."""
    t = seconds(tail)
    dry = np.concatenate([signal, np.zeros(len(t) - 1)])
    sides = []
    for _ in range(2):
        impulse = lowpass(noise(tail), tone) * np.exp(-6.5 * t / tail)
        impulse /= np.sqrt(np.sum(impulse**2))
        sides.append(dry + wet * oaconvolve(signal, impulse))
    return np.stack(sides, axis=1)


def stereo(signal: np.ndarray) -> np.ndarray:
    return np.stack([signal, signal], axis=1)


def pan(signal: np.ndarray, start: float, end: float) -> np.ndarray:
    """Equal-power pan from `start` to `end`, where -1 is left and 1 is right."""
    angle = (np.linspace(start, end, len(signal)) + 1) * np.pi / 4
    return np.stack([signal * np.cos(angle), signal * np.sin(angle)], axis=1)


def whoosh() -> np.ndarray:
    length = 0.62
    t = seconds(length) / length
    shape = np.sin(np.pi * t**0.72) ** 2.2
    centres = 320 + 2600 * np.sin(np.pi * t**0.8) ** 1.6
    air = swept_band(noise(length), centres, q=1.1)
    body = swept_band(noise(length), centres * 0.35, q=1.6) * 0.7
    return pan((air + body) * shape, -0.75, 0.75)


def pop(pitch: float) -> np.ndarray:
    t = seconds(0.11)
    tone = sweep(pitch * (1 + 1.5 * np.exp(-t * 95))) * np.exp(-t * 46)
    tick = highpass(noise(0.11), 2500) * np.exp(-t * 900) * 0.25
    return room(tone + tick, 0.16, 0.12)


def riser() -> np.ndarray:
    length = 2.4
    t = seconds(length) / length
    air = swept_band(noise(length), 260 * (22 ** (t**1.5)), q=2.2) * t**2.1
    tone = sum(sweep(110 * ratio * 2 ** (t**1.8 * 2)) for ratio in (1, 1.5, 2.01))
    tremolo = 0.65 + 0.35 * np.sin(2 * np.pi * np.cumsum(4 + 15 * t**2) / SR)
    signal = air * 0.95 + lowpass(tone, 3200) * 0.16 * t**2.4 * tremolo
    # Stop dead at the top: the silence is what makes the reveal land.
    signal[-int(0.012 * SR):] *= np.linspace(1, 0, int(0.012 * SR))
    return pan(signal, -0.2, 0.2)


def impact() -> np.ndarray:
    t = seconds(1.1)
    boom = sweep(41 + 118 * np.exp(-t * 26)) * np.exp(-t * 4.4)
    knock = band(noise(1.1), 90, 900) * np.exp(-t * 42) * 1.1
    crack = highpass(noise(1.1), 1800) * np.exp(-t * 130) * 0.32
    return room(np.tanh(1.7 * (boom + knock + crack)), 1.3, 0.3, tone=2200)


def click(tone: float) -> np.ndarray:
    t = seconds(0.045)
    body = np.sin(2 * np.pi * tone * t) * np.exp(-t * 330) * 0.6
    tick = band(noise(0.045), 2200, 9000) * np.exp(-t * 700)
    # A key goes down and comes back up.
    release = np.zeros_like(t)
    at = int(0.021 * SR)
    release[at:] = (tick + body * 0.4)[: len(t) - at] * 0.35
    return stereo(body + tick + release)


def chime() -> np.ndarray:
    t = seconds(1.5)
    signal = np.zeros_like(t)
    for delay, note in ((0.0, 880.0), (0.085, 1318.51), (0.17, 1760.0)):
        at = int(delay * SR)
        u = t[: len(t) - at]
        for partial, level, decay in ((1, 1.0, 3.6), (2.0, 0.32, 5.5), (2.76, 0.16, 9), (5.4, 0.05, 15)):
            signal[at:] += level * np.sin(2 * np.pi * note * partial * u) * np.exp(-u * decay)
    signal *= np.minimum(1, t / 0.003)
    return room(signal, 1.4, 0.35, tone=7000)


def save(directory: Path, name: str, signal: np.ndarray, peak_db: float) -> None:
    signal = signal - signal.mean(axis=0)
    fade = min(240, len(signal) // 8)
    signal[-fade:] *= np.linspace(1, 0, fade)[:, None]
    signal = signal / np.abs(signal).max() * 10 ** (peak_db / 20)
    wavfile.write(directory / f"{name}.wav", SR, (signal * 32767).astype(np.int16))
    print(f"  {name + '.wav':<14}{len(signal) / SR:5.2f}s  peak {peak_db:+.0f} dBFS")


def main() -> None:
    directory = Path(sys.argv[1])
    directory.mkdir(parents=True, exist_ok=True)
    print("Sound effects:")
    save(directory, "whoosh", whoosh(), -4)
    save(directory, "pop", pop(520), -5)
    save(directory, "pop-2", pop(610), -5)
    save(directory, "pop-3", pop(455), -5)
    save(directory, "riser", riser(), -4)
    save(directory, "impact", impact(), -2)
    save(directory, "click", click(1900), -8)
    save(directory, "click-2", click(1620), -8)
    save(directory, "chime", chime(), -6)


main()
