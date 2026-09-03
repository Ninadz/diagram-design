#!/usr/bin/env python3
"""Host-side MJPEG + timed-lyric streamer for the ESP32-S3 display.

Resolves a YouTube URL (or a local file, or a built-in test pattern) with
yt-dlp, decodes it with OpenCV, letterboxes every frame to the panel's native
800x480, JPEG-compresses it, and pushes it to the panel over a plain
(unencrypted, LAN-only) WebSocket.  Timed lyrics fetched from LRCLIB are
interleaved on the same socket as JSON text frames.

Why a hybrid transport?  Bluetooth tops out around 100-200 KB/s in practice
(BLE 2M PHY with a 247-byte MTU, or classic SPP), while 800x480 MJPEG at 25 fps
needs 1-2 MB/s.  So BLE carries discovery, pairing and transport control only;
the pixels go over Wi-Fi.  See the README for the full rationale.

Wire protocol (see also ``firmware/include/app.h``):

  * binary frames -- 16-byte little-endian header followed by JPEG bytes::

        uint32 magic  = 'MJP1'   (0x31504A4D little-endian)
        uint32 seq               monotonically increasing frame counter
        uint32 pts_ms            presentation timestamp from media start
        uint16 width, height     pixel dimensions of the JPEG

  * text frames -- UTF-8 JSON, one object per frame, keyed by ``type``:
    ``hello``, ``track``, ``lyric``, ``state``, ``bye`` (host -> device) and
    ``cmd``, ``hello``, ``ping`` (device -> host).

Examples::

    python streamer.py --url "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
    python streamer.py --url "ytsearch1:daft punk get lucky" --audio
    python streamer.py --file ~/Videos/clip.mp4 --lrc ~/Videos/clip.lrc
    python streamer.py --test-pattern           # no network, no yt-dlp
"""

from __future__ import annotations

import argparse
import asyncio
import contextlib
import json
import logging
import math
import os
import re
import shutil
import signal
import socket
import struct
import subprocess
import sys
import threading
import time
from collections import deque
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Deque, Dict, List, Optional, Sequence, Tuple

sys.path.insert(0, str(Path(__file__).resolve().parent))

import numpy as np

try:
    import cv2
except ImportError as exc:  # pragma: no cover - dependency guard
    raise SystemExit("opencv-python is required:  pip install -r requirements.txt") from exc

try:
    from websockets.asyncio.server import ServerConnection, serve
    from websockets.exceptions import ConnectionClosed
except ImportError as exc:  # pragma: no cover - dependency guard
    raise SystemExit("websockets>=13 is required:  pip install -r requirements.txt") from exc

from lyrics_fetcher import Lyrics, fetch_lyrics, guess_artist_title, normalize_for_device

LOG = logging.getLogger("streamer")

# ---------------------------------------------------------------------------
# Wire protocol
# ---------------------------------------------------------------------------

PROTOCOL_VERSION = 1
FRAME_MAGIC = int.from_bytes(b"MJP1", "little")  # 0x31504A4D
FRAME_HEADER = struct.Struct("<IIIHH")  # magic, seq, pts_ms, width, height (16 bytes)
assert FRAME_HEADER.size == 16

DEFAULT_WS_PORT = 8765
DEFAULT_WS_PATH = "/stream"
DEFAULT_BEACON_PORT = 45454
BEACON_SERVICE = "esp32-mjpeg-lyric"


# ---------------------------------------------------------------------------
# Media resolution
# ---------------------------------------------------------------------------


@dataclass
class Track:
    """One playable item: where the pixels come from and what it is called."""

    source: str
    title: str = "Untitled"
    artist: str = ""
    album: str = ""
    duration_s: float = 0.0
    video_url: str = ""
    audio_url: str = ""
    http_headers: Dict[str, str] = field(default_factory=dict)
    is_local: bool = False
    lrc_file: Optional[str] = None
    lyrics: Optional[Lyrics] = None
    lyrics_resolved: bool = False

    @property
    def display_name(self) -> str:
        return f"{self.artist} - {self.title}" if self.artist else self.title


#: Decoder cost order -- H.264 is hardware/SIMD accelerated nearly everywhere,
#: VP9 is tolerable, AV1 will melt a laptop CPU at 720p.
_VCODEC_RANK = (("avc1", 0), ("h264", 0), ("vp9", 1), ("vp09", 1), ("av01", 3), ("av1", 3))
_ACODEC_RANK = (("mp4a", 0), ("aac", 0), ("opus", 1), ("vorbis", 2), ("mp3", 1))


def _rank(codec: str, table: Sequence[Tuple[str, int]], default: int = 2) -> int:
    codec = (codec or "").lower()
    for prefix, score in table:
        if codec.startswith(prefix):
            return score
    return default


class Resolver:
    """Turns user input (URL, search phrase or file path) into :class:`Track`s."""

    def __init__(self, max_height: int = 720, prefer_progressive: bool = False) -> None:
        self.max_height = max_height
        self.prefer_progressive = prefer_progressive

    # -- public ----------------------------------------------------------
    def resolve(self, spec: str) -> List[Track]:
        path = Path(spec).expanduser()
        if path.exists():
            return [
                Track(
                    source=str(path),
                    title=path.stem,
                    video_url=str(path),
                    audio_url=str(path),
                    is_local=True,
                )
            ]
        return self._resolve_remote(spec)

    # -- internals -------------------------------------------------------
    def _resolve_remote(self, spec: str) -> List[Track]:
        try:
            from yt_dlp import YoutubeDL  # imported lazily so --file/--test-pattern work without it
        except ImportError as exc:  # pragma: no cover - dependency guard
            raise SystemExit("yt-dlp is required for URLs:  pip install -r requirements.txt") from exc

        query = spec
        if not re.match(r"^[a-z][a-z0-9+.-]*:", spec, re.IGNORECASE):
            query = f"ytsearch1:{spec}"
            LOG.info("treating %r as a search query", spec)

        options = {
            "quiet": True,
            "no_warnings": True,
            "skip_download": True,
            "socket_timeout": 20,
            "retries": 3,
            "noplaylist": False,
            "extract_flat": False,
        }
        LOG.info("resolving %s ...", query)
        with YoutubeDL(options) as ydl:
            info = ydl.extract_info(query, download=False)
        if info is None:
            raise SystemExit(f"yt-dlp could not resolve {spec!r}")

        entries = info.get("entries") if isinstance(info, dict) else None
        infos = [e for e in entries if e] if entries else [info]
        tracks = [self._track_from_info(i) for i in infos]
        return [t for t in tracks if t.video_url]

    def _track_from_info(self, info: Dict[str, Any]) -> Track:
        formats = [f for f in (info.get("formats") or []) if isinstance(f, dict)]
        video = self._pick_video(formats)
        audio = self._pick_audio(formats)

        raw_title = str(info.get("title") or "Untitled")
        artist = str(info.get("artist") or info.get("creator") or "").split(",")[0].strip()
        title = str(info.get("track") or "").strip()
        if not title or not artist:
            guessed_artist, guessed_title = guess_artist_title(raw_title, str(info.get("uploader") or ""))
            artist = artist or guessed_artist
            title = title or guessed_title

        return Track(
            source=str(info.get("webpage_url") or info.get("original_url") or info.get("id") or ""),
            title=title or raw_title,
            artist=artist,
            album=str(info.get("album") or ""),
            duration_s=float(info.get("duration") or 0.0),
            video_url=str((video or {}).get("url") or info.get("url") or ""),
            audio_url=str((audio or {}).get("url") or ""),
            http_headers=dict((video or {}).get("http_headers") or info.get("http_headers") or {}),
        )

    def _pick_video(self, formats: Sequence[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
        def usable(f: Dict[str, Any]) -> bool:
            return (
                bool(f.get("url"))
                and (f.get("vcodec") or "none") != "none"
                and str(f.get("protocol") or "https").startswith("http")
                and "dash" not in str(f.get("protocol") or "")
                and 0 < int(f.get("height") or 0) <= self.max_height
            )

        candidates = [f for f in formats if usable(f)]
        if self.prefer_progressive:
            progressive = [f for f in candidates if (f.get("acodec") or "none") != "none"]
            candidates = progressive or candidates
        if not candidates:
            return None
        candidates.sort(
            key=lambda f: (
                _rank(str(f.get("vcodec")), _VCODEC_RANK),
                -int(f.get("height") or 0),
                -float(f.get("tbr") or 0.0),
            )
        )
        chosen = candidates[0]
        LOG.info(
            "video format %s  %sx%s  %s  %.0f kbps",
            chosen.get("format_id"),
            chosen.get("width"),
            chosen.get("height"),
            chosen.get("vcodec"),
            float(chosen.get("tbr") or 0.0),
        )
        return chosen

    def _pick_audio(self, formats: Sequence[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
        candidates = [
            f
            for f in formats
            if f.get("url")
            and (f.get("acodec") or "none") != "none"
            and (f.get("vcodec") or "none") == "none"
            and str(f.get("protocol") or "https").startswith("http")
            and "dash" not in str(f.get("protocol") or "")
        ]
        if not candidates:
            return None
        candidates.sort(key=lambda f: (_rank(str(f.get("acodec")), _ACODEC_RANK), -float(f.get("abr") or 0.0)))
        return candidates[0]


# ---------------------------------------------------------------------------
# Frame production
# ---------------------------------------------------------------------------


@dataclass
class EncodeConfig:
    width: int = 800
    height: int = 480
    fps: float = 25.0
    quality: int = 70
    min_quality: int = 35
    max_bytes: int = 90_000
    fit: str = "letterbox"  # letterbox | crop | stretch


class BaseProducer(threading.Thread):
    """Shared pacing / scaling / JPEG-encoding machinery.

    Subclasses implement :meth:`_grab`, returning ``(pts_ms, bgr_frame)`` or
    ``None`` at end of stream.  The thread emits ``(pts_ms, jpeg_bytes)`` via
    ``on_frame`` and calls ``on_eos`` exactly once when the source is finished.
    Both callbacks are invoked from this worker thread and must be cheap and
    thread-safe (the app wraps them in ``loop.call_soon_threadsafe``).
    """

    def __init__(
        self,
        cfg: EncodeConfig,
        on_frame: Callable[[int, bytes], None],
        on_eos: Callable[[], None],
        name: str = "producer",
    ) -> None:
        super().__init__(name=name, daemon=True)
        self.cfg = cfg
        self._on_frame = on_frame
        self._on_eos = on_eos

        self._stopping = threading.Event()
        self._resume = threading.Event()
        self._resume.set()
        self._seek_lock = threading.Lock()
        self._seek_request: Optional[float] = None

        self._quality = cfg.quality
        self._frame_interval_ms = 1000.0 / max(1.0, cfg.fps)
        self._seq = 0
        self._encoded_bytes = 0
        self._emitted = 0
        self._skipped = 0
        self._wall_anchor = 0.0
        self._pts_anchor = 0.0
        self._paused_at: Optional[float] = None

    # -- control ---------------------------------------------------------
    def stop(self) -> None:
        self._stopping.set()
        self._resume.set()

    def set_playing(self, playing: bool) -> None:
        if playing:
            if self._paused_at is not None:
                # Slide the wall-clock anchor forward so the pause does not
                # look like a 30-second decoding stall to the pacer.
                self._wall_anchor += time.monotonic() - self._paused_at
                self._paused_at = None
            self._resume.set()
        else:
            if self._paused_at is None:
                self._paused_at = time.monotonic()
            self._resume.clear()

    def request_seek(self, position_ms: float) -> None:
        with self._seek_lock:
            self._seek_request = max(0.0, position_ms)
        self._resume.set()

    @property
    def stats(self) -> Dict[str, float]:
        return {
            "emitted": self._emitted,
            "skipped": self._skipped,
            "quality": self._quality,
            "avg_bytes": (self._encoded_bytes / self._emitted) if self._emitted else 0.0,
        }

    # -- subclass hooks --------------------------------------------------
    def _open(self) -> bool:
        return True

    def _grab(self) -> Optional[Tuple[float, "np.ndarray"]]:
        raise NotImplementedError

    def _seek(self, position_ms: float) -> None:
        pass

    def _close(self) -> None:
        pass

    # -- main loop -------------------------------------------------------
    def run(self) -> None:
        try:
            if not self._open():
                LOG.error("%s: could not open source", self.name)
                return
            self._wall_anchor = time.monotonic()
            self._pts_anchor = None  # type: ignore[assignment]
            next_emit_ms = -1.0

            while not self._stopping.is_set():
                if not self._resume.wait(timeout=0.1):
                    continue
                if self._stopping.is_set():
                    break

                with self._seek_lock:
                    seek_to, self._seek_request = self._seek_request, None
                if seek_to is not None:
                    self._seek(seek_to)
                    self._pts_anchor = None  # type: ignore[assignment]
                    next_emit_ms = -1.0

                grabbed = self._grab()
                if grabbed is None:
                    break
                pts_ms, frame = grabbed

                if self._pts_anchor is None:
                    self._pts_anchor = pts_ms
                    self._wall_anchor = time.monotonic()

                # Down-sample a 30/60 fps source to the requested rate without
                # decoding twice: the frame is already decoded, we just skip
                # the (expensive) resize + JPEG encode.
                if pts_ms < next_emit_ms:
                    self._skipped += 1
                    continue
                next_emit_ms = (next_emit_ms if next_emit_ms > 0 else pts_ms) + self._frame_interval_ms
                if next_emit_ms < pts_ms:  # we fell behind; resynchronise
                    next_emit_ms = pts_ms + self._frame_interval_ms

                lateness = self._sleep_until(pts_ms)
                if lateness > self._frame_interval_ms * 2:
                    # More than two frames behind real time: drop this one
                    # rather than compounding the delay.
                    self._skipped += 1
                    continue

                jpeg = self._encode(self._fit(frame))
                if jpeg is None:
                    continue
                self._seq += 1
                self._emitted += 1
                self._encoded_bytes += len(jpeg)
                self._on_frame(int(pts_ms), jpeg)
        except Exception:  # pragma: no cover - worker safety net
            LOG.exception("%s crashed", self.name)
        finally:
            self._close()
            if not self._stopping.is_set():
                # Only a *natural* end of stream advances the queue; an explicit
                # stop() is the app deliberately swapping or shutting down.
                with contextlib.suppress(Exception):
                    self._on_eos()

    # -- helpers ---------------------------------------------------------
    def _sleep_until(self, pts_ms: float) -> float:
        """Pace output to the media clock.  Returns how late we already are."""
        target = self._wall_anchor + (pts_ms - float(self._pts_anchor)) / 1000.0
        delta = target - time.monotonic()
        if delta > 0:
            self._stopping.wait(timeout=min(delta, 0.5))
            return 0.0
        if delta < -1.0:  # hopelessly behind (slow CPU / stalled network): re-anchor
            self._wall_anchor = time.monotonic() - (pts_ms - float(self._pts_anchor)) / 1000.0
            return 0.0
        return -delta * 1000.0

    def _fit(self, frame: "np.ndarray") -> "np.ndarray":
        target_w, target_h = self.cfg.width, self.cfg.height
        height, width = frame.shape[:2]
        if width == target_w and height == target_h:
            return frame
        if self.cfg.fit == "stretch":
            return cv2.resize(frame, (target_w, target_h), interpolation=cv2.INTER_AREA)

        scale = (max if self.cfg.fit == "crop" else min)(target_w / width, target_h / height)
        new_w = max(1, int(round(width * scale)))
        new_h = max(1, int(round(height * scale)))
        interpolation = cv2.INTER_AREA if scale < 1.0 else cv2.INTER_LINEAR
        resized = cv2.resize(frame, (new_w, new_h), interpolation=interpolation)

        if self.cfg.fit == "crop":
            x0 = max(0, (new_w - target_w) // 2)
            y0 = max(0, (new_h - target_h) // 2)
            return resized[y0 : y0 + target_h, x0 : x0 + target_w]

        canvas = np.zeros((target_h, target_w, 3), dtype=np.uint8)
        x0 = (target_w - new_w) // 2
        y0 = (target_h - new_h) // 2
        canvas[y0 : y0 + new_h, x0 : x0 + new_w] = resized
        return canvas

    def _encode(self, image: "np.ndarray") -> Optional[bytes]:
        """JPEG-encode, walking quality down until the frame fits the device's slot.

        The firmware pre-allocates fixed-size PSRAM slots, so an oversized
        frame would simply be dropped.  Backing the quality off keeps the
        stream alive through high-motion scenes and lets it drift back up when
        the picture calms down.
        """
        quality = self._quality
        data = b""
        for _ in range(5):
            ok, buf = cv2.imencode(".jpg", image, [int(cv2.IMWRITE_JPEG_QUALITY), int(quality)])
            if not ok:
                LOG.warning("JPEG encode failed")
                return None
            data = buf.tobytes()
            if len(data) <= self.cfg.max_bytes or quality <= self.cfg.min_quality:
                break
            quality = max(self.cfg.min_quality, quality - 6)

        if len(data) > self.cfg.max_bytes:
            LOG.debug("frame still %d B at q=%d; dropping", len(data), quality)
            self._quality = quality
            return None

        if len(data) < self.cfg.max_bytes * 0.55 and quality < self.cfg.quality:
            quality += 1  # ease back towards the configured quality
        self._quality = quality
        return data


class CaptureProducer(BaseProducer):
    """Frames from an OpenCV ``VideoCapture`` (local file or HTTP media URL)."""

    def __init__(self, track: Track, cfg: EncodeConfig, on_frame, on_eos, start_ms: float = 0.0) -> None:
        super().__init__(cfg, on_frame, on_eos, name=f"capture[{track.title[:24]}]")
        self.track = track
        self.start_ms = start_ms
        self._cap: Optional["cv2.VideoCapture"] = None
        self._src_fps = 0.0
        self._frame_index = 0
        self._read_failures = 0

    def _open(self) -> bool:
        headers = self.track.http_headers or {}
        if headers and not self.track.is_local:
            # OpenCV forwards this to FFmpeg's AVDictionary. Some CDNs reject
            # requests without the exact User-Agent yt-dlp negotiated with.
            blob = "".join(f"{k}: {v}\r\n" for k, v in headers.items() if k.lower() != "accept-encoding")
            os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = "headers;" + blob.replace(";", "")
        self._cap = cv2.VideoCapture(self.track.video_url, cv2.CAP_FFMPEG)
        if not self._cap.isOpened():
            LOG.error("VideoCapture could not open %s", self.track.video_url[:120])
            return False
        fps = float(self._cap.get(cv2.CAP_PROP_FPS) or 0.0)
        self._src_fps = fps if 1.0 < fps < 240.0 else 30.0
        LOG.info(
            "opened %s  (%dx%d @ %.2f fps source)",
            self.track.display_name,
            int(self._cap.get(cv2.CAP_PROP_FRAME_WIDTH)),
            int(self._cap.get(cv2.CAP_PROP_FRAME_HEIGHT)),
            self._src_fps,
        )
        if self.track.duration_s <= 0.0:
            frames = float(self._cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0.0)
            if frames > 0:
                self.track.duration_s = frames / self._src_fps
        if self.start_ms > 0:
            self._seek(self.start_ms)
        return True

    def _grab(self) -> Optional[Tuple[float, "np.ndarray"]]:
        assert self._cap is not None
        ok, frame = self._cap.read()
        if not ok or frame is None:
            self._read_failures += 1
            if self._read_failures >= 3:
                return None
            time.sleep(0.05)
            return self._grab()
        self._read_failures = 0
        self._frame_index += 1
        pts = float(self._cap.get(cv2.CAP_PROP_POS_MSEC) or 0.0)
        if pts <= 0.0:  # some network demuxers never populate POS_MSEC
            pts = (self._frame_index - 1) * 1000.0 / self._src_fps
        return pts, frame

    def _seek(self, position_ms: float) -> None:
        if self._cap is None:
            return
        LOG.info("seeking to %.1fs", position_ms / 1000.0)
        self._cap.set(cv2.CAP_PROP_POS_MSEC, float(position_ms))
        self._frame_index = int(position_ms * self._src_fps / 1000.0)

    def _close(self) -> None:
        if self._cap is not None:
            self._cap.release()
            self._cap = None


class PatternProducer(BaseProducer):
    """Synthetic frames -- lets you bring the panel up with no network at all."""

    def __init__(self, cfg: EncodeConfig, on_frame, on_eos, duration_s: float = 0.0) -> None:
        super().__init__(cfg, on_frame, on_eos, name="test-pattern")
        self.duration_s = duration_s
        self._t_ms = 0.0
        self._bars = self._make_bars(cfg.width, cfg.height)

    @staticmethod
    def _make_bars(width: int, height: int) -> "np.ndarray":
        colours = [
            (255, 255, 255), (0, 255, 255), (255, 255, 0), (0, 255, 0),
            (255, 0, 255), (0, 0, 255), (255, 0, 0), (0, 0, 0),
        ]  # BGR
        canvas = np.zeros((height, width, 3), np.uint8)
        span = width / len(colours)
        for i, colour in enumerate(colours):
            canvas[:, int(i * span) : int((i + 1) * span)] = colour
        return canvas

    def _grab(self) -> Optional[Tuple[float, "np.ndarray"]]:
        if self.duration_s and self._t_ms >= self.duration_s * 1000.0:
            return None
        frame = self._bars.copy()
        height, width = frame.shape[:2]

        phase = self._t_ms / 1000.0
        # Sweeping vertical bar makes tearing and frame drops obvious.
        x = int((0.5 + 0.5 * math.sin(phase * 1.1)) * (width - 24))
        cv2.rectangle(frame, (x, 0), (x + 24, height), (255, 255, 255), -1)
        # Gradient band exercises the JPEG encoder's chroma path.
        band = np.linspace(0, 255, width, dtype=np.uint8)
        frame[height // 3 : height // 2] = np.dstack(
            [np.tile(band, (height // 2 - height // 3, 1))] * 3
        )
        stamp = f"{int(self._t_ms) // 60000:02d}:{int(self._t_ms) // 1000 % 60:02d}.{int(self._t_ms) % 1000:03d}"
        cv2.putText(frame, stamp, (24, 92), cv2.FONT_HERSHEY_SIMPLEX, 2.2, (0, 0, 0), 10, cv2.LINE_AA)
        cv2.putText(frame, stamp, (24, 92), cv2.FONT_HERSHEY_SIMPLEX, 2.2, (255, 255, 255), 3, cv2.LINE_AA)
        cv2.putText(frame, f"frame {self._seq + 1}", (24, 150), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (0, 0, 0), 6, cv2.LINE_AA)
        cv2.putText(frame, f"frame {self._seq + 1}", (24, 150), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (255, 255, 255), 2, cv2.LINE_AA)

        pts = self._t_ms
        self._t_ms += self._frame_interval_ms
        return pts, frame

    def _seek(self, position_ms: float) -> None:
        self._t_ms = position_ms


#: Lyrics used by ``--test-pattern`` so the caption path can be exercised
#: without hitting LRCLIB.
TEST_PATTERN_LRC = """[ti:Test Pattern]
[ar:ESP32-S3]
[00:00.00]Streaming 800x480 MJPEG over Wi-Fi
[00:04.00]BLE handles play, pause and skip
[00:08.00]Lyrics arrive as JSON on the same socket
[00:12.00]
[00:14.00]The caption plate is alpha-blended
[00:18.00]into the back buffer before the swap
[00:22.00]so text never tears or flickers
[00:26.00]
[00:28.00]Accented text: Ca ira, cafe, Strasse
[00:32.00]Long lines wrap onto a second row automatically when they run past the panel
[00:38.00]
"""


# ---------------------------------------------------------------------------
# Optional host-side audio
# ---------------------------------------------------------------------------


class AudioPlayer:
    """Plays the audio track through this machine's speakers using ffplay.

    ffplay with ``-nodisp`` has no keyboard handler, so pause/resume is
    implemented by stopping the process and restarting it with ``-ss``.
    """

    def __init__(self, enabled: bool, volume: int = 100) -> None:
        self.enabled = enabled
        self.volume = max(0, min(100, volume))
        self._binary = shutil.which("ffplay") if enabled else None
        self._proc: Optional[subprocess.Popen] = None
        self._url = ""
        self._headers: Dict[str, str] = {}
        if enabled and not self._binary:
            LOG.warning("--audio requested but ffplay was not found on PATH; continuing without audio")

    @property
    def available(self) -> bool:
        return bool(self._binary)

    def play(self, url: str, headers: Optional[Dict[str, str]] = None, start_ms: float = 0.0) -> None:
        if not self._binary or not url:
            return
        self.stop()
        self._url, self._headers = url, dict(headers or {})
        argv = [self._binary, "-hide_banner", "-loglevel", "error", "-nodisp", "-autoexit",
                "-volume", str(self.volume)]
        if start_ms > 0:
            argv += ["-ss", f"{start_ms / 1000.0:.3f}"]
        if self._headers:
            blob = "".join(f"{k}: {v}\r\n" for k, v in self._headers.items() if k.lower() != "accept-encoding")
            argv += ["-headers", blob]
        argv += ["-i", url]
        try:
            self._proc = subprocess.Popen(argv, stdin=subprocess.DEVNULL,
                                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            LOG.info("audio playback started (ffplay pid %d)", self._proc.pid)
        except OSError as exc:
            LOG.warning("could not start ffplay: %s", exc)
            self._proc = None

    def resume_at(self, position_ms: float) -> None:
        if self._url:
            self.play(self._url, self._headers, position_ms)

    def stop(self) -> None:
        proc, self._proc = self._proc, None
        if proc is None:
            return
        with contextlib.suppress(Exception):
            proc.terminate()
            try:
                proc.wait(timeout=2.0)
            except subprocess.TimeoutExpired:
                proc.kill()


# ---------------------------------------------------------------------------
# WebSocket hub
# ---------------------------------------------------------------------------


class ClientConn:
    """One connected panel.

    Outbound traffic goes through a bounded deque instead of an unbounded
    queue: if the Wi-Fi link cannot keep up we discard stale *video* frames
    (the newest picture is the only one worth showing) while never dropping
    control or lyric text.
    """

    def __init__(self, ws: "ServerConnection", max_pending_frames: int = 2) -> None:
        self.ws = ws
        self.max_pending_frames = max_pending_frames
        self.pending: Deque[Tuple[str, Any]] = deque()
        self.wake = asyncio.Event()
        self.closed = False
        self.sent_frames = 0
        self.dropped_frames = 0
        self.sent_bytes = 0
        self.peer = "?"
        with contextlib.suppress(Exception):
            self.peer = "%s:%d" % ws.remote_address[:2]

    def offer(self, payload: Any, *, binary: bool) -> None:
        """Queue a payload.  Must be called from the event-loop thread."""
        if self.closed:
            return
        if binary:
            queued = sum(1 for kind, _ in self.pending if kind == "bin")
            while queued >= self.max_pending_frames:
                for index, (kind, _) in enumerate(self.pending):
                    if kind == "bin":
                        del self.pending[index]
                        queued -= 1
                        self.dropped_frames += 1
                        break
                else:
                    break
        self.pending.append(("bin" if binary else "txt", payload))
        self.wake.set()

    async def writer(self) -> None:
        try:
            while not self.closed:
                if not self.pending:
                    self.wake.clear()
                    await self.wake.wait()
                    continue
                _kind, payload = self.pending.popleft()
                await self.ws.send(payload)
                if isinstance(payload, (bytes, bytearray)):
                    self.sent_frames += 1
                    self.sent_bytes += len(payload)
        except (ConnectionClosed, asyncio.CancelledError):
            pass
        except Exception:  # pragma: no cover - transport safety net
            LOG.exception("writer for %s failed", self.peer)
        finally:
            self.closed = True
            self.pending.clear()

    def close(self) -> None:
        self.closed = True
        self.pending.clear()
        self.wake.set()


# ---------------------------------------------------------------------------
# LAN discovery beacon
# ---------------------------------------------------------------------------


def local_ipv4() -> str:
    """Best-effort primary IPv4 address (no packets are actually sent)."""
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        sock.connect(("192.0.2.1", 9))  # TEST-NET-1, guaranteed unroutable
        return str(sock.getsockname()[0])
    except OSError:
        return "127.0.0.1"
    finally:
        sock.close()


class Beacon:
    """Periodic UDP broadcast so the panel can find the host with no config."""

    def __init__(self, port: int, payload_factory: Callable[[], Dict[str, Any]], interval: float = 1.0) -> None:
        self.port = port
        self.payload_factory = payload_factory
        self.interval = interval

    async def run(self, stop: asyncio.Event) -> None:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
        sock.setblocking(False)
        try:
            while not stop.is_set():
                payload = json.dumps(self.payload_factory()).encode("utf-8")
                for target in self._targets():
                    with contextlib.suppress(OSError):
                        sock.sendto(payload, (target, self.port))
                with contextlib.suppress(asyncio.TimeoutError):
                    await asyncio.wait_for(stop.wait(), timeout=self.interval)
        finally:
            sock.close()

    @staticmethod
    def _targets() -> List[str]:
        targets = ["255.255.255.255"]
        ip = local_ipv4()
        if ip and not ip.startswith("127."):
            octets = ip.split(".")
            if len(octets) == 4:
                targets.append(".".join(octets[:3] + ["255"]))  # /24 directed broadcast
        return targets


# ---------------------------------------------------------------------------
# Application
# ---------------------------------------------------------------------------


class StreamerApp:
    def __init__(self, args: argparse.Namespace) -> None:
        self.args = args
        self.cfg = EncodeConfig(
            width=args.width,
            height=args.height,
            fps=args.fps,
            quality=args.quality,
            min_quality=args.min_quality,
            max_bytes=args.max_frame_bytes,
            fit=args.fit,
        )
        self.tracks: List[Track] = []
        self.index = 0
        self.playing = True
        self.producer: Optional[BaseProducer] = None
        self.audio = AudioPlayer(args.audio, args.volume)

        self.clients: set[ClientConn] = set()
        self.loop: Optional[asyncio.AbstractEventLoop] = None
        self.stop_event: Optional[asyncio.Event] = None

        self.seq = 0
        self.frames_sent = 0
        self.bytes_sent = 0
        self._last_pts_ms = 0.0
        self._last_pts_wall = time.monotonic()
        self._advance_pending = False
        self._closing = False
        self._stats_anchor = (time.monotonic(), 0)

    # -- track / position ------------------------------------------------
    @property
    def track(self) -> Optional[Track]:
        return self.tracks[self.index] if 0 <= self.index < len(self.tracks) else None

    def position_ms(self) -> float:
        if not self.playing:
            return self._last_pts_ms
        return self._last_pts_ms + (time.monotonic() - self._last_pts_wall) * 1000.0

    def _ensure_lyrics(self, track: Track) -> None:
        if track.lyrics_resolved or self.args.no_lyrics:
            return
        track.lyrics_resolved = True
        try:
            track.lyrics = fetch_lyrics(
                track.artist,
                track.title,
                album=track.album,
                duration_s=track.duration_s,
                lrc_file=track.lrc_file or self.args.lrc,
                use_cache=not self.args.no_lyric_cache,
            )
        except Exception:  # pragma: no cover - provider safety net
            LOG.exception("lyric lookup failed")
            track.lyrics = None
        if track.lyrics and self.args.lyric_offset_ms:
            track.lyrics = track.lyrics.shifted(self.args.lyric_offset_ms)

    # -- producer lifecycle ----------------------------------------------
    def start_track(self, index: int, start_ms: float = 0.0) -> None:
        if not self.tracks or self._closing:
            return
        self.stop_producer()
        self.index = index % len(self.tracks)
        track = self.tracks[self.index]
        self._ensure_lyrics(track)
        self._last_pts_ms = start_ms
        self._last_pts_wall = time.monotonic()
        self._advance_pending = False

        LOG.info("now playing [%d/%d] %s", self.index + 1, len(self.tracks), track.display_name)
        if self.args.test_pattern:
            self.producer = PatternProducer(self.cfg, self._emit_frame, self._emit_eos, self.args.pattern_seconds)
        else:
            self.producer = CaptureProducer(track, self.cfg, self._emit_frame, self._emit_eos, start_ms)
        self.producer.set_playing(self.playing)
        self.producer.start()

        if self.playing and self.audio.available:
            self.audio.play(track.audio_url or track.video_url, track.http_headers, start_ms)
        self.broadcast_json(self.track_message())

    def stop_producer(self) -> None:
        producer, self.producer = self.producer, None
        if producer is not None:
            producer.stop()
            producer.join(timeout=3.0)
        self.audio.stop()

    # -- worker-thread callbacks (marshalled onto the loop) --------------
    def _emit_frame(self, pts_ms: int, jpeg: bytes) -> None:
        loop = self.loop
        if loop is not None and not loop.is_closed():
            loop.call_soon_threadsafe(self._on_frame, pts_ms, jpeg)

    def _emit_eos(self) -> None:
        loop = self.loop
        if loop is not None and not loop.is_closed():
            loop.call_soon_threadsafe(self._on_eos)

    def _on_frame(self, pts_ms: int, jpeg: bytes) -> None:
        self.seq = (self.seq + 1) & 0xFFFFFFFF
        self._last_pts_ms = float(pts_ms)
        self._last_pts_wall = time.monotonic()
        header = FRAME_HEADER.pack(FRAME_MAGIC, self.seq, pts_ms & 0xFFFFFFFF, self.cfg.width, self.cfg.height)
        payload = header + jpeg
        self.frames_sent += 1
        self.bytes_sent += len(payload)
        for client in list(self.clients):
            client.offer(payload, binary=True)

    def _on_eos(self) -> None:
        if self._advance_pending or self._closing:
            return
        self._advance_pending = True
        LOG.info("end of stream")
        if self.args.loop and len(self.tracks) == 1:
            self.start_track(self.index)
        elif self.index + 1 < len(self.tracks):
            self.start_track(self.index + 1)
        elif self.args.loop:
            self.start_track(0)
        else:
            self.broadcast_json({"type": "bye", "reason": "playlist finished"})
            if self.stop_event is not None and self.args.exit_on_end:
                self.stop_event.set()

    # -- messages --------------------------------------------------------
    def hello_message(self) -> Dict[str, Any]:
        return {
            "type": "hello",
            "protocol": PROTOCOL_VERSION,
            "role": "host",
            "width": self.cfg.width,
            "height": self.cfg.height,
            "fps": round(self.cfg.fps, 2),
            "max_frame_bytes": self.cfg.max_bytes,
            "lyric_interval_ms": self.args.lyric_interval_ms,
        }

    def track_message(self) -> Dict[str, Any]:
        track = self.track
        if track is None:
            return {"type": "track", "title": "", "artist": "", "duration_ms": 0, "has_lyrics": False}
        return {
            "type": "track",
            "index": self.index,
            "count": len(self.tracks),
            "title": normalize_for_device(track.title, max_chars=64),
            "artist": normalize_for_device(track.artist, max_chars=64),
            "duration_ms": int(track.duration_s * 1000),
            "has_lyrics": bool(track.lyrics and track.lyrics.lines),
        }

    def state_message(self) -> Dict[str, Any]:
        track = self.track
        return {
            "type": "state",
            "playing": self.playing,
            "pos_ms": int(self.position_ms()),
            "duration_ms": int((track.duration_s if track else 0.0) * 1000),
            "index": self.index,
            "count": len(self.tracks),
            "clients": len(self.clients),
        }

    def lyric_message(self) -> Dict[str, Any]:
        track = self.track
        position = int(self.position_ms())
        current = nxt = ""
        if track is not None and track.lyrics is not None and track.lyrics.lines:
            current, nxt = track.lyrics.window(position)
        return {
            "type": "lyric",
            "time_ms": position,
            "lyric": normalize_for_device(current),
            "next": normalize_for_device(nxt),
        }

    def broadcast_json(self, message: Dict[str, Any]) -> None:
        if not self.clients:
            return
        payload = json.dumps(message, ensure_ascii=False, separators=(",", ":"))
        for client in list(self.clients):
            client.offer(payload, binary=False)

    # -- device -> host commands -----------------------------------------
    def handle_command(self, message: Dict[str, Any]) -> None:
        action = str(message.get("action") or "").lower()
        LOG.info("command from panel: %s %s", action, message.get("value", ""))

        if action in ("play", "pause", "toggle"):
            self.playing = (action == "play") or (action == "toggle" and not self.playing)
            if self.producer is not None:
                self.producer.set_playing(self.playing)
            if self.playing:
                self._last_pts_wall = time.monotonic()
                if self.audio.available:
                    self.audio.resume_at(self.position_ms())
            else:
                self._last_pts_ms = self.position_ms()
                self.audio.stop()
        elif action == "next":
            self.start_track(self.index + 1)
        elif action == "prev":
            self.start_track(self.index - 1 if self.index > 0 else len(self.tracks) - 1)
        elif action == "seek":
            target = float(message.get("value", 0))
            if message.get("relative"):
                target = self.position_ms() + target
            target = max(0.0, target)
            self._last_pts_ms = target
            self._last_pts_wall = time.monotonic()
            if self.producer is not None:
                self.producer.request_seek(target)
            if self.playing and self.audio.available:
                self.audio.resume_at(target)
        elif action == "restart":
            self.start_track(self.index)
        elif action in ("info", "sync"):
            pass
        else:
            LOG.warning("ignoring unknown command %r", action)
            return

        self.broadcast_json(self.state_message())
        self.broadcast_json(self.lyric_message())

    # -- connection handling ---------------------------------------------
    async def handle_client(self, ws: "ServerConnection") -> None:
        path = (ws.request.path if ws.request else "/").split("?", 1)[0]
        if self.args.path and path.rstrip("/") not in ("", self.args.path.rstrip("/")):
            LOG.warning("rejecting connection to %s (expected %s)", path, self.args.path)
            await ws.close(1008, "unknown path")
            return
        if len(self.clients) >= self.args.max_clients:
            await ws.close(1013, "too many clients")
            return

        client = ClientConn(ws, self.args.max_pending_frames)
        self.clients.add(client)
        LOG.info("panel connected from %s (%d total)", client.peer, len(self.clients))
        writer = asyncio.create_task(client.writer(), name=f"writer:{client.peer}")

        client.offer(json.dumps(self.hello_message(), separators=(",", ":")), binary=False)
        client.offer(json.dumps(self.track_message(), ensure_ascii=False, separators=(",", ":")), binary=False)
        client.offer(json.dumps(self.state_message(), separators=(",", ":")), binary=False)
        client.offer(json.dumps(self.lyric_message(), ensure_ascii=False, separators=(",", ":")), binary=False)

        try:
            async for raw in ws:
                if isinstance(raw, (bytes, bytearray)):
                    continue
                try:
                    message = json.loads(raw)
                except json.JSONDecodeError:
                    LOG.debug("ignoring non-JSON text frame from %s", client.peer)
                    continue
                if not isinstance(message, dict):
                    continue
                kind = str(message.get("type") or "")
                if kind == "cmd":
                    self.handle_command(message)
                elif kind == "hello":
                    LOG.info("panel %s: %s", client.peer, json.dumps(message)[:200])
                elif kind == "ping":
                    client.offer(json.dumps({"type": "pong", "t": message.get("t", 0)}), binary=False)
        except ConnectionClosed:
            pass
        except Exception:  # pragma: no cover - transport safety net
            LOG.exception("reader for %s failed", client.peer)
        finally:
            client.close()
            self.clients.discard(client)
            writer.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await writer
            LOG.info(
                "panel %s disconnected (%d frames, %.1f MB, %d dropped)",
                client.peer, client.sent_frames, client.sent_bytes / 1e6, client.dropped_frames,
            )

    # -- periodic tasks ---------------------------------------------------
    async def lyric_task(self, stop: asyncio.Event) -> None:
        interval = max(1, self.args.lyric_interval_ms) / 1000.0
        last_payload: Optional[str] = None
        while not stop.is_set():
            if self.clients:
                message = self.lyric_message()
                signature = f"{message['lyric']}\x00{message['next']}"
                if self.args.lyric_repeat or signature != last_payload:
                    last_payload = signature
                    self.broadcast_json(message)
            with contextlib.suppress(asyncio.TimeoutError):
                await asyncio.wait_for(stop.wait(), timeout=interval)

    async def state_task(self, stop: asyncio.Event) -> None:
        while not stop.is_set():
            if self.clients:
                self.broadcast_json(self.state_message())
            with contextlib.suppress(asyncio.TimeoutError):
                await asyncio.wait_for(stop.wait(), timeout=1.0)

    async def stats_task(self, stop: asyncio.Event) -> None:
        while not stop.is_set():
            with contextlib.suppress(asyncio.TimeoutError):
                await asyncio.wait_for(stop.wait(), timeout=5.0)
            if stop.is_set():
                break
            now, frames = time.monotonic(), self.frames_sent
            elapsed = now - self._stats_anchor[0]
            produced = frames - self._stats_anchor[1]
            self._stats_anchor = (now, frames)
            if elapsed <= 0:
                continue
            producer_stats = self.producer.stats if self.producer else {}
            LOG.info(
                "%.1f fps out | q=%d | avg %.1f kB/frame | %d client(s) | %d dropped",
                produced / elapsed,
                int(producer_stats.get("quality", 0)),
                producer_stats.get("avg_bytes", 0.0) / 1000.0,
                len(self.clients),
                sum(c.dropped_frames for c in self.clients),
            )

    # -- entry point ------------------------------------------------------
    async def run(self) -> int:
        self.loop = asyncio.get_running_loop()
        self.stop_event = asyncio.Event()
        stop = self.stop_event

        for signame in ("SIGINT", "SIGTERM"):
            sig = getattr(signal, signame, None)
            if sig is not None:
                with contextlib.suppress(NotImplementedError):
                    self.loop.add_signal_handler(sig, stop.set)

        if not self.tracks:
            LOG.error("nothing to play")
            return 2

        host_ip = local_ipv4()
        LOG.info("WebSocket server on ws://%s:%d%s", host_ip, self.args.port, self.args.path)
        LOG.info("point the panel at that address, or leave discovery on (UDP %d)", self.args.beacon_port)

        beacon = Beacon(
            self.args.beacon_port,
            lambda: {
                "svc": BEACON_SERVICE,
                "protocol": PROTOCOL_VERSION,
                "host": host_ip,
                "port": self.args.port,
                "path": self.args.path,
                "name": (self.track.display_name if self.track else "idle")[:48],
                "width": self.cfg.width,
                "height": self.cfg.height,
            },
        )

        tasks: List[asyncio.Task] = []
        try:
            async with serve(
                self.handle_client,
                self.args.bind,
                self.args.port,
                max_size=65536,
                ping_interval=20,
                ping_timeout=20,
                compression=None,
            ):
                self.start_track(0, self.args.start_ms)
                tasks = [
                    asyncio.create_task(self.lyric_task(stop), name="lyrics"),
                    asyncio.create_task(self.state_task(stop), name="state"),
                    asyncio.create_task(self.stats_task(stop), name="stats"),
                ]
                if not self.args.no_beacon:
                    tasks.append(asyncio.create_task(beacon.run(stop), name="beacon"))
                await stop.wait()
        finally:
            self._closing = True
            LOG.info("shutting down")
            self.broadcast_json({"type": "bye", "reason": "host shutting down"})
            await asyncio.sleep(0.1)
            for task in tasks:
                task.cancel()
            for task in tasks:
                with contextlib.suppress(asyncio.CancelledError, Exception):
                    await task
            for client in list(self.clients):
                client.close()
                with contextlib.suppress(Exception):
                    await client.ws.close()
            self.stop_producer()
        return 0


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Stream YouTube (or local) video + timed lyrics to an ESP32-S3 panel.",
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
        epilog="Traffic is unencrypted; run this on a trusted LAN or the device's SoftAP only.",
    )
    source = parser.add_argument_group("source")
    source.add_argument("--url", action="append", default=[], metavar="URL|QUERY",
                        help="YouTube URL, playlist, or search phrase (repeatable to build a queue)")
    source.add_argument("--file", action="append", default=[], metavar="PATH", help="local media file (repeatable)")
    source.add_argument("--test-pattern", action="store_true",
                        help="generate synthetic frames instead (no yt-dlp, no network)")
    source.add_argument("--pattern-seconds", type=float, default=0.0,
                        help="stop the test pattern after N seconds (0 = forever)")
    source.add_argument("--max-height", type=int, default=720, help="cap the source resolution yt-dlp picks")
    source.add_argument("--progressive", action="store_true",
                        help="prefer muxed (video+audio) formats; lower quality but fewer CDN requests")
    source.add_argument("--start-ms", type=float, default=0.0, help="start position in milliseconds")
    source.add_argument("--loop", action="store_true", help="restart the queue when it finishes")
    source.add_argument("--exit-on-end", action="store_true", help="quit once the queue is exhausted")

    video = parser.add_argument_group("video encoding")
    video.add_argument("--width", type=int, default=800)
    video.add_argument("--height", type=int, default=480)
    video.add_argument("--fps", type=float, default=25.0, help="frames per second pushed to the panel")
    video.add_argument("--quality", type=int, default=70, help="base JPEG quality (60-75 is the sweet spot)")
    video.add_argument("--min-quality", type=int, default=35, help="floor when adapting to the size budget")
    video.add_argument("--max-frame-bytes", type=int, default=90_000,
                       help="must be <= STREAM_SLOT_BYTES in firmware/include/config.h")
    video.add_argument("--fit", choices=("letterbox", "crop", "stretch"), default="letterbox")

    lyrics = parser.add_argument_group("lyrics")
    lyrics.add_argument("--lrc", help="use this .lrc file instead of querying LRCLIB")
    lyrics.add_argument("--no-lyrics", action="store_true")
    lyrics.add_argument("--no-lyric-cache", action="store_true")
    lyrics.add_argument("--lyric-offset-ms", type=int, default=0,
                        help="positive shifts lyrics later, negative earlier")
    lyrics.add_argument("--lyric-interval-ms", type=int, default=50,
                        help="how often the lyric/position packet is evaluated (>=1)")
    lyrics.add_argument("--lyric-repeat", action="store_true",
                        help="send a packet every interval even when the line has not changed")

    net = parser.add_argument_group("network")
    net.add_argument("--bind", default="0.0.0.0", help="interface for the WebSocket server")
    net.add_argument("--port", type=int, default=DEFAULT_WS_PORT)
    net.add_argument("--path", default=DEFAULT_WS_PATH, help="WebSocket path ('' accepts any)")
    net.add_argument("--max-clients", type=int, default=4)
    net.add_argument("--max-pending-frames", type=int, default=2,
                     help="per-client send backlog before old frames are dropped")
    net.add_argument("--beacon-port", type=int, default=DEFAULT_BEACON_PORT)
    net.add_argument("--no-beacon", action="store_true", help="disable UDP auto-discovery broadcasts")

    audio = parser.add_argument_group("audio (played on this machine, not the panel)")
    audio.add_argument("--audio", action="store_true", help="play the track's audio through ffplay")
    audio.add_argument("--volume", type=int, default=100, help="ffplay volume, 0-100")

    parser.add_argument("-v", "--verbose", action="store_true")
    return parser


def main(argv: Optional[Sequence[str]] = None) -> int:
    args = build_parser().parse_args(argv)
    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s %(levelname)-7s %(name)s: %(message)s",
        datefmt="%H:%M:%S",
    )

    if args.lyric_interval_ms < 1:
        args.lyric_interval_ms = 1
    if not (1 <= args.quality <= 100) or not (1 <= args.min_quality <= 100):
        raise SystemExit("--quality and --min-quality must be within 1..100")
    if args.min_quality > args.quality:
        args.min_quality = args.quality

    app = StreamerApp(args)

    if args.test_pattern:
        track = Track(source="test-pattern", title="Test Pattern", artist="ESP32-S3", duration_s=args.pattern_seconds)
        from lyrics_fetcher import parse_lrc

        track.lyrics = parse_lrc(TEST_PATTERN_LRC, source="builtin")
        track.lyrics_resolved = True
        app.tracks = [track]
    else:
        resolver = Resolver(max_height=args.max_height, prefer_progressive=args.progressive)
        for path in args.file:
            app.tracks.extend(resolver.resolve(path))
        for url in args.url:
            app.tracks.extend(resolver.resolve(url))
        if not app.tracks:
            raise SystemExit("nothing to play: pass --url, --file or --test-pattern")

    try:
        return asyncio.run(app.run())
    except KeyboardInterrupt:  # pragma: no cover - interactive
        return 130


if __name__ == "__main__":
    raise SystemExit(main())
