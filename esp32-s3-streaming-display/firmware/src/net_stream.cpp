// ---------------------------------------------------------------------------
// net_stream.cpp -- Wi-Fi association, LAN discovery and a minimal RFC 6455
// WebSocket client that reads binary MJPEG frames straight into PSRAM.
//
// Runs entirely on core 0 (alongside the Wi-Fi and BLE stacks) so that core 1
// keeps a whole CPU for JPEG decoding and the panel blit.
//
// The WebSocket client is hand-written against lwIP's BSD sockets rather than
// pulled from a library for one concrete reason: an off-the-shelf client hands
// you a malloc()'d payload per message, which for 60 KB frames at 25 fps means
// 1.5 MB/s of churn through the internal heap.  Here the socket reads directly
// into a pre-allocated PSRAM slot, so the streaming path never allocates.
// ---------------------------------------------------------------------------

#include <Arduino.h>
#include <ArduinoJson.h>
#include <Preferences.h>
#include <WiFi.h>

#include <errno.h>
#include <fcntl.h>
#include <string.h>
#include <unistd.h>

#include "lwip/err.h"
#include "lwip/netdb.h"
#include "lwip/sockets.h"

#include "app.h"
#include "config.h"

namespace {

constexpr const char *kTag = "net";

// ===========================================================================
// Small string helpers (no Arduino String in the streaming path -- it
// fragments the heap over a long playlist)
// ===========================================================================

void copy_str(char *dst, size_t cap, const char *src) {
    if (dst == nullptr || cap == 0) return;
    if (src == nullptr) { dst[0] = '\0'; return; }
    size_t i = 0;
    for (; i + 1 < cap && src[i] != '\0'; ++i) dst[i] = src[i];
    dst[i] = '\0';
}

char lower_ascii(char c) { return (c >= 'A' && c <= 'Z') ? (char)(c - 'A' + 'a') : c; }

/// Case-insensitive substring search (HTTP header names are case-insensitive).
const char *find_ci(const char *haystack, const char *needle) {
    if (!haystack || !needle || !*needle) return haystack;
    for (const char *h = haystack; *h; ++h) {
        const char *a = h;
        const char *b = needle;
        while (*a && *b && lower_ascii(*a) == lower_ascii(*b)) { ++a; ++b; }
        if (!*b) return h;
    }
    return nullptr;
}

// ===========================================================================
// SHA-1 + Base64 -- just enough to complete the RFC 6455 opening handshake
// ===========================================================================

inline uint32_t rol32(uint32_t v, int s) { return (v << s) | (v >> (32 - s)); }

void sha1_block(uint32_t h[5], const uint8_t *p) {
    uint32_t w[80];
    for (int i = 0; i < 16; ++i) {
        w[i] = ((uint32_t)p[i * 4] << 24) | ((uint32_t)p[i * 4 + 1] << 16) |
               ((uint32_t)p[i * 4 + 2] << 8) | (uint32_t)p[i * 4 + 3];
    }
    for (int i = 16; i < 80; ++i) w[i] = rol32(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);

    uint32_t a = h[0], b = h[1], c = h[2], d = h[3], e = h[4];
    for (int i = 0; i < 80; ++i) {
        uint32_t f, k;
        if (i < 20) { f = (b & c) | ((~b) & d); k = 0x5A827999UL; }
        else if (i < 40) { f = b ^ c ^ d; k = 0x6ED9EBA1UL; }
        else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8F1BBCDCUL; }
        else { f = b ^ c ^ d; k = 0xCA62C1D6UL; }
        const uint32_t t = rol32(a, 5) + f + e + k + w[i];
        e = d; d = c; c = rol32(b, 30); b = a; a = t;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e;
}

void sha1(const uint8_t *data, size_t len, uint8_t out[20]) {
    uint32_t h[5] = {0x67452301UL, 0xEFCDAB89UL, 0x98BADCFEUL, 0x10325476UL, 0xC3D2E1F0UL};
    size_t i = 0;
    for (; i + 64 <= len; i += 64) sha1_block(h, data + i);

    uint8_t tail[128];
    size_t rem = len - i;
    memcpy(tail, data + i, rem);
    tail[rem++] = 0x80;
    const size_t total = (rem <= 56) ? 64 : 128;
    memset(tail + rem, 0, total - rem);
    const uint64_t bits = (uint64_t)len * 8ULL;
    for (int j = 0; j < 8; ++j) tail[total - 1 - j] = (uint8_t)(bits >> (8 * j));

    sha1_block(h, tail);
    if (total == 128) sha1_block(h, tail + 64);
    for (int j = 0; j < 5; ++j) {
        out[j * 4 + 0] = (uint8_t)(h[j] >> 24);
        out[j * 4 + 1] = (uint8_t)(h[j] >> 16);
        out[j * 4 + 2] = (uint8_t)(h[j] >> 8);
        out[j * 4 + 3] = (uint8_t)(h[j]);
    }
}

size_t base64_encode(const uint8_t *in, size_t len, char *out, size_t cap) {
    static const char kTable[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    size_t o = 0;
    for (size_t i = 0; i < len; i += 3) {
        if (o + 4 >= cap) break;
        uint32_t v = (uint32_t)in[i] << 16;
        if (i + 1 < len) v |= (uint32_t)in[i + 1] << 8;
        if (i + 2 < len) v |= (uint32_t)in[i + 2];
        out[o++] = kTable[(v >> 18) & 0x3F];
        out[o++] = kTable[(v >> 12) & 0x3F];
        out[o++] = (i + 1 < len) ? kTable[(v >> 6) & 0x3F] : '=';
        out[o++] = (i + 2 < len) ? kTable[v & 0x3F] : '=';
    }
    if (o < cap) out[o] = '\0';
    return o;
}

// ===========================================================================
// WebSocket client
// ===========================================================================

enum : uint8_t {
    WS_OP_CONT = 0x0,
    WS_OP_TEXT = 0x1,
    WS_OP_BIN = 0x2,
    WS_OP_CLOSE = 0x8,
    WS_OP_PING = 0x9,
    WS_OP_PONG = 0xA,
};

/// Result of one pump() call.
enum : int { WS_FATAL = -1, WS_IDLE = 0, WS_PROGRESS = 1 };

class WsClient {
  public:
    bool connect(const char *host, uint16_t port, const char *path);
    void disconnect(bool polite);
    bool connected() const { return fd_ >= 0; }
    uint32_t last_rx_ms() const { return last_rx_; }

    /// Service the socket for at most ``budget_ms``.  Returns WS_FATAL if the
    /// session is unusable, WS_IDLE if nothing arrived, WS_PROGRESS otherwise.
    int pump(uint32_t budget_ms);

    bool send_text(const char *data, size_t len);

  private:
    bool recv_exact(void *dst, size_t n, uint32_t deadline);
    bool recv_unmasked(void *dst, size_t n, bool masked, const uint8_t mask[4],
                       size_t &frame_offset, uint32_t deadline);
    bool drain(size_t n, uint32_t deadline);
    bool send_all(const void *data, size_t n);
    bool send_frame(uint8_t opcode, const void *payload, size_t len);
    bool do_handshake(const char *host, uint16_t port, const char *path);
    int read_one_frame(uint32_t deadline);
    void begin_message();
    void abort_message();
    void finish_binary_message();

    int fd_ = -1;
    uint32_t last_rx_ = 0;

    // Per-message reassembly state (a binary message may in principle arrive
    // as several continuation frames).
    FrameSlot *slot_ = nullptr;
    size_t payload_len_ = 0;
    uint8_t hdr_[sizeof(StreamFrameHeader)];
    size_t hdr_have_ = 0;
    bool message_active_ = false;
    bool message_binary_ = false;
    bool message_poisoned_ = false;
    size_t text_len_ = 0;
    char text_[WS_TEXT_BUFFER_BYTES + 1];
};

void handle_text_message(const char *json, size_t len);

// -- lifecycle --------------------------------------------------------------

bool WsClient::connect(const char *host, uint16_t port, const char *path) {
    disconnect(false);

    char port_str[8];
    snprintf(port_str, sizeof(port_str), "%u", (unsigned)port);

    struct addrinfo hints;
    memset(&hints, 0, sizeof(hints));
    hints.ai_family = AF_INET;
    hints.ai_socktype = SOCK_STREAM;

    struct addrinfo *res = nullptr;
    if (getaddrinfo(host, port_str, &hints, &res) != 0 || res == nullptr) {
        log_w("[%s] cannot resolve %s", kTag, host);
        return false;
    }

    int fd = socket(res->ai_family, res->ai_socktype, res->ai_protocol);
    if (fd < 0) {
        freeaddrinfo(res);
        return false;
    }

    // Non-blocking connect + select() so an unreachable host costs us a
    // configured timeout instead of lwIP's multi-minute SYN retry schedule.
    const int flags = fcntl(fd, F_GETFL, 0);
    fcntl(fd, F_SETFL, flags | O_NONBLOCK);

    bool ok = true;
    if (::connect(fd, res->ai_addr, res->ai_addrlen) != 0 && errno != EINPROGRESS) {
        ok = false;
    } else if (errno == EINPROGRESS) {
        fd_set wfds;
        FD_ZERO(&wfds);
        FD_SET(fd, &wfds);
        struct timeval tv;
        tv.tv_sec = WS_HANDSHAKE_TIMEOUT_MS / 1000;
        tv.tv_usec = (WS_HANDSHAKE_TIMEOUT_MS % 1000) * 1000;
        if (select(fd + 1, nullptr, &wfds, nullptr, &tv) <= 0) {
            ok = false;
        } else {
            int so_error = 0;
            socklen_t elen = sizeof(so_error);
            getsockopt(fd, SOL_SOCKET, SO_ERROR, &so_error, &elen);
            ok = (so_error == 0);
        }
    }
    freeaddrinfo(res);
    if (!ok) {
        log_w("[%s] TCP connect to %s:%u failed", kTag, host, (unsigned)port);
        close(fd);
        return false;
    }

    fcntl(fd, F_SETFL, flags);  // back to blocking, with SO_RCVTIMEO below

    int one = 1;
    setsockopt(fd, IPPROTO_TCP, TCP_NODELAY, &one, sizeof(one));
    setsockopt(fd, SOL_SOCKET, SO_KEEPALIVE, &one, sizeof(one));
    struct timeval rcv_to;
    rcv_to.tv_sec = 0;
    rcv_to.tv_usec = 50 * 1000;  // short, so pump() stays responsive to its budget
    setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &rcv_to, sizeof(rcv_to));
    struct timeval snd_to;
    snd_to.tv_sec = 3;
    snd_to.tv_usec = 0;
    setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &snd_to, sizeof(snd_to));

    fd_ = fd;
    if (!do_handshake(host, port, path)) {
        disconnect(false);
        return false;
    }

    last_rx_ = millis();
    begin_message();
    log_i("[%s] WebSocket established with %s:%u%s", kTag, host, (unsigned)port, path);
    return true;
}

void WsClient::disconnect(bool polite) {
    abort_message();
    if (fd_ >= 0) {
        if (polite) {
            const uint8_t reason[2] = {0x03, 0xE8};  // 1000, normal closure
            send_frame(WS_OP_CLOSE, reason, sizeof(reason));
        }
        shutdown(fd_, SHUT_RDWR);
        close(fd_);
        fd_ = -1;
    }
}

bool WsClient::do_handshake(const char *host, uint16_t port, const char *path) {
    uint8_t nonce[16];
    for (int i = 0; i < 16; ++i) nonce[i] = (uint8_t)(esp_random() & 0xFF);
    char key[32];
    base64_encode(nonce, sizeof(nonce), key, sizeof(key));

    char request[512];
    const int n = snprintf(request, sizeof(request),
                           "GET %s HTTP/1.1\r\n"
                           "Host: %s:%u\r\n"
                           "Upgrade: websocket\r\n"
                           "Connection: Upgrade\r\n"
                           "Sec-WebSocket-Key: %s\r\n"
                           "Sec-WebSocket-Version: 13\r\n"
                           "User-Agent: esp32-streaming-display/1.0\r\n"
                           "\r\n",
                           (path && *path) ? path : "/", host, (unsigned)port, key);
    if (n <= 0 || n >= (int)sizeof(request) || !send_all(request, (size_t)n)) return false;

    // The expected Sec-WebSocket-Accept is base64(sha1(key + RFC 6455 GUID)).
    char concat[96];
    snprintf(concat, sizeof(concat), "%s258EAFA5-E914-47DA-95CA-C5AB0DC85B11", key);
    uint8_t digest[20];
    sha1((const uint8_t *)concat, strlen(concat), digest);
    char expected[32];
    base64_encode(digest, sizeof(digest), expected, sizeof(expected));

    char response[768];
    size_t used = 0;
    const uint32_t deadline = millis() + WS_HANDSHAKE_TIMEOUT_MS;
    bool complete = false;
    while (used + 1 < sizeof(response)) {
        if ((int32_t)(millis() - deadline) >= 0) break;
        const int r = recv(fd_, response + used, sizeof(response) - 1 - used, 0);
        if (r > 0) {
            used += (size_t)r;
            response[used] = '\0';
            if (strstr(response, "\r\n\r\n") != nullptr) { complete = true; break; }
            continue;
        }
        if (r == 0) break;                                   // peer closed
        if (errno == EAGAIN || errno == EWOULDBLOCK) continue;  // SO_RCVTIMEO tick
        break;
    }
    if (!complete) {
        log_w("[%s] handshake response truncated or timed out", kTag);
        return false;
    }
    if (strstr(response, " 101") == nullptr) {
        response[64] = '\0';
        log_w("[%s] server refused the upgrade: %s", kTag, response);
        return false;
    }
    const char *accept = find_ci(response, "sec-websocket-accept:");
    if (accept == nullptr || find_ci(accept, expected) == nullptr) {
        log_w("[%s] Sec-WebSocket-Accept mismatch", kTag);
        return false;
    }
    return true;
}

// -- raw IO -----------------------------------------------------------------

bool WsClient::recv_exact(void *dst, size_t n, uint32_t deadline) {
    uint8_t *out = (uint8_t *)dst;
    size_t got = 0;
    while (got < n) {
        if ((int32_t)(millis() - deadline) >= 0) return false;
        const int r = recv(fd_, out + got, n - got, 0);
        if (r > 0) { got += (size_t)r; continue; }
        if (r == 0) return false;
        if (errno == EAGAIN || errno == EWOULDBLOCK) continue;  // recv timeout; re-check deadline
        return false;
    }
    last_rx_ = millis();
    return true;
}

bool WsClient::recv_unmasked(void *dst, size_t n, bool masked, const uint8_t mask[4],
                             size_t &frame_offset, uint32_t deadline) {
    if (!recv_exact(dst, n, deadline)) return false;
    if (masked) {
        uint8_t *p = (uint8_t *)dst;
        for (size_t i = 0; i < n; ++i) p[i] ^= mask[(frame_offset + i) & 3];
    }
    frame_offset += n;
    return true;
}

bool WsClient::drain(size_t n, uint32_t deadline) {
    uint8_t scratch[256];
    while (n > 0) {
        const size_t chunk = (n < sizeof(scratch)) ? n : sizeof(scratch);
        if (!recv_exact(scratch, chunk, deadline)) return false;
        n -= chunk;
    }
    return true;
}

bool WsClient::send_all(const void *data, size_t n) {
    const uint8_t *src = (const uint8_t *)data;
    size_t sent = 0;
    while (sent < n) {
        const int w = send(fd_, src + sent, n - sent, 0);
        if (w > 0) { sent += (size_t)w; continue; }
        if (w < 0 && (errno == EAGAIN || errno == EWOULDBLOCK)) { vTaskDelay(1); continue; }
        return false;
    }
    return true;
}

/// Client-to-server frames must always be masked (RFC 6455 section 5.3).
bool WsClient::send_frame(uint8_t opcode, const void *payload, size_t len) {
    if (fd_ < 0 || len > 0xFFFF) return false;
    uint8_t header[14];
    size_t h = 0;
    header[h++] = (uint8_t)(0x80 | opcode);  // FIN + opcode
    if (len < 126) {
        header[h++] = (uint8_t)(0x80 | len);
    } else {
        header[h++] = (uint8_t)(0x80 | 126);
        header[h++] = (uint8_t)(len >> 8);
        header[h++] = (uint8_t)(len & 0xFF);
    }
    uint8_t mask[4];
    for (int i = 0; i < 4; ++i) mask[i] = (uint8_t)(esp_random() & 0xFF);
    memcpy(header + h, mask, 4);
    h += 4;
    if (!send_all(header, h)) return false;

    if (len == 0) return true;
    uint8_t chunk[128];
    const uint8_t *src = (const uint8_t *)payload;
    size_t off = 0;
    while (off < len) {
        const size_t n = (len - off < sizeof(chunk)) ? (len - off) : sizeof(chunk);
        for (size_t i = 0; i < n; ++i) chunk[i] = src[off + i] ^ mask[(off + i) & 3];
        if (!send_all(chunk, n)) return false;
        off += n;
    }
    return true;
}

bool WsClient::send_text(const char *data, size_t len) {
    return send_frame(WS_OP_TEXT, data, len);
}

// -- message reassembly -----------------------------------------------------

void WsClient::begin_message() {
    slot_ = nullptr;
    payload_len_ = 0;
    hdr_have_ = 0;
    text_len_ = 0;
    message_active_ = false;
    message_binary_ = false;
    message_poisoned_ = false;
}

void WsClient::abort_message() {
    if (slot_ != nullptr) {
        ring::discard(slot_);
        slot_ = nullptr;
    }
    begin_message();
}

void WsClient::finish_binary_message() {
    if (slot_ == nullptr || hdr_have_ < sizeof(StreamFrameHeader)) {
        abort_message();
        state::stats().protocol_errors++;
        return;
    }
    StreamFrameHeader header;
    memcpy(&header, hdr_, sizeof(header));

    slot_->len = (uint32_t)payload_len_;
    slot_->seq = header.seq;
    slot_->pts_ms = header.pts_ms;
    slot_->width = header.width ? header.width : PANEL_WIDTH;
    slot_->height = header.height ? header.height : PANEL_HEIGHT;

    ring::publish(slot_);
    slot_ = nullptr;

    AppStats &s = state::stats();
    s.frames_in++;
    s.bytes_in += (uint32_t)payload_len_ + sizeof(StreamFrameHeader);
    begin_message();
}

int WsClient::read_one_frame(uint32_t deadline) {
    uint8_t head[2];
    // First two bytes: peek with the socket's own timeout so an idle link
    // costs one 50 ms recv() rather than a busy loop.
    const int r = recv(fd_, head, 1, 0);
    if (r == 0) return WS_FATAL;
    if (r < 0) return (errno == EAGAIN || errno == EWOULDBLOCK) ? WS_IDLE : WS_FATAL;
    if (!recv_exact(head + 1, 1, deadline)) return WS_FATAL;
    last_rx_ = millis();

    const bool fin = (head[0] & 0x80) != 0;
    const uint8_t opcode = head[0] & 0x0F;
    const bool masked = (head[1] & 0x80) != 0;
    uint64_t len = head[1] & 0x7F;

    if (len == 126) {
        uint8_t ext[2];
        if (!recv_exact(ext, 2, deadline)) return WS_FATAL;
        len = ((uint64_t)ext[0] << 8) | ext[1];
    } else if (len == 127) {
        uint8_t ext[8];
        if (!recv_exact(ext, 8, deadline)) return WS_FATAL;
        len = 0;
        for (int i = 0; i < 8; ++i) len = (len << 8) | ext[i];
    }

    uint8_t mask[4] = {0, 0, 0, 0};
    if (masked && !recv_exact(mask, 4, deadline)) return WS_FATAL;
    size_t frame_offset = 0;

    // --- control frames: never fragmented, payload <= 125 bytes -----------
    if (opcode & 0x08) {
        uint8_t payload[126];
        if (len > 125) return WS_FATAL;  // protocol violation
        if (len > 0 && !recv_unmasked(payload, (size_t)len, masked, mask, frame_offset, deadline)) {
            return WS_FATAL;
        }
        if (opcode == WS_OP_PING) {
            if (!send_frame(WS_OP_PONG, payload, (size_t)len)) return WS_FATAL;
        } else if (opcode == WS_OP_CLOSE) {
            log_i("[%s] server closed the WebSocket", kTag);
            return WS_FATAL;
        }
        return WS_PROGRESS;  // PONG: nothing to do, the timestamp already moved
    }

    // --- data frames -------------------------------------------------------
    if (opcode == WS_OP_TEXT || opcode == WS_OP_BIN) {
        if (message_active_) abort_message();  // interleaved start: resynchronise
        message_active_ = true;
        message_binary_ = (opcode == WS_OP_BIN);
        message_poisoned_ = false;
    } else if (opcode == WS_OP_CONT) {
        if (!message_active_) { return drain((size_t)len, deadline) ? WS_PROGRESS : WS_FATAL; }
    } else {
        return WS_FATAL;  // reserved opcode
    }

    if (!message_binary_) {
        // Text: accumulate into the fixed JSON buffer.
        size_t remaining = (size_t)len;
        if (!message_poisoned_ && text_len_ + remaining <= WS_TEXT_BUFFER_BYTES) {
            if (!recv_unmasked(text_ + text_len_, remaining, masked, mask, frame_offset, deadline)) {
                return WS_FATAL;
            }
            text_len_ += remaining;
        } else {
            message_poisoned_ = true;
            state::stats().protocol_errors++;
            if (!drain(remaining, deadline)) return WS_FATAL;
        }
        if (fin) {
            if (!message_poisoned_) {
                text_[text_len_] = '\0';
                handle_text_message(text_, text_len_);
            }
            begin_message();
        }
        return WS_PROGRESS;
    }

    // Binary: strip the 16-byte stream header, then read the JPEG straight
    // into a PSRAM slot with no intermediate copy.
    size_t remaining = (size_t)len;
    while (remaining > 0 && hdr_have_ < sizeof(StreamFrameHeader) && !message_poisoned_) {
        const size_t want = sizeof(StreamFrameHeader) - hdr_have_;
        const size_t take = (remaining < want) ? remaining : want;
        if (!recv_unmasked(hdr_ + hdr_have_, take, masked, mask, frame_offset, deadline)) {
            return WS_FATAL;
        }
        hdr_have_ += take;
        remaining -= take;

        if (hdr_have_ == sizeof(StreamFrameHeader)) {
            StreamFrameHeader header;
            memcpy(&header, hdr_, sizeof(header));
            if (header.magic != STREAM_FRAME_MAGIC) {
                log_w("[%s] bad frame magic 0x%08X", kTag, (unsigned)header.magic);
                state::stats().protocol_errors++;
                message_poisoned_ = true;
                break;
            }
            slot_ = ring::acquire();
            if (slot_ == nullptr) {
                message_poisoned_ = true;
                break;
            }
        }
    }

    if (message_poisoned_) {
        if (!drain(remaining, deadline)) return WS_FATAL;
        if (fin) abort_message();
        return WS_PROGRESS;
    }

    if (remaining > 0) {
        if (slot_ == nullptr || payload_len_ + remaining > slot_->capacity) {
            // Larger than a slot: the host's --max-frame-bytes is above
            // STREAM_SLOT_BYTES.  Drop the frame rather than corrupt PSRAM.
            log_w("[%s] frame exceeds %u byte slot; lower --max-frame-bytes",
                  kTag, (unsigned)STREAM_SLOT_BYTES);
            state::stats().protocol_errors++;
            message_poisoned_ = true;
            if (!drain(remaining, deadline)) return WS_FATAL;
        } else if (!recv_unmasked(slot_->data + payload_len_, remaining, masked, mask,
                                  frame_offset, deadline)) {
            return WS_FATAL;
        } else {
            payload_len_ += remaining;
        }
    }

    if (fin) {
        if (message_poisoned_) abort_message();
        else finish_binary_message();
    }
    return WS_PROGRESS;
}

int WsClient::pump(uint32_t budget_ms) {
    if (fd_ < 0) return WS_FATAL;
    const uint32_t deadline = millis() + budget_ms + WS_HANDSHAKE_TIMEOUT_MS;
    const uint32_t budget_end = millis() + budget_ms;
    int progress = WS_IDLE;
    while ((int32_t)(millis() - budget_end) < 0) {
        const int r = read_one_frame(deadline);
        if (r == WS_FATAL) return WS_FATAL;
        if (r == WS_IDLE) break;
        progress = WS_PROGRESS;
    }
    return progress;
}

// ===========================================================================
// Module state
// ===========================================================================

struct CommandMsg {
    char action[16];
    int32_t value;
    bool relative;
};

WsClient g_ws;
QueueHandle_t g_commands = nullptr;
Preferences g_prefs;

char g_host[48] = STREAM_HOST;
uint16_t g_port = STREAM_PORT;
char g_path[32] = STREAM_PATH;
bool g_host_known = (sizeof(STREAM_HOST) > 1);

int g_discovery_fd = -1;
uint32_t g_last_frame_ms = 0;
uint32_t g_backoff_ms = WS_RECONNECT_MIN_MS;
volatile bool g_ws_up = false;

// ===========================================================================
// Incoming JSON
// ===========================================================================

void handle_text_message(const char *json, size_t len) {
    JsonDocument doc;
    const DeserializationError err = deserializeJson(doc, json, len);
    if (err) {
        log_w("[%s] bad JSON: %s", kTag, err.c_str());
        state::stats().protocol_errors++;
        return;
    }
    const char *type = doc["type"] | "";

    if (strcmp(type, "lyric") == 0) {
        state::publish_lyrics(doc["lyric"] | "", doc["next"] | "", doc["time_ms"] | 0U);
        state::Guard guard;
        state::media().position_ms = doc["time_ms"] | 0U;
        return;
    }

    if (strcmp(type, "state") == 0) {
        state::Guard guard;
        MediaState &m = state::media();
        m.playing = doc["playing"] | true;
        m.position_ms = doc["pos_ms"] | 0U;
        m.duration_ms = doc["duration_ms"] | 0U;
        m.index = (uint16_t)(doc["index"] | 0);
        m.count = (uint16_t)(doc["count"] | 0);
        return;
    }

    if (strcmp(type, "track") == 0) {
        state::Guard guard;
        MediaState &m = state::media();
        copy_str(m.title, sizeof(m.title), doc["title"] | "");
        copy_str(m.artist, sizeof(m.artist), doc["artist"] | "");
        m.duration_ms = doc["duration_ms"] | 0U;
        m.index = (uint16_t)(doc["index"] | 0);
        m.count = (uint16_t)(doc["count"] | 0);
        m.has_lyrics = doc["has_lyrics"] | false;
        log_i("[%s] now playing: %s - %s", kTag, m.artist, m.title);
        return;
    }

    if (strcmp(type, "hello") == 0) {
        const uint32_t protocol = doc["protocol"] | 0U;
        const uint32_t max_frame = doc["max_frame_bytes"] | 0U;
        log_i("[%s] host protocol v%u, %ux%u @ %.1f fps, max frame %u B", kTag,
              (unsigned)protocol, (unsigned)(doc["width"] | 0), (unsigned)(doc["height"] | 0),
              (double)(doc["fps"] | 0.0f), (unsigned)max_frame);
        if (protocol != STREAM_PROTOCOL_VERSION) {
            log_w("[%s] protocol mismatch: host v%u, firmware v%u", kTag,
                  (unsigned)protocol, (unsigned)STREAM_PROTOCOL_VERSION);
        }
        if (max_frame > STREAM_SLOT_BYTES) {
            log_w("[%s] host may send %u B frames but slots are %u B -- run streamer.py "
                  "with --max-frame-bytes %u", kTag, (unsigned)max_frame,
                  (unsigned)STREAM_SLOT_BYTES, (unsigned)STREAM_SLOT_BYTES);
        }
        return;
    }

    if (strcmp(type, "bye") == 0) {
        log_i("[%s] host said goodbye: %s", kTag, doc["reason"] | "");
        return;
    }
}

// ===========================================================================
// Discovery
// ===========================================================================

bool discovery_begin() {
#if DISCOVERY_ENABLE
    if (g_discovery_fd >= 0) return true;
    const int fd = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP);
    if (fd < 0) return false;
    int one = 1;
    setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &one, sizeof(one));
    setsockopt(fd, SOL_SOCKET, SO_BROADCAST, &one, sizeof(one));

    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_ANY);
    addr.sin_port = htons(DISCOVERY_PORT);
    if (bind(fd, (struct sockaddr *)&addr, sizeof(addr)) != 0) {
        log_w("[%s] cannot bind discovery port %u", kTag, (unsigned)DISCOVERY_PORT);
        close(fd);
        return false;
    }
    const int flags = fcntl(fd, F_GETFL, 0);
    fcntl(fd, F_SETFL, flags | O_NONBLOCK);
    g_discovery_fd = fd;
    log_i("[%s] listening for host beacons on UDP %u", kTag, (unsigned)DISCOVERY_PORT);
    return true;
#else
    return false;
#endif
}

void discovery_end() {
    if (g_discovery_fd >= 0) {
        close(g_discovery_fd);
        g_discovery_fd = -1;
    }
}

/// Consume every queued beacon and keep the most recent one.
bool discovery_poll() {
#if DISCOVERY_ENABLE
    if (g_discovery_fd < 0) return false;
    char buf[320];
    bool found = false;
    for (int guard = 0; guard < 8; ++guard) {
        struct sockaddr_in from;
        socklen_t from_len = sizeof(from);
        const int n = recvfrom(g_discovery_fd, buf, sizeof(buf) - 1, 0,
                               (struct sockaddr *)&from, &from_len);
        if (n <= 0) break;
        buf[n] = '\0';

        JsonDocument doc;
        if (deserializeJson(doc, buf, (size_t)n)) continue;
        if (strcmp(doc["svc"] | "", DISCOVERY_SERVICE) != 0) continue;

        const char *host = doc["host"] | "";
        char from_ip[16];
        inet_ntoa_r(from.sin_addr, from_ip, sizeof(from_ip));
        copy_str(g_host, sizeof(g_host), (host && *host) ? host : from_ip);
        g_port = (uint16_t)(doc["port"] | (int)STREAM_PORT);
        copy_str(g_path, sizeof(g_path), doc["path"] | STREAM_PATH);
        g_host_known = true;
        found = true;
    }
    if (found) {
        state::Guard guard;
        LinkState &l = state::link();
        copy_str(l.host, sizeof(l.host), g_host);
        l.port = g_port;
        l.host_known = true;
    }
    return found;
#else
    return false;
#endif
}

// ===========================================================================
// Wi-Fi
// ===========================================================================

void publish_link_state() {
    state::Guard guard;
    LinkState &l = state::link();
    l.softap = (WiFi.getMode() & WIFI_MODE_AP) != 0;
    l.wifi_up = l.softap ? true : (WiFi.status() == WL_CONNECTED);
    l.ws_up = g_ws_up;
    l.host_known = g_host_known;
    copy_str(l.host, sizeof(l.host), g_host);
    l.port = g_port;
    if (l.softap) {
        copy_str(l.ssid, sizeof(l.ssid), SOFTAP_SSID);
        copy_str(l.ip, sizeof(l.ip), WiFi.softAPIP().toString().c_str());
        l.rssi = 0;
    } else if (l.wifi_up) {
        copy_str(l.ssid, sizeof(l.ssid), WiFi.SSID().c_str());
        copy_str(l.ip, sizeof(l.ip), WiFi.localIP().toString().c_str());
        l.rssi = (int8_t)WiFi.RSSI();
    } else {
        copy_str(l.ip, sizeof(l.ip), "0.0.0.0");
        l.rssi = 0;
    }
}

void load_credentials(char *ssid, size_t ssid_cap, char *pass, size_t pass_cap) {
    copy_str(ssid, ssid_cap, WIFI_SSID);
    copy_str(pass, pass_cap, WIFI_PASSWORD);
    if (ssid[0] != '\0') return;
    if (g_prefs.begin("netcfg", true)) {
        String stored_ssid = g_prefs.getString("ssid", "");
        String stored_pass = g_prefs.getString("pass", "");
        g_prefs.end();
        if (stored_ssid.length() > 0) {
            copy_str(ssid, ssid_cap, stored_ssid.c_str());
            copy_str(pass, pass_cap, stored_pass.c_str());
            log_i("[%s] using Wi-Fi credentials from NVS (SSID %s)", kTag, ssid);
        }
    }
}

void start_softap() {
#if SOFTAP_ENABLE
    WiFi.mode(WIFI_AP);
    WiFi.softAP(SOFTAP_SSID, SOFTAP_PASSWORD, SOFTAP_CHANNEL);
    log_w("[%s] no Wi-Fi credentials -- SoftAP '%s' is up at %s", kTag, SOFTAP_SSID,
          WiFi.softAPIP().toString().c_str());
    log_w("[%s] join it from the host machine, then run streamer.py there", kTag);
#else
    log_e("[%s] no Wi-Fi credentials and SoftAP is disabled", kTag);
#endif
    publish_link_state();
}

bool wifi_connect_sta(const char *ssid, const char *pass) {
    WiFi.persistent(false);
    WiFi.mode(WIFI_STA);
    WiFi.setSleep(false);  // modem sleep adds ~100 ms of latency and halves throughput
    WiFi.setAutoReconnect(true);
    WiFi.setHostname(WIFI_HOSTNAME);
    WiFi.begin(ssid, pass);

    log_i("[%s] associating with '%s' ...", kTag, ssid);
    const uint32_t deadline = millis() + WIFI_CONNECT_TIMEOUT_MS;
    while (WiFi.status() != WL_CONNECTED && (int32_t)(millis() - deadline) < 0) {
        vTaskDelay(pdMS_TO_TICKS(100));
    }
    const bool ok = (WiFi.status() == WL_CONNECTED);
    if (ok) {
        log_i("[%s] connected: ip=%s rssi=%d dBm", kTag, WiFi.localIP().toString().c_str(),
              (int)WiFi.RSSI());
    } else {
        log_w("[%s] association with '%s' timed out", kTag, ssid);
    }
    publish_link_state();
    return ok;
}

// ===========================================================================
// Network task
// ===========================================================================

void send_panel_hello() {
    char buf[192];
    const int n = snprintf(buf, sizeof(buf),
                           "{\"type\":\"hello\",\"role\":\"panel\",\"protocol\":%u,"
                           "\"w\":%u,\"h\":%u,\"slot_bytes\":%u,\"fw\":\"esp32s3-stream-1.0\"}",
                           (unsigned)STREAM_PROTOCOL_VERSION, (unsigned)PANEL_WIDTH,
                           (unsigned)PANEL_HEIGHT, (unsigned)STREAM_SLOT_BYTES);
    if (n > 0) g_ws.send_text(buf, (size_t)n);
}

void drain_command_queue() {
    CommandMsg cmd;
    while (g_commands != nullptr && xQueueReceive(g_commands, &cmd, 0) == pdTRUE) {
        if (!g_ws.connected()) continue;
        char buf[128];
        const int n = snprintf(buf, sizeof(buf),
                               "{\"type\":\"cmd\",\"action\":\"%s\",\"value\":%ld,\"relative\":%s}",
                               cmd.action, (long)cmd.value, cmd.relative ? "true" : "false");
        if (n > 0) g_ws.send_text(buf, (size_t)n);
    }
}

void net_task(void *arg) {
    (void)arg;

    char ssid[33] = {0};
    char pass[65] = {0};
    load_credentials(ssid, sizeof(ssid), pass, sizeof(pass));

    if (ssid[0] != '\0') {
        wifi_connect_sta(ssid, pass);
    } else {
        start_softap();
    }
    discovery_begin();

    uint32_t next_link_publish = 0;
    uint32_t next_connect_attempt = 0;
    uint32_t sta_retry_at = 0;

    for (;;) {
        const uint32_t now = millis();

        // --- keep the association alive -----------------------------------
        const bool ap_mode = (WiFi.getMode() & WIFI_MODE_AP) != 0;
        const bool link_up = ap_mode || (WiFi.status() == WL_CONNECTED);
        if (!link_up) {
            if (g_ws.connected()) {
                g_ws.disconnect(false);
                g_ws_up = false;
                ring::flush();
            }
            // The discovery socket is rebound once the interface returns, so
            // it cannot linger on a netif that DHCP has since replaced.
            discovery_end();
            if ((int32_t)(now - sta_retry_at) >= 0) {
                log_w("[%s] Wi-Fi down, retrying", kTag);
                WiFi.disconnect();
                if (!wifi_connect_sta(ssid, pass)) {
                    g_backoff_ms = (g_backoff_ms * 2 > WIFI_RETRY_MAX_MS) ? WIFI_RETRY_MAX_MS
                                                                          : g_backoff_ms * 2;
                    sta_retry_at = millis() + g_backoff_ms;
                } else {
                    g_backoff_ms = WIFI_RETRY_MIN_MS;
                    discovery_begin();
                }
            }
            publish_link_state();
            vTaskDelay(pdMS_TO_TICKS(200));
            continue;
        }

        // --- find the host ------------------------------------------------
        discovery_poll();

        // --- keep the WebSocket alive -------------------------------------
        if (!g_ws.connected()) {
            g_ws_up = false;
            if (!g_host_known) {
                if ((int32_t)(now - next_link_publish) >= 0) {
                    publish_link_state();
                    next_link_publish = now + 1000;
                }
                vTaskDelay(pdMS_TO_TICKS(200));
                continue;
            }
            if ((int32_t)(now - next_connect_attempt) < 0) {
                vTaskDelay(pdMS_TO_TICKS(50));
                continue;
            }
            if (g_ws.connect(g_host, g_port, g_path)) {
                g_ws_up = true;
                g_backoff_ms = WS_RECONNECT_MIN_MS;
                g_last_frame_ms = millis();
                state::stats().reconnects++;
                send_panel_hello();
            } else {
                g_backoff_ms = (g_backoff_ms * 2 > WS_RECONNECT_MAX_MS) ? WS_RECONNECT_MAX_MS
                                                                        : g_backoff_ms * 2;
                next_connect_attempt = millis() + g_backoff_ms;
                // A stale beacon target should not wedge us forever.
                if (g_backoff_ms >= WS_RECONNECT_MAX_MS && DISCOVERY_ENABLE) g_host_known = false;
            }
            publish_link_state();
            continue;
        }

        drain_command_queue();

        const int r = g_ws.pump(20);
        if (r == WS_FATAL) {
            log_w("[%s] WebSocket dropped; reconnecting", kTag);
            g_ws.disconnect(false);
            g_ws_up = false;
            ring::flush();
            next_connect_attempt = millis() + g_backoff_ms;
            publish_link_state();
            continue;
        }
        if (r == WS_PROGRESS) g_last_frame_ms = millis();

        if ((int32_t)(millis() - g_ws.last_rx_ms() - WS_RX_TIMEOUT_MS) > 0) {
            log_w("[%s] no traffic for %u ms; reconnecting", kTag, (unsigned)WS_RX_TIMEOUT_MS);
            g_ws.disconnect(true);
            g_ws_up = false;
            ring::flush();
            continue;
        }

        if ((int32_t)(millis() - next_link_publish) >= 0) {
            publish_link_state();
            next_link_publish = millis() + 1000;
        }
        // Unconditional: a saturated link keeps recv() returning immediately,
        // which would otherwise starve core 0's idle task.
        vTaskDelay(1);
    }
}

}  // namespace

// ===========================================================================
// Public API
// ===========================================================================

namespace net {

bool begin() {
    g_commands = xQueueCreate(8, sizeof(CommandMsg));
    if (g_commands == nullptr) {
        log_e("[%s] cannot create the command queue", kTag);
        return false;
    }
    const BaseType_t rc = xTaskCreatePinnedToCore(net_task, "net", TASK_NET_STACK, nullptr,
                                                  TASK_NET_PRIORITY, nullptr, TASK_NET_CORE);
    if (rc != pdPASS) {
        log_e("[%s] cannot start the network task", kTag);
        return false;
    }
    return true;
}

bool send_command(const char *action, int32_t value, bool relative) {
    if (g_commands == nullptr || action == nullptr) return false;
    CommandMsg cmd;
    copy_str(cmd.action, sizeof(cmd.action), action);
    cmd.value = value;
    cmd.relative = relative;
    return xQueueSend(g_commands, &cmd, pdMS_TO_TICKS(20)) == pdTRUE;
}

bool connected() { return g_ws_up; }

bool streaming() {
    return g_ws_up && (millis() - g_last_frame_ms) < 2000U;
}

bool provision_wifi(const char *ssid, const char *password) {
    if (ssid == nullptr || ssid[0] == '\0') return false;
    if (!g_prefs.begin("netcfg", false)) return false;
    g_prefs.putString("ssid", ssid);
    g_prefs.putString("pass", password ? password : "");
    g_prefs.end();
    log_i("[%s] stored credentials for '%s'; restarting to apply", kTag, ssid);
    // A restart is by far the cleanest way to re-run association from scratch
    // without unwinding the socket, discovery and BLE state machines by hand.
    delay(400);
    ESP.restart();
    return true;
}

}  // namespace net
