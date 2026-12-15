// 홈 > 최근 완료 (Figma 09-06 전체, 09-07 더보기 메뉴)
//  - GET /me/tasks 에서 완료(DONE)만, 결과물은 할 일별 자료 수(GET /tasks/{id}/uploads), 기여도는 난이도×10 (pointsOf)
import { api, requireLogin } from "../api.js";
import { getUser, refreshMe } from "../session.js";
import { mountLayout } from "../layout.js";
import { escapeHtml, todayKst, parseUtc, fmtRelative } from "../common.js";
import { toast, confirmModal } from "../ui.js";
import { projectUrl, pointsOf } from "../team.js";
import { mountTopbar, fetchUnreadCount } from "../topbar.js";
import { teamColor } from "../schedule.js";

requireLogin();
mountLayout();
const $ = (id) => document.getElementById(id);
const icon = (name) => `<span class="icon" style="--icon-url:url('/assets/icons/${name}.svg')" aria-hidden="true"></span>`;
const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
const state = { teams: [], done: [], files: new Map(), team: null, range: 14 };

const kstParts = (iso) => {
  const s = parseUtc(iso).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
  return { s, m: Number(s.slice(5, 7)), d: Number(s.slice(8)), w: WEEK[new Date(`${s}T00:00:00Z`).getUTCDay()] };
};
const daysAgo = (iso) => (Date.now() - parseUtc(iso).getTime()) / 86400000;
const teamName = (id) => state.teams.find((t) => t.id === id)?.name ?? "";

const inRange = (t) => !state.range || daysAgo(t.completed_at) <= state.range;
const inTeam = (t) => !state.team || t.team_id === state.team;

function renderStats() {
  const list = state.done.filter(inRange);
  const week = (from, to) => state.done.filter((t) => daysAgo(t.completed_at) >= from && daysAgo(t.completed_at) < to).length;
  const cur = week(0, 7);
  const prev = week(7, 14);
  const cmp = prev > 0 ? `${Math.abs(Math.round(((cur - prev) / prev) * 100))}% ${cur >= prev ? "더 많이" : "더 적게"} 끝냈어요` : `이번 주 ${cur}개를 끝냈어요`;
  const points = list.reduce((s, t) => s + pointsOf(t), 0);
  const label = state.range === 14 ? "최근 2주" : state.range === 30 ? "최근 30일" : "전체";
  $("stats").innerHTML = `
    <div class="hs-stat"><span class="hs-stat-ico is-green">${icon("check-circle-fill")}</span><div><small>${label} 동안 끝낸 일</small><b>${list.length}개</b></div></div>
    <div class="hs-stat"><span class="hs-stat-ico">${icon("zap")}</span><div><small>지난주와 비교</small><b>${cmp}</b></div></div>
    <div class="hs-stat"><span class="hs-stat-ico">${icon("award")}</span><div><small>받은 기여도</small><b>+${points}점</b></div></div>`;
}

function renderTabs() {
  const base = state.done.filter(inRange);
  const tab = (id, label, n) =>
    `<button type="button" class="hs-tab${state.team === id ? " is-active" : ""}" role="tab" aria-selected="${state.team === id}" data-team="${id ?? ""}">${escapeHtml(label)} <b>${n}</b></button>`;
  $("tabs").innerHTML =
    tab(null, "전체", base.length) +
    state.teams.map((t) => tab(t.id, t.name, base.filter((x) => x.team_id === t.id).length)).join("");
}

function row(t) {
  const c = teamColor(state.teams, t.team_id);
  const p = kstParts(t.completed_at);
  const today = p.s === todayKst();
  const time = parseUtc(t.completed_at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Seoul" });
  const n = state.files.get(t.id);
  return `<div class="rd-row" data-id="${t.id}">
      <a class="rd-title" href="${projectUrl(t.team_id)}">${icon("check-circle-fill")}<span>${escapeHtml(t.title)}</span></a>
      <span><i class="rd-pill" style="--bg:${c.bg};--tx:${c.text}">${escapeHtml(teamName(t.team_id))}</i></span>
      <span class="rd-when"><b>${today ? `오늘 ${time}` : `${p.m}.${String(p.d).padStart(2, "0")} (${p.w})`}</b><small>${fmtRelative(t.completed_at)}</small></span>
      <span class="rd-pts">+${pointsOf(t)}점</span>
      <span class="rd-out">${n ? `${icon("file-text")}파일 ${n}개` : `<em>-</em>`}</span>
      <span class="rd-more"><button type="button" class="rd-dots" data-more="${t.id}" aria-haspopup="menu" aria-label="${escapeHtml(t.title)} 더보기">${icon("more-horizontal")}</button></span>
    </div>`;
}

function renderTable() {
  const list = state.done.filter((t) => inRange(t) && inTeam(t));
  $("table").innerHTML =
    `<div class="rd-row rd-head"><span>한 일</span><span>프로젝트</span><span>완료한 날</span><span>기여도</span><span>결과물</span><span></span></div>` +
    (list.length
      ? list.map(row).join("")
      : `<div class="hs-empty"><b>이 기간에 끝낸 일이 없어요</b><span>기간을 늘리거나 다른 프로젝트를 골라 보세요</span></div>`);
}

function render() {
  renderStats();
  renderTabs();
  renderTable();
}

// ---------- 더보기 메뉴 (09-07) ----------
let menu = null;
const closeMenu = () => {
  menu?.remove();
  menu = null;
};
function openMenu(btn, task) {
  closeMenu();
  menu = document.createElement("div");
  menu.className = "rd-menu";
  menu.setAttribute("role", "menu");
  menu.innerHTML = `
    <a role="menuitem" href="${projectUrl(task.team_id)}">${icon("eye")}결과물 보기</a>
    <a role="menuitem" href="${projectUrl(task.team_id)}">${icon("file-text")}할 일 자세히 보기</a>
    <button type="button" role="menuitem" data-undo>${icon("refresh")}다시 진행 중으로 돌리기</button>`;
  document.body.appendChild(menu);
  const r = btn.getBoundingClientRect();
  menu.style.top = `${r.bottom + window.scrollY + 6}px`;
  menu.style.left = `${Math.max(12, r.right + window.scrollX - menu.offsetWidth)}px`;
  menu.querySelector("[data-undo]").addEventListener("click", async () => {
    closeMenu();
    const ok = await confirmModal({
      title: "다시 진행 중으로 돌릴까요?",
      description: "완료가 취소되고 이 할 일이 진행 중으로 돌아가요.",
      confirmText: "돌리기",
    });
    if (!ok) return;
    try {
      await api.patch(`/tasks/${task.id}`, { status: "DOING" });
      state.done = state.done.filter((t) => t.id !== task.id);
      toast.success("진행 중으로 돌렸어요");
      render();
    } catch (err) {
      toast.error(err.message);
    }
  });
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-more]");
  if (b) {
    e.stopPropagation();
    return menu && menu.dataset.for === b.dataset.more ? closeMenu() : (openMenu(b, state.done.find((t) => t.id === Number(b.dataset.more))), (menu.dataset.for = b.dataset.more));
  }
  if (!e.target.closest(".rd-menu")) closeMenu();
});
document.addEventListener("keydown", (e) => e.key === "Escape" && closeMenu());

$("tabs").addEventListener("click", (e) => {
  const b = e.target.closest("[data-team]");
  if (!b) return;
  state.team = Number(b.dataset.team) || null;
  render();
});
$("range").addEventListener("change", (e) => {
  state.range = Number(e.target.value);
  render();
});

async function init() {
  const me = getUser() || (await refreshMe().catch(() => null));
  const topbar = mountTopbar($("topbar"), { me, avatar: "char" });
  fetchUnreadCount().then(topbar.setUnread).catch(() => {});
  render();
  try {
    const [teams, tasks] = await Promise.all([api.get("/teams"), api.get("/me/tasks")]);
    state.teams = teams;
    state.done = tasks.filter((t) => t.status === "DONE" && t.completed_at).sort((a, b) => parseUtc(b.completed_at) - parseUtc(a.completed_at));
    render();
    // 결과물(자료) 수
    await Promise.all(
      state.done.map((t) =>
        api.get(`/tasks/${t.id}/uploads`).then((l) => state.files.set(t.id, l.length)).catch(() => {}),
      ),
    );
    renderTable();
  } catch (err) {
    toast.error(err.message);
  }
}
init();
