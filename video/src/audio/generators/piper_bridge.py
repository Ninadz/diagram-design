"""Batch bridge to piper, the offline fallback. Same protocol as edge_bridge.py,
except that piper gives no word timings, so `words` is null and the caller
estimates them.
"""
import json
import subprocess
import sys
import wave
from pathlib import Path

try:
    from piper_tts import PiperVoice, SynthesisConfig

    PACKAGE = "piper_tts"
except ImportError:  # piper-tts before the rename
    from piper import PiperVoice, SynthesisConfig

    PACKAGE = "piper"


def load(name: str, cache: Path) -> PiperVoice:
    cache.mkdir(parents=True, exist_ok=True)
    model = cache / f"{name}.onnx"
    if not model.exists():
        print(f"downloading piper voice {name}", file=sys.stderr)
        subprocess.run(
            [sys.executable, "-m", f"{PACKAGE}.download_voices", name, "--data-dir", str(cache)],
            check=True,
            stdout=sys.stderr,
        )
    return PiperVoice.load(model)


def main() -> None:
    jobs = json.load(sys.stdin)
    cache = Path(sys.argv[1])
    voices: dict[str, PiperVoice] = {}
    for job in jobs:
        if job["voice"] not in voices:
            voices[job["voice"]] = load(job["voice"], cache)
        voice = voices[job["voice"]]
        config = SynthesisConfig(length_scale=1 / (1 + job["rate"] / 100))
        with wave.open(job["out"], "wb") as handle:
            voice.synthesize_wav(job["text"], handle, syn_config=config)
        print(json.dumps({"id": job["id"], "words": None}), flush=True)


main()
