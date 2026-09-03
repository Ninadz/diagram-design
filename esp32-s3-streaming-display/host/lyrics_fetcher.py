#!/usr/bin/env python3
"""LRCLIB / LRC-compatible timed-lyric retrieval and parsing.

The module is deliberately dependency-free (standard library only) so that it
can be imported by ``streamer.py`` without pulling in a HTTP stack.  Providers
are tried in order until one returns *synced* (timestamped) lyrics:

1. an explicit ``.lrc`` file passed on the command line,
2. the on-disk cache (``~/.cache/esp32-lyric-display`` by default),
3. `LRCLIB <https://lrclib.net>`_ ``/api/get`` (exact duration match),
4. LRCLIB ``/api/search`` (fuzzy match, best duration delta wins),
5. the optional :mod:`syncedlyrics` package, if it happens to be installed.

Standalone usage::

    python lyrics_fetcher.py --artist "Daft Punk" --track "Get Lucky"
    python lyrics_fetcher.py --artist "Daft Punk" --track "Get Lucky" --at 62000
    python lyrics_fetcher.py --lrc song.lrc --at 62000
"""

from __future__ import annotations

import argparse
import bisect
import hashlib
import json
import logging
import os
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple

LOG = logging.getLogger("lyrics")

LRCLIB_BASE = "https://lrclib.net"
USER_AGENT = "esp32-streaming-display/1.0 (https://github.com/ninadz/diagram-design)"
CACHE_TTL_S = 30 * 24 * 3600  # LRC files basically never change; 30 days is plenty.

#: Maximum number of characters handed to the firmware for a single line.  The
#: panel wraps to at most two lines of ~34 characters in the default font, so
#: anything past this is guaranteed to be truncated on-device anyway.
MAX_DEVICE_CHARS = 160


def cache_dir() -> Path:
    """Directory used to memoise provider responses."""
    override = os.environ.get("LYRIC_CACHE_DIR")
    if override:
        return Path(override).expanduser()
    base = os.environ.get("XDG_CACHE_HOME")
    root = Path(base).expanduser() if base else Path.home() / ".cache"
    return root / "esp32-lyric-display"


# ---------------------------------------------------------------------------
# LRC parsing
# ---------------------------------------------------------------------------

#: ``[mm:ss]``, ``[mm:ss.xx]``, ``[mm:ss.xxx]`` and the ``[mm:ss:xx]`` variant
#: some exporters emit.  Hours are not part of the LRC spec, so ``mm`` is
#: allowed to run past 59 instead.
_TIME_TAG = re.compile(r"\[(\d{1,4}):([0-5]?\d)(?:[.:](\d{1,3}))?\]")
_META_TAG = re.compile(r"^\s*\[([a-zA-Z#]+):([^\]]*)\]\s*$")


@dataclass(frozen=True)
class LrcLine:
    """A single timestamped lyric line.  ``text`` may be empty (an instrumental
    gap), which the firmware renders by hiding the caption plate."""

    time_ms: int
    text: str


@dataclass
class Lyrics:
    """An ordered, de-duplicated set of :class:`LrcLine` plus its provenance."""

    lines: List[LrcLine] = field(default_factory=list)
    source: str = "none"
    title: str = ""
    artist: str = ""
    album: str = ""
    offset_ms: int = 0

    def __post_init__(self) -> None:
        self._rebuild_index()

    def _rebuild_index(self) -> None:
        self.lines.sort(key=lambda ln: ln.time_ms)
        self._times: List[int] = [ln.time_ms for ln in self.lines]

    # -- queries ---------------------------------------------------------
    @property
    def empty(self) -> bool:
        return not self.lines

    def __len__(self) -> int:  # pragma: no cover - trivial
        return len(self.lines)

    def index_at(self, position_ms: float) -> int:
        """Index of the line active at ``position_ms``; ``-1`` before the first."""
        if not self.lines:
            return -1
        return bisect.bisect_right(self._times, int(position_ms)) - 1

    def line_at(self, position_ms: float) -> Optional[LrcLine]:
        idx = self.index_at(position_ms)
        return self.lines[idx] if idx >= 0 else None

    def window(self, position_ms: float) -> Tuple[str, str]:
        """``(current_line, next_line)`` at ``position_ms``.

        Before the first timestamp the current line is empty and the next line
        is the first lyric, which lets the display show an "up next" preview
        during an intro.
        """
        idx = self.index_at(position_ms)
        current = self.lines[idx].text if idx >= 0 else ""
        nxt = self.lines[idx + 1].text if 0 <= idx + 1 < len(self.lines) else ""
        return current, nxt

    def next_change_ms(self, position_ms: float) -> Optional[int]:
        """Timestamp of the next line boundary, or ``None`` at the end."""
        idx = self.index_at(position_ms) + 1
        return self.lines[idx].time_ms if idx < len(self.lines) else None

    def shifted(self, delta_ms: int) -> "Lyrics":
        """Copy with every timestamp moved by ``delta_ms`` (positive = later)."""
        if delta_ms == 0:
            return self
        return Lyrics(
            lines=[LrcLine(max(0, ln.time_ms + delta_ms), ln.text) for ln in self.lines],
            source=self.source,
            title=self.title,
            artist=self.artist,
            album=self.album,
            offset_ms=self.offset_ms,
        )

    def to_lrc(self) -> str:
        out: List[str] = []
        if self.title:
            out.append(f"[ti:{self.title}]")
        if self.artist:
            out.append(f"[ar:{self.artist}]")
        if self.album:
            out.append(f"[al:{self.album}]")
        for ln in self.lines:
            total_seconds, ms = divmod(ln.time_ms, 1000)
            minutes, seconds = divmod(total_seconds, 60)
            out.append(f"[{minutes:02d}:{seconds:02d}.{ms // 10:02d}]{ln.text}")
        return "\n".join(out) + "\n"


def parse_lrc(text: str, *, source: str = "lrc") -> Lyrics:
    """Parse an LRC document.

    Handles multiple timestamps per line (``[00:12.00][01:40.00]chorus``),
    ``[offset:±ms]`` and the usual ``[ti:]``/``[ar:]``/``[al:]`` metadata tags.
    Per the de-facto convention a *positive* offset means the lyrics are shown
    earlier, so the effective time is ``tag_time - offset``.
    """
    lyrics = Lyrics(source=source)
    seen: Dict[Tuple[int, str], None] = {}
    collected: List[LrcLine] = []

    for raw in text.splitlines():
        line = raw.rstrip("\r\n")
        if not line.strip():
            continue

        meta = _META_TAG.match(line)
        if meta and not _TIME_TAG.match(line):
            key, value = meta.group(1).lower(), meta.group(2).strip()
            if key == "ti":
                lyrics.title = value
            elif key == "ar":
                lyrics.artist = value
            elif key == "al":
                lyrics.album = value
            elif key == "offset":
                try:
                    lyrics.offset_ms = int(value.replace("+", "").strip())
                except ValueError:
                    LOG.debug("ignoring malformed offset tag: %r", value)
            continue

        stamps = list(_TIME_TAG.finditer(line))
        if not stamps:
            continue
        body = line[stamps[-1].end():].strip()
        for match in stamps:
            minutes = int(match.group(1))
            seconds = int(match.group(2))
            frac = match.group(3) or "0"
            # ".5" is half a second, ".05" is 50 ms, ".050" is also 50 ms.
            frac_ms = int(frac.ljust(3, "0")[:3]) if len(frac) == 3 else int(frac) * (100 if len(frac) == 1 else 10)
            stamp = minutes * 60_000 + seconds * 1000 + frac_ms
            key = (stamp, body)
            if key in seen:
                continue
            seen[key] = None
            collected.append(LrcLine(stamp, body))

    if lyrics.offset_ms:
        collected = [LrcLine(max(0, ln.time_ms - lyrics.offset_ms), ln.text) for ln in collected]

    lyrics.lines = collected
    lyrics._rebuild_index()
    return lyrics


# ---------------------------------------------------------------------------
# Text normalisation for the on-device font
# ---------------------------------------------------------------------------

#: Characters that survive NFKD but still have no glyph in the Adafruit
#: ``FreeSans`` fonts (which cover printable ASCII, 0x20-0x7E, only).
_TRANSLITERATE = {
    "‘": "'", "’": "'", "‚": ",", "‛": "'",
    "“": '"', "”": '"', "„": '"', "′": "'", "″": '"',
    "‐": "-", "‑": "-", "‒": "-", "–": "-", "—": "-",
    "―": "-", "−": "-", "­": "",
    "…": "...", " ": " ", " ": " ", " ": " ", "​": "",
    "æ": "ae", "Æ": "AE", "œ": "oe", "Œ": "OE",
    "ß": "ss", "ø": "o", "Ø": "O", "ł": "l", "Ł": "L",
    "đ": "d", "Đ": "D", "ð": "d", "Ð": "D",
    "þ": "th", "Þ": "Th", "ı": "i", "·": "-",
    "•": "-", "´": "'", "`": "'", "⁄": "/",
}


def normalize_for_device(text: str, *, max_chars: int = MAX_DEVICE_CHARS) -> str:
    """Fold ``text`` down to printable ASCII the on-device font can render.

    Accents are stripped rather than dropped ("Ça ira" -> "Ca ira"), known
    ligatures are expanded, and anything still unrepresentable (CJK, emoji,
    ...) collapses to ``?`` so the line keeps its shape instead of vanishing.
    """
    if not text:
        return ""
    buf: List[str] = []
    for ch in text:
        repl = _TRANSLITERATE.get(ch)
        if repl is not None:
            buf.append(repl)
            continue
        if " " <= ch <= "~":
            buf.append(ch)
            continue
        decomposed = unicodedata.normalize("NFKD", ch)
        folded = "".join(c for c in decomposed if not unicodedata.combining(c))
        folded = "".join(c if " " <= c <= "~" else "" for c in folded)
        buf.append(folded if folded else ("" if unicodedata.category(ch).startswith(("C", "M")) else "?"))
    out = re.sub(r"\s+", " ", "".join(buf)).strip()
    if len(out) > max_chars:
        out = out[: max_chars - 3].rstrip() + "..."
    return out


# ---------------------------------------------------------------------------
# Artist / title heuristics for YouTube-style titles
# ---------------------------------------------------------------------------

_NOISE = re.compile(
    r"""\s*(?:
        \((?:[^()]*\b(?:official|video|audio|lyric[s]?|hd|hq|4k|mv|m/v|visualizer|
            remaster(?:ed)?|explicit|clean|full|live|version|clip)\b[^()]*)\)
      | \[(?:[^\[\]]*\b(?:official|video|audio|lyric[s]?|hd|hq|4k|mv|m/v|visualizer|
            remaster(?:ed)?|explicit|clean|full|live|version|clip)\b[^\[\]]*)\]
      | \|\s*(?:official[^|]*|lyrics?[^|]*)
    )""",
    re.IGNORECASE | re.VERBOSE,
)

_SEPARATORS = ("–", "—", " - ", " ‒ ", "―", ":")


def guess_artist_title(raw_title: str, uploader: str = "") -> Tuple[str, str]:
    """Split ``"Artist - Title (Official Video)"`` into ``(artist, title)``.

    Falls back to the channel/uploader name when the title carries no
    separator, which is what YouTube's own "Topic" channels look like.
    """
    cleaned = _NOISE.sub("", raw_title or "").strip(" -–—|")
    cleaned = re.sub(r"\s{2,}", " ", cleaned)

    for sep in _SEPARATORS:
        if sep in cleaned:
            left, _, right = cleaned.partition(sep)
            left, right = left.strip(), right.strip()
            if left and right:
                return left, right

    artist = re.sub(r"\s*-\s*Topic$", "", uploader or "", flags=re.IGNORECASE).strip()
    return artist, cleaned or (raw_title or "").strip()


# ---------------------------------------------------------------------------
# Providers
# ---------------------------------------------------------------------------


class LrcLibClient:
    """Minimal LRCLIB REST client (``/api/get`` and ``/api/search``)."""

    def __init__(self, base: str = LRCLIB_BASE, timeout: float = 8.0) -> None:
        self.base = base.rstrip("/")
        self.timeout = timeout

    def _request(self, path: str, params: Dict[str, str]) -> Optional[object]:
        url = f"{self.base}{path}?{urllib.parse.urlencode(params)}"
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                return json.loads(resp.read().decode("utf-8", "replace"))
        except urllib.error.HTTPError as exc:
            if exc.code != 404:
                LOG.debug("LRCLIB %s -> HTTP %s", path, exc.code)
            return None
        except (urllib.error.URLError, OSError, json.JSONDecodeError, TimeoutError) as exc:
            LOG.debug("LRCLIB %s failed: %s", path, exc)
            return None

    def get(self, artist: str, track: str, album: str = "", duration_s: float = 0.0) -> Optional[Lyrics]:
        params = {"artist_name": artist, "track_name": track}
        if album:
            params["album_name"] = album
        if duration_s > 0:
            params["duration"] = str(int(round(duration_s)))
        payload = self._request("/api/get", params)
        return _lyrics_from_lrclib(payload, "lrclib:get") if isinstance(payload, dict) else None

    def search(self, artist: str, track: str, duration_s: float = 0.0) -> Optional[Lyrics]:
        attempts: List[Dict[str, str]] = []
        if artist and track:
            attempts.append({"track_name": track, "artist_name": artist})
        if track:
            attempts.append({"q": f"{artist} {track}".strip()})

        best: Optional[Lyrics] = None
        best_delta = float("inf")
        for params in attempts:
            payload = self._request("/api/search", params)
            if not isinstance(payload, list):
                continue
            for item in payload:
                if not isinstance(item, dict) or not item.get("syncedLyrics"):
                    continue
                delta = abs(float(item.get("duration") or 0.0) - duration_s) if duration_s > 0 else 0.0
                if delta < best_delta:
                    parsed = _lyrics_from_lrclib(item, "lrclib:search")
                    if parsed is not None:
                        best, best_delta = parsed, delta
            if best is not None and best_delta <= 2.0:
                break
        return best


def _lyrics_from_lrclib(payload: Optional[Dict[str, object]], source: str) -> Optional[Lyrics]:
    if not isinstance(payload, dict):
        return None
    if payload.get("instrumental"):
        LOG.info("LRCLIB reports this track as instrumental")
        return Lyrics(source=f"{source}:instrumental")
    synced = payload.get("syncedLyrics")
    if not isinstance(synced, str) or not synced.strip():
        return None
    lyrics = parse_lrc(synced, source=source)
    lyrics.title = str(payload.get("trackName") or lyrics.title)
    lyrics.artist = str(payload.get("artistName") or lyrics.artist)
    lyrics.album = str(payload.get("albumName") or lyrics.album)
    return lyrics if lyrics.lines else None


def _syncedlyrics_provider(artist: str, track: str) -> Optional[Lyrics]:
    """Optional fallback through the ``syncedlyrics`` package."""
    try:
        import syncedlyrics  # type: ignore
    except ImportError:
        return None
    query = f"{artist} {track}".strip()
    if not query:
        return None
    try:
        raw = syncedlyrics.search(query, synced_only=True)
    except TypeError:
        # Older releases spell the flag `allow_plain_format`.
        try:
            raw = syncedlyrics.search(query, allow_plain_format=False)
        except Exception as exc:  # pragma: no cover - third-party behaviour
            LOG.debug("syncedlyrics failed: %s", exc)
            return None
    except Exception as exc:  # pragma: no cover - third-party behaviour
        LOG.debug("syncedlyrics failed: %s", exc)
        return None
    if not raw:
        return None
    lyrics = parse_lrc(raw, source="syncedlyrics")
    return lyrics if lyrics.lines else None


# ---------------------------------------------------------------------------
# Cache
# ---------------------------------------------------------------------------


def _cache_key(artist: str, track: str, duration_s: float) -> str:
    blob = f"{artist.lower().strip()}|{track.lower().strip()}|{int(round(duration_s))}"
    return hashlib.sha256(blob.encode("utf-8")).hexdigest()[:32]


def _cache_read(key: str) -> Optional[Lyrics]:
    path = cache_dir() / f"{key}.json"
    try:
        blob = json.loads(path.read_text("utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    if time.time() - float(blob.get("stored_at", 0)) > CACHE_TTL_S:
        return None
    if not blob.get("lrc"):
        return Lyrics(source="cache:miss")  # negative cache entry
    lyrics = parse_lrc(str(blob["lrc"]), source="cache")
    lyrics.title = str(blob.get("title", ""))
    lyrics.artist = str(blob.get("artist", ""))
    return lyrics


def _cache_write(key: str, lyrics: Optional[Lyrics]) -> None:
    directory = cache_dir()
    try:
        directory.mkdir(parents=True, exist_ok=True)
        payload = {
            "stored_at": time.time(),
            "lrc": lyrics.to_lrc() if lyrics and lyrics.lines else "",
            "title": lyrics.title if lyrics else "",
            "artist": lyrics.artist if lyrics else "",
        }
        tmp = directory / f"{key}.json.tmp"
        tmp.write_text(json.dumps(payload), "utf-8")
        tmp.replace(directory / f"{key}.json")
    except OSError as exc:
        LOG.debug("lyric cache write failed: %s", exc)


# ---------------------------------------------------------------------------
# Orchestration
# ---------------------------------------------------------------------------


def fetch_lyrics(
    artist: str,
    track: str,
    *,
    album: str = "",
    duration_s: float = 0.0,
    lrc_file: Optional[str] = None,
    use_cache: bool = True,
    providers: Sequence[str] = ("lrclib", "syncedlyrics"),
) -> Optional[Lyrics]:
    """Return timestamped lyrics for a track, or ``None`` if nothing was found."""
    if lrc_file:
        path = Path(lrc_file).expanduser()
        try:
            lyrics = parse_lrc(path.read_text("utf-8", errors="replace"), source=f"file:{path.name}")
        except OSError as exc:
            LOG.warning("could not read %s: %s", path, exc)
        else:
            if lyrics.lines:
                LOG.info("loaded %d lyric lines from %s", len(lyrics.lines), path)
                return lyrics
            LOG.warning("%s contains no timestamped lines", path)

    if not track:
        return None

    key = _cache_key(artist, track, duration_s)
    if use_cache:
        cached = _cache_read(key)
        if cached is not None:
            if cached.lines:
                LOG.info("lyrics for %r served from cache (%d lines)", track, len(cached.lines))
                return cached
            LOG.info("cache says no lyrics exist for %r", track)
            return None

    result: Optional[Lyrics] = None
    if "lrclib" in providers:
        client = LrcLibClient()
        result = client.get(artist, track, album, duration_s)
        if result is None or not result.lines:
            result = client.search(artist, track, duration_s) or result
    if (result is None or not result.lines) and "syncedlyrics" in providers:
        result = _syncedlyrics_provider(artist, track) or result

    if use_cache:
        _cache_write(key, result)

    if result and result.lines:
        LOG.info("lyrics for %r via %s (%d lines)", track, result.source, len(result.lines))
        return result
    LOG.info("no timestamped lyrics found for %r by %r", track, artist or "?")
    return None


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--artist", default="", help="artist name")
    parser.add_argument("--track", default="", help="track title")
    parser.add_argument("--album", default="", help="album name (improves LRCLIB matching)")
    parser.add_argument("--duration", type=float, default=0.0, help="track duration in seconds")
    parser.add_argument("--lrc", help="read this .lrc file instead of querying a provider")
    parser.add_argument("--at", type=int, help="print the line active at this position (ms) and exit")
    parser.add_argument("--out", help="write the resulting .lrc here")
    parser.add_argument("--ascii", action="store_true", help="fold output to the device's printable-ASCII font")
    parser.add_argument("--no-cache", action="store_true", help="bypass the on-disk cache")
    parser.add_argument("-v", "--verbose", action="store_true")
    args = parser.parse_args(argv)

    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(levelname)-7s %(name)s: %(message)s",
    )

    if not args.lrc and not args.track:
        parser.error("either --lrc or --track is required")

    lyrics = fetch_lyrics(
        args.artist,
        args.track,
        album=args.album,
        duration_s=args.duration,
        lrc_file=args.lrc,
        use_cache=not args.no_cache,
    )
    if lyrics is None or not lyrics.lines:
        print("no timestamped lyrics found", file=sys.stderr)
        return 1

    if args.at is not None:
        current, nxt = lyrics.window(args.at)
        if args.ascii:
            current, nxt = normalize_for_device(current), normalize_for_device(nxt)
        print(json.dumps({"time_ms": args.at, "lyric": current, "next": nxt}, ensure_ascii=False))
        return 0

    if args.ascii:
        lyrics = Lyrics(
            lines=[LrcLine(ln.time_ms, normalize_for_device(ln.text)) for ln in lyrics.lines],
            source=lyrics.source,
            title=normalize_for_device(lyrics.title),
            artist=normalize_for_device(lyrics.artist),
            album=normalize_for_device(lyrics.album),
        )
    text = lyrics.to_lrc()

    if args.out:
        Path(args.out).expanduser().write_text(text, "utf-8")
        print(f"wrote {len(lyrics.lines)} lines to {args.out}", file=sys.stderr)
    else:
        sys.stdout.write(text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
