import {
  applyStatsToLobbies,
  buildLobbies,
  cleanVersion,
  fetchStatsBatched,
  fetchWorldsEdgeJson,
  jsonResponse,
} from "./_shared.js";

export async function onRequestGet(context) {
  try {
    const url = new URL(context.request.url);
    const title = cleanVersion(url.searchParams.get("ver"));
    const payload = await fetchWorldsEdgeJson(
      `/community/advertisement/findAdvertisements?title=${encodeURIComponent(title)}`
    );
    const lobbies = await buildLobbies(payload, title);

    const pids = [];
    for (const r of lobbies) {
      for (const p of r.players || []) {
        if (p.profile_id > 0) pids.push(p.profile_id);
      }
    }

    if (pids.length) {
      const statsMap = await fetchStatsBatched(pids, title);
      applyStatsToLobbies(lobbies, statsMap);
    }

    return jsonResponse(
      {
        version: title,
        fetched_at: Date.now(),
        lobbies,
      },
      { cacheSec: 5 }
    );
  } catch (err) {
    return jsonResponse({ error: String(err?.message || err) }, { status: 502, cacheSec: 0 });
  }
}
