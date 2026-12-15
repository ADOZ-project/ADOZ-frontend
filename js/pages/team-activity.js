// 홈 > 팀 활동 (Figma 09-08 전체, 09-09 팀원 선택)
//  - 왼쪽: 지금 진행 중인 할 일이 있는 팀원 / 없는 팀원(자리 비움), 누르면 그 사람 활동만 보기
//  - 오른쪽: 할 일 완료·코멘트·자료·회의록을 모은 활동 피드 (전용 API가 없어 js/activity.js에서 모음)
import { requireLogin } from "../api.js";
import { getUser, refreshMe } from "../session.js";
import { mountLayout } from "../layout.js";
import { escapeHtml, todayKst, fmtRelative } from "../common.js";
import { toast } from "../ui.js";
import { avatarHtml, projectUrl } from "../team.js";
import { mountTopbar, fetchUnreadCount } from "../topbar.js";
import { teamColor } from "../schedule.js";
import { loadActivity } from "../activity.js";

requireLogin();
mountLayout();
const $ = (id) => document.getElementById(id);
const icon = (name) => `<span class="icon" style="--icon-url:url('/assets/icons/${name}.svg')" aria-hidden="true"></span>`;
const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
const state = { index: null, events: [], team: null, kind: "", user: null };

const day = (d) => d.toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
const teamName = (id) => state.index?.teams.find((t) => t.id === id)?.name ?? "";
const addDays = (s, n) => new Date(new Date(`${s}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);

function dayLabel(s) {
  const today = todayKst();
  const [, m, d] = s.split("-").map(Number);
  const w = WEEK[new Date(`${s}T00:00:00Z`).getUTCDay()];
  const base = `${m}월 ${d}일 (${w})`;
  return s === today ? `오늘 ${base}` : s === addDays(today, -1) ? `어제 ${base}` : base;
}

// ---------- 왼쪽: 팀원 ----------
function renderPeople() {
  const { teams, tasks } = state.index;
  const seen = new Set();
  const rows = [];
  for (const tm of teams.filter((t) => !state.team || t.id === state.team)) {
    for (const m of tm.members) {
      const key = `${tm.id}-${m.user_id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const doing = tasks.find((t) => t.team_id === tm.id && t.assignee_id === m.user_id && t.status === "DOING");
      const last = state.events.find((e) => e.team_id === tm.id && e.user_id === m.user_id);
      rows.push({ m, tm, doing, last });
    }
  }
  const working = rows.filter((r) => r.doing);
  const away = rows.filter((r) => !r.doing);
  const item = (r) => `
    <button type="button" class="ta-person${state.user === r.m.user_id ? " is-picked" : ""}" data-user="${r.m.user_id}" aria-pressed="${state.user === r.m.user_id}">
      <span class="ta-who">${avatarHtml(r.m)}<i class="${r.doing ? "is-on" : ""}"></i></span>
      <span class="ta-info"><b>${escapeHtml(r.m.name)} <small>${escapeHtml(r.tm.name)}</small></b>
        <em>${r.doing ? `'${escapeHtml(r.doing.title)}' 하는 중` : r.last ? `마지막 활동 ${fmtRelative(r.last.at.toISOString())}` : "아직 활동이 없어요"}</em></span>
    </button>`;
  $("people").innerHTML = `
    <h2>현재 작업 중 <b>${working.length}명</b></h2>
    <div class="ta-list">${working.length ? working.map(item).join("") : `<p class="hs-none">지금 작업 중인 팀원이 없어요</p>`}</div>
    ${away.length ? `<h2 class="ta-away">자리 비움 <b>${away.length}명</b></h2><div class="ta-list">${away.map(item).join("")}</div>` : ""}`;
}

// ---------- 오른쪽: 피드 ----------
const KIND_OF = { done: "done", review: "done", comment: "comment", upload: "upload", meeting: "meeting" };

function eventHtml(e) {
  const c = teamColor(state.index.teams, e.team_id);
  const who = e.type === "meeting" ? `<span class="ta-bot"><img src="/assets/images/characters/d.svg" alt="" /></span>` : avatarHtml({ user_id: e.user_id, name: e.name });
  const time = day(e.at) === todayKst() ? fmtRelative(e.at.toISOString()) : e.at.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Seoul" });
  const text =
    e.type === "done" ? `${escapeHtml(e.name)} 님이 '${escapeHtml(e.title)}'을(를) 완료했어요`
    : e.type === "review" ? `${escapeHtml(e.name)} 님이 '${escapeHtml(e.title)}'을(를) 제출했어요`
    : e.type === "comment" ? `${escapeHtml(e.name)} 님이 코멘트를 남겼어요`
    : e.type === "upload" ? `${escapeHtml(e.name)} 님이 자료 ${e.extra}개를 올렸어요`
    : `도도가 '${escapeHtml(e.title)}' 회의록을 정리했어요`;
  const extra =
    e.type === "comment" ? `<p class="ta-bubble">${escapeHtml(e.title)}</p>`
    : e.type === "upload" ? `<p class="ta-file">${icon("file-text")}${escapeHtml(e.title)}${e.extra > 1 ? ` 외 ${e.extra - 1}개` : ""}</p>`
    : "";
  return `<li class="ta-event">
      <i class="ta-dot"></i>
      <span class="ta-av">${who}</span>
      <div class="ta-body">
        <p>${text}</p>
        <div class="ta-meta"><a class="hs-pill" href="${projectUrl(e.team_id)}" style="--bg:${c.bg};--tx:${c.text}">${escapeHtml(teamName(e.team_id))}</a><span>${time}</span></div>
        ${extra}
      </div>
    </li>`;
}

function renderFeed() {
  const list = state.events.filter(
    (e) => (!state.team || e.team_id === state.team) && (!state.kind || KIND_OF[e.type] === state.kind) && (!state.user || e.user_id === state.user),
  );
  const who = state.user && state.index.teams.flatMap((t) => t.members).find((m) => m.user_id === state.user);
  $("chip").innerHTML = who
    ? `<button type="button" class="ta-chip" id="chip-x">${escapeHtml(who.name)} 님의 활동 ${icon("close")}</button>`
    : "";
  if (!list.length) {
    $("feed").innerHTML = `<div class="hs-empty"><b>아직 활동이 없어요</b><span>할 일을 끝내거나 코멘트·자료를 올리면 여기에 모여요</span></div>`;
    return;
  }
  const groups = new Map();
  for (const e of list) {
    const k = day(e.at);
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  $("feed").innerHTML = [...groups]
    .map(([k, items]) => `<h3 class="ta-day">${dayLabel(k)}</h3><ul class="ta-events">${items.map(eventHtml).join("")}</ul>`)
    .join("");
  $("chip-x")?.addEventListener("click", () => {
    state.user = null;
    render();
  });
}

function renderTabs() {
  const tab = (id, label) => `<button type="button" class="hs-tab${state.team === id ? " is-active" : ""}" role="tab" aria-selected="${state.team === id}" data-team="${id ?? ""}">${escapeHtml(label)}</button>`;
  $("tabs").innerHTML = tab(null, "전체") + state.index.teams.map((t) => tab(t.id, t.name)).join("");
}

function render() {
  renderTabs();
  renderPeople();
  renderFeed();
}

$("tabs").addEventListener("click", (e) => {
  const b = e.target.closest("[data-team]");
  if (!b) return;
  state.team = Number(b.dataset.team) || null;
  render();
});
$("kind").addEventListener("change", (e) => {
  state.kind = e.target.value;
  renderFeed();
});
$("people").addEventListener("click", (e) => {
  const b = e.target.closest("[data-user]");
  if (!b) return;
  const id = Number(b.dataset.user);
  state.user = state.user === id ? null : id;
  render();
});

async function init() {
  const me = getUser() || (await refreshMe().catch(() => null));
  const topbar = mountTopbar($("topbar"), { me, avatar: "char" });
  fetchUnreadCount().then(topbar.setUnread).catch(() => {});
  $("feed").innerHTML = `<div class="hs-empty"><span>불러오는 중이에요…</span></div>`;
  try {
    const { index, events } = await loadActivity();
    Object.assign(state, { index, events });
    render();
  } catch (err) {
    toast.error(err.message);
    $("feed").innerHTML = `<div class="hs-empty"><b>활동을 불러오지 못했어요</b><span>${escapeHtml(err.message)}</span></div>`;
  }
}
init();
