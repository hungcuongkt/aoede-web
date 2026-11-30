import { jsonResponse } from "./_shared.js";

const GITHUB_REPO = "hungcuongkt/aoede-web";
const RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases`;
const MOD_RELEASE_URL = `https://github.com/${GITHUB_REPO}/releases/tag/mod-pack`;
const GITHUB_API_RELEASES = `https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=20`;
const VER_RE = /(?:^|[^0-9])v?(\d+\.\d+(?:\.\d+)*)(?:[^0-9]|$)/i;

function parseVer(text) {
  const m = String(text || "").match(VER_RE);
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
    const res = await fetch(GITHUB_API_RELEASES, {
      headers: {
        "User-Agent": "AoEDE-Web-App/1.7.9",
        Accept: "application/vnd.github+json",
      },
    });
    if (!res.ok) throw new Error(`GitHub HTTP ${res.status}`);
    const releases = await res.json();

    const list = [];
    if (Array.isArray(releases)) {
      for (const rel of releases) {
        if (!rel || rel.draft || rel.prerelease) continue;
        const assets = Array.isArray(rel.assets) ? rel.assets : [];
        for (const asset of assets) {
          const name = String(asset.name || "").trim();
          const dlUrl = String(asset.browser_download_url || "").trim();
          if (!name.toLowerCase().endsWith(".exe") || !dlUrl) continue;
          const vt = parseVer(name) || parseVer(rel.tag_name);
          if (!vt) continue;
          list.push({
            vt,
            name,
            dlUrl,
            relUrl: String(rel.html_url || RELEASES_URL),
            changelog: String(rel.body || "").trim(),
          });
        }
      }
    }

    list.sort((a, b) => cmpVer(b.vt, a.vt));
    const top = list[0] || null;

    return jsonResponse(
      {
        releases_url: RELEASES_URL,
        release_url: top ? top.relUrl : RELEASES_URL,
        folder_url: top ? top.relUrl : RELEASES_URL,
        latest_version: top ? top.vt.join(".") : null,
        filename: top ? top.name : null,
        download_url: top ? top.dlUrl : RELEASES_URL,
        changelog: top ? top.changelog : "",
        mod_url: MOD_RELEASE_URL,
      },
      { cacheSec: 180 }
    );
  } catch {
    return jsonResponse(
      {
        releases_url: RELEASES_URL,
        release_url: RELEASES_URL,
        folder_url: RELEASES_URL,
        latest_version: null,
        filename: null,
        download_url: RELEASES_URL,
        changelog: "",
        mod_url: MOD_RELEASE_URL,
      },
      { cacheSec: 60 }
    );
  }
}
