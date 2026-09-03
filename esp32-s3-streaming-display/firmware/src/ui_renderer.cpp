// ---------------------------------------------------------------------------
// ui_renderer.cpp -- JPEG decode straight into the back framebuffer, plus an
// alpha-blended lyric caption that never flickers.
//
// Runs on core 1 with the whole CPU to itself.  Three ideas do the work:
//
//  * Double buffering.  The RGB peripheral scans framebuffer A while we decode
//    into B; present() flips the scan-out pointer on the next VSYNC.  Nothing
//    half-drawn is ever visible, so there is no tearing and no flicker.
//
//  * The caption is rasterised once per lyric change into an 8-bit coverage
//    mask in PSRAM (0 = nothing, 1 = outline, 2 = active line, 3 = next line).
//    Per frame we only alpha-blend that mask over the plate rectangle, which
//    is a few hundred thousand cheap operations instead of a full text layout.
//
//  * Line changes crossfade through the mask's alpha rather than cutting, so
//    a new lyric appears without the one-frame flash a hard swap produces.
// ---------------------------------------------------------------------------

#include <Arduino.h>
#include <Adafruit_GFX.h>
#include <JPEGDEC.h>
#include <string.h>

#include <Fonts/FreeSans12pt7b.h>
#include <Fonts/FreeSans9pt7b.h>
#include <Fonts/FreeSansBold12pt7b.h>
#include <Fonts/FreeSansBold24pt7b.h>

#include "esp_heap_caps.h"

#include "app.h"
#include "config.h"
#include "display_driver.h"

namespace {

constexpr const char *kTag = "ui";

constexpr uint8_t MASK_NONE = 0;
constexpr uint8_t MASK_OUTLINE = 1;
constexpr uint8_t MASK_PRIMARY = 2;
constexpr uint8_t MASK_SECONDARY = 3;

const GFXfont *const kFontLyric = &FreeSansBold24pt7b;
const GFXfont *const kFontLyricNext = &FreeSans12pt7b;
const GFXfont *const kFontStatusTitle = &FreeSansBold24pt7b;
const GFXfont *const kFontStatusBody = &FreeSans12pt7b;
const GFXfont *const kFontHud = &FreeSans9pt7b;

constexpr int16_t HUD_W = 190;
constexpr int16_t HUD_H = 30;

// ===========================================================================
// Adafruit_GFX target that rasterises glyphs into an 8-bit coverage mask
// ===========================================================================

class MaskCanvas : public Adafruit_GFX {
  public:
    MaskCanvas(uint8_t *buffer, int16_t w, int16_t h)
        : Adafruit_GFX(w, h), buffer_(buffer), stride_(w) {
        setTextWrap(false);
        setTextSize(1);
    }

    void drawPixel(int16_t x, int16_t y, uint16_t color) override {
        if (buffer_ == nullptr || x < 0 || y < 0 || x >= _width || y >= _height) return;
        uint8_t &dst = buffer_[(size_t)y * stride_ + (size_t)x];
        const uint8_t value = (uint8_t)color;
        // Higher values win, so a glyph body is never eaten by the outline
        // pass that was drawn underneath it.
        if (value > dst) dst = value;
    }

    void clear_rows(int16_t top, int16_t rows) {
        if (buffer_ == nullptr) return;
        if (top < 0) { rows += top; top = 0; }
        if (top + rows > _height) rows = _height - top;
        if (rows > 0) memset(buffer_ + (size_t)top * stride_, 0, (size_t)rows * stride_);
    }

    int16_t text_width(const char *text) {
        int16_t x1 = 0, y1 = 0;
        uint16_t w = 0, h = 0;
        getTextBounds(text, 0, 0, &x1, &y1, &w, &h);
        return (int16_t)w;
    }

  private:
    uint8_t *buffer_;
    int16_t stride_;
};

// ===========================================================================
// UTF-8 -> printable ASCII
// ===========================================================================
// streamer.py already folds lyrics to ASCII, but a hand-written .lrc or a
// different host must not be able to punch holes in the caption, so the
// firmware repeats the fold defensively.  The Adafruit FreeSans fonts only
// carry 0x20..0x7E.

const char kLatin1[] =
    "AAAAAAACEEEEIIIIDNOOOOOxOUUUUYTs"
    "aaaaaaaceeeeiiiidnooooo/ouuuuyty";

const char kLatinExtA[] =
    "AaAaAaCcCcCcCcDd"
    "DdEeEeEeEeEeGgGg"
    "GgGgHhHhIiIiIiIi"
    "IiIiJjKkkLlLlLlL"
    "lLlNnNnNnnNnOoOo"
    "OoOoRrRrRrSsSsSs"
    "SsTtTtTtUuUuUuUu"
    "UuUuWwYyYZzZzZzs";

/// Codepoints whose honest ASCII rendering needs more than one character.
/// Checked before the single-character tables below.
const char *expand_codepoint(uint32_t cp) {
    switch (cp) {
        case 0x00DF: return "ss";   // small sharp s
        case 0x00C6: return "AE";
        case 0x00E6: return "ae";
        case 0x0152: return "OE";
        case 0x0153: return "oe";
        case 0x00DE: return "Th";   // thorn
        case 0x00FE: return "th";
        case 0x0132: return "IJ";
        case 0x0133: return "ij";
        case 0x2026: return "...";  // horizontal ellipsis
        default: return nullptr;
    }
}

char fold_codepoint(uint32_t cp) {
    if (cp >= 0x20 && cp <= 0x7E) return (char)cp;
    if (cp == 0x00A0 || cp == 0x2007 || cp == 0x202F || cp == 0x2009) return ' ';
    if (cp >= 0x00C0 && cp <= 0x00FF) return kLatin1[cp - 0x00C0];
    if (cp >= 0x0100 && cp <= 0x017F) return kLatinExtA[cp - 0x0100];
    if (cp >= 0x2018 && cp <= 0x201B) return '\'';
    if (cp >= 0x201C && cp <= 0x201F) return '"';
    if (cp == 0x2032 || cp == 0x00B4 || cp == 0x02BC) return '\'';
    if (cp == 0x2033) return '"';
    if (cp >= 0x2010 && cp <= 0x2015) return '-';
    if (cp == 0x2212 || cp == 0x00AD) return '-';
    if (cp == 0x2026) return '.';
    if (cp == 0x00B7 || cp == 0x2022) return '-';
    if (cp == 0x200B || cp == 0xFEFF) return '\0';  // zero width: drop
    return '?';
}

void fold_utf8(const char *src, char *dst, size_t cap) {
    if (dst == nullptr || cap == 0) return;
    size_t out = 0;
    if (src == nullptr) { dst[0] = '\0'; return; }

    for (size_t i = 0; src[i] != '\0' && out + 1 < cap;) {
        const uint8_t c = (uint8_t)src[i];
        uint32_t cp;
        size_t consumed;
        if (c < 0x80) { cp = c; consumed = 1; }
        else if ((c & 0xE0) == 0xC0) { cp = c & 0x1F; consumed = 2; }
        else if ((c & 0xF0) == 0xE0) { cp = c & 0x0F; consumed = 3; }
        else if ((c & 0xF8) == 0xF0) { cp = c & 0x07; consumed = 4; }
        else { ++i; continue; }  // stray continuation byte

        bool valid = true;
        for (size_t k = 1; k < consumed; ++k) {
            const uint8_t cont = (uint8_t)src[i + k];
            if ((cont & 0xC0) != 0x80) { valid = false; consumed = k; break; }
            cp = (cp << 6) | (cont & 0x3F);
        }
        i += consumed;
        if (!valid) continue;

        const char *expansion = expand_codepoint(cp);
        if (expansion != nullptr) {
            for (const char *e = expansion; *e != '\0' && out + 1 < cap; ++e) dst[out++] = *e;
            continue;
        }
        const char folded = fold_codepoint(cp);
        if (folded != '\0') dst[out++] = folded;
    }
    dst[out] = '\0';
}

// ===========================================================================
// Module state
// ===========================================================================

uint8_t *g_mask = nullptr;              // PANEL_WIDTH x LYRIC_AREA_HEIGHT, PSRAM
uint8_t *g_hud_mask = nullptr;          // HUD_W x HUD_H, internal RAM
JPEGDEC g_jpeg;                         // ~20 KB of decoder state; static on purpose
bool g_lyrics_enabled = (LYRIC_ENABLE != 0);
bool g_ready = false;

struct OverlayPlan {
    int16_t x, y, w, h;
    bool has_content;
};
OverlayPlan g_plan = {0, 0, 0, 0, false};

enum FadePhase : uint8_t { PHASE_HIDDEN, PHASE_IN, PHASE_SHOWN, PHASE_OUT };
FadePhase g_phase = PHASE_HIDDEN;
uint32_t g_phase_start = 0;
uint32_t g_built_revision = 0;   ///< revision the mask was rasterised from
uint32_t g_target_revision = 0;  ///< newest revision the host has sent
char g_pending_current[LYRIC_TEXT_MAX];
char g_pending_next[LYRIC_TEXT_MAX];

// JPEG blit target, read by the JPEGDEC draw callback.
struct DecodeTarget {
    uint16_t *fb;
    int16_t dx;
    int16_t dy;
};
DecodeTarget g_target = {nullptr, 0, 0};

// Status card repaint bookkeeping: with N framebuffers a changed card has to be
// drawn N times before both buffers agree.
char g_status_signature[288] = {0};
uint8_t g_status_repaints = 0;
uint32_t g_status_last_ms = 0;

uint32_t g_hud_hide_at = 0;
char g_hud_text[40] = {0};
int16_t g_hud_ink_w = 0;

// ===========================================================================
// JPEG decoding
// ===========================================================================

int jpeg_draw(JPEGDRAW *draw) {
    DecodeTarget &t = g_target;
    if (t.fb == nullptr) return 0;

    int32_t x = (int32_t)draw->x + t.dx;
    int32_t y = (int32_t)draw->y + t.dy;
    int32_t w = draw->iWidth;
    int32_t h = draw->iHeight;
    int32_t src_x = 0, src_y = 0;

    if (x < 0) { src_x = -x; w += x; x = 0; }
    if (y < 0) { src_y = -y; h += y; y = 0; }
    if (x + w > PANEL_WIDTH) w = PANEL_WIDTH - x;
    if (y + h > PANEL_HEIGHT) h = PANEL_HEIGHT - y;
    if (w <= 0 || h <= 0) return 1;  // fully clipped, but keep decoding

    const uint16_t *src = draw->pPixels + (size_t)src_y * draw->iWidth + src_x;
    uint16_t *dst = t.fb + (size_t)y * PANEL_WIDTH + x;
    for (int32_t row = 0; row < h; ++row) {
        memcpy(dst, src, (size_t)w * sizeof(uint16_t));
        src += draw->iWidth;
        dst += PANEL_WIDTH;
    }
    return 1;
}

bool decode_into(const FrameSlot *slot, uint16_t *fb) {
    if (slot == nullptr || slot->len == 0 || fb == nullptr) return false;

    if (g_jpeg.openRAM(slot->data, (int)slot->len, jpeg_draw) == 0) {
        log_w("[%s] openRAM rejected a %u byte frame", kTag, (unsigned)slot->len);
        return false;
    }
    const int iw = g_jpeg.getWidth();
    const int ih = g_jpeg.getHeight();
    if (iw <= 0 || ih <= 0 || iw > PANEL_WIDTH * 2 || ih > PANEL_HEIGHT * 2) {
        g_jpeg.close();
        return false;
    }

    g_jpeg.setPixelType(RGB565_LITTLE_ENDIAN);
    g_target.fb = fb;
    g_target.dx = (int16_t)((PANEL_WIDTH - iw) / 2);
    g_target.dy = (int16_t)((PANEL_HEIGHT - ih) / 2);

    // Only clear what the picture will not cover; wiping all 750 KB every
    // frame would cost more than the decode itself.
    if (iw < PANEL_WIDTH || ih < PANEL_HEIGHT) {
        const int16_t x0 = g_target.dx, y0 = g_target.dy;
        display::fill_rect(fb, 0, 0, PANEL_WIDTH, y0, 0x0000);
        display::fill_rect(fb, 0, y0 + ih, PANEL_WIDTH, PANEL_HEIGHT - (y0 + ih), 0x0000);
        display::fill_rect(fb, 0, y0, x0, ih, 0x0000);
        display::fill_rect(fb, x0 + iw, y0, PANEL_WIDTH - (x0 + iw), ih, 0x0000);
    }

    const int rc = g_jpeg.decode(0, 0, 0);
    g_jpeg.close();
    g_target.fb = nullptr;

    if (rc == 0) {
        log_w("[%s] decode failed, JPEGDEC error %d", kTag, g_jpeg.getLastError());
        return false;
    }
    return true;
}

// ===========================================================================
// Text layout
// ===========================================================================

/// Greedy word wrap.  Returns the number of lines written; a word longer than
/// the available width is hard-broken.  ``truncated`` (optional) is set when
/// text had to be dropped because ``max_lines`` ran out, so the caller can mark
/// the cut with an ellipsis instead of silently swallowing half a lyric.
int wrap_text(MaskCanvas &canvas, const char *text, int16_t max_w,
              char lines[][LYRIC_TEXT_MAX], int max_lines, bool *truncated = nullptr) {
    if (truncated != nullptr) *truncated = false;
    if (text == nullptr || text[0] == '\0' || max_lines <= 0) return 0;

    int count = 0;
    char current[LYRIC_TEXT_MAX];
    current[0] = '\0';
    size_t current_len = 0;

    size_t i = 0;
    while (text[i] != '\0') {
        while (text[i] == ' ') ++i;
        if (text[i] == '\0') break;

        size_t word_start = i;
        while (text[i] != '\0' && text[i] != ' ') ++i;
        size_t word_len = i - word_start;
        if (word_len >= LYRIC_TEXT_MAX) word_len = LYRIC_TEXT_MAX - 1;

        char candidate[LYRIC_TEXT_MAX];
        size_t candidate_len = current_len;
        memcpy(candidate, current, current_len);
        if (candidate_len > 0 && candidate_len + 1 < LYRIC_TEXT_MAX) candidate[candidate_len++] = ' ';
        const size_t room = LYRIC_TEXT_MAX - 1 - candidate_len;
        const size_t take = (word_len < room) ? word_len : room;
        memcpy(candidate + candidate_len, text + word_start, take);
        candidate_len += take;
        candidate[candidate_len] = '\0';

        if (canvas.text_width(candidate) <= max_w || current_len == 0) {
            memcpy(current, candidate, candidate_len + 1);
            current_len = candidate_len;
            // A single word wider than the line: break it character by
            // character so it cannot run off the panel.
            while (canvas.text_width(current) > max_w && current_len > 1) {
                current[--current_len] = '\0';
            }
            if (current_len < candidate_len) {
                // Re-feed the remainder of the over-long word on the next line.
                i = word_start + current_len;
            }
            continue;
        }

        memcpy(lines[count], current, current_len + 1);
        if (++count >= max_lines) {
            if (truncated != nullptr) *truncated = true;
            return count;
        }
        current_len = 0;
        current[0] = '\0';
        i = word_start;  // retry this word on the fresh line
    }

    if (current_len > 0) {
        if (count < max_lines) {
            memcpy(lines[count], current, current_len + 1);
            ++count;
        } else if (truncated != nullptr) {
            *truncated = true;
        }
    }
    return count;
}

/// Shorten ``text`` until it fits ``max_w``, appending an ellipsis.
void ellipsize(MaskCanvas &canvas, char *text, int16_t max_w) {
    if (canvas.text_width(text) <= max_w) return;
    size_t len = strlen(text);
    while (len > 4 && canvas.text_width(text) > max_w) {
        text[len - 4] = '.';
        text[len - 3] = '.';
        text[len - 2] = '.';
        text[len - 1] = '\0';
        --len;
    }
}

void rasterise_line(MaskCanvas &canvas, const char *text, int16_t left, int16_t baseline,
                    uint8_t value, bool outline) {
    if (text == nullptr || text[0] == '\0') return;
    if (outline) {
        canvas.setTextColor(MASK_OUTLINE);
        for (int8_t dy = -1; dy <= 1; ++dy) {
            for (int8_t dx = -1; dx <= 1; ++dx) {
                if (dx == 0 && dy == 0) continue;
                canvas.setCursor(left + dx, baseline + dy);
                canvas.print(text);
            }
        }
    }
    canvas.setTextColor(value);
    canvas.setCursor(left, baseline);
    canvas.print(text);
}

// ===========================================================================
// Lyric overlay
// ===========================================================================

void build_overlay(const char *current_raw, const char *next_raw) {
    g_plan.has_content = false;
    if (g_mask == nullptr) return;

    char current[LYRIC_TEXT_MAX];
    char next[LYRIC_TEXT_MAX];
    fold_utf8(current_raw, current, sizeof(current));
    fold_utf8(next_raw, next, sizeof(next));
    if (current[0] == '\0' && next[0] == '\0') return;

    MaskCanvas canvas(g_mask, PANEL_WIDTH, LYRIC_AREA_HEIGHT);
    const int16_t usable_w = PANEL_WIDTH - 2 * (LYRIC_PAD_X + 8);
    const int16_t area_top = PANEL_HEIGHT - LYRIC_AREA_HEIGHT;
    const int16_t budget_h = LYRIC_AREA_HEIGHT - 2 * LYRIC_PAD_Y;

    // --- lay out the active line ------------------------------------------
    canvas.setFont(kFontLyric);
    const int16_t adv_primary = (int16_t)kFontLyric->yAdvance;
    int max_primary = LYRIC_MAX_LINES;
    if (adv_primary > 0 && budget_h / adv_primary < max_primary) max_primary = budget_h / adv_primary;
    if (max_primary < 1) max_primary = 1;

    char lines[LYRIC_MAX_LINES][LYRIC_TEXT_MAX];
    bool truncated = false;
    const int line_count = wrap_text(canvas, current, usable_w, lines, max_primary, &truncated);
    if (truncated && line_count > 0) {
        char *last = lines[line_count - 1];
        const size_t len = strlen(last);
        if (len + 4 < LYRIC_TEXT_MAX) memcpy(last + len, "...", 4);
        ellipsize(canvas, last, usable_w);
    }

    int16_t block_w = 0;
    for (int i = 0; i < line_count; ++i) {
        const int16_t w = canvas.text_width(lines[i]);
        if (w > block_w) block_w = w;
    }
    int16_t block_h = (int16_t)(line_count * adv_primary);

    // --- optional dimmed preview of the upcoming line ----------------------
    canvas.setFont(kFontLyricNext);
    const int16_t adv_secondary = (int16_t)kFontLyricNext->yAdvance;
    char preview[LYRIC_TEXT_MAX];
    preview[0] = '\0';
#if LYRIC_SHOW_NEXT
    if (next[0] != '\0' && block_h + adv_secondary <= budget_h) {
        memcpy(preview, next, strlen(next) + 1);
        ellipsize(canvas, preview, usable_w);
        const int16_t w = canvas.text_width(preview);
        if (w > block_w) block_w = w;
        block_h = (int16_t)(block_h + adv_secondary);
    }
#endif
    if (line_count == 0 && preview[0] == '\0') return;

    // --- plate geometry ----------------------------------------------------
    int16_t plate_w = (int16_t)(block_w + 2 * LYRIC_PAD_X);
    if (plate_w > PANEL_WIDTH) plate_w = PANEL_WIDTH;
    int16_t plate_h = (int16_t)(block_h + 2 * LYRIC_PAD_Y);
    if (plate_h > LYRIC_AREA_HEIGHT) plate_h = LYRIC_AREA_HEIGHT;
    int16_t plate_x = (int16_t)((PANEL_WIDTH - plate_w) / 2);
    int16_t plate_y = (int16_t)(PANEL_HEIGHT - LYRIC_MARGIN_BOTTOM - plate_h);
    if (plate_y < area_top) plate_y = area_top;
    if (plate_y + plate_h > PANEL_HEIGHT) plate_y = (int16_t)(PANEL_HEIGHT - plate_h);

    canvas.clear_rows(0, LYRIC_AREA_HEIGHT);

    // --- rasterise ---------------------------------------------------------
    // Mask coordinates are panel coordinates minus the area's top edge.
    int16_t cursor_y = (int16_t)(plate_y - area_top + LYRIC_PAD_Y);
    canvas.setFont(kFontLyric);
    for (int i = 0; i < line_count; ++i) {
        int16_t x1 = 0, y1 = 0;
        uint16_t w = 0, h = 0;
        canvas.getTextBounds(lines[i], 0, 0, &x1, &y1, &w, &h);
        const int16_t left = (int16_t)((PANEL_WIDTH - (int16_t)w) / 2 - x1);
        // getTextBounds reports y1 as the box top relative to the baseline, so
        // baseline = desired_top - y1 puts the ink exactly where we want it.
        rasterise_line(canvas, lines[i], left, (int16_t)(cursor_y - y1), MASK_PRIMARY, true);
        cursor_y = (int16_t)(cursor_y + adv_primary);
    }
    if (preview[0] != '\0') {
        canvas.setFont(kFontLyricNext);
        int16_t x1 = 0, y1 = 0;
        uint16_t w = 0, h = 0;
        canvas.getTextBounds(preview, 0, 0, &x1, &y1, &w, &h);
        const int16_t left = (int16_t)((PANEL_WIDTH - (int16_t)w) / 2 - x1);
        rasterise_line(canvas, preview, left, (int16_t)(cursor_y - y1), MASK_SECONDARY, true);
    }

    g_plan.x = plate_x;
    g_plan.y = plate_y;
    g_plan.w = plate_w;
    g_plan.h = plate_h;
    g_plan.has_content = true;
}

void blend_overlay(uint16_t *fb, uint8_t alpha) {
    if (!g_plan.has_content || g_mask == nullptr || alpha == 0 || fb == nullptr) return;

    const int16_t area_top = PANEL_HEIGHT - LYRIC_AREA_HEIGHT;
    const uint8_t plate_alpha_full = (uint8_t)(((uint16_t)LYRIC_PLATE_ALPHA * alpha) / 32u);

    for (int16_t row = 0; row < g_plan.h; ++row) {
        const int16_t sy = (int16_t)(g_plan.y + row);
        if (sy < 0 || sy >= PANEL_HEIGHT) continue;

        // Feather the plate's top edge so it dissolves into the video instead
        // of drawing a hard horizontal line across the picture.
        uint8_t plate_alpha = plate_alpha_full;
#if LYRIC_PLATE_FEATHER > 0
        if (row < LYRIC_PLATE_FEATHER) {
            plate_alpha = (uint8_t)(((uint16_t)plate_alpha_full * (uint16_t)(row + 1)) /
                                    (uint16_t)(LYRIC_PLATE_FEATHER + 1));
        }
#endif
        uint16_t *dst = fb + (size_t)sy * PANEL_WIDTH + g_plan.x;
        const uint8_t *mask = g_mask + (size_t)(sy - area_top) * PANEL_WIDTH + g_plan.x;

        for (int16_t col = 0; col < g_plan.w; ++col) {
            uint16_t px = display::blend565(dst[col], LYRIC_PLATE_COLOR, plate_alpha);
            const uint8_t v = mask[col];
            if (v != MASK_NONE) {
                const uint16_t colour = (v == MASK_OUTLINE)   ? LYRIC_OUTLINE_COLOR
                                        : (v == MASK_PRIMARY) ? LYRIC_TEXT_COLOR
                                                              : LYRIC_NEXT_COLOR;
                px = display::blend565(px, colour, alpha);
            }
            dst[col] = px;
        }
    }
}

/// Advance the crossfade and return the alpha (0..32) to draw with this frame.
uint8_t tick_overlay() {
    LyricState snapshot;
    state::snapshot_lyrics(snapshot);
    const uint32_t now = millis();

    if (snapshot.revision != g_target_revision) {
        g_target_revision = snapshot.revision;
        memcpy(g_pending_current, snapshot.current, sizeof(g_pending_current));
        memcpy(g_pending_next, snapshot.next, sizeof(g_pending_next));
        if (g_phase == PHASE_HIDDEN) {
            build_overlay(g_pending_current, g_pending_next);
            g_built_revision = g_target_revision;
            g_phase = g_plan.has_content ? PHASE_IN : PHASE_HIDDEN;
            g_phase_start = now;
        } else {
            g_phase = PHASE_OUT;
            g_phase_start = now;
        }
    }

#if LYRIC_HIDE_AFTER_MS > 0
    if ((g_phase == PHASE_SHOWN || g_phase == PHASE_IN) &&
        (now - snapshot.updated_ms) > (uint32_t)LYRIC_HIDE_AFTER_MS) {
        g_pending_current[0] = '\0';
        g_pending_next[0] = '\0';
        g_phase = PHASE_OUT;
        g_phase_start = now;
    }
#endif

    const uint32_t fade = (LYRIC_FADE_MS > 0) ? (uint32_t)LYRIC_FADE_MS : 1u;
    const uint32_t elapsed = now - g_phase_start;

    switch (g_phase) {
        case PHASE_HIDDEN:
            return 0;

        case PHASE_OUT:
            if (elapsed >= fade) {
                build_overlay(g_pending_current, g_pending_next);
                g_built_revision = g_target_revision;
                if (!g_plan.has_content) {
                    g_phase = PHASE_HIDDEN;
                    return 0;
                }
                g_phase = PHASE_IN;
                g_phase_start = now;
                return 0;
            }
            return (uint8_t)(32u - (32u * elapsed) / fade);

        case PHASE_IN:
            if (elapsed >= fade) {
                g_phase = PHASE_SHOWN;
                return 32;
            }
            return (uint8_t)((32u * elapsed) / fade);

        case PHASE_SHOWN:
        default:
            return 32;
    }
}

// ===========================================================================
// Heads-up display
// ===========================================================================

void draw_hud(uint16_t *fb) {
#if HUD_ENABLE
    if (g_hud_mask == nullptr) return;
    const uint32_t now = millis();
    if (g_hud_hide_at != 0 && (int32_t)(now - g_hud_hide_at) > 0) return;

    LinkState link;
    state::snapshot_link(link);
    const AppStats &stats = state::stats();

    char text[40];
    snprintf(text, sizeof(text), "%.0f fps  %ddBm  %ukB/s", (double)stats.fps, (int)link.rssi,
             (unsigned)(stats.bytes_in / (millis() / 1000u + 1u) / 1024u));

    if (strcmp(text, g_hud_text) != 0) {
        memcpy(g_hud_text, text, sizeof(g_hud_text));
        memset(g_hud_mask, 0, (size_t)HUD_W * HUD_H);
        MaskCanvas canvas(g_hud_mask, HUD_W, HUD_H);
        canvas.setFont(kFontHud);
        int16_t x1 = 0, y1 = 0;
        uint16_t w = 0, h = 0;
        canvas.getTextBounds(text, 0, 0, &x1, &y1, &w, &h);
        g_hud_ink_w = (int16_t)w;
        rasterise_line(canvas, text, (int16_t)(6 - x1), (int16_t)(HUD_H / 2 + 5), MASK_PRIMARY, false);
    }

    const int16_t plate_w = (int16_t)(g_hud_ink_w + 12);
    const int16_t x0 = (int16_t)(PANEL_WIDTH - plate_w - 12);
    const int16_t y0 = 12;
    display::blend_rect(fb, x0, y0, plate_w, HUD_H, 0x0000, 20);
    for (int16_t row = 0; row < HUD_H; ++row) {
        uint16_t *dst = fb + (size_t)(y0 + row) * PANEL_WIDTH + x0;
        const uint8_t *mask = g_hud_mask + (size_t)row * HUD_W;
        const int16_t span = (plate_w < HUD_W) ? plate_w : HUD_W;
        for (int16_t col = 0; col < span; ++col) {
            if (mask[col] != MASK_NONE) dst[col] = STATUS_TEXT_COLOR;
        }
    }
#else
    (void)fb;
#endif
}

// ===========================================================================
// Full-screen text (splash and status card)
// ===========================================================================

/// Rasterise one centred line into the top of the lyric mask, then blit it
/// opaquely.  Reusing the big mask keeps the status path allocation-free; the
/// overlay is invalidated afterwards so the next caption is rebuilt.
void draw_centred_line(uint16_t *fb, int16_t top, const GFXfont *font, const char *text,
                       uint16_t colour) {
    if (g_mask == nullptr || text == nullptr || text[0] == '\0') return;
    const int16_t band = (int16_t)font->yAdvance + 12;
    if (band <= 0 || band > LYRIC_AREA_HEIGHT) return;

    MaskCanvas canvas(g_mask, PANEL_WIDTH, LYRIC_AREA_HEIGHT);
    canvas.setFont(font);
    canvas.clear_rows(0, band);

    char folded[LYRIC_TEXT_MAX];
    fold_utf8(text, folded, sizeof(folded));
    ellipsize(canvas, folded, (int16_t)(PANEL_WIDTH - 40));

    int16_t x1 = 0, y1 = 0;
    uint16_t w = 0, h = 0;
    canvas.getTextBounds(folded, 0, 0, &x1, &y1, &w, &h);
    const int16_t left = (int16_t)((PANEL_WIDTH - (int16_t)w) / 2 - x1);
    rasterise_line(canvas, folded, left, (int16_t)(6 - y1), MASK_PRIMARY, false);

    for (int16_t row = 0; row < band; ++row) {
        const int16_t sy = (int16_t)(top + row);
        if (sy < 0 || sy >= PANEL_HEIGHT) continue;
        uint16_t *dst = fb + (size_t)sy * PANEL_WIDTH;
        const uint8_t *mask = g_mask + (size_t)row * PANEL_WIDTH;
        for (int16_t col = 0; col < PANEL_WIDTH; ++col) {
            if (mask[col] != MASK_NONE) dst[col] = colour;
        }
    }
    g_plan.has_content = false;  // the mask no longer holds the caption
    g_phase = PHASE_HIDDEN;
    g_built_revision = 0;
}

void format_status(char *out, size_t cap, const LinkState &link, const MediaState &media) {
    char line2[96];
    if (!link.wifi_up) {
        snprintf(line2, sizeof(line2), "Wi-Fi: connecting...");
    } else if (link.softap) {
        snprintf(line2, sizeof(line2), "SoftAP '%s' at %s", link.ssid, link.ip);
    } else {
        snprintf(line2, sizeof(line2), "Wi-Fi '%s' at %s (%d dBm)", link.ssid, link.ip,
                 (int)link.rssi);
    }

    char line3[MEDIA_TEXT_MAX * 2 + 8];
    if (link.ws_up) {
        snprintf(line3, sizeof(line3), "%s - %s", media.artist[0] ? media.artist : "connected",
                 media.title[0] ? media.title : "waiting for video");
    } else if (link.host_known) {
        snprintf(line3, sizeof(line3), "Connecting to %s:%u", link.host, (unsigned)link.port);
    } else {
        snprintf(line3, sizeof(line3), "Searching for a host on UDP %u", (unsigned)DISCOVERY_PORT);
    }

    snprintf(out, cap, "%s\n%s", line2, line3);
}

}  // namespace

// ===========================================================================
// Public API
// ===========================================================================

namespace ui {

bool begin() {
    if (g_ready) return true;
    if (!display::ready()) {
        log_e("[%s] display::begin() must succeed first", kTag);
        return false;
    }

    g_mask = (uint8_t *)heap_caps_malloc((size_t)PANEL_WIDTH * LYRIC_AREA_HEIGHT,
                                         MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT);
    if (g_mask == nullptr) {
        log_e("[%s] cannot allocate the %u byte overlay mask in PSRAM", kTag,
              (unsigned)((size_t)PANEL_WIDTH * LYRIC_AREA_HEIGHT));
        return false;
    }
    memset(g_mask, 0, (size_t)PANEL_WIDTH * LYRIC_AREA_HEIGHT);

#if HUD_ENABLE
    g_hud_mask = (uint8_t *)heap_caps_malloc((size_t)HUD_W * HUD_H,
                                             MALLOC_CAP_INTERNAL | MALLOC_CAP_8BIT);
    if (g_hud_mask != nullptr) memset(g_hud_mask, 0, (size_t)HUD_W * HUD_H);
#endif

    g_pending_current[0] = '\0';
    g_pending_next[0] = '\0';
    g_ready = true;
    log_i("[%s] renderer ready (mask %u B in PSRAM)", kTag,
          (unsigned)((size_t)PANEL_WIDTH * LYRIC_AREA_HEIGHT));
    return true;
}

void render_frame(const FrameSlot *slot) {
    if (!g_ready || slot == nullptr) return;
    uint16_t *fb = display::back_buffer();
    if (fb == nullptr) return;

    AppStats &stats = state::stats();

    const uint32_t t0 = micros();
    if (!decode_into(slot, fb)) {
        stats.decode_errors++;
        return;  // never present a half-decoded frame
    }
    const uint32_t t1 = micros();

    if (g_lyrics_enabled) {
        const uint8_t alpha = tick_overlay();
        if (alpha > 0) blend_overlay(fb, alpha);
    }
    const uint32_t t2 = micros();

    if (g_hud_hide_at == 0) g_hud_hide_at = millis() + HUD_TIMEOUT_MS;
    draw_hud(fb);

    display::present();

    stats.frames_drawn++;
    stats.decode_ms = stats.decode_ms * 0.9f + (float)(t1 - t0) / 1000.0f * 0.1f;
    stats.overlay_ms = stats.overlay_ms * 0.9f + (float)(t2 - t1) / 1000.0f * 0.1f;

    static uint32_t window_start = 0;
    static uint32_t window_frames = 0;
    ++window_frames;
    const uint32_t now = millis();
    if (window_start == 0) window_start = now;
    if (now - window_start >= 1000u) {
        stats.fps = (float)window_frames * 1000.0f / (float)(now - window_start);
        window_frames = 0;
        window_start = now;
    }

    // Status card will need a full repaint whenever the stream stops again.
    g_status_signature[0] = '\0';
    g_status_repaints = 0;
}

void render_splash(const char *line) {
    if (!display::ready()) return;
    for (int i = 0; i < LCD_NUM_FRAMEBUFFERS; ++i) {
        uint16_t *fb = display::back_buffer();
        display::fill(fb, STATUS_BG_COLOR);
        draw_centred_line(fb, PANEL_HEIGHT / 2 - 70, kFontStatusTitle, "ESP32-S3 Display",
                          STATUS_ACCENT_COLOR);
        draw_centred_line(fb, PANEL_HEIGHT / 2 + 10, kFontStatusBody, line, STATUS_TEXT_COLOR);
        display::present();
    }
}

void render_status() {
    if (!g_ready) return;

    LinkState link;
    MediaState media;
    state::snapshot_link(link);
    state::snapshot_media(media);

    char signature[sizeof(g_status_signature)];
    format_status(signature, sizeof(signature), link, media);

    const uint32_t now = millis();
    if (strcmp(signature, g_status_signature) != 0) {
        memcpy(g_status_signature, signature, sizeof(g_status_signature));
        g_status_repaints = LCD_NUM_FRAMEBUFFERS;  // both buffers must be refreshed
    }
    if (g_status_repaints == 0) return;
    if (now - g_status_last_ms < 60u) return;  // one buffer per ~60 ms, no busy-spinning
    g_status_last_ms = now;
    --g_status_repaints;

    // Split the two-line signature back apart for rendering.
    char body[sizeof(g_status_signature)];
    memcpy(body, signature, sizeof(body));
    char *second = strchr(body, '\n');
    if (second != nullptr) *second++ = '\0';

    uint16_t *fb = display::back_buffer();
    display::fill(fb, STATUS_BG_COLOR);
    draw_centred_line(fb, 120, kFontStatusTitle, "ESP32-S3 Streaming Display", STATUS_ACCENT_COLOR);
    draw_centred_line(fb, 220, kFontStatusBody, body, STATUS_TEXT_COLOR);
    if (second != nullptr) draw_centred_line(fb, 268, kFontStatusBody, second, STATUS_TEXT_COLOR);
    draw_centred_line(fb, 350, kFontStatusBody,
                      link.ws_up ? "Use BLE to play, pause or skip"
                                 : "Run:  python host/streamer.py --url <youtube-url>",
                      0x8410);
    display::present();

    g_hud_hide_at = 0;  // show the badge again for a while after the next frame arrives
}

void set_lyrics_enabled(bool enabled) {
    g_lyrics_enabled = enabled;
    if (!enabled) {
        g_phase = PHASE_HIDDEN;
        g_plan.has_content = false;
    } else {
        g_built_revision = 0;
        g_target_revision = 0;  // force a rebuild from the next lyric packet
    }
}

bool lyrics_enabled() { return g_lyrics_enabled; }

}  // namespace ui
