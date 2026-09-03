// ---------------------------------------------------------------------------
// main.cpp -- boot, the PSRAM frame ring, shared state, BLE transport control
// and the two FreeRTOS tasks that split the work across both cores.
//
//   core 0 : Wi-Fi + BLE stacks, WebSocket ingest, ring buffering  (net_stream.cpp)
//   core 1 : JPEG decode, lyric compositing, panel blit            (ui_renderer.cpp)
//
// Bluetooth carries discovery, pairing and transport control only.  Even at
// its practical ceiling (~100-200 KB/s) BLE is an order of magnitude short of
// the 1-2 MB/s that 800x480 MJPEG needs, so the pixels go over Wi-Fi and BLE
// stays a remote control.
// ---------------------------------------------------------------------------

#include <Arduino.h>
#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "esp_heap_caps.h"

// config.h has to be visible before the first #if BLE_ENABLE, or the guard
// evaluates against an undefined macro and NimBLE never gets included.
#include "app.h"
#include "config.h"
#include "display_driver.h"

#if BLE_ENABLE
#include <NimBLEDevice.h>
#endif

namespace {

constexpr const char *kTag = "app";
constexpr const char *kFirmwareVersion = "1.0.0";

void copy_str(char *dst, size_t cap, const char *src) {
    if (dst == nullptr || cap == 0) return;
    if (src == nullptr) { dst[0] = '\0'; return; }
    size_t i = 0;
    for (; i + 1 < cap && src[i] != '\0'; ++i) dst[i] = src[i];
    dst[i] = '\0';
}

// ===========================================================================
// Frame ring
// ===========================================================================

FrameSlot g_slots[STREAM_SLOT_COUNT];
QueueHandle_t g_free_queue = nullptr;
QueueHandle_t g_ready_queue = nullptr;

// ===========================================================================
// Shared state
// ===========================================================================

SemaphoreHandle_t g_state_mutex = nullptr;
LyricState g_lyrics = {};
MediaState g_media = {};
LinkState g_link = {};
AppStats g_stats = {};

// ===========================================================================
// Render task
// ===========================================================================

void render_task(void *arg) {
    (void)arg;
    uint32_t last_frame_ms = millis();

    for (;;) {
        FrameSlot *slot = ring::take(100);
        if (slot != nullptr) {
            ui::render_frame(slot);
            ring::release(slot);
            last_frame_ms = millis();
            // One tick back to the scheduler per frame.  present() usually
            // blocks on the VSYNC swap anyway, but if frames ever arrive
            // faster than we can draw them this is what keeps core 1's idle
            // task (and therefore the task watchdog) alive.
            vTaskDelay(1);
            continue;
        }

        // No frame arrived.  A deliberate pause should leave the last picture
        // on screen; only a dead or stalled link earns the status card.
        MediaState media;
        state::snapshot_media(media);
        const bool paused_by_host = net::connected() && !media.playing;
        if (!paused_by_host && (!net::connected() || (millis() - last_frame_ms) > 4000u)) {
            ui::render_status();
        }
    }
}

// ===========================================================================
// BLE transport control
// ===========================================================================

#if BLE_ENABLE

NimBLEServer *g_ble_server = nullptr;
NimBLECharacteristic *g_char_status = nullptr;
NimBLECharacteristic *g_char_info = nullptr;
volatile bool g_ble_connected = false;
bool g_advertising = false;

void ble_start_advertising() {
    if (g_advertising) return;
    NimBLEDevice::startAdvertising();
    g_advertising = true;
}

void ble_stop_advertising() {
    if (!g_advertising) return;
    NimBLEDevice::stopAdvertising();
    g_advertising = false;
}

void publish_info_characteristic() {
    if (g_char_info == nullptr) return;
    MediaState media;
    LinkState link;
    state::snapshot_media(media);
    state::snapshot_link(link);

    char json[288];
    snprintf(json, sizeof(json),
             "{\"name\":\"%s\",\"fw\":\"%s\",\"panel\":\"%ux%u\",\"proto\":%u,"
             "\"title\":\"%s\",\"artist\":\"%s\",\"ip\":\"%s\"}",
             BLE_DEVICE_NAME, kFirmwareVersion, (unsigned)PANEL_WIDTH, (unsigned)PANEL_HEIGHT,
             (unsigned)STREAM_PROTOCOL_VERSION, media.title, media.artist, link.ip);
    g_char_info->setValue((uint8_t *)json, strlen(json));
}

/// ``PLAY``, ``PAUSE``, ``TOGGLE``, ``NEXT``, ``PREV``, ``SEEK <±ms>``,
/// ``BRIGHT <0-100>``, ``LYRICS ON|OFF|TOGGLE``, ``WIFI <ssid>\t<password>``,
/// ``INFO``, ``REBOOT``.  Playback verbs are relayed to the host over the
/// WebSocket; the rest act locally.
void handle_ble_command(const char *raw, size_t len) {
    char buffer[160];
    const size_t n = (len < sizeof(buffer) - 1) ? len : sizeof(buffer) - 1;
    memcpy(buffer, raw, n);
    buffer[n] = '\0';

    char verb[16];
    size_t v = 0;
    size_t i = 0;
    while (buffer[i] == ' ') ++i;
    while (buffer[i] != '\0' && buffer[i] != ' ' && v + 1 < sizeof(verb)) {
        verb[v++] = (char)toupper((unsigned char)buffer[i++]);
    }
    verb[v] = '\0';
    while (buffer[i] == ' ') ++i;
    const char *argument = buffer + i;

    log_i("[%s] BLE command: %s %s", kTag, verb, argument);

    if (strcmp(verb, "PLAY") == 0) { net::send_command("play"); return; }
    if (strcmp(verb, "PAUSE") == 0) { net::send_command("pause"); return; }
    if (strcmp(verb, "TOGGLE") == 0) { net::send_command("toggle"); return; }
    if (strcmp(verb, "NEXT") == 0) { net::send_command("next"); return; }
    if (strcmp(verb, "PREV") == 0) { net::send_command("prev"); return; }
    if (strcmp(verb, "RESTART") == 0) { net::send_command("restart"); return; }

    if (strcmp(verb, "SEEK") == 0) {
        const bool relative = (argument[0] == '+' || argument[0] == '-');
        net::send_command("seek", (int32_t)strtol(argument, nullptr, 10), relative);
        return;
    }

    if (strcmp(verb, "BRIGHT") == 0) {
        long value = strtol(argument, nullptr, 10);
        if (value < 0) value = 0;
        if (value > 100) value = 100;
        display::set_backlight((uint8_t)value);
        return;
    }

    if (strcmp(verb, "LYRICS") == 0) {
        if (strncasecmp(argument, "off", 3) == 0) ui::set_lyrics_enabled(false);
        else if (strncasecmp(argument, "on", 2) == 0) ui::set_lyrics_enabled(true);
        else ui::set_lyrics_enabled(!ui::lyrics_enabled());
        return;
    }

    if (strcmp(verb, "WIFI") == 0) {
        // "WIFI <ssid>\t<password>" -- a tab keeps SSIDs with spaces intact.
        char ssid[33] = {0};
        char password[65] = {0};
        const char *tab = strchr(argument, '\t');
        if (tab == nullptr) {
            copy_str(ssid, sizeof(ssid), argument);
        } else {
            const size_t ssid_len = (size_t)(tab - argument);
            const size_t take = (ssid_len < sizeof(ssid) - 1) ? ssid_len : sizeof(ssid) - 1;
            memcpy(ssid, argument, take);
            ssid[take] = '\0';
            copy_str(password, sizeof(password), tab + 1);
        }
        net::provision_wifi(ssid, password);
        return;
    }

    if (strcmp(verb, "INFO") == 0) { publish_info_characteristic(); return; }

    if (strcmp(verb, "REBOOT") == 0) {
        log_w("[%s] rebooting on BLE request", kTag);
        delay(200);
        ESP.restart();
        return;
    }

    log_w("[%s] unknown BLE command %s", kTag, verb);
}

class ServerCallbacks : public NimBLEServerCallbacks {
    void onConnect(NimBLEServer *server) override {
        (void)server;
        g_ble_connected = true;
        log_i("[%s] BLE client connected", kTag);
        publish_info_characteristic();
    }

    void onDisconnect(NimBLEServer *server) override {
        (void)server;
        g_ble_connected = false;
        log_i("[%s] BLE client disconnected", kTag);
        g_advertising = false;  // NimBLE stops advertising on connect
        ble_start_advertising();
    }
};

class ControlCallbacks : public NimBLECharacteristicCallbacks {
    void onWrite(NimBLECharacteristic *characteristic) override {
        auto value = characteristic->getValue();
        if (value.length() == 0) return;
        handle_ble_command(value.c_str(), value.length());
    }
};

ServerCallbacks g_server_callbacks;
ControlCallbacks g_control_callbacks;

bool ble_begin() {
    NimBLEDevice::init(BLE_DEVICE_NAME);
    NimBLEDevice::setMTU(247);

    g_ble_server = NimBLEDevice::createServer();
    if (g_ble_server == nullptr) return false;
    g_ble_server->setCallbacks(&g_server_callbacks);

    NimBLEService *service = g_ble_server->createService(BLE_SERVICE_UUID);
    if (service == nullptr) return false;

    NimBLECharacteristic *control = service->createCharacteristic(
        BLE_CHAR_CONTROL_UUID, NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::WRITE_NR);
    control->setCallbacks(&g_control_callbacks);

    g_char_status = service->createCharacteristic(
        BLE_CHAR_STATUS_UUID, NIMBLE_PROPERTY::READ | NIMBLE_PROPERTY::NOTIFY);
    g_char_info = service->createCharacteristic(BLE_CHAR_INFO_UUID, NIMBLE_PROPERTY::READ);

    service->start();
    publish_info_characteristic();

    NimBLEAdvertising *advertising = NimBLEDevice::getAdvertising();
    advertising->addServiceUUID(BLE_SERVICE_UUID);
    advertising->setScanResponse(true);
    advertising->setMinPreferred(0x06);
    advertising->setMaxPreferred(0x12);
    ble_start_advertising();

    log_i("[%s] BLE advertising as '%s'", kTag, BLE_DEVICE_NAME);
    return true;
}

void ble_publish_status() {
    if (g_char_status == nullptr) return;
    LinkState link;
    MediaState media;
    state::snapshot_link(link);
    state::snapshot_media(media);
    const AppStats &stats = state::stats();

    char json[200];
    const int n = snprintf(json, sizeof(json),
                           "{\"wifi\":%d,\"ws\":%d,\"ip\":\"%s\",\"fps\":%.1f,\"play\":%d,"
                           "\"pos\":%u,\"dur\":%u,\"lyr\":%d,\"bri\":%u,\"drop\":%u}",
                           link.wifi_up ? 1 : 0, link.ws_up ? 1 : 0, link.ip, (double)stats.fps,
                           media.playing ? 1 : 0, (unsigned)media.position_ms,
                           (unsigned)media.duration_ms, ui::lyrics_enabled() ? 1 : 0,
                           (unsigned)display::backlight(), (unsigned)stats.frames_dropped);
    if (n <= 0) return;
    g_char_status->setValue((uint8_t *)json, (size_t)n);
    if (g_ble_connected) g_char_status->notify();
}

void ble_tick() {
#if BLE_PAUSE_ADV_WHILE_STREAMING
    // Wi-Fi and BLE share one radio.  While video is flowing and nobody is
    // holding a BLE connection, advertising is pure airtime tax.
    if (net::streaming() && !g_ble_connected) ble_stop_advertising();
    else ble_start_advertising();
#endif
}

#else   // BLE_ENABLE == 0

bool ble_begin() { return true; }
void ble_publish_status() {}
void ble_tick() {}

#endif  // BLE_ENABLE

// ===========================================================================
// Diagnostics
// ===========================================================================

void print_stats() {
    const AppStats &s = state::stats();
    LinkState link;
    state::snapshot_link(link);

    log_i("[%s] fps=%.1f decode=%.1fms overlay=%.1fms | in=%u drawn=%u dropped=%u "
          "decode_err=%u proto_err=%u | queue=%u | heap=%uK (min %uK) psram=%uK | "
          "wifi=%d ws=%d rssi=%d",
          kTag, (double)s.fps, (double)s.decode_ms, (double)s.overlay_ms, (unsigned)s.frames_in,
          (unsigned)s.frames_drawn, (unsigned)s.frames_dropped, (unsigned)s.decode_errors,
          (unsigned)s.protocol_errors, (unsigned)ring::depth(),
          (unsigned)(ESP.getFreeHeap() / 1024), (unsigned)(ESP.getMinFreeHeap() / 1024),
          (unsigned)(ESP.getFreePsram() / 1024), link.wifi_up ? 1 : 0, link.ws_up ? 1 : 0,
          (int)link.rssi);
}

}  // namespace

// ===========================================================================
// ring:: implementation
// ===========================================================================

namespace ring {

bool init() {
    g_free_queue = xQueueCreate(STREAM_SLOT_COUNT, sizeof(FrameSlot *));
    g_ready_queue = xQueueCreate(STREAM_SLOT_COUNT, sizeof(FrameSlot *));
    if (g_free_queue == nullptr || g_ready_queue == nullptr) return false;

    for (int i = 0; i < STREAM_SLOT_COUNT; ++i) {
        g_slots[i].data = (uint8_t *)heap_caps_malloc(STREAM_SLOT_BYTES,
                                                      MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT);
        if (g_slots[i].data == nullptr) {
            log_e("[%s] PSRAM exhausted allocating frame slot %d (%u B each)", kTag, i,
                  (unsigned)STREAM_SLOT_BYTES);
            return false;
        }
        g_slots[i].capacity = STREAM_SLOT_BYTES;
        g_slots[i].len = 0;
        g_slots[i].seq = 0;
        g_slots[i].pts_ms = 0;
        g_slots[i].width = PANEL_WIDTH;
        g_slots[i].height = PANEL_HEIGHT;
        FrameSlot *slot = &g_slots[i];
        xQueueSend(g_free_queue, &slot, 0);
    }
    log_i("[%s] frame ring: %d slots x %u KiB = %u KiB of PSRAM", kTag, STREAM_SLOT_COUNT,
          (unsigned)(STREAM_SLOT_BYTES / 1024),
          (unsigned)((size_t)STREAM_SLOT_COUNT * STREAM_SLOT_BYTES / 1024));
    return true;
}

FrameSlot *acquire() {
    FrameSlot *slot = nullptr;
    if (xQueueReceive(g_free_queue, &slot, 0) == pdTRUE) return slot;
    // Every slot is spoken for.  Recycle the oldest frame that has not been
    // displayed yet: on a congested link the newest picture is the only one
    // still worth showing, and this bounds latency instead of memory.
    if (xQueueReceive(g_ready_queue, &slot, 0) == pdTRUE) {
        g_stats.frames_dropped++;
        return slot;
    }
    return nullptr;
}

void publish(FrameSlot *slot) {
    if (slot == nullptr) return;
    if (xQueueSend(g_ready_queue, &slot, 0) != pdTRUE) {
        xQueueSend(g_free_queue, &slot, 0);
        g_stats.frames_dropped++;
    }
}

void discard(FrameSlot *slot) {
    if (slot == nullptr) return;
    slot->len = 0;
    xQueueSend(g_free_queue, &slot, 0);
}

FrameSlot *take(uint32_t wait_ms) {
    FrameSlot *slot = nullptr;
    if (g_ready_queue == nullptr) return nullptr;
    if (xQueueReceive(g_ready_queue, &slot, pdMS_TO_TICKS(wait_ms)) == pdTRUE) return slot;
    return nullptr;
}

void release(FrameSlot *slot) {
    if (slot == nullptr) return;
    slot->len = 0;
    xQueueSend(g_free_queue, &slot, 0);
}

void flush() {
    if (g_ready_queue == nullptr) return;
    FrameSlot *slot = nullptr;
    while (xQueueReceive(g_ready_queue, &slot, 0) == pdTRUE) {
        slot->len = 0;
        xQueueSend(g_free_queue, &slot, 0);
    }
}

uint32_t dropped() { return g_stats.frames_dropped; }

uint32_t depth() {
    return (g_ready_queue == nullptr) ? 0 : (uint32_t)uxQueueMessagesWaiting(g_ready_queue);
}

}  // namespace ring

// ===========================================================================
// state:: implementation
// ===========================================================================

namespace state {

bool init() {
    g_state_mutex = xSemaphoreCreateMutex();
    if (g_state_mutex == nullptr) return false;
    memset(&g_lyrics, 0, sizeof(g_lyrics));
    memset(&g_media, 0, sizeof(g_media));
    memset(&g_link, 0, sizeof(g_link));
    memset((void *)&g_stats, 0, sizeof(g_stats));
    g_media.playing = true;
    copy_str(g_link.ip, sizeof(g_link.ip), "0.0.0.0");
    copy_str(g_link.host, sizeof(g_link.host), STREAM_HOST);
    g_link.port = STREAM_PORT;
    return true;
}

void lock() {
    if (g_state_mutex != nullptr) xSemaphoreTake(g_state_mutex, portMAX_DELAY);
}

void unlock() {
    if (g_state_mutex != nullptr) xSemaphoreGive(g_state_mutex);
}

LyricState &lyrics() { return g_lyrics; }
MediaState &media() { return g_media; }
LinkState &link() { return g_link; }
AppStats &stats() { return g_stats; }

void snapshot_lyrics(LyricState &out) {
    Guard guard;
    out = g_lyrics;
}

void snapshot_media(MediaState &out) {
    Guard guard;
    out = g_media;
}

void snapshot_link(LinkState &out) {
    Guard guard;
    out = g_link;
}

void publish_lyrics(const char *current, const char *next, uint32_t time_ms) {
    Guard guard;
    const char *safe_current = (current != nullptr) ? current : "";
    const char *safe_next = (next != nullptr) ? next : "";
    // The host re-sends the active line on every position tick; only a real
    // text change may bump the revision, or the caption would crossfade
    // continuously.
    const bool changed =
        strcmp(g_lyrics.current, safe_current) != 0 || strcmp(g_lyrics.next, safe_next) != 0;
    copy_str(g_lyrics.current, sizeof(g_lyrics.current), safe_current);
    copy_str(g_lyrics.next, sizeof(g_lyrics.next), safe_next);
    g_lyrics.time_ms = time_ms;
    g_lyrics.updated_ms = millis();
    if (changed) ++g_lyrics.revision;
}

}  // namespace state

// ===========================================================================
// Arduino entry points
// ===========================================================================

void setup() {
    Serial.begin(115200);
    delay(300);  // let the USB-serial bridge enumerate before the banner

    Serial.println();
    Serial.println(F("==============================================="));
    Serial.printf("  ESP32-S3 wireless streaming display v%s\n", kFirmwareVersion);
    Serial.printf("  panel %dx%d, %d framebuffer(s) in PSRAM\n", PANEL_WIDTH, PANEL_HEIGHT,
                  LCD_NUM_FRAMEBUFFERS);
    Serial.println(F("==============================================="));

    if (!psramFound()) {
        Serial.println(F("FATAL: no PSRAM detected."));
        Serial.println(F("  This firmware needs octal PSRAM for the framebuffers."));
        Serial.println(F("  Check board_build.arduino.memory_type = qio_opi in platformio.ini."));
        for (;;) delay(1000);
    }
    Serial.printf("  PSRAM: %u KiB total, %u KiB free\n", (unsigned)(ESP.getPsramSize() / 1024),
                  (unsigned)(ESP.getFreePsram() / 1024));

    if (!state::init()) {
        Serial.println(F("FATAL: could not create the state mutex"));
        for (;;) delay(1000);
    }

    if (!display::begin()) {
        Serial.println(F("FATAL: RGB panel init failed -- check the pin map in config.h"));
        for (;;) delay(1000);
    }
    Serial.println(F("  RGB panel up"));

    if (!ui::begin()) {
        Serial.println(F("FATAL: renderer init failed (out of PSRAM?)"));
        for (;;) delay(1000);
    }

    ui::render_splash("starting up");
    display::fade_backlight(LCD_BACKLIGHT_DEFAULT, LCD_BACKLIGHT_FADE_MS);

    if (!ring::init()) {
        ui::render_splash("out of PSRAM");
        for (;;) delay(1000);
    }

    if (!ble_begin()) Serial.println(F("WARNING: BLE init failed; transport control unavailable"));

    if (xTaskCreatePinnedToCore(render_task, "render", TASK_RENDER_STACK, nullptr,
                                TASK_RENDER_PRIORITY, nullptr, TASK_RENDER_CORE) != pdPASS) {
        Serial.println(F("FATAL: could not start the render task"));
        for (;;) delay(1000);
    }

    if (!net::begin()) {
        ui::render_splash("network task failed");
        for (;;) delay(1000);
    }

    Serial.println(F("  setup complete"));
}

void loop() {
    static uint32_t next_stats = 0;
    static uint32_t next_ble = 0;

    const uint32_t now = millis();
    if ((int32_t)(now - next_ble) >= 0) {
        next_ble = now + BLE_STATUS_INTERVAL_MS;
        ble_publish_status();
        ble_tick();
    }
    if ((int32_t)(now - next_stats) >= 0) {
        next_stats = now + STATS_INTERVAL_MS;
        print_stats();
    }
    delay(50);
}
