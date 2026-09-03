// ---------------------------------------------------------------------------
// config.h -- board pinout, panel timings, network settings and tunables.
//
// Everything you are likely to change for a different panel or a different
// network lives in this one header.  Anything that must match the host is
// marked "must match streamer.py".
// ---------------------------------------------------------------------------
#pragma once

#include <stdint.h>

// ===========================================================================
// 1. Board profile
// ===========================================================================
//   0 = Sunton ESP32-8048S070 / 8048S070C  (verified against the vendor's
//       reference design; this is the default)
//   1 = custom -- fill in the CUSTOM block below from your board's schematic
#ifndef BOARD_PROFILE
#define BOARD_PROFILE 0
#endif

#if BOARD_PROFILE == 0
// --- Sunton ESP32-8048S070 -------------------------------------------------
// ESP32-S3-WROOM-1 N16R8 + 7" 800x480 RGB565 parallel panel (ST7262 class,
// no SPI init sequence required -- the glass comes up on DE/HSYNC/VSYNC alone).
#define LCD_PIN_DE      41
#define LCD_PIN_VSYNC   40
#define LCD_PIN_HSYNC   39
#define LCD_PIN_PCLK    42

// 5-6-5 bus.  Data lines are listed LSB-first per colour, which is the order
// esp_lcd expects in data_gpio_nums[]: B0..B4, G0..G5, R0..R4.
#define LCD_PIN_B0      15
#define LCD_PIN_B1       7
#define LCD_PIN_B2       6
#define LCD_PIN_B3       5
#define LCD_PIN_B4       4
#define LCD_PIN_G0       9
#define LCD_PIN_G1      46
#define LCD_PIN_G2       3
#define LCD_PIN_G3       8
#define LCD_PIN_G4      16
#define LCD_PIN_G5       1
#define LCD_PIN_R0      14
#define LCD_PIN_R1      21
#define LCD_PIN_R2      47
#define LCD_PIN_R3      48
#define LCD_PIN_R4      45

#define LCD_PIN_BACKLIGHT   2
#define LCD_BACKLIGHT_ACTIVE_HIGH 1
#define LCD_PIN_DISP       -1   // no separate DISP/enable line on this board

// The GT911 capacitive touch controller sits on these pins.  This firmware
// does not use touch (transport control comes in over BLE), but the pins are
// recorded here so they are not accidentally reused.
#define TOUCH_PIN_SDA   19
#define TOUCH_PIN_SCL   20
#define TOUCH_PIN_RST   38
#define TOUCH_PIN_INT   -1

#else
// --- Custom / Waveshare ----------------------------------------------------
// The Waveshare ESP32-S3-Touch-LCD-7 is electrically equivalent (ESP32-S3 +
// 800x480 RGB565 + PSRAM) but uses a different pinout AND routes the panel
// reset and backlight through a CH422G I2C GPIO expander rather than straight
// to an ESP32 pin.  Copy the RGB pin numbers from the board's wiki into the
// block below, and drive the backlight through the expander in your own code
// (set LCD_PIN_BACKLIGHT to -1 to disable the built-in LEDC control).
#define LCD_PIN_DE      -1
#define LCD_PIN_VSYNC   -1
#define LCD_PIN_HSYNC   -1
#define LCD_PIN_PCLK    -1
#define LCD_PIN_B0      -1
#define LCD_PIN_B1      -1
#define LCD_PIN_B2      -1
#define LCD_PIN_B3      -1
#define LCD_PIN_B4      -1
#define LCD_PIN_G0      -1
#define LCD_PIN_G1      -1
#define LCD_PIN_G2      -1
#define LCD_PIN_G3      -1
#define LCD_PIN_G4      -1
#define LCD_PIN_G5      -1
#define LCD_PIN_R0      -1
#define LCD_PIN_R1      -1
#define LCD_PIN_R2      -1
#define LCD_PIN_R3      -1
#define LCD_PIN_R4      -1
#define LCD_PIN_BACKLIGHT   -1
#define LCD_BACKLIGHT_ACTIVE_HIGH 1
#define LCD_PIN_DISP       -1
#define TOUCH_PIN_SDA   -1
#define TOUCH_PIN_SCL   -1
#define TOUCH_PIN_RST   -1
#define TOUCH_PIN_INT   -1
#endif

// ===========================================================================
// 2. Panel geometry and RGB timings
// ===========================================================================
#define PANEL_WIDTH     800
#define PANEL_HEIGHT    480

// Pixel clock.  Total line = 800 + 210 + 30 + 16 = 1056 pixel clocks and total
// frame = 480 + 22 + 13 + 10 = 525 lines, so 16 MHz gives ~28.9 Hz refresh and
// costs 800*480*2*28.9 = ~22 MB/s of continuous PSRAM read bandwidth.  Pushing
// the clock higher raises the refresh rate but leaves the CPU less PSRAM
// bandwidth for JPEG decoding, which shows up as horizontal tearing.
#define LCD_PCLK_HZ         (16 * 1000 * 1000)
#define LCD_HSYNC_PULSE     30
#define LCD_HSYNC_BACK      16
#define LCD_HSYNC_FRONT     210
#define LCD_VSYNC_PULSE     13
#define LCD_VSYNC_BACK      10
#define LCD_VSYNC_FRONT     22

#define LCD_HSYNC_IDLE_LOW  0
#define LCD_VSYNC_IDLE_LOW  0
#define LCD_DE_IDLE_HIGH    0
#define LCD_PCLK_ACTIVE_NEG 1   // latch data on the falling edge

// Two full framebuffers in PSRAM (800*480*2 = 750 KiB each, 1.5 MiB total).
// The RGB peripheral scans out of one while the render task draws into the
// other, so a frame is never displayed half-written.
#define LCD_NUM_FRAMEBUFFERS 2

// Bounce buffers stage framebuffer data through internal SRAM.  They cost CPU
// and ~2 * (lines * width * 2) bytes of internal RAM, but they cure the
// diagonal tearing some panels show when PSRAM is heavily contended.  Set to 0
// to let the LCD DMA read straight from PSRAM (the default; works fine on the
// Sunton board at 16 MHz).
#define LCD_BOUNCE_BUFFER_LINES 0

#define LCD_BACKLIGHT_PWM_HZ    5000
#define LCD_BACKLIGHT_PWM_BITS  10
#define LCD_BACKLIGHT_DEFAULT   85   // percent
#define LCD_BACKLIGHT_FADE_MS   400  // soft ramp at boot, hides the power-on flash

// ===========================================================================
// 3. Wi-Fi
// ===========================================================================
// Credentials resolve in this order:
//   1. WIFI_SSID / WIFI_PASSWORD compiled in (see platformio.ini build_flags)
//   2. credentials stored in NVS by the BLE "WIFI <ssid>\t<password>" command
//   3. SoftAP fallback -- the panel becomes the access point and the host
//      machine joins it (handy in a car, or anywhere without infrastructure)
#ifndef WIFI_SSID
#define WIFI_SSID       ""
#endif
#ifndef WIFI_PASSWORD
#define WIFI_PASSWORD   ""
#endif

#define WIFI_HOSTNAME           "esp32-display"
#define WIFI_CONNECT_TIMEOUT_MS 15000
#define WIFI_RETRY_MIN_MS       1000
#define WIFI_RETRY_MAX_MS       30000

// SoftAP fallback.  WPA2 needs >= 8 characters; an empty password opens the
// network, which also opens your unencrypted video stream to the neighbours.
#define SOFTAP_ENABLE       1
#define SOFTAP_SSID         "esp32-display"
#define SOFTAP_PASSWORD     "streamme123"
#define SOFTAP_CHANNEL      6

// ===========================================================================
// 4. Stream transport (must match streamer.py)
// ===========================================================================
// Leave STREAM_HOST empty to rely purely on the UDP discovery beacon that
// streamer.py broadcasts once a second.
#define STREAM_HOST         ""
#define STREAM_PORT         8765
#define STREAM_PATH         "/stream"

#define DISCOVERY_ENABLE    1
#define DISCOVERY_PORT      45454
#define DISCOVERY_SERVICE   "esp32-mjpeg-lyric"
#define DISCOVERY_TIMEOUT_MS 20000   // how long to wait for a beacon before retrying

#define WS_RECONNECT_MIN_MS  500
#define WS_RECONNECT_MAX_MS  8000
#define WS_RX_TIMEOUT_MS     6000    // no traffic at all for this long => reconnect
#define WS_HANDSHAKE_TIMEOUT_MS 5000
#define WS_TEXT_BUFFER_BYTES 1024    // largest JSON message we accept

// ===========================================================================
// 5. Frame ring buffer
// ===========================================================================
// STREAM_SLOT_BYTES must be >= the host's --max-frame-bytes (90000 by default).
// Total PSRAM cost is STREAM_SLOT_COUNT * STREAM_SLOT_BYTES.
#define STREAM_SLOT_COUNT   4
#define STREAM_SLOT_BYTES   (96 * 1024)

// ===========================================================================
// 6. Lyric overlay
// ===========================================================================
#define LYRIC_ENABLE            1
// Height of the band the overlay mask covers.  The caption plate itself sits
// inside it and is only as tall as the text needs (typically 85-165 px, i.e.
// the bottom third); this number just bounds the mask allocation, which costs
// PANEL_WIDTH * LYRIC_AREA_HEIGHT bytes of PSRAM.
#define LYRIC_AREA_HEIGHT       200
#define LYRIC_MARGIN_BOTTOM     20
#define LYRIC_PAD_X             22
#define LYRIC_PAD_Y             12
#define LYRIC_MAX_LINES         2       // wrap the active line onto at most this many rows
#define LYRIC_SHOW_NEXT         1       // preview the upcoming line, dimmed
#define LYRIC_HIDE_AFTER_MS     0       // 0 = keep the last line until it changes

// Colours are RGB565.  Alpha runs 0..32 (5-bit) so blending is three multiplies
// and a shift per pixel instead of a divide.
#define LYRIC_PLATE_COLOR       0x0000  // black caption plate
#define LYRIC_PLATE_ALPHA       22      // 22/32 ~= 69% opaque
#define LYRIC_TEXT_COLOR        0xFFFF  // white
#define LYRIC_NEXT_COLOR        0xAD55  // 60% grey
#define LYRIC_OUTLINE_COLOR     0x0000  // 1 px black outline keeps text legible on white video
#define LYRIC_FADE_MS           140     // fade-out/fade-in when the line changes
#define LYRIC_PLATE_FEATHER     12      // rows over which the plate's top edge fades in

// ===========================================================================
// 7. Status / heads-up display
// ===========================================================================
#define HUD_ENABLE          1       // small top-right badge with fps + link state
#define HUD_TIMEOUT_MS      6000    // hide it once the stream has been stable this long
#define STATUS_TEXT_COLOR   0xFFFF
#define STATUS_BG_COLOR     0x0000
#define STATUS_ACCENT_COLOR 0x05BF  // cyan-ish accent for the title line

// ===========================================================================
// 8. BLE (advertisement, pairing, transport control)
// ===========================================================================
#define BLE_ENABLE          1
#define BLE_DEVICE_NAME     "ESP32 Display"

// 128-bit custom UUIDs -- these are what a phone app or `bleak` script talks to.
#define BLE_SERVICE_UUID        "a1b2c3d0-1f2e-4a5b-8c9d-0e1f2a3b4c5d"
#define BLE_CHAR_CONTROL_UUID   "a1b2c3d1-1f2e-4a5b-8c9d-0e1f2a3b4c5d"  // write
#define BLE_CHAR_STATUS_UUID    "a1b2c3d2-1f2e-4a5b-8c9d-0e1f2a3b4c5d"  // read + notify
#define BLE_CHAR_INFO_UUID      "a1b2c3d3-1f2e-4a5b-8c9d-0e1f2a3b4c5d"  // read

// BLE and Wi-Fi share one 2.4 GHz radio.  Advertising while streaming costs a
// few percent of Wi-Fi airtime, so advertising stops once a stream is running
// and restarts the moment it drops.  Already-connected BLE clients keep working.
#define BLE_PAUSE_ADV_WHILE_STREAMING 1
#define BLE_STATUS_INTERVAL_MS  1000

// ===========================================================================
// 9. Tasks
// ===========================================================================
// Core 0 runs the Wi-Fi/BLE stacks, so the network task lives there too and
// keeps core 1 free for decode + blit.
#define TASK_NET_CORE       0
#define TASK_NET_PRIORITY   5
#define TASK_NET_STACK      8192

#define TASK_RENDER_CORE    1
#define TASK_RENDER_PRIORITY 4
#define TASK_RENDER_STACK   8192

// ===========================================================================
// 10. Debug
// ===========================================================================
#ifndef STREAM_VERBOSE
#define STREAM_VERBOSE 0
#endif
#define STATS_INTERVAL_MS 5000
