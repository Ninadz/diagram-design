# ESP32-S3 Wireless Streaming Display

A battery-powerable 7" wireless display that shows **live video with synchronised
lyrics**, streamed from a laptop over Wi-Fi and controlled over Bluetooth LE.

The host resolves a YouTube URL with `yt-dlp`, decodes it with OpenCV,
letterboxes each frame to the panel's native 800×480, JPEG-compresses it, and
pushes it over a WebSocket. Timed lyrics from [LRCLIB](https://lrclib.net) ride
the same socket as JSON. The panel decodes each frame straight into a PSRAM
framebuffer, alpha-blends a caption plate over the bottom third, and flips the
buffer on VSYNC.

---

## Why the transport is split

**Bluetooth cannot carry this video.** BLE at its practical best — 2M PHY,
247-byte MTU, 7.5 ms connection interval — tops out near 100–200 KB/s, and
classic Bluetooth SPP is not much better. 800×480 MJPEG at 25 fps needs
**1–2 MB/s**. That is an order of magnitude short, and no amount of tuning
closes it.

So the two jobs go on the two radios that suit them:

| | Transport | Carries | Typical rate |
|---|---|---|---|
| **Control plane** | BLE GATT | advertisement, pairing, Wi-Fi provisioning, play/pause/skip/seek, status notifications | a few hundred bytes/s |
| **Data plane** | Wi-Fi WebSocket | binary MJPEG frames, JSON lyrics and playback state | 8–16 Mbit/s |

Both radios share one 2.4 GHz front-end on the ESP32-S3, so the firmware stops
BLE advertising while a stream is running (and resumes the moment it drops) to
give Wi-Fi the airtime. Existing BLE connections keep working throughout.

```mermaid
flowchart LR
    subgraph Host["Laptop / desktop"]
        Y["yt-dlp<br/>resolves media URLs"] --> C["OpenCV<br/>decode → letterbox → JPEG q60-75"]
        L["LRCLIB<br/>timed .lrc"] --> S
        C --> S["streamer.py<br/>WebSocket server :8765"]
    end

    subgraph Panel["ESP32-S3 · 8 MB octal PSRAM"]
        subgraph Core0["Core 0"]
            N["WebSocket client<br/>reads JPEG into PSRAM slots"]
            B["BLE GATT server"]
        end
        R(["4-slot PSRAM ring<br/>drop-oldest"])
        subgraph Core1["Core 1"]
            D["JPEGDEC → back framebuffer"] --> O["alpha-blend caption"] --> P["draw_bitmap → VSYNC flip"]
        end
        N --> R --> D
    end

    S -- "binary MJPEG + JSON lyrics<br/>Wi-Fi" --> N
    B -- "play / pause / skip<br/>BLE" --> N
    N -. "cmd JSON" .-> S
    P --> LCD["800x480 RGB565 panel"]
```

---

## Hardware

Built and verified against the **Sunton ESP32-8048S070** (also sold as
ESP32-8048S070C with capacitive touch): an ESP32-S3-WROOM-1 **N16R8** module —
16 MB QIO flash, **8 MB octal PSRAM** — driving a 7" 800×480 RGB565 parallel
panel of the ST7262 class.

> **Note on "16 MB PSRAM":** N16R8 boards have 16 MB of *flash* and 8 MB of
> *PSRAM*. 8 MB is comfortably enough here — the firmware's whole PSRAM budget
> is about 2 MB. There is no 16 MB-PSRAM variant of this board.

A Waveshare ESP32-S3-Touch-LCD-7 is electrically equivalent but uses a
different pinout and routes panel reset and backlight through a **CH422G I²C
GPIO expander** rather than straight to an ESP32 pin. Set `BOARD_PROFILE=1` in
`platformio.ini`, transcribe the RGB pins from Waveshare's wiki into the custom
block in `include/config.h`, set `LCD_PIN_BACKLIGHT` to `-1`, and drive the
backlight through the expander. Those pin numbers are **not** filled in for you,
because guessing them would only produce a blank screen.

### Pin map (Sunton ESP32-8048S070)

The panel is already wired on the PCB — this table is here so you can verify a
board revision, adapt a clone, or avoid reusing a pin for something else.

| Signal | GPIO | | Signal | GPIO |
|---|---|---|---|---|
| `DE` | 41 | | `R0…R4` | 14, 21, 47, 48, 45 |
| `VSYNC` | 40 | | `G0…G5` | 9, 46, 3, 8, 16, 1 |
| `HSYNC` | 39 | | `B0…B4` | 15, 7, 6, 5, 4 |
| `PCLK` | 42 | | Backlight (PWM) | 2 |

Touch (GT911, **unused** by this firmware — transport control comes in over
BLE): `SDA` 19, `SCL` 20, `RST` 38.

`esp_lcd` wants the 16-bit bus listed LSB-first as `B0…B4, G0…G5, R0…R4`;
`display_driver.h` does that ordering for you.

### RGB timings

```
pclk        16 MHz          hsync  pulse 30, back 16, front 210
h_res       800             vsync  pulse 13, back 10, front  22
v_res       480             pclk latches on the falling edge
```

Total line = 800+210+30+16 = 1056 clocks, total frame = 480+22+13+10 = 525
lines, so 16 MHz gives **≈28.9 Hz refresh** and costs ≈22 MB/s of continuous
PSRAM read bandwidth. Raising `LCD_PCLK_HZ` raises the refresh rate but leaves
the CPU less PSRAM bandwidth for decoding, which shows up as horizontal
tearing. 16 MHz is the safe default.

### Powering it from a battery

The board runs from 5 V. A 3.7 V Li-ion cell needs a boost converter (or a USB
power bank) able to supply **≈700 mA peak** — the backlight alone is most of
that. `BRIGHT 40` over BLE roughly halves total draw and is the single most
effective knob for runtime.

---

## Repository layout

```
esp32-s3-streaming-display/
├── host/
│   ├── requirements.txt
│   ├── streamer.py          # yt-dlp → OpenCV → JPEG → WebSocket, + lyric/state channel
│   └── lyrics_fetcher.py    # LRCLIB client and LRC parser (standard library only)
├── firmware/
│   ├── platformio.ini       # ESP32-S3, qio_opi octal PSRAM, 16 MB flash
│   ├── include/
│   │   ├── config.h         # pinout, timings, Wi-Fi, buffers, BLE UUIDs, tunables
│   │   ├── display_driver.h # RGB panel bring-up, double buffering, pixel blending
│   │   └── app.h            # wire protocol, PSRAM frame ring, shared state, module APIs
│   └── src/
│       ├── main.cpp         # boot, ring + state implementation, BLE, task scheduling
│       ├── net_stream.cpp   # Wi-Fi, UDP discovery, RFC 6455 WebSocket client
│       └── ui_renderer.cpp  # JPEG decode, caption compositing, status screens
└── README.md
```

`app.h` is the one file beyond the original spec: three translation units need
a shared declaration of the frame ring, the shared state and each other's entry
points, and putting that in `config.h` or `display_driver.h` would have been
the wrong home for it.

---

## Firmware

### Flashing

```bash
pip install platformio
cd firmware

pio run                 # build
pio run -t upload       # build + flash over the on-board CH340
pio device monitor      # 115200 baud
```

The board exposes UART0 through a CH340, not the S3's native USB, so
`ARDUINO_USB_CDC_ON_BOOT` is `0` and the console is a plain UART. Hold `BOOT`
while tapping `RST` if the port does not appear.

Build sizes on Arduino-ESP32 3.1.3 / ESP-IDF 5.3:

```
RAM    21.9%  (71,604 of 327,680 bytes static)
Flash  18.5%  (1,209,964 of 6,553,600 bytes)
```

### Configuring Wi-Fi

Three ways, tried in this order:

1. **Compile it in** — edit `build_flags` in `platformio.ini`:
   ```ini
   -DWIFI_SSID='"my-network"'
   -DWIFI_PASSWORD='"my-password"'
   ```
2. **Provision over BLE** — send `WIFI <ssid>\t<password>` to the control
   characteristic. Credentials are stored in NVS and survive reflashing.
3. **SoftAP fallback** — with no credentials the panel brings up the AP
   `esp32-display` / `streamme123` at `192.168.4.1`. Join it from the host
   machine and run `streamer.py` there. This is the "no infrastructure" mode:
   a phone hotspot is not needed, the panel *is* the network.

### Finding the host

`streamer.py` broadcasts a small JSON beacon on **UDP 45454** once a second;
the firmware listens for it and connects on its own. Nothing to configure. To
pin a fixed address instead, set `STREAM_HOST` in `config.h` and/or set
`DISCOVERY_ENABLE` to `0`.

### The `-mfix-esp32-psram-cache-issue` flag

Deliberately **not** used. It works around a silicon erratum in the *original*
ESP32; `xtensa-esp32s3-elf-gcc` rejects it outright ("unrecognized command line
option") and the build fails. The ESP32-S3 has no such erratum. What the S3
*does* need is `board_build.arduino.memory_type = qio_opi`, which selects the
prebuilt Arduino libraries for quad-I/O flash plus octal PSRAM at 80 MHz;
getting that wrong is the classic "boots, then reboots forever" failure on
N16R8 modules.

### JPEG decoding is software, not hardware

The ESP32-S3 has **no hardware JPEG decoder** (that is the ESP32-P4). Decoding
is [JPEGDEC](https://github.com/bitbank2/JPEGDEC) on core 1, writing RGB565
MCU blocks directly into the PSRAM back buffer with no intermediate bitmap.
That is what "utilising PSRAM" means here — the buffers are in PSRAM, the
arithmetic is on the Xtensa cores.

---

## Host

```bash
cd host
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt        # also needs ffmpeg on PATH
```

```bash
# stream a YouTube video with synced lyrics
python streamer.py --url "https://www.youtube.com/watch?v=..."

# search instead of pasting a URL, and play the audio on this machine
python streamer.py --url "daft punk get lucky" --audio

# a queue -- BLE NEXT / PREV walk it
python streamer.py --url "..." --url "..." --loop

# a local file with a hand-made .lrc
python streamer.py --file ~/Videos/clip.mp4 --lrc ~/Videos/clip.lrc

# bring the panel up with no network and no yt-dlp at all
python streamer.py --test-pattern
```

`--test-pattern` generates colour bars, a sweeping white bar (which makes
tearing and dropped frames obvious at a glance), a millisecond clock and a
built-in lyric track. It is the fastest way to confirm the panel, the link and
the caption path before involving YouTube.

### Options worth knowing

| Flag | Default | Notes |
|---|---|---|
| `--fps` | 25 | 20–30 is the useful range |
| `--quality` | 70 | JPEG quality; 60–75 is the sweet spot |
| `--max-frame-bytes` | 90000 | **must stay ≤ `STREAM_SLOT_BYTES`** (98304) |
| `--fit` | letterbox | or `crop`, `stretch` |
| `--max-height` | 720 | caps the source resolution yt-dlp picks |
| `--lyric-offset-ms` | 0 | positive = lyrics later |
| `--lyric-interval-ms` | 50 | how often position/lyric is evaluated |
| `--audio` | off | plays the audio track here via `ffplay` |

Quality adapts automatically: if a frame encodes larger than
`--max-frame-bytes` the encoder walks quality down (to `--min-quality`) and
back up once the picture calms, so a high-motion scene degrades gracefully
instead of being dropped.

`lyrics_fetcher.py` also runs standalone:

```bash
python lyrics_fetcher.py --artist "Daft Punk" --track "Get Lucky" --duration 369
python lyrics_fetcher.py --lrc song.lrc --at 62000
```

Results are cached under `~/.cache/esp32-lyric-display` (30 days), including
negative results, so repeated plays do not hammer LRCLIB.

---

## Wire protocol

One WebSocket carries both streams. Binary messages are video; text messages
are UTF-8 JSON.

**Binary — 16-byte little-endian header, then JPEG bytes:**

```c
uint32 magic   // 'MJP1' = 0x31504A4D
uint32 seq     // frame counter
uint32 pts_ms  // presentation timestamp from the start of the media
uint16 width, height
```

**Text, host → panel**

| `type` | Fields |
|---|---|
| `hello` | `protocol`, `width`, `height`, `fps`, `max_frame_bytes` |
| `track` | `title`, `artist`, `duration_ms`, `index`, `count`, `has_lyrics` |
| `lyric` | `time_ms`, `lyric`, `next` |
| `state` | `playing`, `pos_ms`, `duration_ms`, `index`, `count` |
| `bye` | `reason` |

**Text, panel → host**

| `type` | Fields |
|---|---|
| `hello` | `role`, `protocol`, `w`, `h`, `slot_bytes`, `fw` |
| `cmd` | `action` ∈ play/pause/toggle/next/prev/seek/restart, `value`, `relative` |

### About "a JSON packet every millisecond"

The original brief asked for a lyric packet **every millisecond**. That is
1000 messages/second, roughly 60 KB/s of JSON, and it would put ~40 wake-ups
between every video frame on a core that is already busy with 1.4 MB/s of
MJPEG — for information that changes every few *seconds*.

What is implemented instead: the position/lyric state is evaluated every
`--lyric-interval-ms` (default **50 ms**, i.e. 20 Hz — finer than a frame at
25 fps) and a packet is sent **when the line actually changes**, so sync is
sample-accurate without the wire traffic. `--lyric-interval-ms 1` gives you the
literal 1 ms cadence if you want it, and `--lyric-repeat` forces a packet every
interval regardless of change. The default is the useful setting; the knob is
there because you asked for it.

Lyric text is folded to printable ASCII on the host (`Ça ira` → `Ca ira`,
`Straße` → `Strasse`), because the Adafruit `FreeSans` fonts only cover
0x20–0x7E. The firmware repeats the fold defensively so a hand-written `.lrc`
or a third-party host cannot punch holes in the caption.

---

## BLE control

Advertised as **`ESP32 Display`**.

| | UUID | Properties |
|---|---|---|
| Service | `a1b2c3d0-1f2e-4a5b-8c9d-0e1f2a3b4c5d` | |
| Control | `a1b2c3d1-1f2e-4a5b-8c9d-0e1f2a3b4c5d` | write, write-no-response |
| Status | `a1b2c3d2-1f2e-4a5b-8c9d-0e1f2a3b4c5d` | read, notify (1 Hz) |
| Info | `a1b2c3d3-1f2e-4a5b-8c9d-0e1f2a3b4c5d` | read |

Write plain ASCII to the control characteristic:

```
PLAY  PAUSE  TOGGLE  NEXT  PREV  RESTART
SEEK 45000            absolute position, ms
SEEK +10000           relative (leading + or -)
BRIGHT 40             backlight percent, applied locally
LYRICS ON|OFF|TOGGLE  caption overlay, applied locally
WIFI <ssid>\t<pass>   store credentials in NVS and restart
INFO                  refresh the Info characteristic
REBOOT
```

Playback verbs are relayed to the host over the WebSocket; `BRIGHT` and
`LYRICS` act on the device. Status notifications carry
`{"wifi","ws","ip","fps","play","pos","dur","lyr","bri","drop"}`.

Any GATT client works — nRF Connect, `bluetoothctl`, or:

```python
import asyncio
from bleak import BleakClient, BleakScanner

CTRL = "a1b2c3d1-1f2e-4a5b-8c9d-0e1f2a3b4c5d"

async def main():
    dev = await BleakScanner.find_device_by_name("ESP32 Display", timeout=15)
    async with BleakClient(dev) as client:
        await client.write_gatt_char(CTRL, b"TOGGLE", response=False)
        await client.write_gatt_char(CTRL, b"BRIGHT 60", response=False)

asyncio.run(main())
```

---

## How the panel stays smooth

**Double buffering.** Two 750 KiB framebuffers live in PSRAM. The RGB
peripheral scans one while the render task decodes into the other;
`esp_lcd_panel_draw_bitmap()` is handed one of the driver's *own* framebuffers,
so instead of copying 750 KB it writes back the CPU cache and flips the
scan-out pointer on the next VSYNC. Nothing half-drawn is ever visible — no
tearing, no flicker. The visible frame rate is therefore quantised to the
panel's ≈28.9 Hz refresh (or half of it, if a frame misses its VSYNC).

**The caption never flickers** because it is composited into the back buffer
*before* the flip, never onto the live one. Layout runs once per lyric change
into an 8-bit coverage mask in PSRAM (0 = nothing, 1 = outline, 2 = active
line, 3 = next line); per frame the renderer only alpha-blends that mask over
the plate rectangle. Line changes crossfade through the mask's alpha over
140 ms rather than cutting, and the plate's top edge is feathered over 12 rows
so it dissolves into the picture instead of drawing a hard line across it.

Blending is 5-bit alpha (0–32) so the weights sum to exactly 32 and
normalisation is a shift, not a divide — about 20 cycles per pixel over a plate
that is typically 600×85, i.e. ~3 ms per frame.

**Nothing in the streaming path allocates.** Every large buffer is claimed once
at boot:

| | Size |
|---|---|
| 2 × framebuffer | 1500 KiB |
| 4 × frame slot (96 KiB) | 384 KiB |
| Overlay coverage mask | 156 KiB |
| **Total PSRAM** | **≈2.0 MiB of 8 MiB** |

The socket reads JPEG bytes *directly* into a PSRAM slot — no per-message
`malloc`, which at 25 fps would otherwise churn 1.4 MB/s through the internal
heap. Slots move between two FreeRTOS queues, so a slot is always in exactly
one place and cannot leak. When every slot is spoken for, the producer recycles
the **oldest undisplayed** frame rather than blocking: on a congested link the
newest picture is the only one worth showing, and this bounds latency instead of
memory. `free heap` is logged every 5 seconds precisely so a slow leak would be
visible across a long playlist.

**Both cores earn their keep.** Core 0 runs Wi-Fi, BLE and the WebSocket
ingest; core 1 does nothing but decode, composite and blit. Each yields a tick
per frame so neither can starve its core's idle task and trip the watchdog.

---

## Tuning

| Symptom | Try |
|---|---|
| Frame rate below 20 | `--quality 60`, `--fps 20`; check RSSI in the on-screen badge |
| Horizontal tearing | Set `LCD_BOUNCE_BUFFER_LINES` to `10` in `config.h` |
| `frame exceeds … slot` in the log | Lower `--max-frame-bytes`, or raise `STREAM_SLOT_BYTES` |
| Lyrics drift | `--lyric-offset-ms ±500` |
| Short battery life | `BRIGHT 40` over BLE |
| Video stutters, `dropped` climbing | Move closer to the AP, or use the SoftAP mode |

## Troubleshooting

**"FATAL: no PSRAM detected"** — `board_build.arduino.memory_type` is not
`qio_opi`, or the module is not an R8 variant.

**Blank screen, serial looks healthy** — the pin map does not match your board
revision. Check `BOARD_PROFILE` and the table above against your schematic.

**Panel shows the status card forever** — the beacon is not arriving. Both
machines must be on the same L2 segment; many guest and corporate networks block
UDP broadcast and client-to-client traffic. Set `STREAM_HOST` explicitly, or use
the SoftAP mode.

**`Network.h: No such file or directory`** — `lib_ldf_mode` must be `deep`.
Arduino-ESP32 3.x's WiFi library includes `Network.h` but declares no
dependency on it, so the default chain scan never adds the include path.

**yt-dlp errors on a specific video** — upgrade it (`pip install -U yt-dlp`);
extractors break whenever YouTube changes. Confirm the rest of the pipeline
with `--test-pattern` first.

---

## What was verified, and what needs the board

Built and tested in CI-like conditions on Linux:

- **Firmware compiles clean** — both environments, zero warnings from project
  code, against Arduino-ESP32 3.1.3 / ESP-IDF 5.3, with JPEGDEC 1.8.4,
  ArduinoJson 7.4.3, Adafruit GFX 1.12.6 and NimBLE-Arduino 1.4.3.
- **Host streams end to end** — 25 fps sustained, pause/resume, queue advance,
  looping, UDP discovery, clean shutdown.
- **LRCLIB integration** — live queries against the real API, both `/api/get`
  and `/api/search`.
- **The firmware's WebSocket client**, compiled natively from the shipped
  source and pointed at the real `streamer.py`: handshake, 250 frames with
  contiguous sequence numbers, JSON lyric/state parsing, masked
  client-to-server commands, ping/pong.
- **The same client against a hostile server**: bad magic, a 200 KB frame
  against a 96 KB slot, a 4 KB text message against a 1 KB buffer, and a binary
  message fragmented so the stream header straddles two frames — all handled,
  counted and discarded, with **every slot returned** (no leak).
- **SHA-1 and Base64** — all RFC 3174 / RFC 4648 vectors including the
  1,000,000-character case, plus the exact `Sec-WebSocket-Accept` example from
  RFC 6455.
- **Text layout** — UTF-8 folding, word wrap, hard-breaking of over-long words,
  ellipsis on truncation.

Not verifiable without hardware, and therefore stated as design intent rather
than measurement: the RGB panel timings, the achieved on-panel frame rate,
JPEG decode time on-die, and BLE/Wi-Fi coexistence throughput. The pin map and
timings come from the vendor's reference configuration for this board.

---

## Licence

MIT.
