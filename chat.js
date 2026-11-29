// Shared real-time Twitch-style no-login chat & anonymous online counter
// Uses the EXACT same ntfy.sh channels as the Desktop .exe so Web & Offline App chat together!

const CHAT_TOPIC = "aoede-vn-hungcuongkt-lobby-chat-v1";
const PRESENCE_TOPIC = "aoede-vn-hungcuongkt-presence-v1";
const CHAT_URL = `https://ntfy.sh/${CHAT_TOPIC}`;
const PRESENCE_URL = `https://ntfy.sh/${PRESENCE_TOPIC}`;
const HEARTBEAT_MS = 75_000;
const TTL_SEC = 185;

export const TWITCH_CHAT_COLORS = [
  "#ff6b6b", "#4ecdc4", "#ffe66d", "#a78bfa",
  "#f472b6", "#38bdf8", "#4ade80", "#fb923c",
  "#e879f9", "#2dd4bf", "#facc15", "#60a5fa",
  "#fb7185", "#34d399", "#c084fc", "#f97316",
];

export function randomChatColor() {
  return TWITCH_CHAT_COLORS[Math.floor(Math.random() * TWITCH_CHAT_COLORS.length)];
}

export function colorForUsername(name) {
  const s = String(name || "player").trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = ((hash << 5) - hash + s.charCodeAt(i)) | 0;
  }
  return TWITCH_CHAT_COLORS[Math.abs(hash) % TWITCH_CHAT_COLORS.length];
}

function sanitizeColor(col, fallbackName) {
  const s = String(col || "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s;
  return colorForUsername(fallbackName);
}

function randHex(len = 10) {
  let out = "";
  for (let i = 0; i < len; i++) out += Math.floor(Math.random() * 16).toString(16);
  return out;
}

export class SharedLiveChat {
  constructor({ onMessage, onStatus }) {
    this.onMessage = onMessage;
    this.onStatus = onStatus;
    this.seen = new Set();
    this.es = null;
    this.stopped = false;
  }

  start() {
    this.stopped = false;
    this._connect();
  }

  stop() {
    this.stopped = true;
    if (this.es) {
      this.es.close();
      this.es = null;
    }
  }

  _markSeen(key) {
    if (!key) return true;
    if (this.seen.has(key)) return false;
    this.seen.add(key);
    if (this.seen.size > 2000) this.seen.clear();
    return true;
  }

  _connect() {
    if (this.stopped) return;
    if (this.es) {
      this.es.close();
      this.es = null;
    }
    try {
      const es = new EventSource(`${CHAT_URL}/sse?since=12h`);
      this.es = es;
      es.onopen = () => this.onStatus?.(true);
      es.onerror = () => this.onStatus?.(false);
      es.onmessage = (evt) => {
        try {
          const ev = JSON.parse(evt.data);
          if (!ev || ev.event !== "message" || !ev.message) return;
          const body = JSON.parse(ev.message);
          if (!body || typeof body !== "object") return;
          const user = String(body.u || body.user || "").trim().slice(0, 28);
          const text = String(body.t || body.text || "").trim().slice(0, 300);
          const cid = String(body.cid || "");
          if (!user || !text) return;
          const key = cid || String(ev.id || "");
          if (!this._markSeen(key)) return;
          const color = sanitizeColor(body.c || body.color, user);
          this.onMessage?.({
            id: key,
            user,
            color,
            text,
            time: Number(ev.time || Math.floor(Date.now() / 1000)),
          });
        } catch {
          // Ignore malformed event
        }
      };
    } catch {
      this.onStatus?.(false);
    }
  }

  sendMessage(user, color, text) {
    const cleanUser = String(user || "").trim().slice(0, 28);
    const cleanText = String(text || "").replace(/[\r\n]+/g, " ").trim().slice(0, 300);
    if (!cleanUser || !cleanText) return null;
    const cleanColor = sanitizeColor(color, cleanUser);
    const cid = randHex(12);
    this._markSeen(cid);

    const msg = {
      id: cid,
      user: cleanUser,
      color: cleanColor,
      text: cleanText,
      time: Math.floor(Date.now() / 1000),
    };

    const payload = JSON.stringify({ u: cleanUser, c: cleanColor, t: cleanText, cid });
    fetch(CHAT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain; charset=utf-8" },
      body: payload,
    }).catch(() => {});

    return msg;
  }
}

export class SharedAppPresence {
  constructor({ onCount }) {
    this.onCount = onCount;
    this.sid = "w" + randHex(9);
    this.active = new Map([[this.sid, Date.now() / 1000]]);
    this.lastReported = 0;
    this.es = null;
    this.hbTimer = null;
    this.pruneTimer = null;
  }

  start() {
    this._emit();
    this._connect();
    setTimeout(() => this._sendSignal("hi"), 350);
    this.hbTimer = setInterval(() => this._sendSignal("hi"), HEARTBEAT_MS);
    this.pruneTimer = setInterval(() => this._emit(), 15_000);

    this._onUnload = () => {
      try {
        const blob = new Blob([JSON.stringify({ k: "bye", s: this.sid })], { type: "text/plain" });
        navigator.sendBeacon(PRESENCE_URL, blob);
      } catch {
        // Ignore unload beacon error
      }
    };
    window.addEventListener("pagehide", this._onUnload);
    window.addEventListener("beforeunload", this._onUnload);
  }

  stop() {
    if (this.es) this.es.close();
    clearInterval(this.hbTimer);
    clearInterval(this.pruneTimer);
    if (this._onUnload) {
      window.removeEventListener("pagehide", this._onUnload);
      window.removeEventListener("beforeunload", this._onUnload);
    }
  }

  _sendSignal(kind) {
    fetch(PRESENCE_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain; charset=utf-8" },
      body: JSON.stringify({ k: kind, s: this.sid }),
    }).catch(() => {});
  }

  _emit() {
    const now = Date.now() / 1000;
    this.active.set(this.sid, now);
    for (const [sid, ts] of this.active.entries()) {
      if (sid !== this.sid && now - ts > TTL_SEC) {
        this.active.delete(sid);
      }
    }
    const cnt = Math.max(1, this.active.size);
    if (cnt !== this.lastReported) {
      this.lastReported = cnt;
      this.onCount?.(cnt);
    }
  }

  _connect() {
    try {
      const es = new EventSource(`${PRESENCE_URL}/sse?since=3m`);
      this.es = es;
      es.onmessage = (evt) => {
        try {
          const ev = JSON.parse(evt.data);
          if (!ev || ev.event !== "message" || !ev.message) return;
          const body = JSON.parse(ev.message);
          const kind = String(body?.k || "");
          const sid = String(body?.s || "").trim().slice(0, 24);
          if (!sid) return;
          const now = Date.now() / 1000;
          const evTs = Number(ev.time || now);
          if (kind === "hi" && now - evTs <= TTL_SEC) {
            const prev = this.active.get(sid) || 0;
            if (evTs >= prev) {
              this.active.set(sid, evTs);
              this._emit();
            }
          } else if (kind === "bye" && sid !== this.sid) {
            const prev = this.active.get(sid);
            if (prev != null && evTs >= prev) {
              this.active.delete(sid);
              this._emit();
            }
          }
        } catch {
          // Ignore malformed event
        }
      };
    } catch {
      // Ignore SSE errors
    }
  }
}
