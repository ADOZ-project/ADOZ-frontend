// 홈 > 메인 (Figma 543:775): 인사말 · 내 작업 · 캘린더·일정 · 최근 완료 · 팀 활동
import { api, requireLogin } from "../api.js";
import { getUser, refreshMe } from "../session.js";
import { mountLayout } from "../layout.js";
import { escapeHtml, todayKst, daysUntil, fmtRelative, parseUtc } from "../common.js";
import { toast } from "../ui.js";
import { avatarHtml, projectUrl, resolveTeam } from "../team.js";
import { mountTopbar, fetchUnreadCount } from "../topbar.js";
import { loadEvents, refreshEvents } from "../schedule.js";
import { openEventModal } from "../event-modal.js";

requireLogin();
mountLayout();
const $ = (id) => document.getElementById(id);
const icon = (name) => `<span class="icon" style="--icon-url:url('/assets/icons/${name}.svg')" aria-hidden="true"></span>`;
const SOON = "아직 준비 중인 기능이에요";

const state = { me: null, teams: [], tasks: [], teamTasks: new Map(), range: "recent", month: null, picked: todayKst() };

// ---------- 날짜 도우미 (모두 KST 기준 "YYYY-MM-DD") ----------
const toDate = (s) => new Date(`${s}T00:00:00Z`);
const toStr = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => toStr(new Date(toDate(s).getTime() + n * 86400000));
const mondayOf = (s) => addDays(s, -((toDate(s).getUTCDay() + 6) % 7));
const kstDay = (iso) => parseUtc(iso).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
const inRange = (s, a, b) => s && s >= a && s <= b;
const teamName = (id) => state.teams.find((t) => t.id === id)?.name ?? "";
const isOpen = (t) => t.status === "TODO" || t.status === "DOING";

// ---------- 인사말 ----------
function renderGreet() {
  const h = Number(new Date().toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Seoul" }));
  const first = state.me.name.length >= 3 ? state.me.name.slice(1) : state.me.name;
  const line1 =
    h < 6 ? "늦은 시간까지 고생이 많아요. 무리하지 마세요!"
    : h < 11 ? "좋은 아침이에요. 오늘도 힘차게 시작해 볼까요?"
    : h < 14 ? "점심 맛있게 드셨나요?"
    : h < 18 ? "오후도 힘내 볼까요?"
    : h < 22 ? "저녁 맛있게 드셨나요?"
    : "오늘도 수고 많았어요!";
  const left = state.tasks.filter(isOpen).length;
  const line2 = left ? "남은 작업도 열심히 해보아요!" : "오늘 할 일을 모두 끝냈어요!";
  $("greet-text").innerHTML = `${escapeHtml(first)}님, ${line1}<br />${line2}`;
}

// ---------- 내 작업 ----------
function projectProgress(teamId) {
  const list = (state.teamTasks.get(teamId) ?? []).filter((t) => t.status !== "DRAFT");
  if (!list.length) return 0;
  return Math.round((list.filter((t) => t.status === "DONE").length / list.length) * 100);
}

function rangeBounds() {
  const mon = mondayOf(todayKst());
  if (state.range === "week") return [mon, addDays(mon, 6)];
  if (state.range === "next") return [addDays(mon, 7), addDays(mon, 13)];
  return null;
}

function renderWork() {
  const bounds = rangeBounds();
  let teams = [...state.teams];
  if (bounds) {
    teams = teams.filter(
      (t) =>
        inRange(t.deadline, ...bounds) ||
        state.tasks.some((k) => k.team_id === t.id && isOpen(k) && inRange(k.due_date, ...bounds)),
    );
  }
  teams.sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999"));

  $("work-list").innerHTML = teams.length
    ? teams
        .map((t) => {
          const mine = state.tasks.filter((k) => k.team_id === t.id).slice(0, 4);
          const n = t.deadline ? daysUntil(t.deadline) : null;
          const pct = projectProgress(t.id);
          const open = mine.filter(isOpen).length;
          return `<a class="proj" href="${projectUrl(t.id)}">
            <div>
              <h3>${escapeHtml(t.name)}${n === null ? "" : `<b class="${n <= 3 ? "is-hot" : ""}">${n < 0 ? "마감 지남" : n === 0 ? "D-DAY" : `D-${n}`}</b>`}</h3>
              <p class="proj-sub">${t.members.length}명 참여 · 내 남은 할 일 ${open}개</p>
              <div class="proj-foot">
                <div class="mini-stack">${t.members.slice(0, 5).map((m) => avatarHtml(m)).join("")}</div>
                <div class="proj-bar"><i style="width:${pct}%"></i></div>
                <span class="proj-pct">${pct}%</span>
              </div>
            </div>
            <div class="proj-tasks"><small>할 일</small><ul>${
              mine.length
                ? mine
                    .map((k) => {
                      const on = k.status === "DONE" || k.status === "REVIEW";
                      return `<li><i class="check-box${on ? " is-on" : ""}">${on ? icon("check") : ""}</i><span>${escapeHtml(k.title)}</span></li>`;
                    })
                    .join("")
                : "<li>맡은 할 일이 없어요</li>"
            }</ul></div>
          </a>`;
        })
        .join("")
    : `<p class="work-empty">${bounds ? "이 기간에 마감인 프로젝트가 없어요" : "참여 중인 프로젝트가 없어요"}</p>`;
}

// ---------- 캘린더 ----------
function eventsOn(day) {
  const list = state.tasks.filter((t) => t.due_date === day).map((t) => ({ kind: "task", t }));
  state.teams.filter((t) => t.deadline === day).forEach((t) => list.push({ kind: "team", t }));
  loadEvents().filter((e) => e.date === day).forEach((e) => list.unshift({ kind: "event", t: e })); // 서버 일정 (Figma 09-05)
  return list;
}

function renderCalendar() {
  const [y, m] = state.month;
  const first = `${y}-${String(m).padStart(2, "0")}-01`;
  const lead = (toDate(first).getUTCDay() + 6) % 7;
  const total = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const today = todayKst();
  const marked = new Set([...state.tasks.filter((t) => t.due_date).map((t) => t.due_date), ...state.teams.filter((t) => t.deadline).map((t) => t.deadline), ...loadEvents().map((e) => e.date)]);
  const cells = Array.from({ length: lead }, () => `<span class="cal-blank"></span>`);
  for (let d = 1; d <= total; d++) {
    const s = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    cells.push(`<button type="button" class="cal-day${s === today ? " is-today" : ""}${s === state.picked ? " is-picked" : ""}${marked.has(s) ? " has-event" : ""}" data-day="${s}" aria-label="${m}월 ${d}일">${d}</button>`);
  }
  $("calendar").innerHTML = `
    <div class="cal-head">
      <button type="button" data-month="-1" aria-label="이전 달"><span class="icon" style="--icon-url:url('/assets/icons/chevron-right.svg');transform:scaleX(-1)"></span></button>
      <strong>${y}년 ${m}월</strong>
      <button type="button" data-month="1" aria-label="다음 달">${icon("chevron-right")}</button>
    </div>
    <div class="cal-grid">${["월", "화", "수", "목", "금", "토", "일"].map((w) => `<span class="cal-dow">${w}</span>`).join("")}${cells.join("")}</div>`;
}

function renderDay() {
  const [, mo, d] = state.picked.split("-").map(Number);
  const list = eventsOn(state.picked);
  $("day-card").innerHTML = `
    <h3>${mo}월 ${d}일 일정</h3>
    ${
      list.length
        ? list
            .map(({ kind, t }) =>
              kind === "event"
                ? `<a class="event" style="--dot:#f5a524" href="/pages/schedule.html"><small><i></i>${t.start ? `${escapeHtml(t.start)} – ${escapeHtml(t.end || t.start)}` : "종일"}</small><strong>${escapeHtml(t.title)}</strong><span>${escapeHtml(teamName(t.team_id))}</span></a>`
                : kind === "team"
                ? `<a class="event" style="--dot:#f04452" href="${projectUrl(t.id)}"><small><i></i>프로젝트 마감</small><strong>${escapeHtml(t.name)}</strong><span>팀 마감일</span></a>`
                : `<a class="event" style="--dot:${t.status === "DONE" ? "#34c759" : "#458cff"}" href="${projectUrl(t.team_id)}"><small><i></i>${t.status === "DONE" ? "완료" : "종일 마감"}</small><strong>${escapeHtml(t.title)}</strong><span>${escapeHtml(teamName(t.team_id))}</span></a>`,
            )
            .join("")
        : `<p class="day-none">이 날은 일정이 없어요</p>`
    }
    <button type="button" class="event-add" id="event-add">+ 일정 추가</button>`;
  $("event-add").addEventListener("click", () =>
    openEventModal({ teams: state.teams, date: state.picked, onSaved: () => (renderCalendar(), renderDay()) }),
  );
}

// ---------- 최근 완료 ----------
function weekCount(from, to) {
  return state.tasks.filter((t) => t.status === "DONE" && t.completed_at && inRange(kstDay(t.completed_at), from, to)).length;
}

function renderDone() {
  const done = state.tasks.filter((t) => t.status === "DONE" && t.completed_at).sort((a, b) => parseUtc(b.completed_at) - parseUtc(a.completed_at));
  if (!done.length) return ($("done-card").innerHTML = `<p class="card-empty">아직 완료한 작업이 없어요.<br />첫 작업을 끝내 볼까요?</p>`);
  const today = todayKst();
  const thisWeek = weekCount(addDays(today, -6), today);
  const lastWeek = weekCount(addDays(today, -13), addDays(today, -7));
  const diff =
    lastWeek > 0
      ? `지난주 보다 <b>${thisWeek >= lastWeek ? "+" : "-"}${Math.abs(Math.round(((thisWeek - lastWeek) / lastWeek) * 100))}%</b> ${thisWeek >= lastWeek ? "더 많은" : "더 적은"} 작업을 완료했어요`
      : `최근 7일 동안 <b>${thisWeek}개</b>의 작업을 완료했어요`;
  $("done-card").innerHTML = `
    <div class="done-head"><span>${icon("check-circle")}${diff}</span><a class="done-all" href="/pages/recent-done.html">모두 보기</a></div>
    ${done
      .slice(0, 3)
      .map((t) => `<a class="done-row" href="${projectUrl(t.team_id)}"><div><strong>${escapeHtml(t.title)}</strong><small>${escapeHtml(teamName(t.team_id))}</small></div><time>${fmtRelative(t.completed_at)}</time>${icon("more-horizontal")}</a>`)
      .join("")}`;
}

// ---------- 팀 활동 ----------
function allTeamTasks() {
  return [...state.teamTasks.values()].flat().filter((t) => t.status !== "DRAFT");
}

function renderTeam() {
  const memberOf = (teamId, userId) => state.teams.find((t) => t.id === teamId)?.members.find((m) => m.user_id === userId);
  const seen = new Set();
  const doing = allTeamTasks()
    .filter((t) => t.status === "DOING" && t.assignee_id && t.assignee_id !== state.me.id)
    .filter((t) => (seen.has(t.assignee_id) ? false : seen.add(t.assignee_id)))
    .slice(0, 4);
  $("now-card").innerHTML = `
    <h3><span>현재 작업 중</span></h3>
    ${
      doing.length
        ? doing
            .map((t) => {
              const m = memberOf(t.team_id, t.assignee_id) ?? { user_id: t.assignee_id, name: t.assignee_name ?? "?" };
              return `<div class="now-row"><span class="who">${avatarHtml(m)}<i></i></span><div><strong>${escapeHtml(m.name)} 님</strong><small>${escapeHtml(t.title)} · ${escapeHtml(teamName(t.team_id))}</small></div></div>`;
            })
            .join("")
        : `<p class="card-empty">지금 작업 중인 팀원이 없어요</p>`
    }`;

  const today = todayKst();
  const feed = allTeamTasks()
    .filter((t) => t.completed_at && kstDay(t.completed_at) === today)
    .sort((a, b) => parseUtc(b.completed_at) - parseUtc(a.completed_at))
    .slice(0, 3);
  $("feed-card").innerHTML = `
    <div class="feed-head"><b>오늘</b><a class="feed-all" href="/pages/team-activity.html">전체 활동</a></div>
    ${
      feed.length
        ? `<ul class="feed">${feed
            .map(
              (t) =>
                `<li><p>${escapeHtml(t.assignee_name ?? "팀원")} 님이 '${escapeHtml(t.title)}' ${t.status === "DONE" ? "을(를) 완료했어요" : "을(를) 제출했어요"}</p><div class="feed-meta"><span class="feed-tag">${escapeHtml(teamName(t.team_id))}</span><span>${fmtRelative(t.completed_at)}</span></div></li>`,
            )
            .join("")}</ul>`
        : `<p class="card-empty">오늘은 아직 팀 활동이 없어요</p>`
    }`;
}

// ---------- 시작 ----------
function bind() {
  $("work-tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-range]");
    if (!b) return;
    state.range = b.dataset.range;
    document.querySelectorAll("#work-tabs button").forEach((x) => {
      x.classList.toggle("is-active", x === b);
      x.setAttribute("aria-selected", x === b);
    });
    renderWork();
  });
  $("calendar").addEventListener("click", (e) => {
    const nav = e.target.closest("[data-month]");
    if (nav) {
      const d = new Date(Date.UTC(state.month[0], state.month[1] - 1 + Number(nav.dataset.month), 1));
      state.month = [d.getUTCFullYear(), d.getUTCMonth() + 1];
      return renderCalendar();
    }
    const day = e.target.closest("[data-day]");
    if (day) {
      state.picked = day.dataset.day;
      renderCalendar();
      renderDay();
    }
  });
}

async function init() {
  state.me = getUser() || (await refreshMe().catch(() => null));
  const [y, m] = todayKst().split("-").map(Number);
  state.month = [y, m];
  const topbar = mountTopbar($("topbar"), { me: state.me, avatar: "letter" });
  bind();
  renderGreet();
  $("work-list").innerHTML = `<span class="bone" style="width:100%;height:150px"></span>`;
  fetchUnreadCount().then((n) => topbar.setUnread(n));
  try {
    const r = await resolveTeam();
    if (!r) return;
    state.teams = r.teams;
    state.tasks = await api.get("/me/tasks");
    topbar.setData({ teams: state.teams, tasks: state.tasks });
    renderGreet();
    // 프로젝트 진행률·팀 활동용: 팀마다 할 일 불러오기 (일부 실패해도 나머지는 표시)
    refreshEvents().then(() => (renderCalendar(), renderDay())).catch(() => {});
    await Promise.all(state.teams.map((t) => api.get(`/teams/${t.id}/tasks`).then((list) => state.teamTasks.set(t.id, list)).catch(() => {})));
  } catch (err) {
    toast.error(err.message);
  }
  renderWork();
  renderCalendar();
  renderDay();
  renderDone();
  renderTeam();
}
init();
