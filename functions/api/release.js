import { jsonResponse } from "./_shared.js";

const GITHUB_REPO = "hungcuongkt/aoede-web";
const RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases`;
const MOD_RELEASE_URL = `https://github.com/${GITHUB_REPO}/releases/tag/mod-pack`;
const GITHUB_ATOM_URL = `https://github.com/${GITHUB_REPO}/releases.atom`;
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

async function fetchFromAtom() {
  const res = await fetch(GITHUB_ATOM_URL, {
    headers: { "User-Agent": "Mozilla/5.0 (AoEDE-Web-App)" },
  });
  if (!res.ok) return null;
  const xml = await res.text();
  const matches = [...xml.matchAll(/releases\/tag\/([A-Za-z0-9._-]+)/g)];
  const list = [];
  const seen = new Set();
  for (const m of matches) {
    const tag = m[1];
    if (seen.has(tag)) continue;
    seen.add(tag);
    const vt = parseVer(tag);
    if (!vt) continue;
    list.push({ vt, tag });
  }
  if (!list.length) return null;
  list.sort((a, b) => cmpVer(b.vt, a.vt));
  const best = list[0];
  const ver = best.vt.join(".");
  const relUrl = `${RELEASES_URL}/tag/${best.tag}`;
  const filename = `AoEDE-Lobby-Browser-v${ver}.exe`;
  return {
    releases_url: RELEASES_URL,
    release_url: relUrl,
    folder_url: relUrl,
    latest_version: ver,
    filename,
    download_url: `${RELEASES_URL}/download/${best.tag}/${filename}`,
    changelog: "",
    mod_url: MOD_RELEASE_URL,
  };
}

async function fetchFromApi() {
  const res = await fetch(GITHUB_API_RELEASES, {
    headers: {
      "User-Agent": "AoEDE-Web-App/1.7.9",
      Accept: "application/vnd.github+json",
    },
  });
  if (!res.ok) return null;
  const releases = await res.json();
  if (!Array.isArray(releases)) return null;

  const list = [];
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
  if (!list.length) return null;
  list.sort((a, b) => cmpVer(b.vt, a.vt));
  const top = list[0];
  return {
    releases_url: RELEASES_URL,
    release_url: top.relUrl,
    folder_url: top.relUrl,
    latest_version: top.vt.join("."),
    filename: top.name,
    download_url: top.dlUrl,
    changelog: top.changelog,
    mod_url: MOD_RELEASE_URL,
  };
}

export async function onRequestGet() {
  try {
    // Use public releases.atom first (zero GitHub API rate limit on Cloudflare Workers),
    // falling back to GitHub REST API if needed.
    const data = (await fetchFromAtom()) || (await fetchFromApi());
    if (data) {
      return jsonResponse(data, { cacheSec: 300 });
    }
  } catch {
    // Fall through to safe default
  }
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
