// Shared Microsoft World's Edge & utility helpers for Cloudflare Pages Functions (Web Standard APIs only)

export const API_BASE = "https://aoe-api.worldsedgelink.com";
export const DRIVE_FOLDER_ID = "1-4Conqmq9qznWusdgCvXZvBwrs4qn0vR";
export const DRIVE_FOLDER_URL = `https://drive.google.com/drive/folders/${DRIVE_FOLDER_ID}`;

export const VALID_VERSIONS = new Set(["age1", "age2", "age3", "age4"]);

export const STEAM_APPIDS = {
  age1: "1017900",
  age2: "813780",
  age3: "933110",
  age4: "1466860",
};

export const JOIN_SCHEMES = {
  age1: "aoe1de",
  age2: "aoe2de",
  age3: "aoe3de",
  age4: "aoe4de",
};

export const MATCH_TO_LB = {
  age1: { 9: 1, 10: 2, 11: 3, 12: 4, 0: 2 },
  age2: { 6: 3, 7: 4, 8: 4, 9: 4, 0: 4 },
  age3: { 0: 1, 1: 1, 2: 2 },
  age4: { 0: 17, 1: 17, 2: 18 },
};

export const DEFAULT_LB_ORDER = {
  age1: [2, 1, 4, 3],
  age2: [4, 3, 0, 2, 1, 14, 13],
  age3: [1, 2, 3, 4],
  age4: [17, 18, 0],
};

export const RANK_LEADERBOARD_IDS = {
  age1: { solo: 1, team: 2 },
  age2: { solo: 3, team: 4 },
  age3: { solo: 1, team: 2 },
  age4: { solo: 17, team: 18 },
};

export const TWITCH_SLUGS = {
  age1: "age-of-empires",
  age2: "age-of-empires-ii",
  age3: "age-of-empires-iii",
  age4: "age-of-empires-iv",
};

const CJK_RE = /[\u3400-\u9fff\uf900-\ufaff]/;

export function jsonResponse(data, { status = 200, cacheSec = 5 } = {}) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": cacheSec > 0 ? `public, max-age=${cacheSec}, s-maxage=${cacheSec}` : "no-store",
  };
  return new Response(JSON.stringify(data), { status, headers });
}

export function cleanVersion(ver) {
  const v = String(ver || "age1").toLowerCase().trim();
  return VALID_VERSIONS.has(v) ? v : "age1";
}

function base64ToBytes(b64) {
  const clean = String(b64 || "").replace(/\s+/g, "");
  if (!clean) return new Uint8Array(0);
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export async function inflateZlibBase64(b64) {
  if (!b64) return new Uint8Array(0);
  try {
    const compressed = base64ToBytes(b64);
    if (!compressed.length) return new Uint8Array(0);
    const ds = new DecompressionStream("deflate");
    const writer = ds.writable.getWriter();
    writer.write(compressed);
    writer.close();
    const buf = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return new Uint8Array(0);
  }
}

function bytesToUtf8(bytes) {
  if (!bytes || !bytes.length) return "";
  let end = bytes.length;
  while (end > 0 && bytes[end - 1] === 0) end--;
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes.subarray(0, end));
}

function prettyMapName(name) {
  let s = String(name || "").trim();
  if (!s || s.startsWith("#")) return "";
  for (const prefix of ["set_", "rm_", "rms_"]) {
    if (s.toLowerCase().startsWith(prefix)) {
      s = s.slice(prefix.length);
    }
  }
  s = s.replace(/\.(rms2?|scx|aoe2scenario)$/i, "");
  return s.replace(/_/g, " ").trim();
}

export async function decodeAge1Options(b64) {
  const raw = await inflateZlibBase64(b64);
  if (!raw.length) return {};
  try {
    const obj = JSON.parse(bytesToUtf8(raw));
    const odRaw = obj?.optionsdata;
    let od;
    if (Array.isArray(odRaw)) {
      od = new Uint8Array(odRaw);
    } else if (typeof odRaw === "string") {
      od = base64ToBytes(odRaw);
    } else {
      return {};
    }
    if (od.length < 184) return {};
    const dv = new DataView(od.buffer, od.byteOffset, od.byteLength);
    const speed = Math.round(dv.getFloat32(42 * 4, true) * 100) / 100;
    return {
      map_id: dv.getInt32(44 * 4, true),
      size_id: dv.getInt32(43 * 4, true),
      map_dim: dv.getInt32(35 * 4, true),
      speed,
    };
  } catch {
    return {};
  }
}

export async function decodeAge2Options(b64) {
  const rawOuter = await inflateZlibBase64(b64);
  if (!rawOuter.length) return {};
  try {
    const outer = JSON.parse(bytesToUtf8(rawOuter));
    const raw = typeof outer === "string" ? base64ToBytes(outer) : rawOuter;
    const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    const out = {};
    let i = raw.length > 5 ? 1 : 0;
    const n = raw.length;
    while (i + 4 <= n) {
      const ln = dv.getUint32(i, true);
      i += 4;
      if (ln <= 0 || i + ln > n) break;
      let piece = "";
      for (let j = 0; j < ln; j++) {
        piece += String.fromCharCode(raw[i + j]);
      }
      i += ln;
      const idx = piece.indexOf(":");
      if (idx >= 0) {
        out[piece.slice(0, idx).trim()] = piece.slice(idx + 1).trim();
      }
    }
    return out;
  } catch {
    return {};
  }
}

export async function decodeJsonOptions(b64) {
  const raw = await inflateZlibBase64(b64);
  if (!raw.length) return {};
  const txt = bytesToUtf8(raw).trim();
  try {
    const obj = JSON.parse(txt);
    if (obj && typeof obj === "object") return obj;
  } catch {
    // Fault-tolerant regex fallback for AoE4 invalid UTF-8 bytes
  }
  const out = {};
  for (const key of ["mapName", "localizedMapName", "mGameFilename", "mGameSpeed"]) {
    const mStr = txt.match(new RegExp(`"${key}"\\s*:\\s*"([^"]*)"`));
    if (mStr) {
      out[key] = mStr[1];
    } else {
      const mNum = txt.match(new RegExp(`"${key}"\\s*:\\s*(\\d+)`));
      if (mNum) out[key] = Number(mNum[1]);
    }
  }
  return out;
}

export async function decodeSlots(b64) {
  const raw = await inflateZlibBase64(b64);
  if (!raw.length) return [];
  try {
    const txt = bytesToUtf8(raw);
    const idx = txt.indexOf("[");
    if (idx < 0) return [];
    const slots = JSON.parse(txt.slice(idx));
    return Array.isArray(slots) ? slots : [];
  } catch {
    return [];
  }
}

async function extractLobbyMeta(title, match) {
  const optB64 = match.options;
  const rawMap = String(match.mapname || "").trim();

  if (title === "age1") {
    const opts = await decodeAge1Options(optB64);
    return { map_raw: "", size_raw: "", speed_val: opts.speed ?? null, opts };
  }

  if (title === "age2") {
    const a2 = await decodeAge2Options(optB64);
    const custom = prettyMapName(a2["11"] || "");
    const mapText = custom || prettyMapName(rawMap) || rawMap || "-";
    const sizeByDim = {
      "120": "Tiny",
      "144": "Small",
      "168": "Medium",
      "200": "Normal",
      "220": "Large",
      "240": "Giant",
      "480": "Ludicrous",
    };
    const sizeText = sizeByDim[a2["8"] || ""] || "-";
    const speedMap = { "0": 1.0, "1": 1.5, "2": 1.7, "3": 2.0 };
    const speedVal = speedMap[a2["13"] || ""] ?? null;
    return { map_raw: mapText, size_raw: sizeText, speed_val: speedVal, opts: { speed: speedVal } };
  }

  if (title === "age3") {
    const opts = await decodeJsonOptions(optB64);
    const fname = prettyMapName(opts.mGameFilename || "");
    const mapText = fname || prettyMapName(rawMap) || rawMap || "-";
    const spTable = { 0: 0.75, 1: 1.0, 2: 1.5, 3: 2.0 };
    const speedVal = typeof opts.mGameSpeed === "number" ? (spTable[opts.mGameSpeed] ?? null) : null;
    return { map_raw: mapText, size_raw: "-", speed_val: speedVal, opts };
  }

  // age4 — filter out any Chinese localizedMapName
  const opts = await decodeJsonOptions(optB64);
  let locName = String(opts.localizedMapName || "").trim();
  const mName = String(opts.mapName || "").trim();
  if (locName && CJK_RE.test(locName)) locName = "";
  const mapText = locName || prettyMapName(mName) || prettyMapName(rawMap) || "-";
  return { map_raw: mapText, size_raw: "-", speed_val: null, opts };
}

export function extractSteamId(rawName) {
  const s = String(rawName || "");
  return s.startsWith("/steam/") ? s.slice(7) : "";
}

function normSteamLobby(val) {
  const s = String(val || "").trim();
  return /^\d+$/.test(s) && s !== "0" ? s : "";
}

function teamDisplay(teamId) {
  const tid = Number(teamId);
  if (!Number.isFinite(tid) || tid <= 0 || tid > 8) return "-";
  return String(tid);
}

export async function fetchWorldsEdgeJson(pathAndQuery) {
  const res = await fetch(`${API_BASE}${pathAndQuery}`, {
    headers: {
      Accept: "application/json",
      "User-Agent": "AoEDE-Web-Lobby-Browser/1.6.7",
    },
  });
  if (!res.ok) {
    throw new Error(`Microsoft API HTTP ${res.status}`);
  }
  return res.json();
}

export function parseStatResponse(data, outMap) {
  if (!data || typeof data !== "object") return;
  const g2p = new Map();
  for (const g of data.statGroups || []) {
    const gid = g.id;
    for (const mem of g.members || []) {
      if (mem.profile_id == null) continue;
      const pid = Number(mem.profile_id);
      if (gid != null) g2p.set(Number(gid), pid);
      const rawName = String(mem.name || "");
      let rec = outMap.get(pid);
      if (!rec) {
        rec = {
          profile_id: pid,
          alias: String(mem.alias || "").trim(),
          raw_name: rawName,
          steam: extractSteamId(rawName),
          country: String(mem.country || ""),
          clan: String(mem.clanlist_name || ""),
          boards: {},
        };
        outMap.set(pid, rec);
      }
      if (mem.alias) rec.alias = String(mem.alias).trim();
      if (rawName) {
        rec.raw_name = rawName;
        rec.steam = extractSteamId(rawName);
      }
      if (mem.country) rec.country = String(mem.country);
      if (mem.clanlist_name) rec.clan = String(mem.clanlist_name);
    }
  }
  for (const st of data.leaderboardStats || []) {
    const gid = st.statgroup_id;
    const pid = gid != null ? g2p.get(Number(gid)) : null;
    if (pid == null) continue;
    const rec = outMap.get(pid);
    if (!rec) continue;
    const lbId = Number(st.leaderboard_id || 0);
    rec.boards[lbId] = {
      rating: Number(st.rating || 0),
      wins: Number(st.wins || 0),
      losses: Number(st.losses || 0),
      rank: Number(st.rank ?? -1),
      highestrating: Number(st.highestrating || 0),
      lastmatch: Number(st.lastmatchdate || 0),
    };
  }
}

export async function fetchStatsBatched(profileIds, title = "age1") {
  const unique = Array.from(new Set(profileIds.map((x) => Number(x)).filter((x) => x > 0)));
  if (!unique.length) return new Map();

  const chunks = [];
  for (let i = 0; i < unique.length; i += 60) {
    chunks.push(unique.slice(i, i + 60));
  }

  const results = await Promise.all(
    chunks.map(async (chunk) => {
      try {
        const idsParam = encodeURIComponent(JSON.stringify(chunk));
        return await fetchWorldsEdgeJson(
          `/community/leaderboard/getPersonalStat?title=${encodeURIComponent(title)}&profile_ids=${idsParam}`
        );
      } catch {
        return null;
      }
    })
  );

  const outMap = new Map();
  for (const res of results) {
    if (res) parseStatResponse(res, outMap);
  }
  return outMap;
}

export function pickBestBoard(boards, prefLb, title) {
  if (!boards) return null;
  const keys = Object.keys(boards);
  if (!keys.length) return null;
  if (boards[prefLb] && boards[prefLb].rating > 0) return boards[prefLb];
  for (const lbId of DEFAULT_LB_ORDER[title] || [2, 1, 4, 3]) {
    if (boards[lbId] && boards[lbId].rating > 0) return boards[lbId];
  }
  let best = null;
  for (const k of keys) {
    const b = boards[k];
    if (!best) {
      best = b;
    } else {
      const gCur = (b.wins || 0) + (b.losses || 0);
      const gBest = (best.wins || 0) + (best.losses || 0);
      if (gCur > gBest || (gCur === gBest && (b.rating || 0) > (best.rating || 0))) {
        best = b;
      }
    }
  }
  return best;
}

export async function buildLobbies(payload, title) {
  const avatars = new Map();
  for (const av of payload.avatars || []) {
    if (av.profile_id != null) avatars.set(Number(av.profile_id), av);
  }

  const lbMap = MATCH_TO_LB[title] || {};
  const matches = payload.matches || [];

  const lobbies = await Promise.all(
    matches.map(async (m) => {
      const [meta, slots] = await Promise.all([
        extractLobbyMeta(title, m),
        decodeSlots(m.slotinfo),
      ]);
      const maxp = Math.max(1, Number(m.maxplayers || 8));
      const players = [];
      const seenPid = new Set();

      for (let idx = 0; idx < slots.length; idx++) {
        const s = slots[idx];
        if (!s || typeof s !== "object") continue;
        let pidRaw = s["profileInfo.id"];
        if (pidRaw == null && s.profileInfo && typeof s.profileInfo === "object") {
          pidRaw = s.profileInfo.id;
        }
        const pid = Number(pidRaw ?? -1);
        if (!Number.isFinite(pid) || pid <= 0 || seenPid.has(pid)) continue;
        seenPid.add(pid);

        const av = avatars.get(pid) || {};
        const rawName = String(av.name || "");
        const alias = String(av.alias || "").trim() || `#${pid}`;
        const station = Number(s.stationID);
        // Use exact 1-based slotinfo array index as the true in-game lobby slot (1..8).
        // stationID is only a monotonic join counter and scrambles slots when players leave/rejoin.
        const seat = idx + 1;

        players.push({
          seat,
          station_id: Number.isFinite(station) ? station : -1,
          profile_id: pid,
          alias,
          raw_name: rawName,
          steam: extractSteamId(rawName),
          country: String(av.country || ""),
          clan: String(av.clanlist_name || ""),
          level: Number(av.level || 0),
          civ_id: s.raceID ?? null,
          team: teamDisplay(s.teamID),
          ready: Boolean(s.isReady),
          rating: null,
          wins: 0,
          losses: 0,
          rank: -1,
          boards: {},
        });
      }

      if (!players.length) {
        const members = m.matchmembers || [];
        for (let idx = 0; idx < members.length; idx++) {
          const mm = members[idx];
          const pid = Number(typeof mm === "object" ? mm.profile_id : mm);
          if (!Number.isFinite(pid) || pid <= 0 || seenPid.has(pid)) continue;
          seenPid.add(pid);
          const av = avatars.get(pid) || {};
          const rawName = String(av.name || "");
          players.push({
            seat: idx + 1,
            profile_id: pid,
            alias: String(av.alias || "").trim() || `#${pid}`,
            raw_name: rawName,
            steam: extractSteamId(rawName),
            country: String(av.country || ""),
            clan: String(av.clanlist_name || ""),
            level: Number(av.level || 0),
            civ_id: null,
            team: "-",
            ready: false,
            rating: null,
            wins: 0,
            losses: 0,
            rank: -1,
            boards: {},
          });
        }
      }

      players.sort((a, b) => a.seat - b.seat);

      let hostName = "-";
      if (m.host_profile_id != null) {
        const hav = avatars.get(Number(m.host_profile_id)) || {};
        hostName = String(hav.alias || "").trim() || (players[0]?.alias ?? `#${m.host_profile_id}`);
      } else if (players.length) {
        hostName = players[0].alias;
      }

      const mt = Number(m.matchtype_id || 0);
      const prefLb = lbMap[mt] ?? (DEFAULT_LB_ORDER[title]?.[0] || 2);
      const steamLobby = normSteamLobby(m.steamlobbyid);
      const appId = STEAM_APPIDS[title] || "1017900";
      const scheme = JOIN_SCHEMES[title] || "aoe1de";
      const joinUrl = steamLobby
        ? `steam://joinlobby/${appId}/${steamLobby}`
        : `${scheme}://0/${m.id || ""}`;

      return {
        id: String(m.id || ""),
        version: title,
        steam_lobby: steamLobby,
        join_url: joinUrl,
        name: String(m.description || "").trim(),
        host: hostName,
        cur: players.length,
        max: maxp,
        password: Boolean(m.passwordprotected),
        matchtype: mt,
        lb: prefLb,
        region: String(m.relayserver_region || ""),
        map_raw: meta.map_raw,
        size_raw: meta.size_raw,
        speed_val: meta.speed_val,
        opts: meta.opts,
        players,
        avg_rating: null,
      };
    })
  );

  return lobbies;
}

export function applyStatsToLobbies(lobbies, statsMap) {
  for (const lobby of lobbies) {
    const title = lobby.version || "age1";
    const prefLb = Number(lobby.lb || 2);
    const ratings = [];
    for (const p of lobby.players || []) {
      const info = statsMap.get(Number(p.profile_id));
      if (!info) continue;
      if (info.alias) p.alias = info.alias;
      if (info.raw_name) p.raw_name = info.raw_name;
      if (info.steam) p.steam = info.steam;
      if (info.country) p.country = info.country;
      if (info.clan) p.clan = info.clan;
      p.boards = info.boards || {};
      const best = pickBestBoard(p.boards, prefLb, title);
      if (best) {
        p.rating = best.rating > 0 ? best.rating : null;
        p.wins = best.wins || 0;
        p.losses = best.losses || 0;
        p.rank = best.rank ?? -1;
        if (p.rating) ratings.push(p.rating);
      }
    }
    lobby.avg_rating = ratings.length
      ? Math.round(ratings.reduce((a, b) => a + b, 0) / ratings.length)
      : null;
  }
}
