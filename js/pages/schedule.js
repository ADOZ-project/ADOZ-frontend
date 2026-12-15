// 홈 > 일정 (Figma 09-04 월간 캘린더, 09-05 일정 추가)
//  - 일정은 서버 API(js/schedule.js), 내 할 일 마감·프로젝트 마감도 같이 표시
import { api, requireLogin } from "../api.js";
import { getUser, refreshMe } from "../session.js";
import { mountLayout } from "../layout.js";
import { escapeHtml, todayKst } from "../common.js";
import { toast } from "../ui.js";
import { projectUrl } from "../team.js";
import { mountTopbar, fetchUnreadCount } from "../topbar.js";
import { itemsOn, teamColor, removeEvent, refreshEvents } from "../schedule.js";
import { openEventModal } from "../event-modal.js";

requireLogin();
mountLayout();
const $ = (id) => document.getElementById(id);
const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
const state = { teams: [], tasks: [], month: null, picked: todayKst() };

const toDate = (s) => new Date(`${s}T00:00:00Z`);
const toStr = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => toStr(new Date(toDate(s).getTime() + n * 86400000));
const ctx = () => ({ teams: state.teams, tasks: state.tasks });
const teamName = (id) => state.teams.find((t) => t.id === id)?.name ?? "";

function renderMonth() {
  const [y, m] = state.month;
  $("month-title").textContent = `${y}년 ${m}월`;
  const first = `${y}-${String(m).padStart(2, "0")}-01`;
  const start = addDays(first, -((toDate(first).getUTCDay() + 6) % 7)); // 그 주 월요일
  const total = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const weeks = Math.ceil((((toDate(first).getUTCDay() + 6) % 7) + total) / 7);
  const today = todayKst();
  const cells = [];
  for (let i = 0; i < weeks * 7; i++) {
    const day = addDays(start, i);
    const inMonth = day.slice(0, 7) === first.slice(0, 7);
    const items = itemsOn(day, ctx());
    const shown = items.slice(0, 2);
    const more = items.length - shown.length;
    const num = Number(day.slice(8));
    cells.push(`
      <div class="sch-cell${inMonth ? "" : " is-out"}${day === state.picked ? " is-picked" : ""}" data-day="${day}" role="button" tabindex="0" aria-label="${Number(day.slice(5, 7))}월 ${num}일 일정 ${items.length}개">
        <span class="sch-num${day === today ? " is-today" : ""}">${num}</span>
        ${shown
          .map((it) => `<span class="sch-chip" style="--bg:${it.color.bg};--tx:${it.color.text}" title="${escapeHtml(it.title)}">${it.kind === "event" ? `${it.time.slice(0, 5)} ` : ""}${escapeHtml(it.title)}</span>`)
          .join("")}
        ${more > 0 ? `<span class="sch-more">${more}개 더 있어요</span>` : ""}
      </div>`);
  }
  $("month").style.gridTemplateRows = `repeat(${weeks}, 1fr)`;
  $("month").innerHTML = cells.join("");
}

function renderLegend() {
  $("legend").innerHTML = state.teams
    .map((t) => `<li><i style="background:${teamColor(state.teams, t.id).dot}"></i>${escapeHtml(t.name)}</li>`)
    .join("");
}

function dayLabel(s) {
  const [, m, d] = s.split("-").map(Number);
  return { m, d, w: WEEK[toDate(s).getUTCDay()] };
}

function renderSide() {
  const { m, d, w } = dayLabel(state.picked);
  const items = itemsOn(state.picked, ctx());
  $("day-title").innerHTML = `${m}월 ${d}일 (${w}) <small>일정 ${items.length}개</small>`;
  $("day-list").innerHTML = items.length
    ? items
        .map((it) => {
          const href = it.kind === "event" ? "" : ` href="${projectUrl(it.team_id)}"`;
          const tag = it.kind === "event" ? "div" : "a";
          return `<${tag} class="sch-item"${href} style="--dot:${it.color.dot}">
            <small><i></i>${it.kind === "task" ? "" : ""}${escapeHtml(it.time)}</small>
            <strong>${escapeHtml(it.title)}</strong>
            <span>${escapeHtml(teamName(it.team_id))}</span>
            ${it.kind === "event" ? `<button type="button" class="sch-del" data-del="${it.id}" aria-label="${escapeHtml(it.title)} 일정 삭제">×</button>` : ""}
          </${tag}>`;
        })
        .join("")
    : `<p class="sch-none">이 날은 일정이 없어요</p>`;

  // 다가오는 일정: 오늘 다음 날부터 60일 안의 항목 4개
  const today = todayKst();
  const up = [];
  for (let i = 1; i <= 60 && up.length < 4; i++) {
    const day = addDays(today, i);
    for (const it of itemsOn(day, ctx())) if (up.length < 4) up.push({ ...it, day });
  }
  $("upcoming").innerHTML = up.length
    ? up
        .map((it) => {
          const l = dayLabel(it.day);
          return `<li><span class="sch-date"><b>${l.d}</b><small>${l.w}</small></span>
            <span><strong>${escapeHtml(it.title)}</strong><em><i style="background:${it.color.dot}"></i>${escapeHtml(teamName(it.team_id))}</em></span></li>`;
        })
        .join("")
    : `<li class="sch-none">다가오는 일정이 없어요</li>`;
}

function renderAll() {
  renderMonth();
  renderSide();
}

function openAdd(date) {
  openEventModal({
    teams: state.teams,
    date,
    onSaved: (ev) => {
      state.picked = ev.date;
      const [y, m] = ev.date.split("-").map(Number);
      state.month = [y, m];
      renderAll();
    },
  });
}

function bind() {
  const go = (delta) => {
    const d = new Date(Date.UTC(state.month[0], state.month[1] - 1 + delta, 1));
    state.month = [d.getUTCFullYear(), d.getUTCMonth() + 1];
    renderMonth();
  };
  $("prev").addEventListener("click", () => go(-1));
  $("next").addEventListener("click", () => go(1));
  $("today").addEventListener("click", () => {
    const t = todayKst();
    state.picked = t;
    state.month = [Number(t.slice(0, 4)), Number(t.slice(5, 7))];
    renderAll();
  });
  $("add-btn").addEventListener("click", () => openAdd(state.picked));
  const pick = (e) => {
    const c = e.target.closest("[data-day]");
    if (!c) return;
    state.picked = c.dataset.day;
    renderAll();
  };
  $("month").addEventListener("click", pick);
  $("month").addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), pick(e)));
  $("day-list").addEventListener("click", (e) => {
    const id = e.target.closest("[data-del]")?.dataset.del;
    if (!id) return;
    removeEvent(Number(id))
      .then(() => {
        toast.info("일정을 지웠어요");
        renderAll();
      })
      .catch((err) => toast.error(err.status === 403 ? "만든 사람이나 팀장만 지울 수 있어요" : err.message));
  });
}

async function init() {
  const me = getUser() || (await refreshMe().catch(() => null));
  const topbar = mountTopbar($("topbar"), { me, avatar: "char" });
  fetchUnreadCount().then(topbar.setUnread).catch(() => {});
  const t = todayKst();
  state.month = [Number(t.slice(0, 4)), Number(t.slice(5, 7))];
  bind();
  renderAll();
  try {
    state.teams = await api.get("/teams");
    const lists = await Promise.all(state.teams.map((tm) => api.get(`/teams/${tm.id}/tasks`).catch(() => [])));
    state.tasks = lists.flatMap((l, i) => l.map((x) => ({ ...x, team_id: state.teams[i].id })));
    await refreshEvents().catch((err) => toast.error(err.message));
    renderLegend();
    renderAll();
  } catch (err) {
    toast.error(err.message);
  }
}
init();
