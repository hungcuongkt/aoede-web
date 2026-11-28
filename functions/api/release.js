import { DRIVE_FOLDER_ID, DRIVE_FOLDER_URL, jsonResponse } from "./_shared.js";

const DRIVE_LIST_URL = `https://drive.google.com/embeddedfolderview?id=${DRIVE_FOLDER_ID}#list`;
const ENTRY_RE = /id="entry-([a-zA-Z0-9_-]+)".*?flip-entry-title">([^<]+)</gs;
const VER_RE = /(?:^|[^0-9])v?(\d+\.\d+(?:\.\d+)*)(?:[^0-9]|$)/i;

function parseVer(name) {
  const m = String(name || "").match(VER_RE);
  return m ? m[1].split(".").map(Number) : null;
}

function cmpVer(a, b) {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

export async function onRequestGet() {
  try {
    const res = await fetch(DRIVE_LIST_URL, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
    });
    if (!res.ok) throw new Error(`Drive HTTP ${res.status}`);
    const html = await res.text();

    const list = [];
    let m;
    while ((m = ENTRY_RE.exec(html)) !== null) {
      const fid = m[1];
      const name = m[2].replace(/&amp;/g, "&").trim();
      if (!name.toLowerCase().endsWith(".exe")) continue;
      const vt = parseVer(name);
      if (vt) list.push({ vt, fid, name });
    }
    list.sort((a, b) => cmpVer(b.vt, a.vt));
    const top = list[0] || null;

    return jsonResponse(
      {
        folder_url: DRIVE_FOLDER_URL,
        latest_version: top ? top.vt.join(".") : null,
        filename: top ? top.name : null,
        download_url: top
          ? `https://drive.usercontent.google.com/download?id=${top.fid}&export=download&confirm=t`
          : DRIVE_FOLDER_URL,
      },
      { cacheSec: 300 }
    );
  } catch {
    return jsonResponse(
      {
        folder_url: DRIVE_FOLDER_URL,
        latest_version: null,
        filename: null,
        download_url: DRIVE_FOLDER_URL,
      },
      { cacheSec: 60 }
    );
  }
}
