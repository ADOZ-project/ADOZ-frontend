// 홈 > 회의 > 회의록 상세 (Figma 11-02~05)
//  - GET /meetings/{id}, 삭제 DELETE /meetings/{id} (작성자·팀장만)
//  - 올린 사람·발언자별 횟수·원문은 API에 없어서 이 기기에서 올린 회의록만 표시 (BACKEND_REQUESTS.md)
import { api, requireLogin } from "../api.js";
import { getUser } from "../session.js";
import { mountLayout } from "../layout.js";
import { escapeHtml, getQuery } from "../common.js";
import { toast, confirmModal, openShell } from "../ui.js";
import { resolveTeam, characterHtml, characterOf, projectUrl } from "../team.js";
import { fmtMeetingDate, fmtDueShort, loadRaw, speakerCounts, TASK_STATUS, DIFF_LABEL, pillHtml } from "../meeting-log.js";

requireLogin();
mountLayout();
const $ = (id) => document.getElementById(id);
const me = getUser();

// 요약은 문장 단위로 나눠 불릿으로 (API는 한 덩어리 문자열)
const summaryLines = (s = "") =>
  s
    .split(/\r?\n|(?<=[.!?。])\s+/)
    .map((x) => x.replace(/^[•\-\s]+/, "").trim())
    .filter(Boolean);

function taskHtml(t, members) {
  const raw = t.assignee_name_raw;
  const who = t.assignee_id ? t.assignee_name || members.find((m) => m.user_id === t.assignee_id)?.name : null;
  const lead = t.assignee_id ? characterHtml({ user_id: t.assignee_id, character: members.find((m) => m.user_id === t.assignee_id)?.character }) : `<span class="slot"></span>`;
  const sub = !t.assignee_id
    ? `<small class="is-missing">담당자 미정${raw ? ` (AI는 '${escapeHtml(raw)}'로 인식)` : ""}</small>`
    : t.due_date
      ? `<small>${escapeHtml(who)} 담당 ${fmtDueShort(t.due_date)} 마감</small>`
      : `<small>${escapeHtml(who)} 담당 마감일 없음</small>`;
  const [dl, dc] = DIFF_LABEL[t.difficulty] || DIFF_LABEL[2];
  const st = TASK_STATUS[t.status] || TASK_STATUS.TODO;
  return `
    <li class="mtask">${lead}
      <div class="info"><b>${escapeHtml(t.title)}</b>${sub}</div>
      <div class="pills">${pillHtml(`난이도 ${dl}`, dc)}${pillHtml(st.label, st.cls)}</div>
    </li>`;
}

function renderSpeech(meeting, members) {
  const rec = loadRaw(meeting.id);
  if (!rec) {
    $("speech").innerHTML = `
      <div class="speech-head"><h3>인식된 발언</h3><span>${meeting.utterance_count}줄</span></div>
      <p class="speech-note">발언자별 횟수는 회의록을 올린 기기에서만 볼 수 있어요.</p>`;
    return;
  }
  // 이름 → 팀원 (전체 이름 / 성 뺀 이름)
  const counts = new Map();
  for (const [name, n] of speakerCounts(rec.raw)) {
    const m = members.find((x) => x.name === name) || members.find((x) => x.name.length >= 3 && x.name.slice(1) === name);
    const key = m ? m.user_id : `n:${name}`;
    const cur = counts.get(key) || { m, name: m?.name ?? name, n: 0 };
    cur.n += n;
    counts.set(key, cur);
  }
  const rows = members.map((m) => counts.get(m.user_id) || { m, name: m.name, n: 0 });
  for (const [k, v] of counts) if (typeof k === "string") rows.push(v);
  const max = Math.max(1, ...rows.map((r) => r.n));
  const speakers = rows.filter((r) => r.n > 0).length;
  const total = rows.reduce((a, r) => a + r.n, 0);
  $("speech").innerHTML = `
    <div class="speech-head"><h3>인식된 발언</h3><span>팀원 ${speakers}명이 ${total}번 발언</span></div>
    ${rows
      .map((r) => {
        const color = r.m ? characterOf(r.m.user_id, r.m.character).color : "#B1BCC6";
        const face = r.m ? characterHtml({ user_id: r.m.user_id, character: r.m.character }) : `<span class="char" style="--char-bg:#eef1f4"></span>`;
        return `<div class="speech-row">${face}<span>${escapeHtml(r.name)}</span>
          <span class="track"><i style="width:${(r.n / max) * 100}%;background:${color}"></i></span><span class="n">${r.n}번</span></div>`;
      })
      .join("")}`;
}

function showRaw(meeting) {
  const rec = loadRaw(meeting.id);
  if (!rec) return toast.info("원문은 회의록을 올린 기기에서만 볼 수 있어요");
  const { box, close } = openShell(
    `<div class="raw-modal"><h2 id="raw-title">회의 원문</h2><pre>${escapeHtml(rec.raw)}</pre>
      <button type="button" class="btn btn-gray" data-close>닫기</button></div>`,
    "raw-title",
  );
  box.querySelector("[data-close]").addEventListener("click", close);
}

async function init() {
  const id = Number(getQuery("meeting"));
  if (!id) return location.replace("/pages/meeting-list.html");
  try {
    const r = await resolveTeam();
    if (!r) return;
    const meeting = await api.get(`/meetings/${id}`);
    const team = r.teams.find((t) => t.id === meeting.team_id) || r.current;
    const members = team.members ?? [];
    const list = `/pages/meeting-list.html?team=${team.id}`;

    document.title = `${meeting.title} | ADOZ`;
    $("crumb").innerHTML = `<span>${escapeHtml(team.name)}</span><i class="sep"></i><a href="${list}">회의</a><i class="sep"></i><span>회의록</span>`;
    $("title").textContent = meeting.title;
    const rec = loadRaw(meeting.id);
    const by = rec?.by ? members.find((m) => m.user_id === rec.by) : null;
    $("desc").textContent = `${fmtMeetingDate(meeting.meeting_date)}${by ? ` ${by.name} 님이 올렸어요` : ""}`;

    // 요약
    $("summary").innerHTML = (summaryLines(meeting.summary).length ? summaryLines(meeting.summary) : ["요약이 아직 없어요"])
      .map((s) => `<li>${escapeHtml(s)}</li>`)
      .join("");
    renderSpeech(meeting, members);

    // 할 일 (확정 전이면 초안 + 안내 배너)
    const tasks = meeting.tasks ?? [];
    const review = `/pages/distributor.html?team=${team.id}&meeting=${meeting.id}`;
    $("tasks-title").innerHTML = meeting.confirmed
      ? `이 회의에서 나온 할 일 <em>${tasks.length}개</em>`
      : `AI가 찾은 할 일 초안 <em>${tasks.length}개</em>`;
    $("tasks").innerHTML = tasks.length
      ? tasks.map((t) => taskHtml(t, members)).join("")
      : `<li class="mlog-empty">이 회의에서 나온 할 일이 없어요</li>`;
    if (meeting.confirmed) {
      $("kanban").hidden = false;
      $("kanban").href = projectUrl(team.id);
    } else {
      const b = $("banner");
      b.hidden = false;
      b.innerHTML = `<span class="b-icon" aria-hidden="true">!</span>
        <span class="b-text"><b>아직 할 일을 확정하지 않았어요</b>
        <span>AI가 뽑은 초안 ${tasks.length}개를 검토하고 확정해야 담당자에게 배정돼요</span></span>
        <a class="mbtn mbtn-primary" href="${review}">할 일 검토하러 가기</a>`;
    }

    // 원문 보기 · 삭제 (작성자·팀장만, 11-03은 삭제 없음)
    $("raw-btn").hidden = false;
    $("raw-btn").addEventListener("click", () => showRaw(meeting));
    const iAmLeader = members.some((m) => m.user_id === me.id && m.role === "leader");
    // 작성자는 API에 없어서 이 기기에서 올린 것이면 작성자로 본다. 아니면 서버가 403으로 막는다
    if (iAmLeader || rec?.by === me.id) {
      $("delete-btn").hidden = false;
      $("delete-btn").addEventListener("click", async () => {
        const ok = await confirmModal({
          title: "이 회의록을 삭제할까요?",
          description: "요약과 발언 기록이 함께 사라지고\n삭제한 회의록은 되돌릴 수 없어요.",
          confirmText: "삭제하기",
          danger: true,
        });
        if (!ok) return;
        try {
          await api.del(`/meetings/${meeting.id}`);
          localStorage.removeItem(`adoz_meeting_raw_${meeting.id}`);
          toast.success("회의록을 삭제했어요");
          setTimeout(() => (location.href = list), 600);
        } catch (err) {
          toast.error(err.message);
        }
      });
    }
  } catch (err) {
    $("title").textContent = "회의록을 불러오지 못했어요";
    $("desc").textContent = err.message;
    toast.error(err.message);
  }
}
init();
