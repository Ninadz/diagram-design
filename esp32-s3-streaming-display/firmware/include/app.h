// ---------------------------------------------------------------------------
// app.h -- wire protocol, the PSRAM frame ring, shared state and the small
// API surface that main.cpp / net_stream.cpp / ui_renderer.cpp use to talk to
// each other.
// ---------------------------------------------------------------------------
#pragma once

#include <Arduino.h>
#include <stddef.h>
#include <stdint.h>

#include "config.h"

// ===========================================================================
// Wire protocol -- must match host/streamer.py
// ===========================================================================

#define STREAM_PROTOCOL_VERSION 1

// The four ASCII bytes 'M','J','P','1' read back as a little-endian uint32.
#define STREAM_FRAME_MAGIC 0x31504A4DUL

#pragma pack(push, 1)
struct StreamFrameHeader {
    uint32_t magic;   // STREAM_FRAME_MAGIC
    uint32_t seq;     // monotonically increasing, wraps at 2^32
    uint32_t pts_ms;  // presentation timestamp from the start of the media
    uint16_t width;
    uint16_t height;
};
#pragma pack(pop)
static_assert(sizeof(StreamFrameHeader) == 16, "frame header must stay 16 bytes");

#define LYRIC_TEXT_MAX 192
#define MEDIA_TEXT_MAX 64

// ===========================================================================
// Frame ring
// ===========================================================================

/// One JPEG in flight.  ``data`` is a fixed PSRAM allocation made once at boot;
/// nothing in the streaming path ever calls malloc(), which is what keeps the
/// heap flat across a six-hour playlist.
struct FrameSlot {
    uint8_t *data;
    uint32_t capacity;
    uint32_t len;
    uint32_t seq;
    uint32_t pts_ms;
    uint16_t width;
    uint16_t height;
};

namespace ring {

/// Allocate STREAM_SLOT_COUNT slots of STREAM_SLOT_BYTES in PSRAM.
bool init();

/// Producer: claim an empty slot.  When every slot is queued for display the
/// *oldest undisplayed* frame is recycled instead -- on a congested link the
/// newest picture is the only one worth showing.  Never blocks, never null
/// once init() succeeded.
FrameSlot *acquire();

/// Producer: hand a filled slot to the renderer.
void publish(FrameSlot *slot);

/// Producer: give a claimed slot back without displaying it (short read,
/// bad magic, oversized frame).
void discard(FrameSlot *slot);

/// Consumer: wait up to ``wait_ms`` for the next frame.  nullptr on timeout.
FrameSlot *take(uint32_t wait_ms);

/// Consumer: return a displayed slot to the free pool.
void release(FrameSlot *slot);

/// Drop every queued frame (used when the socket drops, so the panel does not
/// resume from a stale backlog).
void flush();

uint32_t dropped();
uint32_t depth();

}  // namespace ring

// ===========================================================================
// Shared state
// ===========================================================================

struct LyricState {
    char current[LYRIC_TEXT_MAX];
    char next[LYRIC_TEXT_MAX];
    uint32_t time_ms;    ///< media position the host reported with this line
    uint32_t updated_ms; ///< millis() when it arrived, for the hide timeout
    uint32_t revision;   ///< bumped only when the *text* changes
};

struct MediaState {
    char title[MEDIA_TEXT_MAX];
    char artist[MEDIA_TEXT_MAX];
    uint32_t position_ms;
    uint32_t duration_ms;
    uint16_t index;
    uint16_t count;
    bool playing;
    bool has_lyrics;
};

struct LinkState {
    bool wifi_up;
    bool softap;
    bool ws_up;
    bool host_known;
    char ssid[33];
    char ip[16];
    char host[48];
    uint16_t port;
    int8_t rssi;
};

/// Telemetry only.  These are plain 32-bit counters written from two cores; a
/// torn read costs an inaccurate log line and nothing else, so they are
/// deliberately not mutex-protected.
struct AppStats {
    volatile uint32_t frames_in;
    volatile uint32_t frames_drawn;
    volatile uint32_t frames_dropped;
    volatile uint32_t decode_errors;
    volatile uint32_t protocol_errors;
    volatile uint32_t bytes_in;
    volatile uint32_t reconnects;
    volatile float fps;
    volatile float decode_ms;
    volatile float overlay_ms;
};

namespace state {

bool init();
void lock();
void unlock();

/// RAII helper: `state::Guard g;` for the duration of a read-modify-write.
struct Guard {
    Guard() { lock(); }
    ~Guard() { unlock(); }
    Guard(const Guard &) = delete;
    Guard &operator=(const Guard &) = delete;
};

LyricState &lyrics();  ///< call under Guard
MediaState &media();   ///< call under Guard
LinkState &link();     ///< call under Guard
AppStats &stats();     ///< lock-free counters

/// Copy helpers for the render task, which only ever wants a consistent
/// snapshot and must not hold the mutex while it draws.
void snapshot_lyrics(LyricState &out);
void snapshot_media(MediaState &out);
void snapshot_link(LinkState &out);

/// Replace the active lyric line.  ``revision`` only advances when the text
/// actually differs, so the renderer's crossfade is not retriggered by the
/// host's periodic position updates.
void publish_lyrics(const char *current, const char *next, uint32_t time_ms);

}  // namespace state

// ===========================================================================
// Networking (net_stream.cpp)
// ===========================================================================

namespace net {

/// Bring up Wi-Fi (or SoftAP) and start the core-0 network task.
bool begin();

/// Queue a transport command for the host, e.g. ``send_command("seek", -10000,
/// true)``.  Safe to call from the BLE callback context; the socket is only
/// ever touched by the network task.
bool send_command(const char *action, int32_t value = 0, bool relative = false);

/// True while a WebSocket session is up *and* frames have arrived recently.
bool streaming();

/// True while the WebSocket session is up, regardless of frame flow.
bool connected();

/// Store Wi-Fi credentials in NVS and reconnect with them (BLE provisioning).
bool provision_wifi(const char *ssid, const char *password);

}  // namespace net

// ===========================================================================
// Rendering (ui_renderer.cpp)
// ===========================================================================

namespace ui {

/// Allocate the overlay mask and the scratch buffers.  Call after display::begin().
bool begin();

/// Decode ``slot`` into the back framebuffer, blend the lyric overlay on top
/// and swap it onto the panel.
void render_frame(const FrameSlot *slot);

/// Full-screen connection/status card, drawn while there is no stream.
/// Self-throttling: repeated calls with unchanged content are cheap no-ops.
void render_status();

/// Boot splash with a single status line.
void render_splash(const char *line);

void set_lyrics_enabled(bool enabled);
bool lyrics_enabled();

}  // namespace ui
