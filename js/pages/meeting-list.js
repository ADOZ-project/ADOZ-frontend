// 홈 > 회의 > 회의록 목록 (Figma 11-01)
//  - GET /teams/{id}/meetings (최신순) + 줄 수·할 일 수는 목록에 없어서 상세를 한 번씩 더 불러 채움
//  - 올린 사람은 API에 없어서 이 기기에서 올린 것만 표시 (BACKEND_REQUESTS.md)
import { stateViewHtml, showApiError } from "../state-view.js";
import { api, requireLogin } from "../api.js";
import { mountLayout } from "../layout.js";
import { escapeHtml } from "../common.js";
import { toast, bone } from "../ui.js";
import { resolveTeam, characterHtml } from "../team.js";
import { fmtMeetingDate, loadRaw, pillHtml } from "../meeting-log.js";

requireLogin();
mountLayout();
const $ = (id) => document.getElementById(id);

const TABS = [
  { key: "all", label: "전체", match: () => true },
  { key: "done", label: "확정됨", match: (m) => m.confirmed },
  { key: "wait", label: "검토 전", match: (m) => !m.confirmed },
];
const state = { team: null, meetings: [], tab: "all" };

const HEAD = `
  <div class="mrow mrow-head">
    <span>회의 제목</span><span>회의 날짜</span><span>인식된 발언</span><span>할 일</span><span>상태</span><span>올린 사람</span><span></span>
  </div>`;

function renderTabs() {
  $("tabs").innerHTML = TABS.map((t) => {
    const n = state.meetings.filter(t.match).length;
    return `<button type="button" class="mlog-tab${t.key === state.tab ? " is-active" : ""}" role="tab"
              aria-selected="${t.key === state.tab}" data-tab="${t.key}">${t.label} <b>${n}</b></button>`;
  }).join("");
}

function rowHtml(m) {
  const by = loadRaw(m.id)?.by;
  const who = by ? state.team.members.find((x) => x.user_id === by) : null;
  const count = m.tasks ? m.tasks.length : null;
  const taskText = count == null ? "-" : m.confirmed ? `할 일 ${count}개` : `초안 ${count}개`;
  return `
    <a class="mrow" href="/pages/meeting-detail.html?team=${state.team.id}&meeting=${m.id}">
      <span class="m-title">${escapeHtml(m.title)}</span>
      <span>${fmtMeetingDate(m.meeting_date)}</span>
      <span>${m.utterance_count == null ? "-" : `${m.utterance_count}줄`}</span>
      <span class="${m.confirmed ? "" : "is-draft-count"}">${taskText}</span>
      <span>${m.confirmed ? pillHtml("확정됨", "st-ok") : pillHtml("검토 전", "st-wait")}</span>
      <span class="m-by">${who ? `${characterHtml(who)}${escapeHtml(who.name)}` : "-"}</span>
      <i class="m-go" aria-hidden="true"></i>
    </a>`;
}

function renderTable() {
  const list = state.meetings.filter(TABS.find((t) => t.key === state.tab).match);
  if (!state.meetings.length) {
    // Figma 24-01: 회의록이 하나도 없으면 안내 카드만 (머리글 버튼·탭은 숨김)
    document.querySelector(".mlog-actions").hidden = true;
    $("tabs").hidden = true;
    $("table").innerHTML = stateViewHtml({
      char: "d",
      title: "아직 올린 회의록이 없어요",
      lines: ["새 회의를 시작하거나 끝난 회의의 회의록을 붙여넣어 보세요", "할 일과 담당자를 대신 정리해 드릴게요"],
      buttons: [
        { label: "새 회의 시작", href: `/pages/meetings.html?team=${state.team.id}`, kind: "line", icon: "mic" },
        { label: "첫 회의록 올리기", href: `/pages/meeting-upload.html?team=${state.team.id}`, kind: "primary", icon: "plus" },
      ],
    });
    return;
  }
  document.querySelector(".mlog-actions").hidden = false;
  $("tabs").hidden = false;
  $("table").innerHTML = HEAD + (list.length ? list.map(rowHtml).join("") : `<div class="mlog-empty">이 상태의 회의록이 없어요</div>`);
}

$("tabs").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tab]");
  if (!b) return;
  state.tab = b.dataset.tab;
  renderTabs();
  renderTable();
});

async function init() {
  $("table").innerHTML =
    HEAD +
    Array.from({ length: 5 }, () => `<div class="mrow" style="height:72px">${bone(220, 18)}</div>`).join("");
  try {
    const r = await resolveTeam();
    if (!r) return;
    state.team = r.current;
    // 팀 정보(members)는 /teams 목록에 이미 들어 있음
    $("crumb").innerHTML = `<span>${escapeHtml(state.team.name)}</span><i class="sep"></i><span>회의</span>`;
    const q = `?team=${state.team.id}`;
    $("start-btn").href = `/pages/meetings.html${q}`;
    $("upload-btn").href = `/pages/meeting-upload.html${q}`;

    const brief = await api.get(`/teams/${state.team.id}/meetings`);
    state.meetings = brief;
    renderTabs();
    renderTable();
    // 줄 수·할 일 수 채우기
    const details = await Promise.allSettled(brief.map((m) => api.get(`/meetings/${m.id}`)));
    details.forEach((d, i) => {
      if (d.status === "fulfilled") state.meetings[i] = { ...brief[i], ...d.value };
    });
    renderTable();
  } catch (err) {
    if (!showApiError($("table"), err, { retry: init })) {
      $("table").innerHTML = `<div class="mlog-empty"><b>회의록을 불러오지 못했어요</b><span>${escapeHtml(err.message)}</span></div>`;
      toast.error(err.message);
    }
  }
}
init();
