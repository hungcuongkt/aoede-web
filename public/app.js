import {
  LB_HEADERS,
  LEADERBOARD_NAMES,
  LOBBY_HEADERS,
  MATCH_TYPE_FILTERS,
  PLAYER_HEADERS,
  civLabel,
  countryLabel,
  mapDisplay,
  matchTypeLabel,
  regionLabel,
  sizeDisplay,
  speedDisplay,
  tr,
  versionDisplayName,
} from "./i18n.js";
import { effectiveRating, solveGroupsOptions } from "./grouping.js";
import {
  SharedAppPresence,
  SharedLiveChat,
  colorForUsername,
  randomChatColor,
} from "./chat.js";

const RELEASES_URL = "https://github.com/hungcuongkt/aoede-web/releases";
const MOD_RELEASE_URL = "https://github.com/hungcuongkt/aoede-web/releases/tag/mod-pack";
const DONATE_PAYPAL_URL = "https://paypal.me/hungcuongkt";
const DONATE_BANK_ACCOUNT = "19036111972015";

const state = {
  lang: localStorage.getItem("aoede_lang_v2") || "en",
  version: localStorage.getItem("aoede_ver") || "age1",
  activeTab: "lobbies",
  mobileSubTab: "rooms",
  donors: [],
  lobbies: [],
  filteredLobbies: [],
  selectedRoomId: null,
  selectedPlayerObj: null,
  sortCol: "players",
  sortDesc: true,
  bindings: [],
  pendingAlly: null,
  pendingEnemy: null,
  groupMode: "elo",
  manualElos: {},
  groupOptions: [],
  selectedGroupOpt: 0,
  lastGroupText: "",
  lastPlayerSummary: "",
  lbStart: { team: 1, solo: 1 },
  lbTotal: { team: 0, solo: 0 },
  lbRows: { team: [], solo: [] },
  lbLoadedKey: { team: null, solo: null },
  twData: { game_name: "Age of Empires", total_viewers: 0, streams: [] },
  twLoadedVer: null,
  selectedStream: null,
  chatColor: localStorage.getItem("aoede_chat_color") || randomChatColor(),
  chatOnline: false,
  appOnlineCount: 1,
  chatLastSend: 0,
  autoIntervalSec: Math.max(5, Math.min(120, Number(localStorage.getItem("aoede_interval") || 10))),
  latestOfflineVer: null,
  autoTimer: null,
};

const $ = (id) => document.getElementById(id);

function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function shortName(name, lim = 11) {
  const s = String(name || "").trim();
  return s.length <= lim ? s : s.slice(0, lim - 1) + "…";
}

function showToast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add("hidden"), 2200);
}

async function copyText(text, btnEl = null, successKey = "btn_copied_ok") {
  const clean = String(text || "").trim();
  if (!clean) return;
  try {
    await navigator.clipboard.writeText(clean);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = clean;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  showToast(tr("status_copied", state.lang, { text: clean.length > 52 ? clean.slice(0, 49) + "..." : clean }));
  if (btnEl) {
    const orig = btnEl.textContent;
    btnEl.textContent = tr(successKey, state.lang);
    btnEl.classList.add("success-flash");
    setTimeout(() => {
      btnEl.classList.remove("success-flash");
      btnEl.textContent = orig;
    }, 1700);
  }
}

// ---------------- Language & UI Labels ----------------

function applyLanguage() {
  const l = state.lang;
  document.documentElement.lang = l;
  document.title = tr("banner_title", l);
  $("bannerTitle").textContent = tr("banner_title", l);
  $("lblVersion").textContent = tr("version_label", l);
  $("lblSearch").textContent = tr("search_label", l);
  $("lblLang").textContent = tr("lang_label", l);
  $("lblSecUnit").textContent = tr("sec_unit", l);
  $("btnRefresh").textContent = tr("btn_refresh", l);
  $("inpSearch").placeholder = tr("search_placeholder", l);
  $("lblOnlyOpen").textContent = tr("only_open", l);
  $("lblAuto").textContent = tr("auto_refresh", l);
  $("lblDownloadOff").textContent = state.latestOfflineVer
    ? tr("btn_download_off_ver", l, { ver: state.latestOfflineVer })
    : tr("btn_download_off", l);
  $("tabLobbies").textContent = tr("tab_lobbies", l);
  $("tabTeam").textContent = tr("tab_team", l);
  $("tabSolo").textContent = tr("tab_solo", l);
  $("tabMod").textContent = tr("tab_mod", l);
  $("tabDonate").textContent = tr("tab_donate", l);
  updateTwitchTabLabel();
  $("lblModHeader").textContent = tr("mod_header", l);
  $("lblModFeatBadge").textContent = tr("mod_feat_badge", l);
  $("lblModFeatTitle").textContent = tr("mod_feat_title", l);
  $("lblModFeatDesc").textContent = tr("mod_feat_items", l);
  $("lblModGuideBadge").textContent = tr("mod_guide_badge", l);
  $("lblModGuideTitle").textContent = tr("mod_guide_title", l);
  $("lblModGuideDesc").textContent = tr("mod_guide_steps", l);
  $("btnModDownload").textContent = tr("mod_btn_download", l);
  $("btnModCopy").textContent = tr("mod_btn_copy", l);
  $("lblModFooter").textContent = tr("mod_footer", l);
  $("lblDonateHeader").textContent = tr("donate_header", l);
  $("lblDonateVnBadge").textContent = tr("donate_vn_badge", l);
  $("lblDonateVnTitle").textContent = tr("donate_vn_title", l);
  $("lblDonateVnBank").textContent = tr("donate_vn_bank", l);
  $("lblDonateVnOwner").textContent = tr("donate_vn_owner", l);
  $("lblDonateVnStk").textContent = tr("donate_vn_stk", l);
  $("btnDonateCopyStk").textContent = tr("donate_btn_copy_stk", l);
  $("lblDonatePpBadge").textContent = tr("donate_pp_badge", l);
  $("lblDonatePpTitle").textContent = tr("donate_pp_title", l);
  $("lblDonatePpDesc").textContent = tr("donate_pp_desc", l);
  $("btnDonateOpenPp").textContent = tr("donate_btn_open_pp", l);
  $("btnDonateCopyPp").textContent = tr("donate_btn_copy_pp", l);
  $("lblSupportersTitle").textContent = tr("donate_supporters_title", l);
  $("lblDonateFooter").textContent = tr("donate_footer", l);
  renderDonors();
  $("btnJoinRoom").textContent = tr("btn_join_room", l);
  $("btnBalanceCopy").textContent = tr("btn_balance_copy", l);
  $("btnClearBinds").textContent = tr("btn_clear_binds", l);
  $("toolPanelTitle").textContent = tr("tool_title", l);
  $("btnOpenPinfo").textContent = tr("btn_open_pinfo", l);
  $("btnClosePinfo").textContent = tr("btn_close_drawer", l);
  updateDrawerHeaderTitle();
  $("lblGroupTitle").textContent = tr("group_title", l);
  $("btnCopyTeam").textContent = tr("btn_balance_copy", l);
  $("lblGroupHint").textContent = tr("group_web_hint", l);
  $("lblPinfoTitle").textContent = tr("pinfo_title", l);
  $("inpPsearch").placeholder = tr("pinfo_placeholder", l);
  $("btnFindPlayer").textContent = tr("btn_find", l);
  $("btnCopyPinfo").textContent = tr("btn_copy", l);
  $("lblChatTitle").textContent = tr("chat_title", l);
  $("lblChatName").textContent = tr("chat_name_label", l);
  $("inpChatName").placeholder = tr("chat_name_placeholder", l);
  $("inpChatMsg").placeholder = tr("chat_msg_placeholder", l);
  $("btnChatSend").textContent = tr("chat_btn_send", l);
  $("lblLbVn").textContent = tr("lb_only_vn", l);
  $("inpLbSearch").placeholder = tr("lb_search_placeholder", l);
  $("btnLbPrev").textContent = tr("lb_prev", l);
  $("btnLbNext").textContent = tr("lb_next", l);
  $("inpTwSearch").placeholder = tr("tw_search_placeholder", l);
  $("btnTwRefresh").textContent = tr("btn_refresh", l);
  $("btnTwDir").textContent = tr("tw_open_dir", l);
  $("btnTwBrowser").textContent = tr("tw_open_browser", l);
  $("btnTwStop").textContent = tr("tw_stop", l);
  $("lblTwHint").textContent = tr("tw_hint", l);
  $("msubRooms").textContent = tr("mobile_tab_rooms", l);
  $("msubTeam").textContent = tr("mobile_tab_team", l);
  $("msubChat").textContent = tr("mobile_tab_chat", l);

  document.querySelectorAll("#optPills .opt-pill").forEach((btn, idx) => {
    btn.textContent = tr("group_opt", l, { n: idx + 1 });
  });

  // Populate match type select
  const selType = $("selType");
  const curType = selType.value;
  selType.innerHTML = MATCH_TYPE_FILTERS.map(
    ([val, vi, en]) => `<option value="${val}">${escapeHtml(l === "vi" ? vi : en)}</option>`
  ).join("");
  selType.value = curType;

  updateOnlineBadges();
  renderLobbyHeader();
  renderPlayerHeader();
  renderLbHeader();
  applyLobbyFilter();
  renderSelectedRoom();
  renderLeaderboard();
  renderTwitch();
  if (state.selectedPlayerObj) {
    $("pinfoOutput").textContent = formatPlayerCard(state.selectedPlayerObj);
  } else {
    $("pinfoOutput").textContent = tr("pinfo_hint", l);
  }
}

function updateOnlineBadges() {
  const l = state.lang;
  const shownOnline = Math.max(1, Number(state.appOnlineCount || 1)) + 10;
  $("lblAppOnline").textContent = tr("app_online", l, { n: shownOnline });
  const cs = $("lblChatStatus");
  if (state.chatOnline) {
    cs.textContent = tr("chat_online", l, { n: shownOnline });
    cs.classList.add("online");
  } else {
    cs.textContent = tr("chat_connecting", l);
    cs.classList.remove("online");
  }
}

// ---------------- Tabs & Mobile Subtabs ----------------

function switchTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tab);
  });

  const isLive = tab === "live";
  const isMod = tab === "mod";
  const isDonate = tab === "donate";
  $("mainBody").classList.toggle("hidden", isLive || isMod || isDonate);
  $("liveBody").classList.toggle("hidden", !isLive);
  $("modBody").classList.toggle("hidden", !isMod);
  $("donateBody").classList.toggle("hidden", !isDonate);
  $("mobileSubTabs").classList.toggle("hidden", tab !== "lobbies");

  if (isMod) return;
  if (isDonate) {
    fetchDonors();
    return;
  }

  if (isLive) {
    if (state.twLoadedVer !== state.version) {
      fetchTwitch(false);
    } else {
      renderTwitch();
      if (!state.selectedStream && state.twData.streams.length) {
        playTwitchStream(state.twData.streams[0]);
      }
    }
    return;
  }

  $("lobbiesView").classList.toggle("hidden", tab !== "lobbies");
  $("leaderboardView").classList.toggle("hidden", tab === "lobbies");

  if (tab === "team" || tab === "solo") {
    // On mobile, show leftCol when viewing Leaderboard
    document.body.dataset.msub = "rooms";
    const key = `${state.version}:${state.lbStart[tab]}`;
    if (state.lbLoadedKey[tab] !== key) {
      fetchLeaderboard(tab);
    } else {
      renderLeaderboard();
    }
  } else {
    document.body.dataset.msub = state.mobileSubTab;
  }
}

function switchMobileSubTab(sub) {
  state.mobileSubTab = sub;
  document.body.dataset.msub = sub;
  document.querySelectorAll(".msub-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.msub === sub);
  });
}

// ---------------- Lobbies Fetching & Rendering ----------------

async function fetchLobbies() {
  $("lblStatus").textContent = tr("status_fetching", state.lang);
  try {
    const res = await fetch(`/api/lobbies?ver=${encodeURIComponent(state.version)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    state.lobbies = data.lobbies || [];
    const nowStr = new Date().toLocaleTimeString([], { hour12: false });
    $("lblStatus").textContent = tr("status_updated", state.lang, { time: nowStr });
    applyLobbyFilter();
    renderSelectedRoom();
  } catch (err) {
    $("lblStatus").textContent = tr("status_error", state.lang, { err: err.message });
  }
  scheduleAutoRefresh();
}

function scheduleAutoRefresh() {
  clearTimeout(state.autoTimer);
  if ($("chkAuto").checked) {
    const ms = Math.max(5, Math.min(120, Number(state.autoIntervalSec || 10))) * 1000;
    state.autoTimer = setTimeout(() => {
      if (state.activeTab === "lobbies") fetchLobbies();
      else scheduleAutoRefresh();
    }, ms);
  }
}

function renderLobbyHeader() {
  const cols = ["name", "map", "size", "speed", "type", "players", "avg", "region", "host"];
  const idx = state.lang === "vi" ? 0 : 1;
  $("lobbyHead").innerHTML = `<tr>${cols
    .map((c) => {
      const arrow = state.sortCol === c ? (state.sortDesc ? " ▼" : " ▲") : "";
      const cls = c === "players" || c === "avg" ? "num" : "";
      return `<th class="${cls}" data-sort="${c}">${escapeHtml(LOBBY_HEADERS[c][idx])}${arrow}</th>`;
    })
    .join("")}</tr>`;
}

function applyLobbyFilter() {
  const q = $("inpSearch").value.trim().toLowerCase();
  const typeVal = $("selType").value;
  const onlyOpen = $("chkOpen").checked;

  let list = state.lobbies.filter((r) => {
    if (onlyOpen && r.cur >= r.max) return false;
    if (typeVal !== "" && String(r.matchtype) !== typeVal) return false;
    if (q) {
      const hay = [
        r.name,
        r.host,
        mapDisplay(r),
        regionLabel(r.region, state.lang),
        ...(r.players || []).map((p) => p.alias),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const col = state.sortCol;
  const dir = state.sortDesc ? -1 : 1;
  list.sort((a, b) => {
    let va, vb;
    if (col === "players") {
      va = a.cur * 100 - a.max;
      vb = b.cur * 100 - b.max;
    } else if (col === "avg") {
      va = a.avg_rating || 0;
      vb = b.avg_rating || 0;
    } else if (col === "map") {
      va = mapDisplay(a).toLowerCase();
      vb = mapDisplay(b).toLowerCase();
    } else if (col === "size") {
      va = sizeDisplay(a).toLowerCase();
      vb = sizeDisplay(b).toLowerCase();
    } else if (col === "speed") {
      va = a.speed_val || 0;
      vb = b.speed_val || 0;
    } else if (col === "type") {
      va = matchTypeLabel(a.matchtype);
      vb = matchTypeLabel(b.matchtype);
    } else if (col === "region") {
      va = regionLabel(a.region, state.lang);
      vb = regionLabel(b.region, state.lang);
    } else {
      va = String(a[col] || "").toLowerCase();
      vb = String(b[col] || "").toLowerCase();
    }
    if (va < vb) return -1 * dir;
    if (va > vb) return 1 * dir;
    return 0;
  });

  state.filteredLobbies = list;
  const totalPlayers = state.lobbies.reduce((s, r) => s + (r.cur || 0), 0);
  $("lblRoomCount").textContent = tr("room_count", state.lang, {
    shown: list.length,
    total: state.lobbies.length,
    players: totalPlayers,
  });

  if (state.selectedRoomId && !state.lobbies.some((r) => r.id === state.selectedRoomId)) {
    state.selectedRoomId = null;
  }
  if (!state.selectedRoomId && list.length) {
    state.selectedRoomId = list[0].id;
  }

  // Desktop table rows
  $("lobbyBody").innerHTML = list
    .map((r) => {
      const sel = r.id === state.selectedRoomId ? "selected" : "";
      const full = r.cur >= r.max ? "full-room" : "";
      const lock = r.password ? "🔒 " : "";
      return `<tr class="${sel} ${full}" data-room-id="${escapeHtml(r.id)}">
        <td>${lock}${escapeHtml(r.name || "(Unnamed)")}</td>
        <td>${escapeHtml(mapDisplay(r))}</td>
        <td>${escapeHtml(sizeDisplay(r))}</td>
        <td>${escapeHtml(speedDisplay(r))}</td>
        <td>${escapeHtml(matchTypeLabel(r.matchtype))}</td>
        <td class="num">${r.cur}/${r.max}</td>
        <td class="elo-cell">${r.avg_rating || "-"}</td>
        <td>${escapeHtml(regionLabel(r.region, state.lang))}</td>
        <td>${escapeHtml(r.host)}</td>
      </tr>`;
    })
    .join("");

  // Mobile cards
  $("lobbyCards").innerHTML = list
    .map((r) => {
      const sel = r.id === state.selectedRoomId ? "selected" : "";
      const lock = r.password ? "🔒 " : "";
      return `<div class="room-card ${sel}" data-room-id="${escapeHtml(r.id)}">
        <div class="room-card-top">
          <div class="room-card-name">${lock}${escapeHtml(r.name || "(Unnamed)")}</div>
          <div class="room-card-players">${r.cur}/${r.max} · ${r.avg_rating ? `Elo ${r.avg_rating}` : "-"}</div>
        </div>
        <div class="room-card-meta">
          <span>${escapeHtml(mapDisplay(r))} (${escapeHtml(sizeDisplay(r))})</span>
          <span>${escapeHtml(speedDisplay(r))}</span>
          <span>${escapeHtml(regionLabel(r.region, state.lang))}</span>
          <span>Host: ${escapeHtml(r.host)}</span>
        </div>
      </div>`;
    })
    .join("");
}

function getSelectedRoom() {
  return state.lobbies.find((r) => r.id === state.selectedRoomId) || null;
}

// ---------------- Player Roster & Bindings ----------------

function renderPlayerHeader() {
  const cols = ["seat", "player", "ally", "enemy", "rating", "wl", "winrate", "civ", "country"];
  const idx = state.lang === "vi" ? 0 : 1;
  $("playerHead").innerHTML = `<tr>${cols
    .map((c) => {
      const cls = ["seat", "ally", "enemy", "rating", "wl", "winrate"].includes(c) ? "num" : "";
      return `<th class="${cls}">${escapeHtml(PLAYER_HEADERS[c][idx])}</th>`;
    })
    .join("")}</tr>`;
}

function playersWithOverrides(players) {
  return (players || []).map((p) => {
    const pid = Number(p.profile_id || 0);
    const baseRating = Number(p.rating || 0);
    if (baseRating > 0) {
      // Players with official API Elo are locked (no manual override allowed)
      if (state.manualElos[pid]) delete state.manualElos[pid];
      return { ...p, _can_edit_elo: false, _manual_elo: false };
    }
    const ov = state.manualElos[pid];
    if (ov && ov > 0) {
      return { ...p, rating: ov, _manual_elo: true, _can_edit_elo: true };
    }
    return { ...p, _manual_elo: false, _can_edit_elo: true };
  });
}

function renderSelectedRoom() {
  const room = getSelectedRoom();
  if (!room) {
    $("roomDetailHdr").textContent = tr("players_no_room", state.lang);
    $("playerBody").innerHTML = "";
    updateGroupingView([]);
    updateBindHint();
    return;
  }

  $("roomDetailHdr").textContent = `${room.name || "(Room)"} | ${mapDisplay(room)} | ${sizeDisplay(room)} | ${speedDisplay(room)} | ${matchTypeLabel(room.matchtype)} | ${room.cur}/${room.max}`;

  const players = playersWithOverrides(room.players || []);
  const allySet = new Set();
  const enemySet = new Set();
  for (const [a, b, k] of state.bindings) {
    if (k === "ally") {
      allySet.add(a);
      allySet.add(b);
    } else {
      enemySet.add(a);
      enemySet.add(b);
    }
  }
  if (state.pendingAlly) allySet.add(state.pendingAlly);
  if (state.pendingEnemy) enemySet.add(state.pendingEnemy);

  const editTip = escapeHtml(tr("edit_elo_tip", state.lang));
  const lowTip = escapeHtml(tr("low_games_warn", state.lang));

  $("playerBody").innerHTML = players
    .map((p, idx) => {
      const pid = Number(p.profile_id || 0);
      const total = (p.wins || 0) + (p.losses || 0);
      const wr = total > 0 ? Math.round((p.wins / total) * 100) : null;
      const wrCls = wr == null ? "" : wr >= 55 ? "wr-hi" : wr < 45 ? "wr-lo" : "";
      const isManual = Boolean(p._manual_elo);
      const canEditElo = Boolean(p._can_edit_elo);
      const lowGames = !isManual && p.rating && total > 0 && total < 10;
      const ratingDisp = p.rating ? `${p.rating}${isManual ? "*" : ""}` : "-";
      const editBtnHtml = canEditElo
        ? `<button type="button" class="elo-edit-btn" data-edit-elo="${pid}" data-alias="${escapeHtml(p.alias)}" title="${editTip}">✎</button>`
        : "";
      return `<tr data-pid="${pid}">
        <td class="num">${idx + 1}</td>
        <td><strong>${escapeHtml(p.alias)}</strong></td>
        <td class="num"><input type="checkbox" class="bind-chk bind-ally" data-bind="ally" data-pid="${pid}" ${allySet.has(pid) ? "checked" : ""} /></td>
        <td class="num"><input type="checkbox" class="bind-chk bind-enemy" data-bind="enemy" data-pid="${pid}" ${enemySet.has(pid) ? "checked" : ""} /></td>
        <td class="elo-cell ${isManual ? "elo-manual" : ""}">${ratingDisp}${lowGames ? `<span class="low-games-badge" title="${lowTip}">⚠</span>` : ""}${editBtnHtml}</td>
        <td class="num">${total > 0 ? `${p.wins}/${p.losses}` : "-"}</td>
        <td class="num ${wrCls}">${wr != null ? `${wr}%` : "-"}</td>
        <td>${escapeHtml(civLabel(p.civ_id, room.version))}</td>
        <td>${escapeHtml(countryLabel(p.country, state.lang))}</td>
      </tr>`;
    })
    .join("");

  updateGroupingView(players);
  updateBindHint();
}

function toggleBinding(pid, kind, checked) {
  if (kind === "ally") {
    if (checked) {
      if (state.pendingAlly == null) {
        state.pendingAlly = pid;
      } else if (state.pendingAlly !== pid) {
        const pair = [state.pendingAlly, pid];
        state.bindings = state.bindings.filter(([a, b]) => !(pair.includes(a) && pair.includes(b)));
        state.bindings.push([pair[0], pair[1], "ally"]);
        state.pendingAlly = null;
      }
    } else {
      if (state.pendingAlly === pid) state.pendingAlly = null;
      state.bindings = state.bindings.filter(([a, b, k]) => !(k === "ally" && (a === pid || b === pid)));
    }
  } else {
    if (checked) {
      if (state.pendingEnemy == null) {
        state.pendingEnemy = pid;
      } else if (state.pendingEnemy !== pid) {
        const pair = [state.pendingEnemy, pid];
        state.bindings = state.bindings.filter(([a, b]) => !(pair.includes(a) && pair.includes(b)));
        state.bindings.push([pair[0], pair[1], "enemy"]);
        state.pendingEnemy = null;
      }
    } else {
      if (state.pendingEnemy === pid) state.pendingEnemy = null;
      state.bindings = state.bindings.filter(([a, b, k]) => !(k === "enemy" && (a === pid || b === pid)));
    }
  }
  renderSelectedRoom();
}

function updateBindHint() {
  const l = state.lang;
  if (state.pendingAlly != null) {
    $("lblBindHint").textContent = tr("bind_need_one", l, { kind: tr("ally_tag", l) });
  } else if (state.pendingEnemy != null) {
    $("lblBindHint").textContent = tr("bind_need_one", l, { kind: tr("enemy_tag", l) });
  } else if (state.bindings.length) {
    $("lblBindHint").textContent = tr("bind_active", l, { count: state.bindings.length });
  } else {
    $("lblBindHint").textContent = tr("bind_none", l);
  }
}

// ---------------- Smart Team Grouping Rendering ----------------

function updateGroupingView(players) {
  state.groupOptions = solveGroupsOptions(players, state.bindings, 3, state.groupMode);
  if (state.selectedGroupOpt >= state.groupOptions.length) state.selectedGroupOpt = 0;
  renderSelectedGroupOption();
  if (!$("detailModal").classList.contains("hidden")) renderDetailModal();
}

function renderSelectedGroupOption() {
  const l = state.lang;
  const opts = state.groupOptions;
  document.querySelectorAll("#optPills .opt-pill").forEach((btn, idx) => {
    btn.disabled = idx >= opts.length;
    btn.classList.toggle("active", idx === state.selectedGroupOpt && idx < opts.length);
  });

  const out = $("groupOutput");
  if (!opts.length) {
    state.lastGroupText = "";
    $("lblFairness").textContent = "";
    $("fairnessFill").style.width = "0%";
    $("btnBalanceCopy").disabled = true;
    $("btnCopyTeam").disabled = true;

    const room = getSelectedRoom();
    const players = room?.players || [];
    let msg = tr("group_hint_default", l);
    if (players.length) {
      msg =
        players.length >= 2 && players.length % 2 === 0 && players.every((p) => p.rating) && state.bindings.length
          ? tr("group_no_solution", l)
          : tr("group_unavailable", l);
    }
    out.innerHTML = `<div class="go-hint">${escapeHtml(msg)}</div>`;
    return;
  }

  const opt = opts[state.selectedGroupOpt];
  state.lastGroupText = opt.chat_text;
  $("lblFairness").textContent = tr("group_fairness", l, { pct: opt.fairness, diff: opt.diff });
  $("fairnessFill").style.width = `${opt.fairness}%`;
  $("fairnessFill").style.background = opt.fairness >= 95 ? "#22c55e" : opt.fairness >= 85 ? "#eab308" : "#f97316";
  $("btnBalanceCopy").disabled = false;
  $("btnCopyTeam").disabled = false;

  const diffCls = opt.diff <= 60 ? "go-diff-good" : opt.diff <= 150 ? "go-diff-mid" : "go-diff-hi";
  const carryBadge =
    opt.strategy === "carry_balance"
      ? `<span class="go-carry-badge">${escapeHtml(tr("group_carry_tag", l))}</span>`
      : "";

  let html = `
    <div class="go-code-line">
      <span class="go-pat">${escapeHtml(opt.pattern)}</span>
      <span class="go-sep">|</span>
      <span class="go-vs-code">${escapeHtml(opt.vs_text)}</span>
      ${carryBadge}
    </div>
    <div class="go-totals">
      <span class="go-t1">T1: ${opt.team1_sum}</span>
      <span class="go-vs-kw">vs</span>
      <span class="go-t2">T2: ${opt.team2_sum}</span>
      <span class="${diffCls}"> (Diff: ${opt.diff})</span>
    </div>
  `;

  if (opt.strategy === "carry_balance" && opt.carry_match) {
    const cm = opt.carry_match;
    const ct = cm.carry_team;
    const ot = ct === 1 ? 2 : 1;
    const lblC = l === "vi" ? "Cân" : "Mix";
    const lblP = l === "vi" ? "Cặp" : "Pair";
    const cBadge = ct === 1 ? "tier-c1" : "tier-c2";
    const oBadge = ot === 1 ? "tier-c1" : "tier-c2";
    const cP = ct === 1 ? "go-p1" : "go-p2";
    const oP = ot === 1 ? "go-p1" : "go-p2";
    const cSum = ct === 1 ? "go-t1" : "go-t2";
    const oSum = ot === 1 ? "go-t1" : "go-t2";

    html += `
      <div class="go-pair-line">
        <span class="tier-pill ${cBadge}">${lblC} T${ct}</span>
        <span class="${cP}">${escapeHtml(shortName(cm.carry.alias, 9))}</span><span class="go-elo">(${cm.carry.rating})</span>
        <span class="go-op">+</span>
        <span class="${cP}">${escapeHtml(shortName(cm.weakest.alias, 9))}</span><span class="go-elo">(${cm.weakest.rating})</span>
        <span class="${cSum}"> = ${cm.carry_sum}</span>
      </div>
      <div class="go-pair-line">
        <span class="tier-pill ${oBadge}">${lblC} T${ot}</span>
        <span class="${oP}">${escapeHtml(shortName(cm.opp_pair[0].alias, 9))}</span><span class="go-elo">(${cm.opp_pair[0].rating})</span>
        <span class="go-op">+</span>
        <span class="${oP}">${escapeHtml(shortName(cm.opp_pair[1].alias, 9))}</span><span class="go-elo">(${cm.opp_pair[1].rating})</span>
        <span class="${oSum}"> = ${cm.opp_sum}</span>
      </div>
    `;

    for (const rp of cm.rem_pairs || []) {
      const cls = `tier-${Math.min(4, rp.pair_num + 1)}`;
      if (rp.same_team) {
        const pCls = rp.team === 1 ? "go-p1" : "go-p2";
        html += `<div class="go-pair-line"><span class="tier-pill ${cls}">${lblP}${rp.pair_num}·T${rp.team}</span><span class="${pCls}">${escapeHtml(shortName(rp.t1.alias, 9))}</span><span class="go-elo">(${rp.t1.rating})</span><span class="go-op">&amp;</span><span class="${pCls}">${escapeHtml(shortName(rp.t2.alias, 9))}</span><span class="go-elo">(${rp.t2.rating})</span></div>`;
      } else {
        html += `<div class="go-pair-line"><span class="tier-pill ${cls}">${lblP}${rp.pair_num}</span><span class="go-p1">${escapeHtml(shortName(rp.t1.alias, 10))}</span><span class="go-elo">(${rp.t1.rating})</span><span class="go-vs-kw">vs</span><span class="go-p2">${escapeHtml(shortName(rp.t2.alias, 10))}</span><span class="go-elo">(${rp.t2.rating})</span></div>`;
      }
    }
  } else {
    for (const pair of opt.pairs || []) {
      const cls = `tier-${Math.min(4, pair.tier)}`;
      if (pair.same_team) {
        const pCls = pair.team === 1 ? "go-p1" : "go-p2";
        html += `<div class="go-pair-line"><span class="tier-pill ${cls}">Top${pair.tier}·T${pair.team}</span><span class="${pCls}">${escapeHtml(shortName(pair.t1.alias, 9))}</span><span class="go-elo">(${pair.t1.rating})</span><span class="go-op">&amp;</span><span class="${pCls}">${escapeHtml(shortName(pair.t2.alias, 9))}</span><span class="go-elo">(${pair.t2.rating})</span></div>`;
      } else {
        html += `<div class="go-pair-line"><span class="tier-pill ${cls}">Top${pair.tier}</span><span class="go-p1">${escapeHtml(shortName(pair.t1.alias, 10))}</span><span class="go-elo">(${pair.t1.rating})</span><span class="go-vs-kw">vs</span><span class="go-p2">${escapeHtml(shortName(pair.t2.alias, 10))}</span><span class="go-elo">(${pair.t2.rating})</span></div>`;
      }
    }
  }

  out.innerHTML = html;
}

function renderDetailModal() {
  const opts = state.groupOptions;
  if (!opts.length) return;
  const l = state.lang;
  const opt = opts[state.selectedGroupOpt];
  $("detailTitle").textContent = tr("detail_title", l);

  const strategyLbl =
    opt.strategy === "carry_balance"
      ? tr("group_carry_ok", l)
      : opt.tier_violations === 0
      ? tr("group_tier_ok", l)
      : tr("group_tier_relaxed", l);

  const weaker = opt.team1_sum < opt.team2_sum ? 1 : opt.team2_sum < opt.team1_sum ? 2 : 0;
  const cm = opt.carry_match;
  const carryLine =
    opt.strategy === "carry_balance" && cm
      ? `<div class="detail-carry-line">${escapeHtml(cm.carry.alias)}(${cm.carry.rating}) + ${escapeHtml(cm.weakest.alias)}(${cm.weakest.rating}) [${cm.carry_sum}] &nbsp;vs&nbsp; ${escapeHtml(cm.opp_pair[0].alias)}(${cm.opp_pair[0].rating}) + ${escapeHtml(cm.opp_pair[1].alias)}(${cm.opp_pair[1].rating}) [${cm.opp_sum}]</div>`
      : "";

  const renderCard = (title, sum, members, isWeaker, colorCls) => `
    <div class="detail-team-card">
      <div class="detail-team-hdr">
        <span class="detail-team-title ${colorCls}">${escapeHtml(title)}</span>
        ${isWeaker ? `<span class="detail-weaker">${escapeHtml(tr("group_weaker", l))}</span>` : ""}
      </div>
      <div style="font-size:12.5px;color:var(--fg-muted);font-weight:700;margin-bottom:6px">${escapeHtml(tr("group_total_elo", l, { elo: sum }))}</div>
      ${members
        .map(
          ({ tier, player, eff }) => {
            const g = (player.wins || 0) + (player.losses || 0);
            const low = !player._manual_elo && g > 0 && g < 10;
            const eloTxt =
              opt.mode === "skill" && eff && eff !== Number(player.rating)
                ? `ELO: ${player.rating} → ${eff}`
                : `ELO: ${player.rating}${player._manual_elo ? "*" : ""}`;
            return `
        <div class="detail-player-row">
          <div>
            <span class="tier-pill tier-${Math.min(4, tier)}">Top ${tier}</span>
            <strong>${escapeHtml(player.alias)}</strong>${low ? `<span class="low-games-badge" title="${escapeHtml(tr("low_games_warn", l))}">⚠</span>` : ""}
          </div>
          <span class="go-elo">${eloTxt}</span>
        </div>`;
          }
        )
        .join("")}
    </div>`;

  const vsPayload = `${opt.vs_text} Team1:${opt.team1_sum} Team2:${opt.team2_sum} Diff:${opt.diff} | GLHF ! no cry no blame GG | https://aoe1de.pages.dev`;

  $("detailContent").innerHTML = `
    <div class="detail-codes">
      <div class="detail-code-row">
        <span class="detail-code-pill">${escapeHtml(opt.pattern_compact)}</span>
        <button class="aoe-btn aoe-btn-sm" id="btnDetCopy1" type="button">${escapeHtml(tr("btn_copy", l))}</button>
      </div>
      <div class="detail-code-row">
        <span class="detail-code-pill" style="color:#38bdf8">${escapeHtml(opt.vs_text)}</span>
        <button class="aoe-btn aoe-btn-sm" id="btnDetCopy2" type="button">${escapeHtml(tr("btn_copy", l))}</button>
      </div>
    </div>
    <div class="detail-opts">
      ${opts
        .map(
          (o, idx) =>
            `<button class="opt-pill ${idx === state.selectedGroupOpt ? "active" : ""}" data-det-opt="${idx}" type="button">${escapeHtml(tr("group_opt", l, { n: idx + 1 }))} (Diff: ${o.diff})</button>`
        )
        .join("")}
    </div>
    <div class="detail-fair-card">
      <div class="detail-fair-top">
        <span style="color:var(--gold-text)">${escapeHtml(tr("group_fairness_label", l))} · ${escapeHtml(strategyLbl)}</span>
        <span style="color:${opt.fairness >= 95 ? "#4ade80" : "#feae1a"}">${opt.fairness}%</span>
      </div>
      <div class="fairness-track" style="height:10px">
        <div class="fairness-fill" style="width:${opt.fairness}%;background:${opt.fairness >= 95 ? "#22c55e" : "#eab308"}"></div>
      </div>
      <div style="text-align:center;font-size:12.5px;color:var(--fg-muted);margin-top:5px">${escapeHtml(tr("group_elo_diff", l, { diff: opt.diff }))}</div>
      ${carryLine}
    </div>
    <div class="detail-teams-grid">
      ${renderCard(tr("group_team_a", l), opt.team1_sum, opt.team1_players, weaker === 1, "go-t1")}
      <div class="detail-vs-badge">VS</div>
      ${renderCard(tr("group_team_b", l), opt.team2_sum, opt.team2_players, weaker === 2, "go-t2")}
    </div>
    <div class="detail-footer">
      <button class="aoe-btn detail-copy-main" id="btnDetCopyMain" type="button">${escapeHtml(tr("btn_copy", l))} — ${escapeHtml(opt.pattern_compact)}</button>
      <div class="f2-callout" style="width:100%">${escapeHtml(tr("group_web_hint", l))}</div>
    </div>
  `;

  $("btnDetCopy1").onclick = (e) => copyText(opt.chat_text, e.currentTarget);
  $("btnDetCopy2").onclick = (e) => copyText(vsPayload, e.currentTarget);
  $("btnDetCopyMain").onclick = (e) => copyText(opt.chat_text, e.currentTarget, "btn_copied_team");
  document.querySelectorAll("[data-det-opt]").forEach((btn) => {
    btn.onclick = () => {
      state.selectedGroupOpt = Number(btn.dataset.detOpt);
      renderSelectedGroupOption();
      renderDetailModal();
    };
  });
}

// ---------------- Player Info & Lookup ----------------

function formatPlayerCard(p) {
  const l = state.lang;
  const total = (p.wins || 0) + (p.losses || 0);
  const wr = total > 0 ? `${Math.round((p.wins / total) * 1000) / 10}%` : "-";
  const lines = [
    `${p.alias || "-"}  (ID: ${p.profile_id || "-"})`,
    `Elo: ${p.rating || "-"}  |  W/L: ${p.wins || 0}/${p.losses || 0} (${wr})  |  ${countryLabel(p.country, l)}`,
  ];
  if (p.clan) lines.push(`Clan: ${p.clan}`);
  if (p.steam) lines.push(`Steam: ${p.steam}`);

  const boards = p.boards || {};
  const bKeys = Object.keys(boards);
  if (bKeys.length) {
    lines.push("");
    for (const k of bKeys) {
      const b = boards[k];
      const bName = (LEADERBOARD_NAMES[state.version] || {})[Number(k)] || `Board #${k}`;
      lines.push(`• ${bName}: Elo ${b.rating || "-"} (${b.wins || 0}W/${b.losses || 0}L, #${b.rank > 0 ? b.rank : "-"})`);
    }
  }

  const recent = p.recent_matches || [];
  if (recent.length) {
    lines.push("");
    lines.push(l === "vi" ? "Trận gần đây:" : "Recent Matches:");
    for (const rm of recent.slice(0, 5)) {
      const tag = rm.result === 1 ? "W" : rm.result === 0 ? "L" : "?";
      const dt = rm.completiontime
        ? new Date(rm.completiontime * 1000).toLocaleDateString([], { month: "2-digit", day: "2-digit" })
        : "";
      lines.push(`  [${tag}] ${dt} ${rm.description || matchTypeLabel(rm.matchtype_id)}`);
    }
  }

  state.lastPlayerSummary = `${p.alias} | Elo:${p.rating || "-"} | ${p.wins || 0}W/${p.losses || 0}L (${wr}) | ${countryLabel(p.country, l)}`;
  return lines.join("\n");
}

function updateDrawerHeaderTitle() {
  const alias = String(state.selectedPlayerObj?.alias || "").trim();
  $("lblDrawerTitle").textContent = alias ? `👤 ${alias}` : `👤 ${tr("pinfo_drawer_title", state.lang)}`;
}

function openPinfoDrawer() {
  updateDrawerHeaderTitle();
  const drawer = $("pinfoDrawer");
  drawer.classList.add("open");
  drawer.setAttribute("aria-hidden", "false");
  document.body.classList.add("pinfo-drawer-open");
}

function closePinfoDrawer() {
  const drawer = $("pinfoDrawer");
  drawer.classList.remove("open");
  drawer.setAttribute("aria-hidden", "true");
  document.body.classList.remove("pinfo-drawer-open");
}

function togglePinfoDrawer() {
  if ($("pinfoDrawer").classList.contains("open")) closePinfoDrawer();
  else openPinfoDrawer();
}

async function selectPlayerForInfo(playerObj) {
  state.selectedPlayerObj = { ...playerObj };
  $("pinfoOutput").textContent = formatPlayerCard(state.selectedPlayerObj);
  openPinfoDrawer();
  const pid = Number(playerObj.profile_id || 0);
  if (pid <= 0) return;
  try {
    const res = await fetch(`/api/player?ver=${encodeURIComponent(state.version)}&pid=${pid}`);
    const data = await res.json();
    if (state.selectedPlayerObj && Number(state.selectedPlayerObj.profile_id) === pid) {
      if (data.info) {
        state.selectedPlayerObj.boards = data.info.boards || state.selectedPlayerObj.boards;
        if (data.info.steam) state.selectedPlayerObj.steam = data.info.steam;
        if (data.info.clan) state.selectedPlayerObj.clan = data.info.clan;
      }
      state.selectedPlayerObj.recent_matches = data.recent || [];
      $("pinfoOutput").textContent = formatPlayerCard(state.selectedPlayerObj);
      updateDrawerHeaderTitle();
    }
  } catch {
    // Ignore detail lookup error
  }
}

async function searchPlayer() {
  const q = $("inpPsearch").value.trim();
  if (!q) return;
  openPinfoDrawer();
  $("pinfoOutput").textContent = tr("pinfo_loading", state.lang);
  try {
    const res = await fetch(`/api/player?ver=${encodeURIComponent(state.version)}&q=${encodeURIComponent(q)}`);
    const data = await res.json();
    const results = data.results || [];
    if (!results.length) {
      $("pinfoOutput").textContent = tr("pinfo_empty", state.lang, { q });
      return;
    }
    state.selectedPlayerObj = results[0];
    updateDrawerHeaderTitle();
    $("pinfoOutput").textContent = results.slice(0, 6).map(formatPlayerCard).join("\n" + "-".repeat(30) + "\n");
  } catch (err) {
    $("pinfoOutput").textContent = tr("status_error", state.lang, { err: err.message });
  }
}

// ---------------- Leaderboard ----------------

function renderLbHeader() {
  const cols = ["rank", "player", "rating", "peak", "wins", "losses", "winrate", "streak", "country", "lastmatch"];
  const idx = state.lang === "vi" ? 0 : 1;
  $("lbHead").innerHTML = `<tr>${cols
    .map((c) => {
      const cls = c !== "player" && c !== "country" ? "num" : "";
      return `<th class="${cls}">${escapeHtml(LB_HEADERS[c][idx])}</th>`;
    })
    .join("")}</tr>`;
}

async function fetchLeaderboard(mode) {
  const start = state.lbStart[mode] || 1;
  $("lbTitle").textContent = tr(mode === "team" ? "lb_title_team" : "lb_title_solo", state.lang, {
    ver: versionDisplayName(state.version),
  });
  try {
    const res = await fetch(
      `/api/leaderboard?ver=${encodeURIComponent(state.version)}&mode=${mode}&start=${start}&count=100`
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    state.lbRows[mode] = data.rows || [];
    state.lbTotal[mode] = Number(data.total || 0);
    state.lbLoadedKey[mode] = `${state.version}:${start}`;
    renderLeaderboard();
  } catch (err) {
    $("lblStatus").textContent = tr("status_error", state.lang, { err: err.message });
  }
}

function renderLeaderboard() {
  const mode = state.activeTab === "solo" ? "solo" : "team";
  $("lbTitle").textContent = tr(mode === "team" ? "lb_title_team" : "lb_title_solo", state.lang, {
    ver: versionDisplayName(state.version),
  });
  const q = $("inpLbSearch").value.trim().toLowerCase();
  const onlyVn = $("chkLbVn").checked;

  const rows = (state.lbRows[mode] || []).filter((r) => {
    if (onlyVn && String(r.country || "").toLowerCase() !== "vn") return false;
    if (q) {
      const hay = `${r.alias} ${r.country} ${countryLabel(r.country, state.lang)} ${r.profile_id}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  $("lbBody").innerHTML = rows
    .map((r) => {
      const topCls = r.rank > 0 && r.rank <= 3 ? "lb-top3" : "";
      const stStr = r.streak > 0 ? `+${r.streak}` : String(r.streak || 0);
      const stCls = r.streak > 0 ? "wr-hi" : r.streak < 0 ? "wr-lo" : "";
      const dt = r.lastmatch
        ? new Date(r.lastmatch * 1000).toLocaleDateString([], { month: "2-digit", day: "2-digit" })
        : "-";
      const wrVal = Math.round(Number(r.winrate || 0) * 10) / 10;
      return `<tr class="${topCls}" data-lb-pid="${r.profile_id}">
        <td class="num">#${r.rank || "-"}</td>
        <td><strong>${escapeHtml(r.alias)}</strong></td>
        <td class="elo-cell">${r.rating || "-"}</td>
        <td class="num">${r.highestrating || "-"}</td>
        <td class="num">${r.wins}</td>
        <td class="num">${r.losses}</td>
        <td class="num ${wrVal >= 55 ? "wr-hi" : wrVal < 45 ? "wr-lo" : ""}">${wrVal}%</td>
        <td class="num ${stCls}">${stStr}</td>
        <td>${escapeHtml(countryLabel(r.country, state.lang))}</td>
        <td class="num">${dt}</td>
      </tr>`;
    })
    .join("");

  const start = state.lbStart[mode];
  const end = start + Math.max(0, (state.lbRows[mode] || []).length - 1);
  $("lblLbPage").textContent = tr("lb_page", state.lang, {
    start,
    end: Math.max(start, end),
    total: state.lbTotal[mode],
  });
  $("btnLbPrev").disabled = start <= 1;
  $("btnLbNext").disabled = end >= state.lbTotal[mode];
}

// ---------------- Twitch Live ----------------

function updateTwitchTabLabel() {
  const cnt = (state.twData.streams || []).length;
  const btn = $("tabLive");
  btn.textContent = cnt > 0 ? `${tr("tab_live", state.lang)} (${cnt})` : tr("tab_live", state.lang);
  btn.classList.toggle("live-hot", cnt > 0);
}

async function fetchTwitch(silent = true) {
  try {
    const res = await fetch(`/api/twitch?ver=${encodeURIComponent(state.version)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    state.twData = data;
    state.twLoadedVer = state.version;
    updateTwitchTabLabel();
    renderTwitch();
    if (state.activeTab === "live" && !state.selectedStream && data.streams.length) {
      playTwitchStream(data.streams[0]);
    }
  } catch (err) {
    if (!silent) $("lblStatus").textContent = tr("status_error", state.lang, { err: err.message });
  }
}

function renderTwitch() {
  const l = state.lang;
  const streams = state.twData.streams || [];
  const q = $("inpTwSearch").value.trim().toLowerCase();
  const filtered = streams.filter((s) => {
    if (!q) return true;
    return `${s.name} ${s.login} ${s.title} ${s.language}`.toLowerCase().includes(q);
  });

  $("lblTwListTitle").textContent = tr("tw_list_title", l, {
    game: state.twData.game_name || versionDisplayName(state.version),
    n: streams.length,
  });
  $("btnTwDir").href = state.twData.directory_url || "https://www.twitch.tv/directory/category/age-of-empires";

  if (state.selectedStream) {
    $("lblTwTitle").textContent = tr("tw_now_playing", l, {
      name: state.selectedStream.name,
      viewers: state.selectedStream.viewers,
    });
    $("btnTwBrowser").href = state.selectedStream.url;
    $("lblTwNowDesc").textContent = state.selectedStream.title || state.selectedStream.url;
  } else {
    $("lblTwTitle").textContent = tr("tw_idle_title", l);
    $("lblTwNowDesc").textContent = tr("tw_hint", l);
  }

  if (!filtered.length) {
    $("twitchChannelList").innerHTML = `<div class="go-hint" style="padding:12px;text-align:center">${escapeHtml(
      tr("tw_empty", l, { game: state.twData.game_name || "Age of Empires" })
    )}</div>`;
    return;
  }

  $("twitchChannelList").innerHTML = filtered
    .map((s) => {
      const active = state.selectedStream?.login === s.login ? "active" : "";
      return `<div class="tw-card ${active}" data-tw-login="${escapeHtml(s.login)}">
        <div class="tw-card-top">
          <span class="tw-name">● ${escapeHtml(s.name)}</span>
          <span class="tw-viewers">${escapeHtml(tr("tw_viewers", l, { n: s.viewers }))}</span>
        </div>
        <div class="tw-desc">${escapeHtml(s.title || s.url)}</div>
      </div>`;
    })
    .join("");
}

function playTwitchStream(stream) {
  state.selectedStream = stream;
  renderTwitch();
  const host = window.location.hostname || "localhost";
  const src = `https://player.twitch.tv/?channel=${encodeURIComponent(stream.login)}&parent=${encodeURIComponent(host)}&autoplay=true&muted=false`;
  $("twitchPlayerWrap").innerHTML = `<iframe src="${src}" allowfullscreen allow="autoplay; fullscreen; encrypted-media"></iframe>`;
}

function stopTwitchStream() {
  state.selectedStream = null;
  renderTwitch();
  $("twitchPlayerWrap").innerHTML = `<div class="twitch-placeholder"><div class="tw-ph-title">● AoE DE Live Twitch</div><div class="tw-ph-sub">${escapeHtml(tr("tw_hint", state.lang))}</div></div>`;
}

// ---------------- Shared Live Chat & Presence ----------------

function appendChatSystem(text) {
  const feed = $("chatFeed");
  const div = document.createElement("div");
  div.className = "chat-sys";
  div.textContent = text;
  feed.appendChild(div);
  feed.scrollTop = feed.scrollHeight;
}

function appendChatMessage(msg) {
  const feed = $("chatFeed");
  const div = document.createElement("div");
  div.className = "chat-line";
  const dt = msg.time ? new Date(msg.time * 1000) : new Date();
  const ts = dt.toTimeString().slice(0, 5);
  const col = msg.color || colorForUsername(msg.user);

  const sTs = document.createElement("span");
  sTs.className = "chat-ts";
  sTs.textContent = ts;

  const sUser = document.createElement("span");
  sUser.className = "chat-user";
  sUser.style.color = col;
  sUser.textContent = msg.user;

  const sText = document.createElement("span");
  sText.className = "chat-text";
  sText.textContent = `: ${msg.text}`;

  div.append(sTs, sUser, sText);
  feed.appendChild(div);
  while (feed.children.length > 350) feed.firstChild.remove();
  feed.scrollTop = feed.scrollHeight;
}

// ---------------- Desktop Resizable Panes ----------------

function initResizers() {
  const hRes = $("hResizer");
  const rightPanel = $("rightPanel");
  const savedW = Number(localStorage.getItem("aoede_right_w") || 0);
  if (savedW >= 290 && savedW <= 680) rightPanel.style.width = `${savedW}px`;

  hRes.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = rightPanel.getBoundingClientRect().width;
    const onMove = (ev) => {
      const nextW = Math.max(290, Math.min(680, startW - (ev.clientX - startX)));
      rightPanel.style.width = `${nextW}px`;
    };
    const onUp = () => {
      localStorage.setItem("aoede_right_w", String(Math.round(rightPanel.getBoundingClientRect().width)));
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  });

  const res1 = $("vResizer1");
  const paneGroup = $("paneGroup");
  const paneChat = $("paneChat");
  const savedSplit = Number(localStorage.getItem("aoede_right_split") || 0);
  if (savedSplit >= 25 && savedSplit <= 75) {
    paneGroup.style.flex = `0 0 ${savedSplit}%`;
  }
  res1.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const startY = e.clientY;
    const topH = paneGroup.getBoundingClientRect().height;
    const botH = paneChat.getBoundingClientRect().height;
    const total = topH + botH;
    const onMove = (ev) => {
      const dy = ev.clientY - startY;
      const newTop = Math.max(150, Math.min(total - 130, topH + dy));
      paneGroup.style.flex = `0 0 ${newTop}px`;
    };
    const onUp = () => {
      const curTop = paneGroup.getBoundingClientRect().height;
      const curTotal = curTop + paneChat.getBoundingClientRect().height;
      if (curTotal > 200) {
        const pct = Math.round((curTop / curTotal) * 100);
        localStorage.setItem("aoede_right_split", String(pct));
      }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  });
}

// ---------------- Supporters Marquee & Donors List ----------------

function renderDonors() {
  const l = state.lang;
  const donors = state.donors || [];
  let tickerTxt = tr("donate_marquee_empty", l);
  if (donors.length) {
    const items = donors.map((d) => (d.amount ? `❤ ${d.name} (${d.amount})` : `❤ ${d.name}`)).join("   •   ");
    tickerTxt = `${tr("donate_marquee_prefix", l)}   ${items}   ★   ${tr("donate_marquee_cta", l)}`;
  }
  const seg = `<span class="donor-marquee-seg">${escapeHtml(tickerTxt)}</span>`;
  const track = $("donorMarqueeTrack");
  if (track) {
    track.innerHTML = seg + seg;
    const secs = Math.max(18, Math.min(60, Math.round(tickerTxt.length * 0.2)));
    track.style.animationDuration = `${secs}s`;
  }

  const list = $("donorList");
  if (list) {
    if (!donors.length) {
      list.innerHTML = `<div class="donor-empty">${escapeHtml(tr("donate_supporters_empty", l))}</div>`;
    } else {
      list.innerHTML = donors
        .map(
          (d) => `<div class="donor-item">
            <span class="donor-item-name">❤ ${escapeHtml(d.name)}</span>
            ${d.amount ? `<span class="donor-item-amt">— ${escapeHtml(d.amount)}</span>` : ""}
            ${d.note ? `<span class="donor-item-note">(${escapeHtml(d.note)})</span>` : ""}
          </div>`
        )
        .join("");
    }
  }
}

async function fetchDonors() {
  try {
    const res = await fetch(`/donors.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return;
    const raw = await res.json();
    const arr = Array.isArray(raw) ? raw : Array.isArray(raw?.donors) ? raw.donors : [];
    state.donors = arr
      .map((it) => {
        if (typeof it === "string" && it.trim()) return { name: it.trim(), amount: "", note: "" };
        if (it && typeof it === "object" && String(it.name || "").trim()) {
          return {
            name: String(it.name || "").trim(),
            amount: String(it.amount || "").trim(),
            note: String(it.note || "").trim(),
          };
        }
        return null;
      })
      .filter(Boolean);
    renderDonors();
  } catch {
    // Keep current marquee text silently
  }
}

// ---------------- Release Info for "Tải Bản Offline (.exe)" ----------------

async function fetchLatestOfflineRelease() {
  try {
    const res = await fetch("/api/release");
    const data = await res.json();
    const link = $("btnDownloadOffline");
    link.href = data.release_url || data.releases_url || RELEASES_URL;
    if (data.latest_version) {
      state.latestOfflineVer = data.latest_version;
      $("lblDownloadOff").textContent = tr("btn_download_off_ver", state.lang, { ver: data.latest_version });
      if (data.filename) {
        link.title = `GitHub Release: ${data.filename}`;
      }
    }
  } catch {
    // Keep default GitHub Releases link
  }
}

// ---------------- Bootstrap & Event Listeners ----------------

function init() {
  $("selLang").value = state.lang;
  $("selVersion").value = state.version;
  $("inpInterval").value = String(state.autoIntervalSec);
  $("inpChatName").value = localStorage.getItem("aoede_chat_name") || "";
  $("btnChatColor").style.color = state.chatColor;
  document.body.dataset.msub = state.mobileSubTab;

  applyLanguage();
  initResizers();
  appendChatSystem(tr("chat_welcome", state.lang));

  // Toolbar controls
  $("btnRefresh").onclick = () => {
    if (state.activeTab === "lobbies") fetchLobbies();
    else if (state.activeTab === "live") fetchTwitch(false);
    else if (state.activeTab === "team" || state.activeTab === "solo") fetchLeaderboard(state.activeTab);
  };
  $("btnModCopy").onclick = (e) => copyText(MOD_RELEASE_URL, e.currentTarget);
  $("btnDonateCopyStk").onclick = (e) => copyText(DONATE_BANK_ACCOUNT, e.currentTarget);
  $("btnDonateCopyPp").onclick = (e) => copyText(DONATE_PAYPAL_URL, e.currentTarget);
  $("donorMarquee").onclick = () => switchTab("donate");
  $("selVersion").onchange = (e) => {
    state.version = e.target.value;
    localStorage.setItem("aoede_ver", state.version);
    state.selectedRoomId = null;
    state.bindings = [];
    state.pendingAlly = null;
    state.pendingEnemy = null;
    state.lbStart = { team: 1, solo: 1 };
    state.lbLoadedKey = { team: null, solo: null };
    state.twLoadedVer = null;
    fetchLobbies();
    fetchTwitch(true);
    if (state.activeTab === "team" || state.activeTab === "solo") fetchLeaderboard(state.activeTab);
  };
  $("selLang").onchange = (e) => {
    state.lang = e.target.value;
    localStorage.setItem("aoede_lang_v2", state.lang);
    applyLanguage();
  };
  $("inpSearch").oninput = applyLobbyFilter;
  $("selType").onchange = applyLobbyFilter;
  $("chkOpen").onchange = applyLobbyFilter;
  $("chkAuto").onchange = scheduleAutoRefresh;
  $("inpInterval").onchange = () => {
    const val = Math.max(5, Math.min(120, Math.round(Number($("inpInterval").value || 10))));
    state.autoIntervalSec = val;
    $("inpInterval").value = String(val);
    localStorage.setItem("aoede_interval", String(val));
    scheduleAutoRefresh();
  };
  window.addEventListener("keydown", (e) => {
    if (e.key === "F5" && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      $("btnRefresh").click();
    } else if (e.key === "Escape") {
      if (!$("detailModal").classList.contains("hidden")) {
        $("detailModal").classList.add("hidden");
      } else {
        closePinfoDrawer();
      }
    }
  });

  // Tabs
  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.onclick = () => switchTab(b.dataset.tab);
  });
  document.querySelectorAll(".msub-btn").forEach((b) => {
    b.onclick = () => switchMobileSubTab(b.dataset.msub);
  });

  // Lobby table sorting & selection
  $("lobbyHead").onclick = (e) => {
    const th = e.target.closest("th[data-sort]");
    if (!th) return;
    const col = th.dataset.sort;
    if (state.sortCol === col) state.sortDesc = !state.sortDesc;
    else {
      state.sortCol = col;
      state.sortDesc = col === "players" || col === "avg";
    }
    renderLobbyHeader();
    applyLobbyFilter();
  };

  const handleRoomPick = (e) => {
    const item = e.target.closest("[data-room-id]");
    if (!item) return;
    const rid = item.dataset.roomId;
    if (rid !== state.selectedRoomId) {
      state.selectedRoomId = rid;
      state.bindings = [];
      state.pendingAlly = null;
      state.pendingEnemy = null;
      applyLobbyFilter();
      renderSelectedRoom();
    }
  };
  $("lobbyBody").onclick = handleRoomPick;
  $("lobbyCards").onclick = handleRoomPick;
  $("lobbyBody").ondblclick = () => {
    const r = getSelectedRoom();
    if (r?.join_url) window.location.href = r.join_url;
  };

  // Player roster click & bindings
  $("playerBody").addEventListener("change", (e) => {
    const chk = e.target.closest("input[data-bind]");
    if (!chk) return;
    toggleBinding(Number(chk.dataset.pid), chk.dataset.bind, chk.checked);
  });
  $("playerBody").addEventListener("click", (e) => {
    const editBtn = e.target.closest("button[data-edit-elo]");
    if (editBtn) {
      e.stopPropagation();
      const pid = Number(editBtn.dataset.editElo);
      const room = getSelectedRoom();
      const rawPlayer = (room?.players || []).find((x) => Number(x.profile_id) === pid);
      if (!rawPlayer || Number(rawPlayer.rating || 0) > 0) return;
      const alias = editBtn.dataset.alias || `#${pid}`;
      const cur = state.manualElos[pid] || "";
      const ans = window.prompt(tr("edit_elo_prompt", state.lang, { name: alias }), String(cur));
      if (ans === null) return;
      const trimmed = ans.trim();
      if (!trimmed) {
        delete state.manualElos[pid];
      } else {
        const val = Math.round(Number(trimmed));
        if (Number.isFinite(val) && val >= 400 && val <= 3500) {
          state.manualElos[pid] = val;
        }
      }
      renderSelectedRoom();
      return;
    }
    if (e.target.closest("input")) return;
    const trEl = e.target.closest("tr[data-pid]");
    if (!trEl) return;
    const pid = Number(trEl.dataset.pid);
    const room = getSelectedRoom();
    const p = (room?.players || []).find((x) => Number(x.profile_id) === pid);
    if (p) selectPlayerForInfo(p);
  });

  // Group mode toggle (ELO vs Skill+WR)
  document.querySelectorAll("#groupModeToggle .mode-pill").forEach((btn) => {
    btn.onclick = () => {
      state.groupMode = btn.dataset.gmode === "skill" ? "skill" : "elo";
      document.querySelectorAll("#groupModeToggle .mode-pill").forEach((b) => {
        b.classList.toggle("active", b.dataset.gmode === state.groupMode);
      });
      renderSelectedRoom();
    };
  });

  // Action buttons
  $("btnJoinRoom").onclick = () => {
    const r = getSelectedRoom();
    if (r?.join_url) window.location.href = r.join_url;
  };
  const openBalanceModalAndCopy = (e) => {
    if (!state.groupOptions.length) return;
    if (state.lastGroupText) copyText(state.lastGroupText, e.currentTarget, "btn_copied_team");
    renderDetailModal();
    $("detailModal").classList.remove("hidden");
  };
  $("btnBalanceCopy").onclick = openBalanceModalAndCopy;
  $("btnCopyTeam").onclick = openBalanceModalAndCopy;
  $("btnClearBinds").onclick = () => {
    state.bindings = [];
    state.pendingAlly = null;
    state.pendingEnemy = null;
    renderSelectedRoom();
  };

  // Team option pills & detail modal
  document.querySelectorAll("#optPills .opt-pill").forEach((btn) => {
    btn.onclick = () => {
      const idx = Number(btn.dataset.opt);
      if (idx < state.groupOptions.length) {
        state.selectedGroupOpt = idx;
        renderSelectedGroupOption();
      }
    };
  });
  $("btnCloseDetail").onclick = () => $("detailModal").classList.add("hidden");
  $("detailModal").onclick = (e) => {
    if (e.target === $("detailModal")) $("detailModal").classList.add("hidden");
  };

  // Slide-in Player Info drawer & search/copy
  $("btnOpenPinfo").onclick = togglePinfoDrawer;
  $("btnClosePinfo").onclick = closePinfoDrawer;
  $("rightPanel").addEventListener("click", (e) => {
    if (e.target === $("rightPanel") && document.body.classList.contains("pinfo-drawer-open")) {
      closePinfoDrawer();
    }
  });
  $("btnFindPlayer").onclick = searchPlayer;
  $("inpPsearch").onkeydown = (e) => {
    if (e.key === "Enter") searchPlayer();
  };
  $("btnCopyPinfo").onclick = (e) => {
    if (state.lastPlayerSummary) copyText(state.lastPlayerSummary, e.currentTarget);
  };

  // Leaderboard events
  $("inpLbSearch").oninput = renderLeaderboard;
  $("chkLbVn").onchange = renderLeaderboard;
  $("btnLbPrev").onclick = () => {
    const mode = state.activeTab === "solo" ? "solo" : "team";
    state.lbStart[mode] = Math.max(1, state.lbStart[mode] - 100);
    fetchLeaderboard(mode);
  };
  $("btnLbNext").onclick = () => {
    const mode = state.activeTab === "solo" ? "solo" : "team";
    state.lbStart[mode] += 100;
    fetchLeaderboard(mode);
  };
  $("lbBody").onclick = (e) => {
    const trEl = e.target.closest("tr[data-lb-pid]");
    if (!trEl) return;
    const pid = Number(trEl.dataset.lbPid);
    const mode = state.activeTab === "solo" ? "solo" : "team";
    const row = (state.lbRows[mode] || []).find((r) => Number(r.profile_id) === pid);
    if (row) selectPlayerForInfo(row);
  };

  // Twitch events
  $("inpTwSearch").oninput = renderTwitch;
  $("btnTwRefresh").onclick = () => fetchTwitch(false);
  $("btnTwStop").onclick = stopTwitchStream;
  $("twitchChannelList").onclick = (e) => {
    const card = e.target.closest(".tw-card[data-tw-login]");
    if (!card) return;
    const st = (state.twData.streams || []).find((s) => s.login === card.dataset.twLogin);
    if (st) playTwitchStream(st);
  };

  // Shared Chat & Presence
  const chatClient = new SharedLiveChat({
    onMessage: appendChatMessage,
    onStatus: (online) => {
      state.chatOnline = online;
      updateOnlineBadges();
    },
  });
  chatClient.start();

  const presenceClient = new SharedAppPresence({
    onCount: (cnt) => {
      state.appOnlineCount = Math.max(1, cnt);
      updateOnlineBadges();
    },
  });
  presenceClient.start();

  $("btnChatColor").onclick = () => {
    let next = randomChatColor();
    if (next === state.chatColor) next = randomChatColor();
    state.chatColor = next;
    localStorage.setItem("aoede_chat_color", next);
    $("btnChatColor").style.color = next;
  };
  $("inpChatName").onchange = () => {
    localStorage.setItem("aoede_chat_name", $("inpChatName").value.trim());
  };
  $("chatForm").onsubmit = (e) => {
    e.preventDefault();
    const name = $("inpChatName").value.trim();
    if (!name) {
      appendChatSystem(tr("chat_need_name", state.lang));
      $("inpChatName").focus();
      return;
    }
    const text = $("inpChatMsg").value.trim();
    if (!text) return;
    const now = performance.now();
    if (now - state.chatLastSend < 550) return;
    state.chatLastSend = now;
    localStorage.setItem("aoede_chat_name", name);
    $("inpChatMsg").value = "";
    const localMsg = chatClient.sendMessage(name, state.chatColor, text);
    if (localMsg) appendChatMessage(localMsg);
  };

  // Initial data loads
  fetchLobbies();
  setTimeout(() => fetchTwitch(true), 700);
  setTimeout(fetchDonors, 900);
  setTimeout(fetchLatestOfflineRelease, 1200);
}

init();
