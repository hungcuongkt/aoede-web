import {
  cleanVersion,
  fetchStatsBatched,
  fetchWorldsEdgeJson,
  jsonResponse,
  parseStatResponse,
  pickBestBoard,
} from "./_shared.js";

async function fetchRecentMatches(profileId, title) {
  try {
    const idsParam = encodeURIComponent(JSON.stringify([Number(profileId)]));
    const data = await fetchWorldsEdgeJson(
      `/community/leaderboard/getRecentMatchHistory?title=${encodeURIComponent(title)}&profile_ids=${idsParam}`
    );
    const matches = (data.matchHistoryStats || []).slice();
    matches.sort(
      (a, b) =>
        Number(b.completiontime || b.startgametime || 0) -
        Number(a.completiontime || a.startgametime || 0)
    );
    return matches.slice(0, 8).map((m) => {
      let result = null;
      for (const r of m.matchhistoryreportresults || []) {
        if (Number(r.profile_id || 0) === Number(profileId)) {
          result = r.resulttype;
          break;
        }
      }
      return {
        id: m.id,
        description: String(m.description || "").trim(),
        completiontime: Number(m.completiontime || m.startgametime || 0),
        matchtype_id: Number(m.matchtype_id || 0),
        result,
      };
    });
  } catch {
    return [];
  }
}

export async function onRequestGet(context) {
  try {
    const url = new URL(context.request.url);
    const title = cleanVersion(url.searchParams.get("ver"));
    const pidParam = Number(url.searchParams.get("pid") || 0);
    const q = String(url.searchParams.get("q") || "").trim();

    if (pidParam > 0) {
      const [statsMap, recent] = await Promise.all([
        fetchStatsBatched([pidParam], title),
        fetchRecentMatches(pidParam, title),
      ]);
      const info = statsMap.get(pidParam) || null;
      return jsonResponse({ profile_id: pidParam, info, recent }, { cacheSec: 20 });
    }

    if (!q) {
      return jsonResponse({ results: [] }, { cacheSec: 0 });
    }

    const foundMap = new Map();
    if (/^\d+$/.test(q)) {
      const statsMap = await fetchStatsBatched([Number(q)], title);
      for (const [k, v] of statsMap.entries()) foundMap.set(k, v);
    }

    try {
      const aliasParam = encodeURIComponent(JSON.stringify([q]));
      const data = await fetchWorldsEdgeJson(
        `/community/leaderboard/getPersonalStat?title=${encodeURIComponent(title)}&aliases=${aliasParam}`
      );
      parseStatResponse(data, foundMap);
    } catch {
      // Ignore alias lookup failure
    }

    const results = Array.from(foundMap.values()).map((info) => {
      const best = pickBestBoard(info.boards || {}, 2, title);
      return {
        ...info,
        rating: best && best.rating > 0 ? best.rating : null,
        wins: best ? best.wins || 0 : 0,
        losses: best ? best.losses || 0 : 0,
      };
    });

    results.sort((a, b) => (b.rating || 0) - (a.rating || 0) || (b.wins || 0) - (a.wins || 0));

    let recent = [];
    if (results.length === 1) {
      recent = await fetchRecentMatches(results[0].profile_id, title);
      results[0].recent_matches = recent;
    }

    return jsonResponse({ q, results }, { cacheSec: 20 });
  } catch (err) {
    return jsonResponse({ error: String(err?.message || err) }, { status: 502, cacheSec: 0 });
  }
}
