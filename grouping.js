// 1:1 port of smart dual-mode team balancer (Top 1-4 pairs + 1 Strong + 1 Weak vs 2 Mid/High)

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

function analyzeCarryMatch(players, ratings, sortedIdx, rankOf, team1Set) {
  const n = players.length;
  if (n < 4) return null;
  const carry = sortedIdx[0];
  const weakest = sortedIdx[n - 1];
  const carryInT1 = team1Set.has(carry);
  if (team1Set.has(weakest) !== carryInT1) return null;

  const oppMembers = sortedIdx.filter((i) => team1Set.has(i) !== carryInT1);
  if (oppMembers.length < 2) return null;

  const carrySum = ratings[carry] + ratings[weakest];
  let bestKey = null;
  let bestInfo = null;

  for (const [p, q] of combinations(oppMembers, 2)) {
    const rem = sortedIdx.filter((i) => i !== carry && i !== weakest && i !== p && i !== q);
    const remPairsIdx = [];
    for (let t = 0; t < Math.floor(rem.length / 2); t++) {
      remPairsIdx.push([rem[2 * t], rem[2 * t + 1]]);
    }
    let remViolations = 0;
    let remGapSum = 0;
    for (const [a, b] of remPairsIdx) {
      if (team1Set.has(a) === team1Set.has(b)) remViolations++;
      remGapSum += Math.abs(ratings[a] - ratings[b]);
    }
    const oppSum = ratings[p] + ratings[q];
    const coreDiff = Math.abs(carrySum - oppSum);
    const topProx = rankOf.get(p) + rankOf.get(q);

    const key = [remViolations, coreDiff, remGapSum, topProx];
    if (!bestKey || cmpTuple(key, bestKey) < 0) {
      bestKey = key;
      const remPairsDetail = remPairsIdx.map(([a, b], idxP) => {
        const in1A = team1Set.has(a);
        const in1B = team1Set.has(b);
        if (in1A !== in1B) {
          const pa = in1A ? players[a] : players[b];
          const pb = in1A ? players[b] : players[a];
          return {
            pair_num: idxP + 1,
            t1: pa,
            t2: pb,
            same_team: false,
            pair_diff: Math.abs(Number(pa.rating) - Number(pb.rating)),
          };
        }
        return {
          pair_num: idxP + 1,
          t1: players[a],
          t2: players[b],
          same_team: true,
          team: in1A ? 1 : 2,
          pair_diff: Math.abs(ratings[a] - ratings[b]),
        };
      });

      bestInfo = {
        carry: players[carry],
        weakest: players[weakest],
        carry_team: carryInT1 ? 1 : 2,
        opp_pair: [players[p], players[q]],
        carry_sum: carrySum,
        opp_sum: oppSum,
        core_diff: coreDiff,
        rem_violations: remViolations,
        rem_pairs: remPairsDetail,
        opp_has_top23: oppMembers.includes(sortedIdx[1]) && oppMembers.includes(sortedIdx[2]),
        carry_stacked_with_top2: team1Set.has(sortedIdx[1]) === carryInT1,
      };
    }
  }
  return bestInfo;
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

export function solveGroupsOptions(players, bindings = [], maxOptions = 3, mode = "elo") {
  const n = players.length;
  if (n < 2 || n % 2 !== 0) return [];

  const ratings = [];
  for (const p of players) {
    const r = effectiveRating(p, mode);
    if (r <= 0) return [];
    ratings.push(r);
  }

  const half = n / 2;
  const indexOf = new Map();
  players.forEach((p, idx) => {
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
  sortedIdx.forEach((idx, pos) => rankOf.set(idx, pos));

  const tierPairs = [];
  const tierOfIdx = new Map();
  for (let t = 0; t < half; t++) {
    const ia = sortedIdx[2 * t];
    const ib = sortedIdx[2 * t + 1];
    tierPairs.push([ia, ib]);
    tierOfIdx.set(ia, t + 1);
    tierOfIdx.set(ib, t + 1);
  }

  const top1Gap = ratings[sortedIdx[0]] - ratings[sortedIdx[1]];
  const otherGaps = [];
  for (let t = 1; t < half; t++) {
    otherGaps.push(ratings[sortedIdx[2 * t]] - ratings[sortedIdx[2 * t + 1]]);
  }
  const avgOtherGap = otherGaps.length
    ? otherGaps.reduce((a, b) => a + b, 0) / otherGaps.length
    : 0;

  const hasBindings = constraints.length > 0;
  const restPool = Array.from({ length: n - 1 }, (_, i) => i + 1);
  const rawCandidates = [];

  for (const rest of combinations(restPool, half - 1)) {
    const team1Set = new Set([0, ...rest]);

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
    const t1Seats = teams.map((t, i) => (t === 1 ? String(i + 1) : "")).join("");
    const t2Seats = teams.map((t, i) => (t === 2 ? String(i + 1) : "")).join("");
    const vsText = `${t1Seats} vs ${t2Seats}`;

    const pairsDetail = tierPairs.map(([ia, ib], idx) => {
      const in1A = team1Set.has(ia);
      const in1B = team1Set.has(ib);
      if (in1A !== in1B) {
        const pt1 = in1A ? players[ia] : players[ib];
        const pt2 = in1A ? players[ib] : players[ia];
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
        t1: players[ia],
        t2: players[ib],
        same_team: true,
        team: in1A ? 1 : 2,
        pair_diff: Math.abs(ratings[ia] - ratings[ib]),
      };
    });

    const carryMatch = analyzeCarryMatch(players, ratings, sortedIdx, rankOf, team1Set);

    const team1Players = players
      .map((p, i) => ({ tier: tierOfIdx.get(i), player: p, eff: ratings[i], t: teams[i] }))
      .filter((x) => x.t === 1)
      .sort((a, b) => b.eff - a.eff || a.tier - b.tier);

    const team2Players = players
      .map((p, i) => ({ tier: tierOfIdx.get(i), player: p, eff: ratings[i], t: teams[i] }))
      .filter((x) => x.t === 2)
      .sort((a, b) => b.eff - a.eff || a.tier - b.tier);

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
      carry_match: carryMatch,
      team1_players: team1Players,
      team2_players: team2Players,
      has_bindings: hasBindings,
      chat_text: formatGroupChat(pattern, s1, s2, diff, hasBindings, vsText),
    });
  }

  if (!rawCandidates.length) return [];

  const pairZero = rawCandidates.filter((c) => c.tier_violations === 0);
  const carryCands = rawCandidates.filter((c) => c.carry_match != null);
  const bestPairDiff = pairZero.length ? Math.min(...pairZero.map((c) => c.diff)) : null;
  const bestCarryDiff = carryCands.length ? Math.min(...carryCands.map((c) => c.diff)) : null;

  const highTop1Outlier =
    n >= 4 && (top1Gap >= 200 || (top1Gap >= 150 && top1Gap >= avgOtherGap * 1.8));
  const carryMuchFairer =
    n >= 4 && bestCarryDiff != null && (bestPairDiff == null || bestCarryDiff + 40 < bestPairDiff);
  const outlierMode = carryCands.length > 0 && (highTop1Outlier || carryMuchFairer);

  function sortKey(opt) {
    const diff = opt.diff;
    const tv = opt.tier_violations;
    const cm = opt.carry_match;
    const digits = opt.pattern_compact;

    if (!outlierMode) {
      return [tv, diff, cm ? 0 : 1, digits];
    }
    if (cm) {
      const structViol = Math.min(tv, cm.rem_violations);
      const top2Pen = highTop1Outlier && cm.carry_stacked_with_top2 ? 50 : 0;
      const opp23Pen = cm.opp_has_top23 ? 0 : 12;
      const corePen = Math.floor(cm.core_diff * 0.08);
      const effCost = diff + structViol * 20 + top2Pen + opp23Pen + corePen;
      return [effCost, diff, structViol, cm.core_diff, digits];
    }
    return [diff + 120 + tv * 35, diff, tv, 99999, digits];
  }

  rawCandidates.sort((a, b) => cmpTuple(sortKey(a), sortKey(b)));

  return rawCandidates.slice(0, Math.max(1, maxOptions)).map((opt, idx) => {
    const cm = opt.carry_match;
    if (outlierMode && cm) {
      opt.strategy = "carry_balance";
    } else if (opt.tier_violations === 0) {
      opt.strategy = "pairs";
    } else if (cm && cm.rem_violations === 0) {
      opt.strategy = "carry_balance";
    } else {
      opt.strategy = "binding";
    }
    opt.option_index = idx + 1;
    return opt;
  });
}
