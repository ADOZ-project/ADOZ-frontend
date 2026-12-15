// 13 프로젝트 작업실: 내 팀 목록 + 팀 정보 + 팀원 초대 모달 + 작업 보드(칸반) + 진행률·기여도
import { stateViewHtml } from "../state-view.js";
import { api, requireLogin } from "../api.js";
import { getUser, refreshMe } from "../session.js";
import { PAGES } from "../config.js";
import { mountLayout } from "../layout.js";
import { escapeHtml, parseUtc, fmtRelative, getQuery, daysUntil, fmtShortDate, todayKst } from "../common.js";
import { toast } from "../ui.js";
import { avatarHtml, getLastTeamId, setLastTeamId, projectUrl, reportUrl } from "../team.js";
import { openInviteModal } from "../invite-modal.js";
import { openTeamManage } from "../team-modal.js";
import { projectMenuHtml } from "../project-menu.js";
import {
  COLUMNS,
  diffTag,
  pointsOf,
  doneDate,
  canChangeStatus,
  canReview,
  changeStatus,
  submitDone,
  submitMessage,
  approve,
} from "../task.js";
import { openTaskDetail, openTaskForm } from "../task-modal.js";

requireLogin();
const $ = (id) => document.getElementById(id);
const icon = (name) => `<span class="icon" style="--icon-url:url('/assets/icons/${name}.svg')" aria-hidden="true"></span>`;
const SOON = "아직 준비 중인 기능이에요";
const REFRESH_MS = 60000; // 다른 팀원이 바꾼 내용을 1분마다 다시 불러온다
const COACH_KEY = "adoz_coach_closed";

const state = {
  me: null,
  team: null,
  tasks: [],
  scores: [],
  files: new Map(), // REVIEW 카드에 보여줄 첫 번째 첨부 파일 이름
  mineOnly: false,
  sort: "due",
  filter: { assignees: new Set(), diffs: new Set() },
  updatedAt: null,
};

// "2026-12-17" → "2026.12.17"
const dotDate = (d) => d.replaceAll("-", ".");

function renderHeader() {
  const { team, me, scores } = state;
  document.title = `${team.name} | ADOZ`;
  $("crumb-team").textContent = team.name;
  $("team-name").textContent = team.name;

  const tags = [];
  if (team.deadline) {
    const n = daysUntil(team.deadline);
    tags.push(
      `<span class="tag tag-due">${n > 0 ? `마감까지 ${n}일` : n === 0 ? "오늘 마감" : `마감 ${-n}일 지남`}</span>`,
    );
  }
  const rank = scores.findIndex((s) => s.user_id === me?.id);
  if (rank >= 0) {
    tags.push(`<span class="tag tag-me">내 기여도 ${Math.round(scores[rank].total)}% (${rank + 1}위)</span>`);
  }
  // 기간: 시작은 팀 만든 날(created_at, KST), 끝은 마감일 (Figma 16-01 "2026.12.01 – 2026.12.17")
  const start = team.created_at ? new Date(parseUtc(team.created_at)).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" }) : null;
  if (team.deadline) tags.push(`<span class="project-period">${start ? `${dotDate(start)} – ` : "~ "}${dotDate(team.deadline)}</span>`);
  $("team-status").innerHTML = tags.join("");

  const shown = team.members.slice(0, 4);
  const more = team.members.length - shown.length;
  $("avatar-stack").innerHTML =
    shown.map((m) => avatarHtml(m)).join("") +
    (more > 0 ? `<span class="avatar avatar-more" aria-hidden="true">+${more}</span>` : "");
  $("avatar-stack").setAttribute("aria-label", `팀원 ${team.members.length}명`);
  $("avatar-stack").setAttribute("role", "img");
}

// ---------- 작업 보드 ----------

const memberOf = (id) => state.team.members.find((m) => m.user_id === id);
const firstName = (name = "") => (name.length >= 3 ? name.slice(1) : name); // "맹제우" → "제우"

function visibleTasks() {
  const { mineOnly, filter, me } = state;
  return state.tasks.filter(
    (t) =>
      (!mineOnly || t.assignee_id === me.id) &&
      (!filter.assignees.size || filter.assignees.has(t.assignee_id)) &&
      (!filter.diffs.size || filter.diffs.has(t.difficulty)),
  );
}

const byDue = (a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") || a.id - b.id;
const SORTS = {
  due: byDue,
  diff: (a, b) => b.difficulty - a.difficulty || byDue(a, b),
  new: (a, b) => b.id - a.id,
};

// 카드 오른쪽 아래: 마감일 / 오늘 마감 / 검토 대기 / 완료일
function dueHtml(t) {
  if (t.status === "REVIEW") return `<span class="card-due">검토 대기</span>`;
  if (t.status === "DONE") return `<span class="card-due">${doneDate(t)} 완료</span>`;
  if (!t.due_date) return `<span class="card-due">마감일 없음</span>`;
  const n = daysUntil(t.due_date);
  if (n === 0) return `<span class="due-chip">오늘 마감</span>`;
  if (n < 0) return `<span class="due-chip">${-n}일 지남</span>`;
  return `<span class="card-due">${fmtShortDate(t.due_date)} 마감</span>`;
}

function cardHtml(t, col) {
  const { team, me } = state;
  const tag = diffTag(t);
  const who = memberOf(t.assignee_id) ?? { user_id: t.assignee_id ?? 0, name: t.assignee_name ?? "미정" };
  const draggable = canChangeStatus(t, team, me) || canReview(t, me);
  const file = state.files.get(t.id);
  const done = t.status === "DONE";
  return `
    <article class="task-card${t.assignee_id === me.id ? " is-mine" : ""}" data-id="${t.id}" tabindex="0"
             draggable="${draggable}" aria-label="${escapeHtml(t.title)}, ${col.label}">
      <div class="card-top">
        <span class="card-tag" style="--tag-bg:${tag.bg};--tag-fg:${tag.fg}">${tag.label}</span>
        <button type="button" class="card-more" data-open aria-label="자세히 보기">${icon("more-horizontal")}</button>
      </div>
      <h4 class="card-title">${escapeHtml(t.title)}</h4>
      ${file ? `<div class="card-file">${icon("file-text")}<span>${escapeHtml(file)}</span></div>` : ""}
      <div class="card-who">
        <span class="card-person">${avatarHtml(who, "avatar-24")}${escapeHtml(who.name)}</span>
        ${dueHtml(t)}
      </div>
      <div class="card-foot" style="--st:${col.color}">
        <span class="card-points">${icon(done ? "circle-check" : "zap")}기여도 +${pointsOf(t)}점${done ? " 인정" : ""}</span>
        ${t.comment_count ? `<span class="card-comments" title="코멘트 ${t.comment_count}개">${icon("message-square")}${t.comment_count}</span>` : ""}
      </div>
      ${canReview(t, me) ? `<button type="button" class="feedback-btn" data-open>${icon("edit")}피드백 작성</button>` : ""}
    </article>`;
}

function renderBoard() {
  const list = visibleTasks();
  const sort = SORTS[state.sort];
  $("board-count").textContent = `전체 프로젝트 · 현재 ${state.tasks.length}개`;
  $("board").innerHTML = COLUMNS.map((col) => {
    const tasks = list.filter((t) => t.status === col.status).sort(sort);
    // 할 일·진행 중 칸에만 추가 (검토 요청·완료는 제출·승인으로만 들어감)
    const addable = col.status === "TODO" || col.status === "DOING";
    return `
      <section class="column" data-status="${col.status}" style="--col:${col.color};--col-hover:${col.hover}"
               aria-label="${col.label} ${tasks.length}개">
        <header class="column-head">
          <span class="column-name"><i></i>${col.label}<b>${tasks.length}</b></span>
          ${addable ? `<button type="button" class="column-plus" data-add="${col.status}" aria-label="${col.label}에 작업 추가">${icon("plus")}</button>` : ""}
        </header>
        <div class="column-cards">
          ${tasks.map((t) => cardHtml(t, col)).join("") || `<p class="column-empty">${state.tasks.length ? emptyText(col.status) : "비어 있어요"}</p>`}
        </div>
        ${addable ? `<button type="button" class="column-add" data-add="${col.status}">${icon("plus")}작업 추가</button>` : ""}
      </section>`;
  }).join("");
  // Figma 24-02: 할 일이 하나도 없으면 보드 위에 안내 카드
  if (!state.tasks.length) {
    $("board").insertAdjacentHTML(
      "beforeend",
      `<div class="board-empty">${stateViewHtml({
        char: "a",
        title: "아직 할 일이 없어요",
        lines: ["회의록을 올리면 AI가 할 일을 뽑아 줘요.", "직접 추가해도 좋아요"],
        buttons: [
          { label: "회의록 올리기", href: `/pages/meeting-upload.html?team=${state.team.id}`, kind: "primary" },
          { label: "새 작업 추가", act: "add-first", kind: "line", icon: "plus" },
        ],
      })}</div>`,
    );
  }
}

const emptyText = (status) =>
  ({
    TODO: "새로 시작할 작업이 없어요",
    DOING: "진행 중인 작업이 없어요",
    REVIEW: "승인을 기다리는 작업이 없어요",
    DONE: "아직 완료한 작업이 없어요",
  })[status];

// ---------- 오른쪽 패널: 진행률·기여도 ----------

function renderPanel() {
  const total = state.tasks.length;
  const moving = state.tasks.filter((t) => t.status !== "TODO").length;
  const pct = total ? Math.round((moving / total) * 100) : 0;
  $("progress-pct").textContent = `${pct}%`;
  $("progress-bar").style.width = `${pct}%`;
  $("progress-cap").textContent = total ? `전체 ${total}개 작업 중 ${moving}개 진행 및 완료` : "아직 등록된 작업이 없어요";

  const scores = state.team.members.map((m) => {
    const s = state.scores.find((x) => x.user_id === m.user_id);
    return { ...m, total: s ? Math.round(s.total) : 0 };
  });
  scores.sort((a, b) => b.total - a.total);
  $("contrib-list").innerHTML = scores
    .map(
      (s) => `<li>
        <span class="contrib-name">${avatarHtml(s, "avatar-24")}<span>${escapeHtml(s.name)}</span></span>
        <span class="contrib-bar"><i style="width:${s.total}%"></i></span>
        <span class="contrib-pct">${s.total}%</span>
      </li>`,
    )
    .join("");

  const [, m, d] = todayKst().split("-").map(Number);
  $("comment-date").textContent = `오늘, ${m}월 ${d}일`;
}

// ---------- 아티의 오늘의 한마디 (문구는 Figma 예시를 기준으로 상황별 임시 문구) ----------

function renderCoach() {
  const coach = $("coach");
  if (sessionStorage.getItem(COACH_KEY) === String(state.team.id)) return (coach.hidden = true);
  const { me, tasks } = state;
  const name = firstName(me.name);
  const open = tasks.filter((t) => t.assignee_id === me.id && (t.status === "TODO" || t.status === "DOING") && t.due_date);
  const today = open.filter((t) => daysUntil(t.due_date) === 0);
  const toReview = tasks.filter((t) => canReview(t, me));
  const total = tasks.length;
  const moving = tasks.filter((t) => t.status !== "TODO").length;
  let msg;
  if (today.length) {
    const t = today[0];
    const after = Math.round(((moving + (t.status === "TODO" ? 1 : 0)) / total) * 100);
    msg = `${name}님, 오늘 마감인 <b>‘${escapeHtml(t.title)}’</b>만 완료하면 전체 진행률 ${after}% 달성! 파이팅이에요!`;
  } else if (toReview.length) {
    msg = `${name}님, 팀원이 제출한 작업 ${toReview.length}개가 승인을 기다리고 있어요. 피드백을 남겨 주세요!`;
  } else if (open.length) {
    const t = [...open].sort(byDue)[0];
    const n = daysUntil(t.due_date);
    msg =
      n < 0
        ? `${name}님, <b>‘${escapeHtml(t.title)}’</b> 마감이 ${-n}일 지났어요. 지금 바로 마무리해 볼까요?`
        : `${name}님, <b>‘${escapeHtml(t.title)}’</b> 마감까지 ${n}일 남았어요. 오늘 조금만 해 둘까요?`;
  } else {
    msg = `${name}님, 오늘도 무임승차 없는 클린한 팀플! 새 작업을 추가해 볼까요?`;
  }
  $("coach-msg").innerHTML = msg;
  coach.hidden = false;
}

// ---------- 필터 ----------

function renderFilter() {
  const { filter, team } = state;
  $("filter-pop").innerHTML = `
    <fieldset><legend>담당자</legend>
      ${team.members
        .map(
          (m) => `<label><input type="checkbox" data-f="assignees" value="${m.user_id}" ${filter.assignees.has(m.user_id) ? "checked" : ""} />
            ${avatarHtml(m, "avatar-24")}${escapeHtml(m.name)}</label>`,
        )
        .join("")}
    </fieldset>
    <fieldset><legend>난이도</legend>
      ${[3, 2, 1]
        .map(
          (d) => `<label><input type="checkbox" data-f="diffs" value="${d}" ${filter.diffs.has(d) ? "checked" : ""} />
            ${["", "하", "중", "상"][d]} · ${d * 10}점</label>`,
        )
        .join("")}
    </fieldset>
    <button type="button" class="filter-reset" data-reset>필터 초기화</button>`;
  const n = filter.assignees.size + filter.diffs.size;
  $("filter-count").hidden = !n;
  $("filter-count").textContent = n;
}

function bindTools() {
  const pop = $("filter-pop");
  const btn = $("filter-btn");
  const toggle = (open) => {
    pop.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
  };
  btn.addEventListener("click", () => toggle(pop.hidden));
  document.addEventListener("click", (e) => {
    if (!pop.hidden && !e.target.closest(".tool-wrap")) toggle(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !pop.hidden) {
      toggle(false);
      btn.focus();
    }
  });
  pop.addEventListener("change", (e) => {
    const box = e.target.closest("[data-f]");
    if (!box) return;
    const set = state.filter[box.dataset.f];
    const v = Number(box.value);
    box.checked ? set.add(v) : set.delete(v);
    renderFilter();
    renderBoard();
  });
  pop.addEventListener("click", (e) => {
    if (!e.target.closest("[data-reset]")) return;
    state.filter.assignees.clear();
    state.filter.diffs.clear();
    renderFilter();
    renderBoard();
  });

  $("mine-only").addEventListener("change", (e) => {
    state.mineOnly = e.target.checked;
    renderBoard();
  });
  $("sort").addEventListener("change", (e) => {
    state.sort = e.target.value;
    $("sort-label").textContent = e.target.selectedOptions[0].textContent;
    renderBoard();
  });
  $("add-btn").addEventListener("click", () => openTaskForm(modalCtx({ status: "TODO" })));
  $("refresh-btn").addEventListener("click", () => load({ announce: true }));
  $("coach-close").addEventListener("click", () => {
    sessionStorage.setItem(COACH_KEY, String(state.team.id));
    $("coach").hidden = true;
  });
  $("comment-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = $("comment-input");
    const content = input.value.trim();
    if (!content) return;
    const btn = e.currentTarget.querySelector("button");
    btn.disabled = true;
    try {
      comments.unshift(await api.post(`/teams/${state.team.id}/comments`, { content }));
      input.value = "";
      renderComments();
    } catch (err) {
      toast.error(err.message);
    } finally {
      btn.disabled = false;
    }
  });
}

// ---------- 카드 열기·추가·끌어서 옮기기 ----------

function modalCtx(extra = {}) {
  return {
    team: state.team,
    me: state.me,
    ...extra,
    onChange: (updated, removedId) => {
      if (removedId) state.tasks = state.tasks.filter((t) => t.id !== removedId);
      else if (updated) {
        const i = state.tasks.findIndex((t) => t.id === updated.id);
        i >= 0 ? (state.tasks[i] = updated) : state.tasks.push(updated);
      }
      renderAll();
      refreshScores(); // 승인되면 기여도가 바뀐다
    },
  };
}

const taskById = (id) => state.tasks.find((t) => t.id === Number(id));

function bindBoard() {
  const board = $("board");
  board.addEventListener("click", (e) => {
    if (e.target.closest('[data-sv="add-first"]')) return openTaskForm(modalCtx({ status: "TODO" }));
    const add = e.target.closest("[data-add]");
    if (add) return openTaskForm(modalCtx({ status: add.dataset.add }));
    const card = e.target.closest(".task-card");
    if (card) openTaskDetail(taskById(card.dataset.id), modalCtx());
  });
  board.addEventListener("keydown", (e) => {
    const card = e.target.closest(".task-card");
    if (card && e.target === card && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      openTaskDetail(taskById(card.dataset.id), modalCtx());
    }
  });

  // 끌어서 다른 칸에 놓기: 할 일↔진행 중, 검토 요청 칸 = 완료 제출, 완료 칸 = 승인
  let dragId = null;
  board.addEventListener("dragstart", (e) => {
    const card = e.target.closest(".task-card");
    if (!card) return;
    dragId = Number(card.dataset.id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(dragId));
    card.classList.add("is-dragging");
  });
  board.addEventListener("dragend", () => {
    dragId = null;
    board.querySelectorAll(".is-dragging, .is-drop").forEach((el) => el.classList.remove("is-dragging", "is-drop"));
  });
  board.addEventListener("dragover", (e) => {
    const col = e.target.closest(".column");
    if (!col || dragId == null || !dropAction(taskById(dragId), col.dataset.status)) return;
    e.preventDefault();
    board.querySelectorAll(".is-drop").forEach((el) => el !== col && el.classList.remove("is-drop"));
    col.classList.add("is-drop");
  });
  board.addEventListener("dragleave", (e) => {
    const col = e.target.closest(".column");
    if (col && !col.contains(e.relatedTarget)) col.classList.remove("is-drop");
  });
  board.addEventListener("drop", async (e) => {
    const col = e.target.closest(".column");
    if (!col) return;
    e.preventDefault();
    col.classList.remove("is-drop");
    const task = taskById(dragId);
    const action = dropAction(task, col.dataset.status);
    if (!action) return;
    try {
      const updated = await action.run();
      modalCtx().onChange(updated);
      toast.success(action.message(updated));
    } catch (err) {
      toast.error(err.message);
    }
  });
}

// 끌어다 놓을 수 있는지 + 할 일
function dropAction(task, to) {
  const { team, me } = state;
  if (!task || task.status === to) return null;
  const mine = canChangeStatus(task, team, me);
  if (mine && (to === "TODO" || to === "DOING") && task.status !== "DONE") {
    return { run: () => changeStatus(task, to), message: () => (to === "TODO" ? "할 일로 옮겼어요" : "진행 중으로 옮겼어요") };
  }
  if (mine && to === "REVIEW" && (task.status === "TODO" || task.status === "DOING")) {
    return { run: () => submitDone(task), message: submitMessage };
  }
  if (to === "DONE" && canReview(task, me)) {
    return { run: () => approve(task), message: () => "승인했어요. 담당자의 기여도에 반영돼요" };
  }
  return null;
}

// ---------- 불러오기 ----------

function renderAll() {
  renderBoard();
  renderPanel();
  renderCoach();
  renderHeader();
  state.updatedAt = Date.now();
  renderUpdated();
}

function renderUpdated() {
  if (!state.updatedAt) return;
  const min = Math.floor((Date.now() - state.updatedAt) / 60000);
  $("updated-at").textContent = `마지막 업데이트 · ${min < 1 ? "방금 전" : `${min}분 전`}`;
}

async function refreshScores() {
  state.scores = await api.get(`/teams/${state.team.id}/contributions`).catch(() => state.scores);
  renderPanel();
  renderHeader();
}

// 검토 요청 카드에 첫 번째 첨부 파일 이름 (Figma "요구사항정의서_v1.0.pdf")
async function loadFiles() {
  const review = state.tasks.filter((t) => t.status === "REVIEW" && !state.files.has(t.id));
  await Promise.all(
    review.map((t) =>
      api
        .get(`/tasks/${t.id}/uploads`)
        .then((ups) => ups.length && state.files.set(t.id, ups[ups.length - 1].filename))
        .catch(() => {}),
    ),
  );
}

// ---------- 팀 코멘트 (API.md 5.6) ----------
let comments = [];
function renderComments() {
  const list = $("comment-list");
  if (!comments.length) {
    list.innerHTML = `<li class="comment-empty">아직 남긴 코멘트가 없어요.<br />팀원에게 한마디 남겨 보세요!</li>`;
    return;
  }
  const taskTitle = (id) => state.tasks.find((t) => t.id === id)?.title;
  list.innerHTML = [...comments] // 서버는 최신순 → 오래된 것부터
    .reverse()
    .map(
      (c) => `<li class="comment-item">
        ${avatarHtml({ user_id: c.user_id, name: c.name, character: c.character }, "avatar-24")}
        <div class="comment-body">
          <div class="comment-meta"><b>${escapeHtml(c.name)}</b>${fmtRelative(c.created_at)}${c.task_id && taskTitle(c.task_id) ? `<span class="comment-task" title="${escapeHtml(taskTitle(c.task_id))}">${escapeHtml(taskTitle(c.task_id))}</span>` : ""}</div>
          <p class="comment-text">${escapeHtml(c.content)}</p>
        </div>
      </li>`,
    )
    .join("");
  list.scrollTop = list.scrollHeight;
}
async function loadComments() {
  try {
    comments = await api.get(`/teams/${state.team.id}/comments`);
    renderComments();
  } catch {
    /* 못 불러와도 보드는 계속 쓸 수 있게 */
  }
}

async function load({ announce = false } = {}) {
  try {
    const [team, tasks, scores] = await Promise.all([
      api.get(`/teams/${state.team.id}`),
      api.get(`/teams/${state.team.id}/tasks`),
      api.get(`/teams/${state.team.id}/contributions`).catch(() => state.scores),
    ]);
    Object.assign(state, { team, tasks, scores });
    await loadFiles();
    loadComments();
    renderFilter();
    renderAll();
    if (announce) toast.success("최신 내용으로 바꿨어요");
  } catch (err) {
    if (announce || !state.updatedAt) toast.error(err.message);
  }
}

function boardSkeleton() {
  $("board").innerHTML = COLUMNS.map(
    (col) => `<section class="column" style="--col:${col.color}">
      <header class="column-head"><span class="column-name"><i></i>${col.label}</span></header>
      <div class="column-cards"><span class="bone card-bone"></span><span class="bone card-bone"></span></div>
    </section>`,
  ).join("");
}

async function init() {
  state.me = getUser() || (await refreshMe().catch(() => null));
  let teams;
  try {
    teams = await api.get("/teams");
  } catch (err) {
    mountLayout({ menuHtml: projectMenuHtml([], null) });
    toast.error(err.message);
    return;
  }
  // 팀이 없으면 07-02 팀 시작하기로
  if (!teams.length) return location.replace(PAGES.teamStart);

  const wanted = Number(getQuery("team")) || getLastTeamId();
  const current = teams.find((t) => t.id === wanted) || teams[0];
  setLastTeamId(current.id);
  if (Number(getQuery("team")) !== current.id) history.replaceState(null, "", projectUrl(current.id));

  mountLayout({ menuHtml: projectMenuHtml(teams, current.id) });
  document.querySelectorAll("[data-soon]").forEach((b) => b.addEventListener("click", () => toast.info(SOON)));
  boardSkeleton();

  state.team = current;
  await load();
  if (!state.team.members) {
    $("team-name").textContent = current.name;
    $("team-status").innerHTML = "";
    return;
  }
  bindTools();
  bindBoard();
  $("invite-btn").addEventListener("click", () => openInviteModal(state.team, state.me));
  $("manage-btn").addEventListener("click", () => openTeamManage({ team: state.team, me: state.me, onChange: () => load() }));
  $("report-btn").addEventListener("click", () => location.assign(reportUrl(state.team.id)));

  // 팀을 막 만들었으면 바로 초대 모달 (Figma 13 "새 프로젝트 생성 및 팀원 초대")
  if (getQuery("invite")) {
    history.replaceState(null, "", projectUrl(state.team.id));
    openInviteModal(state.team, state.me);
  }

  // 다른 팀원의 변경 반영 (모달이 열려 있거나 끌고 있을 땐 건너뜀)
  setInterval(() => {
    if (!document.hidden && !document.querySelector(".modal-dim, .is-dragging")) load();
    else renderUpdated();
  }, REFRESH_MS);
  setInterval(renderUpdated, 30000);
}
init();
