"""Batch bridge to edge-tts. Reads jobs as JSON on stdin:

    [{"id": "h1", "text": "...", "voice": "...", "rate": 4, "out": "h1.mp3"}]

and prints one JSON line per finished clip, as soon as it is finished, so the
caller can save it and a rerun only asks for what is still missing.
"""
import asyncio
import json
import os
import sys

import edge_tts
from edge_tts import communicate

TICKS_PER_SECOND = 10_000_000
CONCURRENCY = 4
ATTEMPTS = 6
# When the free endpoint is busy the first byte can take well over ten seconds.
# Once audio flows it flows fast, so a gap after that means a dead socket.
FIRST_REPLY_SECONDS = 25
IDLE_SECONDS = 6


def trust_extra_ca() -> None:
    """edge-tts pins certifi's bundle. Behind a corporate proxy, also trust the
    CA the environment names. This only adds trust; verification stays on."""
    bundle = os.environ.get("SSL_CERT_FILE") or os.environ.get("REQUESTS_CA_BUNDLE")
    context = getattr(communicate, "SSL_CTX", None) or getattr(communicate, "_SSL_CTX", None)
    if bundle and context and os.path.exists(bundle):
        context.load_verify_locations(cafile=bundle)


async def speak(job: dict) -> list[dict]:
    words, audio = [], bytearray()
    stream = edge_tts.Communicate(
        job["text"], job["voice"], rate=f"{job['rate']:+d}%", boundary="WordBoundary"
    ).stream()
    try:
        while True:
            patience = IDLE_SECONDS if audio or words else FIRST_REPLY_SECONDS
            try:
                chunk = await asyncio.wait_for(anext(stream), patience)
            except StopAsyncIteration:
                break
            if chunk["type"] == "audio":
                audio += chunk["data"]
            elif chunk["type"] == "WordBoundary":
                start = chunk["offset"] / TICKS_PER_SECOND
                end = start + chunk["duration"] / TICKS_PER_SECOND
                words.append({"text": chunk["text"], "start": start, "end": end})
    finally:
        await stream.aclose()
    if not audio or not words:
        raise RuntimeError("empty response")
    with open(job["out"], "wb") as handle:
        handle.write(audio)
    return words


async def synthesise(job: dict, gate: asyncio.Semaphore) -> str | None:
    """Returns None on success, or why the line could not be spoken."""
    reason = ""
    async with gate:
        for attempt in range(ATTEMPTS):
            try:
                words = await speak(job)
                print(json.dumps({"id": job["id"], "words": words}), flush=True)
                return None
            except Exception as error:  # noqa: BLE001 - network, retried
                reason = str(error) or type(error).__name__
                await asyncio.sleep(min(2.0, 0.3 * attempt))
    return f"{job['id']}: {reason} after {ATTEMPTS} tries"


async def main() -> None:
    trust_extra_ca()
    gate = asyncio.Semaphore(CONCURRENCY)
    failures = await asyncio.gather(*(synthesise(job, gate) for job in json.load(sys.stdin)))
    failures = [failure for failure in failures if failure]
    if failures:
        sys.exit("edge-tts gave up on " + "; ".join(failures) + ". Finished lines are saved; run again.")


asyncio.run(main())
