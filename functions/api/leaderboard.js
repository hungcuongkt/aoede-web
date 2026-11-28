import {
  RANK_LEADERBOARD_IDS,
  cleanVersion,
  extractSteamId,
  fetchWorldsEdgeJson,
  jsonResponse,
} from "./_shared.js";

export async function onRequestGet(context) {
  try {
    const url = new URL(context.request.url);
    const title = cleanVersion(url.searchParams.get("ver"));
    const mode = url.searchParams.get("mode") === "solo" ? "solo" : "team";
    const start = Math.max(1, Number(url.searchParams.get("start") || 1));
    const count = Math.max(1, Math.min(200, Number(url.searchParams.get("count") || 100)));

    const lbId = (RANK_LEADERBOARD_IDS[title] || RANK_LEADERBOARD_IDS.age1)[mode] || 2;
    const data = await fetchWorldsEdgeJson(
      `/community/leaderboard/getLeaderBoard2?title=${encodeURIComponent(title)}&leaderboard_id=${lbId}&start=${start}&count=${count}&sortBy=1`
    );

    const groupMember = new Map();
    for (const g of data.statGroups || []) {
      const members = g.members || [];
      if (g.id != null && members.length) {
        groupMember.set(Number(g.id), members[0]);
      }
    }

    const rows = [];
    for (const st of data.leaderboardStats || []) {
      const mem = st.statgroup_id != null ? groupMember.get(Number(st.statgroup_id)) : null;
      if (!mem) continue;
      const pid = Number(mem.profile_id || 0);
      const rawName = String(mem.name || "");
      const wins = Number(st.wins || 0);
      const losses = Number(st.losses || 0);
      const total = wins + losses;
      rows.push({
        rank: Number(st.rank || 0),
        profile_id: pid,
        alias: String(mem.alias || "").trim() || `#${pid}`,
        raw_name: rawName,
        steam: extractSteamId(rawName),
        country: String(mem.country || ""),
        clan: String(mem.clanlist_name || ""),
        rating: Number(st.rating || 0),
        highestrating: Number(st.highestrating || 0),
        wins,
        losses,
        winrate: total > 0 ? Math.round((wins / total) * 1000) / 10 : 0,
        streak: Number(st.streak || 0),
        lastmatch: Number(st.lastmatchdate || 0),
        leaderboard_id: lbId,
      });
    }

    rows.sort((a, b) => (a.rank || 999999) - (b.rank || 999999) || b.rating - a.rating);

    return jsonResponse(
      {
        title,
        mode,
        leaderboard_id: lbId,
        start,
        count,
        total: Number(data.rankTotal || rows.length),
        rows,
      },
      { cacheSec: 45 }
    );
  } catch (err) {
    return jsonResponse({ error: String(err?.message || err) }, { status: 502, cacheSec: 0 });
  }
}
