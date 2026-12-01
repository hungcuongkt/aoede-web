// 1:1 port of smart team balancer:
// - 4v4 (8p): Exact rank rule Team 1 = {#1, #5, #6, #8} vs Team 2 = {#2, #3, #4, #7}
// - 3v3 (6p): Team 1 = {#1, #4, #6} vs Team 2 = {#2, #3, #5}
// - 2v2 (4p): Team 1 = {#1, #4} vs Team 2 = {#2, #3}
// Team 1 ALWAYS holds the highest-ELO player (#1).

function calcFairness(s1, s2) {
  const hi = Math.max(s1, s2, 1);
  const diff = Math.abs(s1 - s2);
  return Math.max(0, Math.min(100, Math.round((1 - diff / hi) * 100)));
}

export function formatGroupChat(pattern, team1Sum, team2Sum, diff, hasBindings = false, vsText = "") {
  const vsPart = vsText ? ` (${vsText})` : "";
  let text = `${pattern}${vsPart} Team1:${team1Sum} Team2:${team2Sum} Diff:${diff}`;
  if (hasBindings) text += " [Binding]";
  text += " | GLHF ! no cry no blame GG | https://aoe1de.pages.dev";
  return text;
}

function combinations(arr, k) {
  const result = [];
  function backtrack(start, chosen) {
    if (chosen.length === k) {
      result.push(chosen.slice());
      return;
    }
    for (let i = start; i <= arr.length - (k - chosen.length); i++) {
      chosen.push(arr[i]);
      backtrack(i + 1, chosen);
      chosen.pop();
    }
  }
  backtrack(0, []);
  return result;
}

function cmpTuple(a, b) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] < b[i]) return -1;
    if (a[i] > b[i]) return 1;
  }
  return a.length - b.length;
}

export function effectiveRating(player, mode = "elo") {
  const base = Number(player?.rating);
  if (!Number.isFinite(base) || base <= 0) return 0;
  if (mode !== "skill") return Math.round(base);
  const wins = Number(player?.wins || 0);
  const losses = Number(player?.losses || 0);
  const games = wins + losses;
  if (games <= 0) return Math.round(base);
  const wr = (wins / games) * 100;
  const confidence = Math.min(1, games / 20);
  const mult = Math.max(0.9, Math.min(1.1, 1 + ((wr - 50) / 500) * confidence));
  return Math.max(1, Math.round(base * mult));
}

function rankRuleTeam1Set(sortedIdx) {
  const n = sortedIdx.length;
  if (n === 8) return new Set([sortedIdx[0], sortedIdx[4], sortedIdx[5], sortedIdx[7]]);
  if (n === 6) return new Set([sortedIdx[0], sortedIdx[3], sortedIdx[5]]);
  if (n === 4) return new Set([sortedIdx[0], sortedIdx[3]]);
  if (n === 2) return new Set([sortedIdx[0]]);
  return null;
}

function setsEqual(a, b) {
  if (!a || !b || a.size !== b.size) return false;
  for (const x of a) {
    if (!b.has(x)) return false;
  }
  return true;
}

export function solveGroupsOptions(players, bindings = [], maxOptions = 3, mode = "elo") {
  const n = players.length;
  if (n < 2 || n % 2 !== 0) return [];

  // Always preserve exact top-to-bottom in-game lobby slot order (Slot 1..8)
  const orderedPlayers = players
    .map((p, idx) => ({ p, idx, seat: Number(p?.seat) || idx + 1 }))
    .sort((a, b) => a.seat - b.seat || a.idx - b.idx)
    .map((x) => x.p);
  const slotNums = orderedPlayers.map((p, i) => Number(p?.seat) || i + 1);

  const ratings = [];
  for (const p of orderedPlayers) {
    const r = effectiveRating(p, mode);
    if (r <= 0) return [];
    ratings.push(r);
  }

  const half = n / 2;
  const indexOf = new Map();
  orderedPlayers.forEach((p, idx) => {
    if (p.profile_id) indexOf.set(Number(p.profile_id), idx);
  });

  const constraints = [];
  for (const [a, b, kind] of bindings) {
    const ia = indexOf.get(Number(a));
    const ib = indexOf.get(Number(b));
    if (ia != null && ib != null && ia !== ib) constraints.push([ia, ib, kind]);
  }

  const sortedIdx = Array.from({ length: n }, (_, i) => i).sort(
    (a, b) => ratings[b] - ratings[a] || a - b
  );
  const rankOf = new Map();
  sortedIdx.forEach((idx, pos) => rankOf.set(idx, pos + 1)); // 1-based rank (#1..#n)

  const top1Idx = sortedIdx[0];
  const top1Gap = ratings[sortedIdx[0]] - ratings[sortedIdx[1]];
  const superCarryMode = n >= 4 && top1Gap > 350;
  const low2Idx = n >= 4 ? sortedIdx[n - 2] : -1;
  const low1Idx = sortedIdx[n - 1];

  const tierPairs = [];
  for (let t = 0; t < half; t++) {
    tierPairs.push([sortedIdx[2 * t], sortedIdx[2 * t + 1]]);
  }

  const idealT1 = rankRuleTeam1Set(sortedIdx);
  const hasBindings = constraints.length > 0;
  const otherPool = Array.from({ length: n }, (_, i) => i).filter((i) => i !== top1Idx);
  const rawCandidates = [];

  for (const rest of combinations(otherPool, half - 1)) {
    const team1Set = new Set([top1Idx, ...rest]);

    let valid = true;
    for (const [ia, ib, kind] of constraints) {
      const same = team1Set.has(ia) === team1Set.has(ib);
      if ((kind === "ally" && !same) || (kind === "enemy" && same)) {
        valid = false;
        break;
      }
    }
    if (!valid) continue;

    let tierViolations = 0;
    for (const [ia, ib] of tierPairs) {
      if (team1Set.has(ia) === team1Set.has(ib)) tierViolations++;
    }

    let s1 = 0;
    let s2 = 0;
    const teams = [];
    for (let i = 0; i < n; i++) {
      if (team1Set.has(i)) {
        s1 += ratings[i];
        teams.push(1);
      } else {
        s2 += ratings[i];
        teams.push(2);
      }
    }

    const diff = Math.abs(s1 - s2);
    const digits = teams.join("");
    const pattern = n >= 6 ? digits.match(/.{1,4}/g).join(" ") : digits;
    const t1Seats = teams.map((t, i) => (t === 1 ? String(slotNums[i]) : "")).join("");
    const t2Seats = teams.map((t, i) => (t === 2 ? String(slotNums[i]) : "")).join("");
    const vsText = `${t1Seats} vs ${t2Seats}`;

    const pairsDetail = tierPairs.map(([ia, ib], idx) => {
      const in1A = team1Set.has(ia);
      const in1B = team1Set.has(ib);
      if (in1A !== in1B) {
        const pt1 = in1A ? orderedPlayers[ia] : orderedPlayers[ib];
        const pt2 = in1A ? orderedPlayers[ib] : orderedPlayers[ia];
        return {
          tier: idx + 1,
          t1: pt1,
          t2: pt2,
          same_team: false,
          pair_diff: Math.abs(Number(pt1.rating) - Number(pt2.rating)),
        };
      }
      return {
        tier: idx + 1,
        t1: orderedPlayers[ia],
        t2: orderedPlayers[ib],
        same_team: true,
        team: in1A ? 1 : 2,
        pair_diff: Math.abs(ratings[ia] - ratings[ib]),
      };
    });

    const isExactRule = setsEqual(team1Set, idealT1);
    const bottom2Split = n >= 4 && team1Set.has(low1Idx) !== team1Set.has(low2Idx);
    const top1WithLowest = team1Set.has(low1Idx);

    const team1Players = orderedPlayers
      .map((p, i) => ({ tier: rankOf.get(i), slot: slotNums[i], player: p, eff: ratings[i], t: teams[i] }))
      .filter((x) => x.t === 1)
      .sort((a, b) => a.tier - b.tier);

    const team2Players = orderedPlayers
      .map((p, i) => ({ tier: rankOf.get(i), slot: slotNums[i], player: p, eff: ratings[i], t: teams[i] }))
      .filter((x) => x.t === 2)
      .sort((a, b) => a.tier - b.tier);

    const rankRuleInfo = {
      is_exact: isExactRule,
      t1_ranks: team1Players.map((x) => x.tier),
      t2_ranks: team2Players.map((x) => x.tier),
      t1_members: team1Players.map((x) => ({ rank: x.tier, slot: x.slot, player: x.player })),
      t2_members: team2Players.map((x) => ({ rank: x.tier, slot: x.slot, player: x.player })),
    };

    rawCandidates.push({
      mode,
      pattern,
      pattern_compact: digits,
      vs_text: vsText,
      team1_sum: s1,
      team2_sum: s2,
      diff,
      fairness: calcFairness(s1, s2),
      teams,
      tier_violations: tierViolations,
      pairs: pairsDetail,
      top1_gap: top1Gap,
      super_carry_mode: superCarryMode,
      is_exact_rule: isExactRule,
      bottom2_split: bottom2Split,
      top1_with_lowest: top1WithLowest,
      rank_rule_info: rankRuleInfo,
      carry_match: null,
      carry_two_match: null,
      team1_players: team1Players,
      team2_players: team2Players,
      has_bindings: hasBindings,
      chat_text: formatGroupChat(pattern, s1, s2, diff, hasBindings, vsText),
    });
  }

  if (!rawCandidates.length) return [];

  function sortKey(opt) {
    if (superCarryMode) {
      const prio = opt.is_exact_rule ? 0 : opt.bottom2_split ? 1 : 2;
      return [prio, opt.diff, opt.top1_with_lowest ? 0 : 1, opt.tier_violations, opt.pattern_compact];
    }
    // Top 1 - Top 2 <= 350 ELO: pair-by-pair (#1 vs #2, #3 vs #4, #5 vs #6, #7 vs #8)
    return [opt.tier_violations, opt.diff, opt.pattern_compact];
  }

  rawCandidates.sort((a, b) => cmpTuple(sortKey(a), sortKey(b)));

  return rawCandidates.slice(0, Math.max(1, maxOptions)).map((opt, idx) => {
    if (superCarryMode && opt.is_exact_rule && n >= 4) {
      opt.strategy = "rank_rule";
    } else if (opt.tier_violations === 0) {
      opt.strategy = "pairs";
    } else {
      opt.strategy = "balanced";
    }
    opt.option_index = idx + 1;
    return opt;
  });
}
