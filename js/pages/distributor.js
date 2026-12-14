// 09 AI 업무 분배기 = 회의록 초안 검토·배분·확정
//  - 초안(DRAFT) 할 일: GET /meetings/{id}
//  - 룰렛·자동 배분 결과 → PATCH /tasks/{id} {assignee_id}
//  - 수정·삭제·추가: PATCH·DELETE /tasks/{id}, POST /teams/{id}/tasks (meeting_id → 초안으로 추가)
//  - 배분 확정: POST /meetings/{id}/confirm (409면 task_ids 강조)
import { api, requireLogin } from "../api.js";
import { getUser } from "../session.js";
import { PAGES } from "../config.js";
import { mountLayout } from "../layout.js";
import { escapeHtml, getQuery } from "../common.js";
import { toast, confirmModal } from "../ui.js";
import {
  characterHtml,
  characterOf,
  confettiHtml,
  diffPill,
  pointsOf,
  projectUrl,
  resolveTeam,
  DIFFICULTY,
} from "../team.js";

requireLogin();
mountLayout();
const $ = (id) => document.getElementById(id);
const me = getUser();

const state = {
  team: null,
  meeting: null,
  tasks: [], // 이 회의의 할 일 (초안 포함)
  spinning: false,
  rotation: 0,
  missing: new Set(), // 확정 409로 강조할 task id
  confirmedAt: null,
  agreed: [], // 배분에 동의한 팀원 id (POST /meetings/{id}/agree)
  sig: "", // 배분 내용이 바뀌면 동의가 초기화되므로 비교용
};

// 할 일마다 다시 돌리기 1번 (새로고침해도 유지)
const rerollKey = () => `adoz_reroll_${state.meeting?.id}`;
const rerollUsed = () => new Set(JSON.parse(sessionStorage.getItem(rerollKey()) || "[]"));
const markReroll = (taskId) => {
  const used = rerollUsed();
  used.add(taskId);
  sessionStorage.setItem(rerollKey(), JSON.stringify([...used]));
};

const members = () => state.team?.members ?? [];
const isDraft = () => state.meeting && !state.meeting.confirmed;
const drafts = () => state.tasks.filter((t) => t.status === "DRAFT");
const unassigned = () => drafts().filter((t) => !t.assignee_id);
const current = () => (isDraft() ? unassigned()[0] || null : null);
// 모든 할 일에 담당자가 정해져서 동의를 받을 수 있는 단계인가
const voting = () => isDraft() && drafts().length > 0 && unassigned().length === 0;
const allAgreed = () => members().length > 0 && members().every((m) => state.agreed.includes(m.user_id));
const iAgreed = () => state.agreed.includes(me?.id);
const memberName = (id) => members().find((m) => m.user_id === id)?.name ?? "";

// ---------- 포인트 계산 ----------
function pointsBy(tasks = state.tasks) {
  const pts = new Map(members().map((m) => [m.user_id, 0]));
  for (const t of tasks) if (t.assignee_id && pts.has(t.assignee_id)) pts.set(t.assignee_id, pts.get(t.assignee_id) + pointsOf(t));
  return pts;
}
const totalPoints = () => state.tasks.reduce((s, t) => s + pointsOf(t), 0);
const target = () => (members().length ? Math.round(totalPoints() / members().length) : 0);

// 룰렛 가중치: 목표를 채운 사람은 빠지고, 포인트가 적을수록 잘 걸림 (목표 - 포인트 + 10)
function wheelWeights() {
  const pts = pointsBy();
  const goal = target();
  let eligible = members().filter((m) => pts.get(m.user_id) < goal);
  if (!eligible.length) eligible = members();
  const weights = eligible.map((m) => ({ m, w: Math.max(goal - pts.get(m.user_id), 0) + 10 }));
  const sum = weights.reduce((s, x) => s + x.w, 0);
  return weights.map((x) => ({ ...x, ratio: x.w / sum }));
}
const excludedMembers = () => {
  const pts = pointsBy();
  const goal = target();
  return goal > 0 ? members().filter((m) => pts.get(m.user_id) >= goal) : [];
};

// 남은 일을 포인트 적은 사람부터 채우기 (자동 배분·공정 지수 예측에 같이 사용)
function greedyPlan() {
  const pts = pointsBy();
  const plan = [];
  for (const t of [...unassigned()].sort((a, b) => b.difficulty - a.difficulty)) {
    const min = Math.min(...pts.values());
    const pick = members().filter((m) => pts.get(m.user_id) === min);
    const m = pick[Math.floor(Math.random() * pick.length)];
    pts.set(m.user_id, pts.get(m.user_id) + pointsOf(t));
    plan.push({ task: t, member: m });
  }
  return { plan, pts };
}

// 공정 지수: 팀원 간 최대 차이 1P마다 0.4점 감점 (Figma: 10P 차이 → 96점)
const fairness = (pts) => {
  const vals = [...pts.values()];
  const diff = vals.length ? Math.max(...vals) - Math.min(...vals) : 0;
  return { diff, score: Math.max(0, Math.round(100 - diff * 0.4)) };
};

// ---------- 그리기 ----------
function renderHeader() {
  const t = state.tasks.length;
  const done = state.tasks.filter((x) => x.assignee_id).length;
  $("crumb").textContent = state.meeting ? `${state.team.name} · ${state.meeting.title}` : state.team?.name ?? "";
  $("progress-text").textContent = `${done} / ${t}`;
  $("progress-bar").style.width = t ? `${(done / t) * 100}%` : "0";
}

function taskItemHtml(t) {
  const cur = current();
  const isCur = cur && cur.id === t.id;
  const missing = state.missing.has(t.id) && !t.assignee_id;
  let lead, sub;
  if (t.assignee_id) {
    lead = characterHtml({ user_id: t.assignee_id });
    sub = `${escapeHtml(t.assignee_name || memberName(t.assignee_id))} 님에게 배분됨`;
  } else if (isCur) {
    lead = `<span class="slot" aria-hidden="true">?</span>`;
    sub = "지금 룰렛 돌리는 중…";
  } else {
    lead = `<span class="slot" aria-hidden="true"></span>`;
    sub = "추첨 대기";
  }
  if (missing) sub = "담당자를 정해 주세요";
  // AI가 이름을 찾았지만 팀원과 매칭 못 한 경우 안내
  if (!t.assignee_id && t.assignee_name_raw && !missing) sub += ` · AI는 '${escapeHtml(t.assignee_name_raw)}'로 인식했어요`;
  const cls = ["task-item", isCur && "is-current", !t.assignee_id && !isCur && "is-waiting", missing && "is-missing"]
    .filter(Boolean)
    .join(" ");
  return `<li><button type="button" class="${cls}" data-task="${t.id}" aria-label="${escapeHtml(t.title)} 수정">
      ${lead}
      <span class="task-text"><strong>${escapeHtml(t.title)}</strong><small>${sub}</small></span>
      ${diffPill(t)}
    </button></li>`;
}

function renderTasks() {
  const list = $("task-list");
  $("extract-pill").textContent = `AI 회의록에서 ${state.meeting?.tasks_from_ai ?? state.tasks.length}개 추출`;

  if (!state.meeting) {
    list.innerHTML = `<li class="task-empty">
        <img src="/assets/images/characters/d-mascot.svg" alt="" />
        <strong>아직 분배할 회의록이 없어요</strong>
        <p>회의 내용을 올리면 AI가 할 일을 찾아 줘요</p>
        <a class="round-btn primary" href="/pages/meetings.html">회의록 올리기</a>
      </li>`;
    $("summary").innerHTML = "";
    return;
  }
  if (!state.tasks.length) {
    list.innerHTML = `<li class="task-empty">
        <img src="/assets/images/characters/d-mascot.svg" alt="" />
        <strong>회의록에서 할 일을 찾지 못했어요</strong>
        <p>할 일을 직접 추가하면 룰렛으로 나눌 수 있어요</p>
        ${isDraft() ? `<button type="button" class="round-btn primary" data-add>+ 할 일 직접 추가</button>` : ""}
      </li>`;
    $("summary").innerHTML = "";
    return;
  }
  list.innerHTML =
    state.tasks.map(taskItemHtml).join("") +
    (isDraft() ? `<li><button type="button" class="add-task" data-add>+ 할 일 직접 추가</button></li>` : "");
  $("summary").innerHTML = `<span>총 ${totalPoints()}P ÷ ${members().length}명</span><b>1인 목표 ${target()}P</b>`;
}

// 원 둘레 점 24개
function renderDots() {
  $("wheel-dots").innerHTML = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    return `<i style="left:${228 + Math.sin(a) * 222 - 4}px;top:${228 - Math.cos(a) * 222 - 4}px"></i>`;
  }).join("");
}

const polar = (deg, r = 210) => {
  const a = (deg * Math.PI) / 180;
  return [210 + Math.sin(a) * r, 210 - Math.cos(a) * r];
};

// 룰렛을 애니메이션 없이 처음 위치로 (다음 그리기 전에 라벨이 똑바로 보이게)
function resetRotation() {
  const wheel = $("wheel");
  wheel.style.transition = "none";
  wheel.style.transform = "rotate(0deg)";
  void wheel.offsetWidth;
  wheel.style.transition = "";
  state.rotation = 0;
}

function renderWheel() {
  const wrap = $("wheel-wrap");
  if (!state.spinning) resetRotation();
  const cur = current();
  // 추첨할 일이 있으면 가중치대로, 다 배분됐으면 똑같이 나눔, 할 일이 없으면 회색 (09-07)
  const hasTasks = state.tasks.length > 0;
  const slices = cur ? wheelWeights() : members().map((m) => ({ m, ratio: 1 / members().length }));
  wrap.classList.toggle("is-empty", !hasTasks);

  let start = 0;
  const paths = [];
  const labels = [];
  for (const { m, ratio } of slices) {
    const sweep = ratio * 360;
    const end = start + sweep;
    const color = hasTasks ? characterOf(m.user_id).color : "#E6EBF1";
    if (slices.length === 1) {
      paths.push(`<circle cx="210" cy="210" r="210" fill="${color}" />`);
    } else {
      const [x0, y0] = polar(start);
      const [x1, y1] = polar(end);
      paths.push(
        `<path d="M210 210 L${x0} ${y0} A210 210 0 ${sweep > 180 ? 1 : 0} 1 ${x1} ${y1} Z" fill="${color}" stroke="#fff" stroke-width="4" stroke-linejoin="round" />`,
      );
    }
    const [lx, ly] = polar(start + sweep / 2, slices.length === 1 ? 0 : 118);
    labels.push(`<span class="wheel-label" style="left:${lx}px;top:${ly}px">
        <span class="face"><img src="/assets/images/characters/${characterOf(m.user_id).key}-mascot.svg" alt="" /></span>
        ${hasTasks ? `<b>${escapeHtml(m.name)}</b><small>${Math.round(ratio * 100)}%</small>` : ""}
      </span>`);
    m._slice = { start, end };
    start = end;
  }
  $("wheel").innerHTML = `<svg viewBox="0 0 420 420" aria-hidden="true">${paths.join("")}</svg>${labels.join("")}`;
  state.slices = slices;

  // 말풍선·추첨 중인 일·빠진 사람
  const bubble = $("bubble");
  if (!state.meeting || !state.tasks.length) bubble.textContent = "돌릴 할 일이 아직 없어요";
  else if (state.meeting.confirmed) bubble.textContent = "배분이 확정됐어요. 이제 각자 시작해 볼까요?";
  else if (!cur) bubble.textContent = "모두 배분했어요! 확정하면 칸반에 올라가요";
  else if (!state.spinning) bubble.textContent = "눈치 싸움은 그만! 포인트가 적은 사람일수록 잘 걸려요";

  const ex = cur ? excludedMembers() : [];
  const exEl = $("excluded");
  exEl.hidden = !ex.length;
  if (ex.length) {
    exEl.innerHTML = `<img src="/assets/images/characters/${characterOf(ex[0].user_id).key}-mascot.svg" alt="" />
      ${escapeHtml(ex.map((m) => m.name).join(", "))} 님은 목표 ${target()}P를 채워서 이번 추첨에서 빠졌어요`;
  }
  $("now").hidden = !cur;
  if (cur) {
    $("now-title").textContent = cur.title;
    $("now-pill").innerHTML = diffPill(cur);
  }

  const busy = state.spinning;
  $("spin-btn").disabled = !cur || busy;
  $("auto-btn").disabled = !cur || busy;
  $("spin-btn").textContent = state.meeting?.confirmed ? "배분 완료" : "룰렛 돌리기";
}

function renderPoints() {
  const pts = pointsBy();
  const goal = target();
  $("target").textContent = `목표 ${goal}P`;
  $("member-points").innerHTML = members()
    .map((m) => {
      const p = pts.get(m.user_id);
      const done = goal > 0 && p >= goal;
      const mine = state.tasks.filter((t) => t.assignee_id === m.user_id).map((t) => t.title);
      return `<li class="member-point${done ? " is-done" : ""}" style="--mp-color:${characterOf(m.user_id).color}">
          <div class="mp-top">
            ${characterHtml(m)}
            <span class="mp-name">${escapeHtml(m.name)}${m.user_id === me?.id ? " (나)" : ""}</span>
            ${voting() ? `<span class="agree-pill${state.agreed.includes(m.user_id) ? " is-on" : ""}">${state.agreed.includes(m.user_id) ? "동의함" : "동의 대기"}</span>` : ""}
            <span class="mp-points">${p}P</span>
            ${done ? `<span class="pill pill-ok">목표 달성</span>` : ""}
          </div>
          <span class="mp-bar"><i style="width:${goal ? Math.min(p / goal, 1) * 100 : 0}%"></i></span>
          <span class="mp-tasks">${mine.length ? escapeHtml(mine.join(", ")) : "아직 배분된 일이 없어요"}</span>
        </li>`;
    })
    .join("");

  // 공정 지수: 남은 일이 있으면 "예상"
  const fair = $("fairness");
  fair.hidden = !state.tasks.length;
  if (state.tasks.length) {
    const left = unassigned().length;
    const { diff, score } = fairness(left ? greedyPlan().pts : pts);
    $("fair-label").textContent = left ? "예상 공정 지수" : "공정 지수";
    $("fair-desc").textContent = left
      ? `모두 배분하면 팀원 간 차이가 ${diff}P 이내예요`
      : diff === 0
        ? `${members().length}명 모두 ${goal}P로 똑같이 나뉘었어요`
        : `팀원 간 차이가 ${diff}P예요`;
    $("fair-score").textContent = `${score}점`;
  }

  const btn = $("confirm-btn");
  const note = $("confirm-note");
  if (state.meeting?.confirmed) {
    btn.className = "round-btn primary";
    btn.textContent = "칸반 보드로 이동";
    btn.disabled = false;
    note.textContent = state.confirmedAt ? `${state.confirmedAt}에 확정됐어요` : "확정된 회의록이에요";
  } else if (voting() && !allAgreed()) {
    // 09-05: 모든 팀원이 동의해야 확정할 수 있어요
    const wait = members().filter((m) => !state.agreed.includes(m.user_id));
    btn.className = "round-btn dark";
    btn.disabled = state.spinning;
    if (iAgreed()) {
      btn.textContent = `팀원 동의 기다리는 중 (${state.agreed.length}/${members().length})`;
      btn.disabled = true;
      note.textContent = `${wait.map((m) => m.name).join(", ")} 님이 동의하면 확정할 수 있어요`;
    } else {
      btn.textContent = "이 배분에 동의하기";
      note.textContent = `동의한 팀원 ${state.agreed.length}/${members().length} · 모두 동의하면 확정할 수 있어요`;
    }
  } else {
    btn.className = "round-btn dark";
    btn.textContent = "배분 확정하고 칸반에 추가";
    btn.disabled = !state.tasks.length || state.spinning;
    note.textContent = !state.tasks.length
      ? "할 일을 먼저 추가해 주세요"
      : voting()
        ? "모두 동의했어요 · 확정하면 담당자에게 알림이 가요"
        : "할 일마다 다시 돌리기 1번 가능 · 확정하면 담당자에게 알림이 가요";
  }
}

const sigOf = () => JSON.stringify(drafts().map((t) => [t.id, t.title, t.assignee_id, t.difficulty, t.due_date]));

function render() {
  const sig = sigOf();
  if (sig !== state.sig) {
    state.sig = sig;
    state.agreed = []; // 배분이 바뀌면 서버도 동의를 초기화해요
  }
  renderHeader();
  renderTasks();
  renderWheel();
  renderPoints();
}

// ---------- 배정 ----------
async function assign(task, memberId) {
  const updated = await api.patch(`/tasks/${task.id}`, { assignee_id: memberId });
  Object.assign(task, updated);
  state.missing.delete(task.id);
}

// ---------- 룰렛 ----------
function pickWinner(slices) {
  let r = Math.random();
  for (const s of slices) {
    if ((r -= s.ratio) <= 0) return s;
  }
  return slices[slices.length - 1];
}

function spin(isReroll = false) {
  const task = current();
  if (!task || state.spinning) return;
  renderWheel(); // 최신 가중치로 다시 그림
  const slices = state.slices;
  const win = pickWinner(slices);
  const { start, end } = win.m._slice;
  // 바늘(위쪽)이 당첨 조각 안쪽에 오도록: 조각 가운데 ± 조각 폭의 35%
  const mid = (start + end) / 2 + (Math.random() - 0.5) * (end - start) * 0.7;
  state.rotation = 360 * 5 + (360 - mid);

  state.spinning = true;
  $("bubble").textContent = "두구두구… 누가 걸릴까요?";
  renderTasks();
  renderWheel();
  renderPoints();

  const wheel = $("wheel");
  wheel.style.transform = `rotate(${state.rotation}deg)`;
  const finish = () => {
    state.spinning = false;
    showResult(task, win.m, isReroll);
  };
  // 움직임 줄이기 설정이면 바로 결과
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return finish();
  wheel.addEventListener("transitionend", finish, { once: true });
}

function showResult(task, member, isReroll) {
  const before = pointsBy().get(member.user_id);
  const after = before + pointsOf(task);
  const canReroll = !isReroll && !rerollUsed().has(task.id);
  const remainAfter = unassigned().length - 1;

  const dim = document.createElement("div");
  dim.className = "modal-dim";
  dim.innerHTML = `
    <div class="result-modal" role="dialog" aria-modal="true" aria-labelledby="result-title" tabindex="-1">
      <div class="winner">${characterHtml(member)}${confettiHtml()}</div>
      <h2 id="result-title">${escapeHtml(member.name)} 님 당첨!</h2>
      <p>${isReroll ? "다시 돌린 결과예요. 이번 결과로 정해져요" : `${escapeHtml(member.name)} 님의 포인트가 ${before}P에서 ${after}P가 됐어요`}</p>
      <div class="result-task"><strong>${escapeHtml(task.title)}</strong>${diffPill(task)}</div>
      <div class="result-buttons">
        <button type="button" class="btn btn-soft" data-act="reroll" ${canReroll ? "" : "disabled"}>다시 돌리기 (${canReroll ? 1 : 0}번 남음)</button>
        <button type="button" class="btn btn-primary" data-act="next">${remainAfter > 0 ? "다음 할 일 돌리기" : "확인"}</button>
      </div>
      ${isReroll ? `<p class="result-note">다시 돌리기는 할 일마다 한 번씩만 쓸 수 있어요</p>` : ""}
    </div>`;

  const close = () => {
    document.removeEventListener("keydown", onKey);
    dim.remove();
  };
  const accept = async (spinNext) => {
    close();
    try {
      await assign(task, member.user_id);
    } catch (err) {
      toast.error(err.message);
    }
    render();
    if (spinNext && current()) spin();
  };
  const onKey = (e) => e.key === "Escape" && accept(false);

  dim.addEventListener("click", (e) => {
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "reroll") {
      markReroll(task.id);
      close();
      spin(true);
    } else if (act === "next") accept(remainAfter > 0);
  });
  document.addEventListener("keydown", onKey);
  document.body.appendChild(dim);
  dim.querySelector(".result-modal").focus();
}

// ---------- 자동 배분 ----------
async function autoDistribute() {
  const { plan } = greedyPlan();
  if (!plan.length) return;
  $("auto-btn").disabled = $("spin-btn").disabled = true;
  try {
    for (const { task, member } of plan) await assign(task, member.user_id);
    toast.success(`남은 할 일 ${plan.length}개를 자동으로 배분했어요`);
  } catch (err) {
    toast.error(err.message);
  }
  render();
}

// ---------- 할 일 수정·추가 (Figma에 없음 → 공통 모달 스타일) ----------
function openEditor(task) {
  const adding = !task;
  const editable = adding || task.status === "DRAFT";
  const prevFocus = document.activeElement;
  const options = members()
    .map((m) => `<option value="${m.user_id}" ${task?.assignee_id === m.user_id ? "selected" : ""}>${escapeHtml(m.name)}</option>`)
    .join("");
  const diff = task?.difficulty ?? 2;

  const dim = document.createElement("div");
  dim.className = "modal-dim";
  dim.innerHTML = `
    <form class="modal edit-modal" role="dialog" aria-modal="true" aria-labelledby="edit-title" tabindex="-1" novalidate>
      <h2 class="modal-title" id="edit-title">${adding ? "할 일 직접 추가" : editable ? "할 일 수정" : "할 일"}</h2>
      <label class="edit-field">할 일
        <input name="title" maxlength="300" value="${escapeHtml(task?.title ?? "")}" ${editable ? "" : "disabled"} required />
      </label>
      <label class="edit-field">마감일
        <input name="due" type="date" value="${task?.due_date ?? ""}" ${editable ? "" : "disabled"} />
      </label>
      <div class="edit-field" role="radiogroup" aria-label="난이도">난이도
        <div class="diff-group">${[3, 2, 1]
          .map(
            (d) => `<label><input type="radio" name="diff" value="${d}" ${d === diff ? "checked" : ""} ${editable ? "" : "disabled"} />
              <span>${DIFFICULTY[d].label} ${d * 10}P</span></label>`,
          )
          .join("")}</div>
      </div>
      <label class="edit-field">담당자
        <select name="assignee" ${editable ? "" : "disabled"}>
          ${!task?.assignee_id ? `<option value="">룰렛으로 정하기</option>` : ""}${options}
        </select>
        ${task?.assignee_id && editable ? `<span class="edit-hint">담당자를 비울 수는 없고 다른 팀원으로만 바꿀 수 있어요</span>` : ""}
      </label>
      <div class="modal-buttons">
        ${!adding && editable ? `<button type="button" class="edit-delete" data-act="delete">삭제</button>` : ""}
        <button type="button" class="btn btn-gray" data-act="cancel">${editable ? "취소" : "닫기"}</button>
        ${editable ? `<button type="submit" class="btn btn-primary">${adding ? "추가" : "저장"}</button>` : ""}
      </div>
    </form>`;

  const form = dim.querySelector("form");
  const close = () => {
    document.removeEventListener("keydown", onKey);
    dim.remove();
    prevFocus?.focus?.();
  };
  const onKey = (e) => e.key === "Escape" && close();

  dim.addEventListener("click", async (e) => {
    if (e.target === dim) return close();
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "cancel") close();
    if (act === "delete") {
      const ok = await confirmModal({
        title: "할 일을 삭제할까요?",
        description: `'${task.title}'을(를) 초안에서 지워요.`,
        confirmText: "삭제",
        danger: true,
      });
      if (!ok) return;
      try {
        await api.del(`/tasks/${task.id}`);
        state.tasks = state.tasks.filter((t) => t.id !== task.id);
        close();
        toast.success("할 일을 삭제했어요");
        render();
      } catch (err) {
        toast.error(err.message);
      }
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = new FormData(form);
    const title = String(f.get("title")).trim();
    if (!title) {
      form.querySelector("[name=title]").closest(".edit-field").classList.add("is-error");
      form.querySelector("[name=title]").focus();
      return;
    }
    const due = f.get("due") || null;
    const difficulty = Number(f.get("diff"));
    const assignee = f.get("assignee") ? Number(f.get("assignee")) : null;
    const submitBtn = form.querySelector("[type=submit]");
    submitBtn.disabled = true;
    try {
      if (adding) {
        const body = { title, difficulty, meeting_id: state.meeting.id };
        if (due) body.due_date = due;
        if (assignee) body.assignee_id = assignee;
        const created = await api.post(`/teams/${state.team.id}/tasks`, body);
        state.tasks.push(created);
        toast.success("할 일을 추가했어요");
      } else {
        const body = {};
        if (title !== task.title) body.title = title;
        if (difficulty !== task.difficulty) body.difficulty = difficulty;
        if (due && due !== task.due_date) body.due_date = due;
        if (!due && task.due_date) body.clear_due_date = true;
        if (assignee && assignee !== task.assignee_id) body.assignee_id = assignee;
        if (Object.keys(body).length) {
          Object.assign(task, await api.patch(`/tasks/${task.id}`, body));
          if (task.assignee_id) state.missing.delete(task.id);
          toast.success("할 일을 수정했어요");
        }
      }
      close();
      render();
    } catch (err) {
      submitBtn.disabled = false;
      toast.error(err.message);
    }
  });

  document.addEventListener("keydown", onKey);
  document.body.appendChild(dim);
  (editable ? form.querySelector("[name=title]") : form).focus();
}

// ---------- 확정 ----------
async function confirmAll() {
  if (state.meeting.confirmed) {
    location.href = projectUrl(state.team.id);
    return;
  }
  const btn = $("confirm-btn");
  btn.disabled = true;
  if (voting() && !allAgreed()) {
    try {
      const r = await api.post(`/meetings/${state.meeting.id}/agree`);
      state.agreed = r.agreed_user_ids;
      toast.success(allAgreed() ? "모두 동의했어요! 이제 확정할 수 있어요" : "동의했어요. 다른 팀원을 기다려요");
    } catch (err) {
      toast.error(err.message);
    }
    return render();
  }
  try {
    const m = await api.post(`/meetings/${state.meeting.id}/confirm`);
    state.meeting = { ...state.meeting, ...m };
    state.tasks = m.tasks;
    state.missing.clear();
    state.confirmedAt = new Date().toLocaleString("ko-KR", {
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone: "Asia/Seoul",
    });
    sessionStorage.removeItem(rerollKey());
    toast.success(`배분이 확정됐어요. 칸반 보드에 할 일 ${m.tasks.length}개를 추가했어요`);
  } catch (err) {
    if (err.status === 409 && err.taskIds.length) {
      state.missing = new Set(err.taskIds);
      toast.error(`담당자가 정해지지 않은 할 일이 ${err.taskIds.length}개 있어요`);
    } else toast.error(err.message);
  }
  render();
}

// ---------- 시작 ----------
async function init() {
  renderDots();
  try {
    const resolved = await resolveTeam();
    if (!resolved) return;
    state.team = await api.get(`/teams/${resolved.current.id}`);

    // ?meeting= 이 없으면: 확정 전 회의록 중 가장 최근 → 없으면 가장 최근 회의록
    let meetingId = Number(getQuery("meeting"));
    if (!meetingId) {
      const list = await api.get(`/teams/${state.team.id}/meetings`);
      meetingId = (list.find((m) => !m.confirmed) || list[0])?.id;
    }
    if (meetingId) {
      const m = await api.get(`/meetings/${meetingId}`);
      if (m.team_id !== state.team.id) state.team = await api.get(`/teams/${m.team_id}`);
      state.meeting = m;
      state.tasks = m.tasks;
      state.meeting.tasks_from_ai = m.tasks.length;
      state.agreed = m.agreed_user_ids ?? [];
      state.sig = sigOf();
    }
  } catch (err) {
    toast.error(err.message);
  }
  render();
}

$("task-list").addEventListener("click", (e) => {
  if (state.spinning) return;
  if (e.target.closest("[data-add]")) return openEditor(null);
  const id = Number(e.target.closest("[data-task]")?.dataset.task);
  const task = state.tasks.find((t) => t.id === id);
  if (task) openEditor(task);
});
$("spin-btn").addEventListener("click", () => spin());
$("auto-btn").addEventListener("click", autoDistribute);
$("confirm-btn").addEventListener("click", confirmAll);

// 다른 팀원의 동의를 5초마다 확인 (동의 대기 중일 때만)
setInterval(async () => {
  if (document.hidden || state.spinning || !state.meeting || !voting() || allAgreed()) return;
  try {
    const m = await api.get(`/meetings/${state.meeting.id}`);
    if (m.confirmed) {
      state.meeting = { ...state.meeting, ...m };
      state.tasks = m.tasks;
    } else if (JSON.stringify(m.agreed_user_ids) !== JSON.stringify(state.agreed)) {
      state.agreed = m.agreed_user_ids ?? [];
    } else return;
    render();
  } catch {
    /* 다음 주기에 다시 */
  }
}, 5000);

init();
