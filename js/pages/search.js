// 홈 > 검색 결과 (Figma 09-11 결과, 09-12 결과 없음)
//  - 검색 API가 없어서 js/search.js가 내 팀의 할 일·회의록·자료를 불러 와 화면에서 찾음 (메모는 API 없음 → 제외)
import { api, requireLogin } from "../api.js";
import { mountLayout } from "../layout.js";
import { escapeHtml, getQuery } from "../common.js";
import { toast } from "../ui.js";
import { projectUrl } from "../team.js";
import { serverSearch, highlight, dueBadge, dueText, addRecent, searchUrl } from "../search.js";

requireLogin();
mountLayout();
const $ = (id) => document.getElementById(id);
const icon = (name) => `<span class="icon" style="--icon-url:url('/assets/icons/${name}.svg')" aria-hidden="true"></span>`;

const state = { q: "", team: null, tab: "all", teams: null, res: null };
let timer = 0;

// 서버 검색 (입력이 멈추고 0.25초 뒤에 요청, 늦게 온 응답은 버림)
function refresh() {
  clearTimeout(timer);
  state.res = null;
  render();
  if (!state.q) return;
  const q = state.q;
  const team = state.team;
  timer = setTimeout(async () => {
    try {
      const res = await serverSearch(q, team);
      if (q !== state.q || team !== state.team) return;
      state.res = res;
    } catch (err) {
      toast.error(err.message);
      state.res = { tasks: [], meetings: [], files: [], memos: [] };
    }
    render();
  }, 250);
}
const TABS = [
  ["all", "전체"],
  ["tasks", "할 일"],
  ["meetings", "회의록"],
  ["files", "자료"],
  ["memos", "메모"],
];

function taskRow(t, q) {
  const b = dueBadge(t);
  return `<a class="srch-row" href="${projectUrl(t.team_id)}">
      <span class="srch-ico">${icon("circle-check")}</span>
      <span class="srch-text"><b>${highlight(t.title, q)}</b>
        <small>${escapeHtml(t.team_name)}<i></i>${escapeHtml(t.who || "담당자 없음")}<i></i>${escapeHtml(dueText(t))}</small></span>
      ${b ? `<em class="srch-badge ${b.cls}">${b.text}</em>` : ""}
    </a>`;
}
function meetingRow(m, q) {
  const [, mm, dd] = (m.meeting_date ?? "").split("-");
  return `<a class="srch-row srch-row-tall" href="/pages/meeting-detail.html?team=${m.team_id}&meeting=${m.id}">
      <span class="srch-ico">${icon("message-square")}</span>
      <span class="srch-text"><b>${highlight(m.title, q)}</b>
        ${m.snippet ? `<span class="srch-snip">${highlight(m.snippet, q)}</span>` : ""}
        <small>${escapeHtml(m.team_name)}<i></i>${mm ? `${Number(mm)}.${dd}` : ""}${m.speaker ? `<i></i>${escapeHtml(m.speaker)} 님의 발언` : ""}</small></span>
    </a>`;
}
function fileRow(f, q) {
  return `<a class="srch-row" href="${projectUrl(f.team_id)}">
      <span class="srch-ico">${icon("file-text")}</span>
      <span class="srch-text"><b>${highlight(f.filename, q)}</b>
        <small>${escapeHtml(f.team_name)}<i></i>${escapeHtml(f.who || "")}<i></i>${escapeHtml(f.task_title ?? "")}</small></span>
    </a>`;
}

function memoRow(m, q) {
  return `<a class="srch-row" href="/pages/memo.html?team=${m.team_id}">
      <span class="srch-ico">${icon("memo-text")}</span>
      <span class="srch-text"><b>${highlight(m.text, q)}</b>
        <small>${escapeHtml(m.team_name)}<i></i>${escapeHtml(m.who)}${m.tag ? `<i></i>#${escapeHtml(m.tag)}` : ""}</small></span>
    </a>`;
}

function section(title, count, rows, moreHref, moreLabel) {
  if (!count) return "";
  return `<section class="srch-sec">
      <div class="srch-sec-head"><h2>${title} <b>${count}</b></h2>${moreHref ? `<a href="${moreHref}">${moreLabel}${icon("chevron-right")}</a>` : ""}</div>
      <div class="srch-list">${rows}</div>
    </section>`;
}

function render() {
  const q = state.q;
  $("clear").hidden = !q;
  if (!q) {
    $("tabs").innerHTML = "";
    $("results").innerHTML = `<div class="srch-empty"><b>검색어를 입력해 주세요</b><span>할 일, 회의록, 자료, 메모로 찾을 수 있어요</span></div>`;
    return;
  }
  if (!state.res) {
    $("results").innerHTML = `<div class="srch-empty"><span>찾는 중이에요…</span></div>`;
    return;
  }
  const r = state.res;
  const counts = { tasks: r.tasks.length, meetings: r.meetings.length, files: r.files.length, memos: r.memos.length };
  counts.all = counts.tasks + counts.meetings + counts.files + counts.memos;
  $("tabs").innerHTML = TABS.map(
    ([k, label]) =>
      `<button type="button" class="srch-tab${state.tab === k ? " is-active" : ""}" role="tab" aria-selected="${state.tab === k}" data-tab="${k}">${label} <b>${counts[k]}</b></button>`,
  ).join("");

  if (!counts.all) {
    $("results").innerHTML = `
      <div class="srch-none">
        <span class="srch-none-char"><img src="/assets/images/characters/z.svg" alt="" /></span>
        <h2>'${escapeHtml(q)}'과 맞는 결과가 없어요</h2>
        <p>띄어쓰기를 바꾸거나 더 짧은 단어로 다시 찾아보세요<br />팀 자료에 없는 내용은 자료 조사원 지니가 찾아 줄 수 있어요</p>
        <div class="srch-none-btns">
          <button type="button" class="srch-btn" id="none-clear">검색어 지우기</button>
          <a class="srch-btn is-primary" href="/pages/assistant.html">${icon("message-square")}지니에게 물어보기</a>
        </div>
      </div>`;
    $("none-clear").addEventListener("click", () => setQuery(""));
    return;
  }
  const show = (k) => state.tab === "all" || state.tab === k;
  $("results").innerHTML =
    (show("tasks") ? section("할 일", counts.tasks, r.tasks.map((t) => taskRow(t, q)).join("")) : "") +
    (show("meetings") ? section("회의록", counts.meetings, r.meetings.map((m) => meetingRow(m, q)).join("")) : "") +
    (show("files") ? section("자료", counts.files, r.files.map((f) => fileRow(f, q)).join("")) : "") +
    (show("memos") ? section("메모", counts.memos, r.memos.map((m) => memoRow(m, q)).join("")) : "");
}

function setQuery(q) {
  state.q = q.trim();
  $("q").value = q;
  const url = state.q ? searchUrl(state.q, state.team) : "/pages/search.html";
  history.replaceState(null, "", url);
  refresh();
}

$("form").addEventListener("submit", (e) => {
  e.preventDefault();
  addRecent($("q").value);
  state.tab = "all";
  setQuery($("q").value);
});
$("q").addEventListener("input", () => {
  state.q = $("q").value.trim();
  refresh();
});
$("clear").addEventListener("click", () => {
  setQuery("");
  $("q").focus();
});
$("tabs").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tab]");
  if (!b) return;
  state.tab = b.dataset.tab;
  render();
});
$("team").addEventListener("change", (e) => {
  state.team = Number(e.target.value) || null;
  history.replaceState(null, "", state.q ? searchUrl(state.q, state.team) : "/pages/search.html");
  refresh();
});

async function init() {
  state.q = (getQuery("q") ?? "").trim();
  state.team = Number(getQuery("team")) || null;
  $("q").value = state.q;
  refresh();
  try {
    state.teams = await api.get("/teams");
    $("team").innerHTML =
      `<option value="">모든 프로젝트</option>` +
      state.teams.map((t) => `<option value="${t.id}">${escapeHtml(t.name)}</option>`).join("");
    $("team").value = state.team ?? "";
  } catch (err) {
    toast.error(err.message);
  }
  if (!state.q) $("q").focus();
}
init();
