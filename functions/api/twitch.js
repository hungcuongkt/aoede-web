import { TWITCH_SLUGS, cleanVersion, jsonResponse } from "./_shared.js";

const TWITCH_GQL_URL = "https://gql.twitch.tv/gql";
const TWITCH_WEB_CLIENT_ID = "kimne78kx3ncx6brgo4mv6wki5h1ko";

export async function onRequestGet(context) {
  try {
    const url = new URL(context.request.url);
    const title = cleanVersion(url.searchParams.get("ver"));
    const limit = Math.max(1, Math.min(50, Number(url.searchParams.get("limit") || 30)));
    const slug = TWITCH_SLUGS[title] || "age-of-empires";
    const directoryUrl = `https://www.twitch.tv/directory/category/${slug}`;

    const query = `query { game(slug: "${slug}") { displayName viewersCount streams(first: ${limit}) { edges { node { title viewersCount createdAt language broadcaster { login displayName } } } } } }`;

    const res = await fetch(TWITCH_GQL_URL, {
      method: "POST",
      headers: {
        "Client-ID": TWITCH_WEB_CLIENT_ID,
        "Content-Type": "application/json",
        "User-Agent": "AoEDE-Web-Lobby-Browser/1.6.7",
      },
      body: JSON.stringify({ query }),
    });
    if (!res.ok) {
      throw new Error(`Twitch HTTP ${res.status}`);
    }
    const data = await res.json();
    const game = data?.data?.game || {};
    const edges = game?.streams?.edges || [];

    const streams = [];
    for (const edge of edges) {
      const node = edge?.node || {};
      const bc = node.broadcaster || {};
      const login = String(bc.login || "").trim();
      if (!login) continue;
      streams.push({
        login,
        name: String(bc.displayName || login).trim(),
        url: `https://www.twitch.tv/${login}`,
        title: String(node.title || "").trim(),
        viewers: Number(node.viewersCount || 0),
        language: String(node.language || "-").toUpperCase(),
        created_at: String(node.createdAt || ""),
      });
    }
    streams.sort((a, b) => b.viewers - a.viewers);

    return jsonResponse(
      {
        title,
        slug,
        game_name: String(game.displayName || "Age of Empires"),
        directory_url: directoryUrl,
        total_viewers: Number(game.viewersCount || streams.reduce((s, x) => s + x.viewers, 0)),
        streams,
      },
      { cacheSec: 25 }
    );
  } catch (err) {
    return jsonResponse({ error: String(err?.message || err) }, { status: 502, cacheSec: 0 });
  }
}
