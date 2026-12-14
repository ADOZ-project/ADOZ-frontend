// 홈 > 수신함 (Figma 08): 마감 임박 · 제출 체크리스트 · 알림 · 이번 주 기여도 · AI 회의록 요약
import { api, requireLogin } from "../api.js";
import { getUser, refreshMe } from "../session.js";
import { NOTIFICATION_POLL_MS, PAGES } from "../config.js";
import { mountLayout } from "../layout.js";
import { escapeHtml, fmtRelative, todayKst, daysUntil, parseUtc } from "../common.js";
import { toast } from "../ui.js";
import { resolveTeam, projectUrl, reportUrl, characterByKey, toneOf, characterHtml } from "../team.js";
import { mountTopbar } from "../topbar.js";
import { TABS, notiMeta, notiHref } from "../notifications.js";
import { mountReceivedInvites } from "../received-invites.js";

requireLogin();
mountLayout();
const $ = (id) => document.getElementById(id);
const icon = (name) => `<span class="icon" style="--icon-url:url('/assets/icons/${name}.svg')" aria-hidden="true"></span>`;
const READ_KEY = "adoz_read_notis"; // 개별 "읽음"은 API가 없어서 이 기기에만 기록 (BACKEND_REQUESTS.md)
const UNDO_MS = 5000;

const state = {
  me: null,
  teams: [],
  team: null,
  tasks: [], // 내 할 일
  taskById: new Map(),
  notis: [],
  localRead: new Set(JSON.parse(localStorage.getItem(READ_KEY) || "[]")),
  tab: "all",
  pendingFlush: null, // {ids, timer}
};

const saveLocal = () => localStorage.setItem(READ_KEY, JSON.stringify([...state.localRead].slice(-300)));
const isUnread = (n) => !n.is_read && !state.localRead.has(n.id);
const teamName = (id) => state.teams.find((t) => t.id === id)?.name ?? "";

// ---------- 마감 임박 ----------
const endOfDay = (due) => new Date(`${due}T23:59:59+09:00`).getTime();

// 아직 안 끝낸 할 일 중 가장 급한 것: 24시간 안에 마감 → 마감이 지난 것(가장 최근) → 가장 가까운 마감
function pickDue() {
  const open = state.tasks.filter((t) => t.due_date && (t.status === "TODO" || t.status === "DOING"));
  const byDue = (a, b) => a.due_date.localeCompare(b.due_date);
  const now = Date.now();
  const future = open.filter((t) => endOfDay(t.due_date) >= now).sort(byDue);
  const late = open.filter((t) => endOfDay(t.due_date) < now).sort((a, b) => byDue(b, a));
  if (future[0] && endOfDay(future[0].due_date) - now < 86400000) return future[0];
  return late[0] ?? future[0] ?? null;
}

const pad = (n) => String(n).padStart(2, "0");
function fmtClock(ms) {
  const s = Math.floor(Math.abs(ms) / 1000);
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

function saysText(task, firstName, left) {
  if (left < 0) return `${firstName} 님, 마감이 지났어요. 지금이라도 내 볼까요?`;
  const h = left / 3600000;
  if (h < 1) return `${firstName} 님, ${task.title} 마감까지 한 시간도 안 남았어요!`;
  if (h < 24) return `${firstName} 님, ${task.title} 마감까지 ${Math.ceil(h)}시간도 안 남았어요!`;
  return `${firstName} 님, ${task.title} 마감까지 ${daysUntil(task.due_date)}일 남았어요!`;
}

let dueTask = null;
function renderDue() {
  dueTask = pickDue();
  const says = $("due-says");
  if (!dueTask) {
    says.hidden = true;
    $("due-card").innerHTML = `<p class="due-empty">마감이 임박한 할 일이 없어요. 여유 있게 팀플을 이어가요!</p>`;
    return renderCheck();
  }
  const first = state.me.name.length >= 3 ? state.me.name.slice(1) : state.me.name;
  const n = daysUntil(dueTask.due_date);
  const late = endOfDay(dueTask.due_date) < Date.now();
  const badge = late ? "마감 지남" : n === 0 ? "D-DAY" : `D-${n}`;
  const dayText = n === 0 ? "오늘" : n === 1 ? "내일" : dueTask.due_date.slice(5).replace("-", "월 ") + "일";
  $("due-card").innerHTML = `
    <div class="due-main">
      <h3>${escapeHtml(teamName(dueTask.team_id))}<b>${badge}</b></h3>
      <p>${escapeHtml(dueTask.title)} · ${dayText} 마감</p>
    </div>
    <div class="due-timer${late ? " is-late" : ""}" id="due-timer">
      <small id="due-label">${late ? "지난 시간" : "남은 시간"}</small>
      <strong id="due-clock"></strong>
      <span class="due-chip${late ? " is-late" : ""}" id="due-chip" hidden></span>
    </div>`;
  tickDue();
  renderCheck();
}

// 1초마다 시간·말풍선 갱신
function tickDue() {
  if (!dueTask) return;
  const left = endOfDay(dueTask.due_date) - Date.now();
  const late = left < 0;
  const clock = $("due-clock");
  if (!clock) return;
  clock.textContent = (late ? "+" : "") + fmtClock(left);
  $("due-label").textContent = late ? "지난 시간" : "남은 시간";
  $("due-timer").classList.toggle("is-late", late);
  const chip = $("due-chip");
  chip.className = `due-chip${late ? " is-late" : ""}`;
  chip.hidden = !(late || left < 86400000);
  chip.textContent = late ? "지금 내면 점수 절반 인정" : "지금 내면 마감 점수 만점";
  const first = state.me.name.length >= 3 ? state.me.name.slice(1) : state.me.name;
  const says = $("due-says");
  says.hidden = false;
  says.innerHTML = `<img src="/assets/images/characters/a-mascot.svg" alt="" /><span>${escapeHtml(saysText(dueTask, first, left))}</span>`;
}

// ---------- 제출 체크리스트 ----------
function renderCheck() {
  const host = $("check-card");
  if (!dueTask) return (host.innerHTML = `<p class="check-empty">제출할 할 일을 모두 끝냈어요</p>`);
  const list = state.tasks.filter((t) => t.team_id === dueTask.team_id).slice(0, 6);
  host.innerHTML = `
    <h3>제출 체크리스트</h3>
    <ul class="check-list">${list
      .map((t) => {
        const on = t.status === "DONE" || t.status === "REVIEW";
        return `<li><i class="check-box${on ? " is-on" : ""}">${on ? icon("check") : ""}</i><span title="${escapeHtml(t.title)}">${escapeHtml(t.title)}</span></li>`;
      })
      .join("")}</ul>
    <a class="check-go" href="${projectUrl(dueTask.team_id)}">지금까지 한 것만 제출${icon("chevron-right")}</a>`;
}

// ---------- 알림 ----------
const inTab = (n, tab) => tab === "all" || notiMeta(n.kind).tab === tab;

const EMPTY = {
  all: ["o", "새 알림이 없어요", "마감, 기여도, 회의록 소식이 생기면 여기로 알려 드릴게요"],
  deadline: ["a", "마감 독촉 알림이 없어요", "마감이 가까워지면 미리 알려 드릴게요"],
  contrib: ["d", "기여도 알림이 아직 없어요", "이번 주 기여도 리포트는 금요일 오후 6시에 도착해요"],
  meeting: ["d", "회의록 알림이 아직 없어요", "회의록이 정리되면 여기로 알려 드릴게요"],
  team: ["z", "팀 활동 알림이 아직 없어요", "팀원이 승인을 요청하면 여기로 알려 드릴게요"],
};

function renderTabs() {
  $("tabs").innerHTML = TABS.map((t) => {
    const unread = state.notis.filter((n) => isUnread(n) && inTab(n, t.key)).length;
    return `<button type="button" role="tab" class="noti-tab${t.key === state.tab ? " is-active" : ""}" data-tab="${t.key}" aria-selected="${t.key === state.tab}">${t.label}${unread ? `<b>${unread}</b>` : ""}</button>`;
  }).join("");
  $("read-all").disabled = !state.notis.some(isUnread);
}

function notiHtml(n) {
  const meta = notiMeta(n.kind);
  const task = state.taskById.get(n.task_id);
  const unread = isUnread(n);
  const ch = characterByKey(meta.mascot);
  const tag = task?.title ?? TABS.find((t) => t.key === meta.tab)?.label ?? "";
  return `<article class="noti${unread ? " is-unread" : ""}" data-id="${n.id}">
    <div class="noti-avatar"><span class="char" style="--char-bg:${ch.bg}"><img src="/assets/images/characters/${ch.key}.svg" alt="" /></span>${unread ? "<i></i>" : ""}</div>
    <div class="noti-body">
      <p class="noti-title">${escapeHtml(n.message)}${meta.badge ? `<b>${meta.badge}</b>` : ""}</p>
      <div class="noti-sub"><span class="noti-tag tag-${meta.tag}" title="${escapeHtml(tag)}">${escapeHtml(tag)}</span><span class="noti-hint">${meta.hint}</span></div>
    </div>
    <div class="noti-meta">${fmtRelative(n.created_at)}<span>${escapeHtml(teamName(task?.team_id))}</span></div>
    ${
      meta.action || unread
        ? `<div class="noti-actions">${meta.action ? `<a class="noti-go" href="${notiHref(n, task)}">${meta.action}${icon("chevron-right")}</a>` : ""}${unread ? `<button type="button" class="noti-read" data-read="${n.id}">읽음</button>` : ""}</div>`
        : ""
    }
  </article>`;
}

function renderList() {
  const list = state.notis.filter((n) => inTab(n, state.tab));
  if (!list.length) {
    const [key, title, sub] = EMPTY[state.tab];
    return ($("noti-list").innerHTML = `<div class="noti-empty"><img src="/assets/images/characters/${key}-mascot.svg" alt="" /><strong>${title}</strong><p>${sub}</p></div>`);
  }
  $("noti-list").innerHTML = list.map(notiHtml).join("");
}

function renderNotis() {
  renderTabs();
  renderList();
  topbar?.setUnread(state.notis.filter(isUnread).length);
}

// 모두 읽음: 5초 동안 되돌리기 가능 → 지나면 서버에 반영
function flushRead() {
  if (!state.pendingFlush) return;
  clearTimeout(state.pendingFlush.timer);
  state.pendingFlush = null;
  api.post("/me/notifications/read").catch(() => {});
}

function readAll() {
  if (state.pendingFlush) flushRead();
  const ids = state.notis.filter(isUnread).map((n) => n.id);
  if (!ids.length) return;
  ids.forEach((id) => state.localRead.add(id));
  state.pendingFlush = { ids, timer: setTimeout(flushRead, UNDO_MS) };
  renderNotis();
  toast(`알림 ${ids.length}개를 모두 읽음 처리했어요`, {
    type: "plain",
    action: "되돌리기",
    duration: UNDO_MS - 2000,
    onAction: () => {
      if (!state.pendingFlush) return;
      clearTimeout(state.pendingFlush.timer);
      state.pendingFlush = null;
      ids.forEach((id) => state.localRead.delete(id));
      renderNotis();
    },
  });
}

async function loadNotis() {
  try {
    state.notis = await api.get("/me/notifications");
  } catch (err) {
    if (!state.notis.length) $("noti-list").innerHTML = `<div class="noti-empty"><strong>알림을 불러오지 못했어요</strong><p>${escapeHtml(err.message)}</p></div>`;
    return;
  }
  // 내 할 일이 아닌 할 일(승인 요청 등)은 하나씩 가져와 제목·팀을 보여준다
  const missing = [...new Set(state.notis.map((n) => n.task_id).filter((id) => id && !state.taskById.has(id)))].slice(0, 30);
  await Promise.all(missing.map((id) => api.get(`/tasks/${id}`).then((t) => state.taskById.set(id, t)).catch(() => {})));
  renderNotis();
}

// ---------- 오른쪽 카드 ----------
async function renderContrib() {
  const host = $("contrib-card");
  try {
    const scores = await api.get(`/teams/${state.team.id}/contributions`);
    host.innerHTML = `
      <div class="side-head"><span>${escapeHtml(state.team.name)}</span><a href="${reportUrl(state.team.id)}">전체 보기${icon("chevron-right")}</a></div>
      ${scores
        .slice(0, 4)
        .map((s) => {
          const t = toneOf(s.user_id);
          return `<div class="rank-row" style="--c:${t.chart}">
            ${characterHtml(s)}
            <span class="rank-name">${escapeHtml(s.name)} 님${s.user_id === state.me.id ? " (나)" : ""}</span>
            <span class="rank-pct">${Math.round(s.total)}%</span>
            <span class="rank-bar"><i style="width:${Math.min(100, s.total)}%"></i></span>
          </div>`;
        })
        .join("")}`;
  } catch (err) {
    host.innerHTML = `<p class="side-muted">${escapeHtml(err.message)}</p>`;
  }
}

async function renderSummary() {
  const host = $("summary-card");
  try {
    const metas = await api.get(`/teams/${state.team.id}/meetings`);
    if (!metas.length) return (host.innerHTML = `<p class="side-muted">아직 회의록이 없어요.<br />회의를 마치면 AI가 정리해 줘요.</p>`);
    const m = await api.get(`/meetings/${metas[0].id}`);
    const points = (m.summary || "").split(/\n+|(?<=[.!?。])\s+/).map((x) => x.replace(/^[-•·\s]+/, "").trim()).filter(Boolean).slice(0, 3);
    const mine = (m.tasks || []).filter((t) => t.assignee_id === state.me.id && t.status !== "DRAFT").slice(0, 3);
    const [, mo, d] = m.meeting_date.split("-").map(Number);
    host.innerHTML = `
      <div class="sum-head"><span class="sum-chip">${m.ai_source === "rule" ? "자동 정리" : "AI 정리 완료"}</span><span>${mo}월 ${d}일 · ${escapeHtml(m.title)}</span></div>
      <p class="sum-label">정해진 것</p>
      <ul class="sum-list">${points.map((p) => `<li>${escapeHtml(p)}</li>`).join("") || "<li>요약이 아직 없어요</li>"}</ul>
      <p class="sum-label">내 할 일</p>
      ${
        mine.length
          ? mine.map((t) => `<div class="sum-task"><span>${escapeHtml(t.title)}</span>${t.due_date ? `<b>${daysUntil(t.due_date) === 0 ? "오늘" : `D-${daysUntil(t.due_date)}`}</b>` : ""}</div>`).join("")
          : `<div class="sum-task"><span>이 회의에서 맡은 할 일이 없어요</span></div>`
      }
      <a class="sum-go" href="${PAGES.distributor}">전체 회의록 보기</a>`;
  } catch (err) {
    host.innerHTML = `<p class="side-muted">${escapeHtml(err.message)}</p>`;
  }
}

// ---------- 시작 ----------
let topbar;
function bind() {
  $("tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]");
    if (!b) return;
    state.tab = b.dataset.tab;
    renderNotis();
  });
  $("read-all").addEventListener("click", readAll);
  $("noti-list").addEventListener("click", (e) => {
    const b = e.target.closest("[data-read]");
    if (!b) return;
    state.localRead.add(Number(b.dataset.read));
    saveLocal();
    renderNotis();
  });
  window.addEventListener("pagehide", flushRead);
}

async function init() {
  state.me = getUser() || (await refreshMe().catch(() => null));
  bind();
  topbar = mountTopbar($("topbar"), { me: state.me, avatar: "char" });
  $("due-card").innerHTML = `<span class="bone" style="width:100%;height:60px"></span>`;
  $("noti-list").innerHTML = `<span class="bone" style="width:100%;height:120px"></span>`;
  // 받은 초대 (수락·거절): 알림 목록 위에
  const inv = Object.assign(document.createElement("section"), { className: "recv-invites", hidden: true });
  $("noti-list").before(inv);
  mountReceivedInvites(inv);
  try {
    const r = await resolveTeam();
    if (!r) return;
    state.teams = r.teams;
    state.team = r.current;
    state.tasks = await api.get("/me/tasks");
    state.tasks.forEach((t) => state.taskById.set(t.id, t));
    topbar.setData({ teams: state.teams, tasks: state.tasks });
  } catch (err) {
    toast.error(err.message);
  }
  renderDue();
  setInterval(tickDue, 1000);
  await loadNotis();
  renderContrib();
  renderSummary();
  setInterval(() => {
    if (!document.hidden && !state.pendingFlush) loadNotis();
  }, NOTIFICATION_POLL_MS);
}
init();
