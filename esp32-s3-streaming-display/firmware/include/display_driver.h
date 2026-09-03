// ---------------------------------------------------------------------------
// display_driver.h -- 800x480 RGB565 parallel panel on the ESP32-S3 LCD_CAM
// peripheral, with two PSRAM framebuffers.
//
// Header-only on purpose: every entry point is small and the compiler inlines
// the pixel helpers straight into the render loop, where a function call per
// pixel would be the difference between 25 and 18 fps.  Shared state lives in
// a function-local static inside ctx(), so the three translation units that
// include this header all see the same panel.
//
// The panel glass on these boards (ST7262 class) needs no SPI init sequence:
// give it DE/HSYNC/VSYNC/PCLK plus 16 data lines and it scans.
// ---------------------------------------------------------------------------
#pragma once

#include <Arduino.h>
#include <string.h>

#include "esp_lcd_panel_ops.h"
#include "esp_lcd_panel_rgb.h"

#include "config.h"

#ifndef LCD_BACKLIGHT_LEDC_CHANNEL
#define LCD_BACKLIGHT_LEDC_CHANNEL 7
#endif

namespace display {

struct Ctx {
    esp_lcd_panel_handle_t panel;
    uint16_t *fb[LCD_NUM_FRAMEBUFFERS];
    uint8_t back;        ///< index of the buffer the CPU may write to
    uint8_t brightness;  ///< 0..100
    bool ready;
};

inline Ctx &ctx() {
    static Ctx c = {};
    return c;
}

inline bool ready() { return ctx().ready; }
inline esp_lcd_panel_handle_t panel() { return ctx().panel; }

// ---------------------------------------------------------------------------
// Backlight
// ---------------------------------------------------------------------------

inline void set_backlight(uint8_t percent) {
    if (percent > 100) percent = 100;
    ctx().brightness = percent;
#if LCD_PIN_BACKLIGHT >= 0
    const uint32_t max_duty = (1UL << LCD_BACKLIGHT_PWM_BITS) - 1UL;
    uint32_t duty = (max_duty * (uint32_t)percent) / 100UL;
#if !LCD_BACKLIGHT_ACTIVE_HIGH
    duty = max_duty - duty;
#endif
#if ESP_ARDUINO_VERSION_MAJOR >= 3
    ledcWrite(LCD_PIN_BACKLIGHT, duty);
#else
    ledcWrite(LCD_BACKLIGHT_LEDC_CHANNEL, duty);
#endif
#endif
}

inline uint8_t backlight() { return ctx().brightness; }

/// Ramp the backlight instead of snapping it, which hides the white flash the
/// panel emits between power-on and the first valid frame.
inline void fade_backlight(uint8_t target, uint32_t duration_ms) {
    const uint8_t from = ctx().brightness;
    if (duration_ms == 0 || from == target) {
        set_backlight(target);
        return;
    }
    const uint32_t start = millis();
    for (;;) {
        const uint32_t elapsed = millis() - start;
        if (elapsed >= duration_ms) break;
        const int32_t span = (int32_t)target - (int32_t)from;
        set_backlight((uint8_t)((int32_t)from + span * (int32_t)elapsed / (int32_t)duration_ms));
        vTaskDelay(pdMS_TO_TICKS(10));
    }
    set_backlight(target);
}

inline bool backlight_begin() {
#if LCD_PIN_BACKLIGHT >= 0
#if ESP_ARDUINO_VERSION_MAJOR >= 3
    if (!ledcAttach(LCD_PIN_BACKLIGHT, LCD_BACKLIGHT_PWM_HZ, LCD_BACKLIGHT_PWM_BITS)) {
        return false;
    }
#else
    ledcSetup(LCD_BACKLIGHT_LEDC_CHANNEL, LCD_BACKLIGHT_PWM_HZ, LCD_BACKLIGHT_PWM_BITS);
    ledcAttachPin(LCD_PIN_BACKLIGHT, LCD_BACKLIGHT_LEDC_CHANNEL);
#endif
    set_backlight(0);
#endif
    return true;
}

// ---------------------------------------------------------------------------
// Pixel helpers
// ---------------------------------------------------------------------------

/// Alpha-blend two RGB565 values.  ``alpha`` is 5-bit (0..32) so the weights
/// sum to exactly 32 and the normalisation is a shift rather than a divide --
/// roughly 20 cycles per pixel, which matters when the caption plate covers
/// ~100k pixels every frame.
static inline uint16_t blend565(uint16_t bg, uint16_t fg, uint8_t alpha) {
    if (alpha >= 32) return fg;
    if (alpha == 0) return bg;
    const uint32_t ia = 32u - alpha;
    const uint32_t r = (((bg >> 11) & 0x1F) * ia + ((fg >> 11) & 0x1F) * alpha) >> 5;
    const uint32_t g = (((bg >> 5) & 0x3F) * ia + ((fg >> 5) & 0x3F) * alpha) >> 5;
    const uint32_t b = ((bg & 0x1F) * ia + (fg & 0x1F) * alpha) >> 5;
    return (uint16_t)((r << 11) | (g << 5) | b);
}

static inline uint16_t rgb565(uint8_t r, uint8_t g, uint8_t b) {
    return (uint16_t)(((uint16_t)(r & 0xF8) << 8) | ((uint16_t)(g & 0xFC) << 3) | (b >> 3));
}

inline uint16_t *back_buffer() { return ctx().fb[ctx().back]; }

inline void fill(uint16_t *fb, uint16_t color) {
    if (fb == nullptr) return;
    if (color == 0) {
        memset(fb, 0, (size_t)PANEL_WIDTH * PANEL_HEIGHT * sizeof(uint16_t));
        return;
    }
    // Build one line, then replicate it: a 16-bit store loop over 384k pixels
    // is measurably slower than 480 memcpy()s out of a warm cache line.
    for (int x = 0; x < PANEL_WIDTH; ++x) fb[x] = color;
    for (int y = 1; y < PANEL_HEIGHT; ++y) {
        memcpy(fb + (size_t)y * PANEL_WIDTH, fb, PANEL_WIDTH * sizeof(uint16_t));
    }
}

inline void fill_rect(uint16_t *fb, int32_t x, int32_t y, int32_t w, int32_t h, uint16_t color) {
    if (fb == nullptr || w <= 0 || h <= 0) return;
    if (x < 0) { w += x; x = 0; }
    if (y < 0) { h += y; y = 0; }
    if (x + w > PANEL_WIDTH) w = PANEL_WIDTH - x;
    if (y + h > PANEL_HEIGHT) h = PANEL_HEIGHT - y;
    if (w <= 0 || h <= 0) return;
    for (int32_t row = 0; row < h; ++row) {
        uint16_t *dst = fb + (size_t)(y + row) * PANEL_WIDTH + x;
        for (int32_t col = 0; col < w; ++col) dst[col] = color;
    }
}

inline void blend_rect(uint16_t *fb, int32_t x, int32_t y, int32_t w, int32_t h,
                       uint16_t color, uint8_t alpha) {
    if (fb == nullptr || w <= 0 || h <= 0 || alpha == 0) return;
    if (alpha >= 32) { fill_rect(fb, x, y, w, h, color); return; }
    if (x < 0) { w += x; x = 0; }
    if (y < 0) { h += y; y = 0; }
    if (x + w > PANEL_WIDTH) w = PANEL_WIDTH - x;
    if (y + h > PANEL_HEIGHT) h = PANEL_HEIGHT - y;
    if (w <= 0 || h <= 0) return;
    for (int32_t row = 0; row < h; ++row) {
        uint16_t *dst = fb + (size_t)(y + row) * PANEL_WIDTH + x;
        for (int32_t col = 0; col < w; ++col) dst[col] = blend565(dst[col], color, alpha);
    }
}

// ---------------------------------------------------------------------------
// Panel lifecycle
// ---------------------------------------------------------------------------

inline bool begin() {
    Ctx &c = ctx();
    if (c.ready) return true;

    backlight_begin();  // starts at 0% so the boot flash never reaches the eye

    esp_lcd_rgb_panel_config_t cfg;
    memset(&cfg, 0, sizeof(cfg));
    cfg.clk_src = LCD_CLK_SRC_DEFAULT;
    cfg.timings.pclk_hz = LCD_PCLK_HZ;
    cfg.timings.h_res = PANEL_WIDTH;
    cfg.timings.v_res = PANEL_HEIGHT;
    cfg.timings.hsync_pulse_width = LCD_HSYNC_PULSE;
    cfg.timings.hsync_back_porch = LCD_HSYNC_BACK;
    cfg.timings.hsync_front_porch = LCD_HSYNC_FRONT;
    cfg.timings.vsync_pulse_width = LCD_VSYNC_PULSE;
    cfg.timings.vsync_back_porch = LCD_VSYNC_BACK;
    cfg.timings.vsync_front_porch = LCD_VSYNC_FRONT;
    cfg.timings.flags.hsync_idle_low = LCD_HSYNC_IDLE_LOW;
    cfg.timings.flags.vsync_idle_low = LCD_VSYNC_IDLE_LOW;
    cfg.timings.flags.de_idle_high = LCD_DE_IDLE_HIGH;
    cfg.timings.flags.pclk_active_neg = LCD_PCLK_ACTIVE_NEG;
    cfg.timings.flags.pclk_idle_high = 0;

    cfg.data_width = 16;
    cfg.bits_per_pixel = 16;
    cfg.num_fbs = LCD_NUM_FRAMEBUFFERS;
#if LCD_BOUNCE_BUFFER_LINES > 0
    cfg.bounce_buffer_size_px = (size_t)PANEL_WIDTH * LCD_BOUNCE_BUFFER_LINES;
#endif

    cfg.hsync_gpio_num = LCD_PIN_HSYNC;
    cfg.vsync_gpio_num = LCD_PIN_VSYNC;
    cfg.de_gpio_num = LCD_PIN_DE;
    cfg.pclk_gpio_num = LCD_PIN_PCLK;
    cfg.disp_gpio_num = LCD_PIN_DISP;

    // esp_lcd wants the 16-bit bus LSB-first: B0..B4, G0..G5, R0..R4.
    cfg.data_gpio_nums[0] = LCD_PIN_B0;
    cfg.data_gpio_nums[1] = LCD_PIN_B1;
    cfg.data_gpio_nums[2] = LCD_PIN_B2;
    cfg.data_gpio_nums[3] = LCD_PIN_B3;
    cfg.data_gpio_nums[4] = LCD_PIN_B4;
    cfg.data_gpio_nums[5] = LCD_PIN_G0;
    cfg.data_gpio_nums[6] = LCD_PIN_G1;
    cfg.data_gpio_nums[7] = LCD_PIN_G2;
    cfg.data_gpio_nums[8] = LCD_PIN_G3;
    cfg.data_gpio_nums[9] = LCD_PIN_G4;
    cfg.data_gpio_nums[10] = LCD_PIN_G5;
    cfg.data_gpio_nums[11] = LCD_PIN_R0;
    cfg.data_gpio_nums[12] = LCD_PIN_R1;
    cfg.data_gpio_nums[13] = LCD_PIN_R2;
    cfg.data_gpio_nums[14] = LCD_PIN_R3;
    cfg.data_gpio_nums[15] = LCD_PIN_R4;

    cfg.flags.fb_in_psram = 1;
    cfg.flags.disp_active_low = 0;

    esp_err_t err = esp_lcd_new_rgb_panel(&cfg, &c.panel);
    if (err != ESP_OK) {
        log_e("esp_lcd_new_rgb_panel failed: %s", esp_err_to_name(err));
        return false;
    }
    if ((err = esp_lcd_panel_reset(c.panel)) != ESP_OK) {
        log_e("esp_lcd_panel_reset failed: %s", esp_err_to_name(err));
        return false;
    }
    if ((err = esp_lcd_panel_init(c.panel)) != ESP_OK) {
        log_e("esp_lcd_panel_init failed: %s", esp_err_to_name(err));
        return false;
    }

#if LCD_NUM_FRAMEBUFFERS >= 2
    void *fb0 = nullptr, *fb1 = nullptr;
    err = esp_lcd_rgb_panel_get_frame_buffer(c.panel, 2, &fb0, &fb1);
    c.fb[0] = (uint16_t *)fb0;
    c.fb[1] = (uint16_t *)fb1;
#else
    void *fb0 = nullptr;
    err = esp_lcd_rgb_panel_get_frame_buffer(c.panel, 1, &fb0);
    c.fb[0] = (uint16_t *)fb0;
#endif
    if (err != ESP_OK || c.fb[0] == nullptr) {
        log_e("esp_lcd_rgb_panel_get_frame_buffer failed: %s", esp_err_to_name(err));
        return false;
    }

    for (int i = 0; i < LCD_NUM_FRAMEBUFFERS; ++i) fill(c.fb[i], 0x0000);
    c.back = 0;
    c.ready = true;
    return true;
}

/// Hand the back buffer to the RGB peripheral and take ownership of the other
/// one.  Because the pointer is one of the driver's own framebuffers, esp_lcd
/// writes the CPU cache back and flips the scan-out pointer on the next VSYNC
/// instead of copying 750 KB -- that flip is what makes the swap tear-free.
inline void present() {
    Ctx &c = ctx();
    if (!c.ready) return;
    esp_lcd_panel_draw_bitmap(c.panel, 0, 0, PANEL_WIDTH, PANEL_HEIGHT, c.fb[c.back]);
#if LCD_NUM_FRAMEBUFFERS >= 2
    c.back ^= 1;
#endif
}

}  // namespace display
