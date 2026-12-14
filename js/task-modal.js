// 할 일 상세·추가·수정 모달 (Figma에 없음 → 11-02 모달 스타일, DESIGN_REQUESTS.md 5·6번)
import { api, download } from "./api.js";
import { escapeHtml, fmtKst, fmtShortDate, daysUntil } from "./common.js";
import { toast, confirmModal } from "./ui.js";
import { avatarHtml, DIFFICULTY } from "./team.js";
import {
  columnOf,
  pointsOf,
  canChangeStatus,
  canReview,
  canEdit,
  changeStatus,
  submitDone,
  submitMessage,
  approve,
  reject,
} from "./task.js";

const icon = (name) => `<span class="icon" style="--icon-url:url('/assets/icons/${name}.svg')" aria-hidden="true"></span>`;

// 모달 틀: 바깥 클릭·Esc로 닫힘
function openShell(html, labelId) {
  const prevFocus = document.activeElement;
  const dim = document.createElement("div");
  dim.className = "modal-dim";
  dim.innerHTML = html;
  const box = dim.firstElementChild;
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-labelledby", labelId);
  box.tabIndex = -1;

  const onKey = (e) => {
    // 확인 모달이 위에 떠 있으면 그쪽이 먼저 닫힌다
    if (e.key === "Escape" && document.querySelectorAll(".modal-dim").length === 1) close();
  };
  const close = () => {
    document.removeEventListener("keydown", onKey);
    dim.remove();
    prevFocus?.focus?.();
  };
  dim.addEventListener("mousedown", (e) => {
    if (e.target === dim) close();
  });
  document.addEventListener("keydown", onKey);
  document.body.appendChild(dim);
  box.focus();
  return { dim, box, close };
}

function dueText(task) {
  if (!task.due_date) return "마감일 없음";
  const n = daysUntil(task.due_date);
  const date = fmtShortDate(task.due_date);
  if (task.status === "DONE" || task.status === "REVIEW") return `${date} 마감`;
  return n === 0 ? `${date} (오늘 마감)` : n < 0 ? `${date} (${-n}일 지남)` : `${date} (${n}일 남음)`;
}

/**
 * 할 일 상세 + 상태 변경·완료 제출·승인·보완 요청·수정·삭제
 * @param {object} task
 * @param {{team, me, onChange: (task|null, removedId?) => void}} ctx
 */
export function openTaskDetail(task, ctx) {
  const { team, me } = ctx;
  const col = columnOf(task.status);
  const assignee = team.members.find((m) => m.user_id === task.assignee_id);
  const mine = canChangeStatus(task, team, me);
  const reviewer = canReview(task, me);
  const leader = canEdit(team, me);

  // 상태별 버튼
  const actions = [];
  if (mine && task.status === "TODO") actions.push(["start", "시작하기", "btn-gray"]);
  if (mine && task.status === "DOING") actions.push(["back", "할 일로 되돌리기", "btn-gray"]);
  if (mine && (task.status === "TODO" || task.status === "DOING")) actions.push(["submit", "완료 제출", "btn-primary"]);
  if (reviewer) {
    actions.push(["reject", "보완 요청", "btn-gray"]);
    actions.push(["approve", "승인", "btn-primary"]);
  } else if (mine && task.status === "REVIEW") actions.push(["cancel", "제출 취소", "btn-gray"]);
  if (mine && task.status === "DONE") actions.push(["reopen", "다시 진행하기", "btn-gray"]);

  let note = "";
  if (task.status === "REVIEW" && !reviewer) note = "다른 팀원이 승인하면 완료돼요.";
  else if (!mine && !reviewer && task.status !== "DONE") note = "담당자와 팀장만 상태를 바꿀 수 있어요.";

  const { box, close } = openShell(
    `<div class="modal task-modal">
      <button type="button" class="task-modal-close" data-act="close" aria-label="닫기">${icon("close")}</button>
      <span class="task-status" style="--st:${col.color}"><i></i>${col.label}</span>
      <h2 class="modal-title" id="task-title">${escapeHtml(task.title)}</h2>
      <dl class="task-info">
        <dt>담당자</dt>
        <dd>${assignee ? `${avatarHtml(assignee, "avatar-24")}${escapeHtml(assignee.name)}` : escapeHtml(task.assignee_name ?? "미정")}</dd>
        <dt>마감일</dt><dd>${dueText(task)}</dd>
        <dt>난이도</dt><dd>${(DIFFICULTY[task.difficulty] ?? DIFFICULTY[2]).label} · 기여도 +${pointsOf(task)}점</dd>
        ${task.completed_at ? `<dt>완료 제출</dt><dd>${fmtKst(task.completed_at, { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })}</dd>` : ""}
      </dl>
      ${note ? `<p class="task-note">${note}</p>` : ""}
      <section class="task-files" aria-label="자료">
        <div class="task-files-head">
          <h3>자료</h3>
          <button type="button" class="task-edit-btn" data-act="pick-file">${icon("plus")}업로드</button>
          <input type="file" accept=".txt,.md,.csv,.docx,.pdf" hidden />
        </div>
        <ul class="file-list"><li class="file-empty">불러오는 중…</li></ul>
        <p class="edit-hint">txt · md · csv · docx · pdf, 10MB 이하 (hwp 불가)</p>
      </section>
      <form class="reject-box" hidden>
        <label class="edit-field">보완할 점 (선택)
          <textarea name="reason" maxlength="200" rows="3" placeholder="예) 예시를 더 추가해 주세요"></textarea>
        </label>
        <span class="edit-hint" data-count>0 / 200</span>
        <div class="modal-buttons">
          <button type="button" class="btn btn-gray" data-act="reject-cancel">취소</button>
          <button type="submit" class="btn btn-primary">보완 요청 보내기</button>
        </div>
      </form>
      ${leader ? `<div class="task-tools"><button type="button" class="task-edit-btn" data-act="edit">${icon("edit")}수정</button><button type="button" class="task-edit-btn is-danger" data-act="delete">삭제</button></div>` : ""}
      <div class="modal-buttons task-actions">
        ${actions.map(([act, label, cls]) => `<button type="button" class="btn ${cls}" data-act="${act}">${label}</button>`).join("")}
        ${actions.length ? "" : `<button type="button" class="btn btn-gray" data-act="close">닫기</button>`}
      </div>
    </div>`,
    "task-title",
  );

  setupFiles(box, task, me);

  const rejectBox = box.querySelector(".reject-box");
  const actionBar = box.querySelector(".task-actions");

  const run = async (btn, work) => {
    box.querySelectorAll("button").forEach((b) => (b.disabled = true));
    try {
      await work();
    } catch (err) {
      toast.error(err.message);
      box.querySelectorAll("button").forEach((b) => (b.disabled = false));
    }
  };
  const done = (updated, message) => {
    close();
    ctx.onChange(updated);
    toast.success(message);
  };

  box.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === "close") return close();
    if (act === "start") return run(btn, async () => done(await changeStatus(task, "DOING"), "진행 중으로 옮겼어요"));
    if (act === "back") return run(btn, async () => done(await changeStatus(task, "TODO"), "할 일로 되돌렸어요"));
    if (act === "submit") {
      return run(btn, async () => {
        const updated = await submitDone(task);
        done(updated, submitMessage(updated)); // 요청값이 아니라 응답의 status를 반영
      });
    }
    if (act === "approve") return run(btn, async () => done(await approve(task), "승인했어요. 담당자의 기여도에 반영돼요"));
    if (act === "reject") {
      actionBar.hidden = true;
      rejectBox.hidden = false;
      rejectBox.querySelector("textarea").focus();
      return;
    }
    if (act === "reject-cancel") {
      rejectBox.hidden = true;
      actionBar.hidden = false;
      return;
    }
    if (act === "cancel" || act === "reopen") {
      const ok = await confirmModal({
        title: act === "cancel" ? "완료 제출을 취소할까요?" : "다시 진행할까요?",
        description:
          act === "cancel" ? "진행 중으로 돌아가요. 다시 제출하면 승인을 새로 받아야 해요." : "완료가 취소되고 진행 중으로 돌아가요. 기여도에서도 빠져요.",
        confirmText: act === "cancel" ? "제출 취소" : "다시 진행",
      });
      if (!ok) return;
      return run(btn, async () => done(await changeStatus(task, "DOING"), "진행 중으로 옮겼어요"));
    }
    if (act === "edit") {
      close();
      return openTaskForm({ ...ctx, task });
    }
    if (act === "delete") {
      const ok = await confirmModal({
        title: "할 일을 삭제할까요?",
        description: `'${task.title}'을(를) 지우면 되돌릴 수 없어요.`,
        confirmText: "삭제",
        danger: true,
      });
      if (!ok) return;
      return run(btn, async () => {
        await api.del(`/tasks/${task.id}`);
        close();
        ctx.onChange(null, task.id);
        toast.success("할 일을 삭제했어요");
      });
    }
  });

  const textarea = rejectBox.querySelector("textarea");
  textarea.addEventListener("input", () => {
    rejectBox.querySelector("[data-count]").textContent = `${textarea.value.length} / 200`;
  });
  rejectBox.addEventListener("submit", (e) => {
    e.preventDefault();
    run(null, async () => done(await reject(task, textarea.value.trim()), "보완 요청을 보냈어요"));
  });
}

const UPLOAD_EXT = [".txt", ".md", ".csv", ".docx", ".pdf"];
const UPLOAD_MAX = 10 * 1024 * 1024;

// 자료 섹션: 목록 조회·업로드·다운로드 (API.md 5.6)
function setupFiles(box, task, me) {
  const list = box.querySelector(".file-list");
  const input = box.querySelector(".task-files input[type=file]");
  const pickBtn = box.querySelector("[data-act=pick-file]");
  let uploads = [];

  const render = () => {
    list.innerHTML = uploads.length
      ? uploads
          .map(
            (u) => `<li class="file-item">
              ${icon("file-text")}
              <span class="file-name" title="${escapeHtml(u.filename)}">${escapeHtml(u.filename)}</span>
              <span class="file-meta">${u.char_count.toLocaleString("ko-KR")}자${u.user_id === me.id ? " · 내가 올림" : ""}</span>
              <button type="button" class="file-down" data-down="${u.id}" aria-label="${escapeHtml(u.filename)} 다운로드">${icon("download")}</button>
            </li>`,
          )
          .join("")
      : `<li class="file-empty">아직 올린 자료가 없어요</li>`;
  };

  api
    .get(`/tasks/${task.id}/uploads`)
    .then((r) => {
      uploads = r;
      render();
    })
    .catch((err) => {
      list.innerHTML = `<li class="file-empty">${escapeHtml(err.message)}</li>`;
    });

  pickBtn.addEventListener("click", () => input.click());
  input.addEventListener("change", async () => {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    const ext = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
    if (!UPLOAD_EXT.includes(ext)) return toast.error("txt, md, csv, docx, pdf 파일만 올릴 수 있어요");
    if (file.size > UPLOAD_MAX) return toast.error("파일은 10MB 이하여야 해요");
    pickBtn.disabled = true;
    try {
      const up = await api.upload(`/tasks/${task.id}/uploads`, file, { timeout: 60000 });
      uploads.push(up);
      render();
      toast.success(up.char_count ? "자료를 올렸어요. 기여도에 반영돼요" : "올렸지만 글자를 읽지 못했어요 (기여도 0)");
    } catch (err) {
      toast.error(err.message);
    } finally {
      pickBtn.disabled = false;
    }
  });

  list.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-down]");
    if (!btn) return;
    const u = uploads.find((x) => x.id === Number(btn.dataset.down));
    btn.disabled = true;
    try {
      await download(`/uploads/${u.id}/file`, { fallbackName: u.filename });
    } catch (err) {
      toast.error(err.message);
    } finally {
      btn.disabled = false;
    }
  });
}

/**
 * 할 일 추가(task 없음) / 수정(팀장)
 * @param {{team, me, task?, status?: "TODO"|"DOING", onChange}} ctx  status: 추가할 칸
 */
export function openTaskForm(ctx) {
  const { team, me, task } = ctx;
  const adding = !task;
  const leader = canEdit(team, me);
  // 바로 배정: 팀장이 아니면 본인에게만 (API.md 5.5)
  const choices = leader ? team.members : team.members.filter((m) => m.user_id === me.id);
  const selected = task?.assignee_id ?? me.id;
  const diff = task?.difficulty ?? 2;
  const where = adding && ctx.status === "DOING" ? " (진행 중)" : "";

  const { box, close } = openShell(
    `<form class="modal edit-modal" novalidate>
      <h2 class="modal-title" id="form-title">${adding ? `새 작업 추가${where}` : "할 일 수정"}</h2>
      <label class="edit-field">할 일
        <input name="title" maxlength="300" value="${escapeHtml(task?.title ?? "")}" placeholder="예) 발표 자료 초안 만들기" required />
        <span class="edit-error" hidden>할 일을 입력해 주세요</span>
      </label>
      <label class="edit-field">담당자
        <select name="assignee" ${choices.length > 1 ? "" : "disabled"}>
          ${choices.map((m) => `<option value="${m.user_id}" ${m.user_id === selected ? "selected" : ""}>${escapeHtml(m.name)}${m.user_id === me.id ? " (나)" : ""}</option>`).join("")}
        </select>
        ${leader ? "" : `<span class="edit-hint">다른 팀원에게 배정하는 건 팀장만 할 수 있어요</span>`}
      </label>
      <label class="edit-field">마감일
        <input name="due" type="date" value="${task?.due_date ?? ""}" />
        ${task?.due_date ? `<span class="edit-hint">비우면 마감일이 지워져요</span>` : ""}
      </label>
      <div class="edit-field" role="radiogroup" aria-label="난이도">난이도
        <div class="diff-group">${[3, 2, 1]
          .map(
            (d) => `<label><input type="radio" name="diff" value="${d}" ${d === diff ? "checked" : ""} />
              <span>${DIFFICULTY[d].label} · ${d * 10}점</span></label>`,
          )
          .join("")}</div>
      </div>
      <div class="modal-buttons">
        <button type="button" class="btn btn-gray" data-act="cancel">취소</button>
        <button type="submit" class="btn btn-primary">${adding ? "추가" : "저장"}</button>
      </div>
    </form>`,
    "form-title",
  );

  box.querySelector("[data-act=cancel]").addEventListener("click", close);
  const titleInput = box.querySelector("[name=title]");
  titleInput.addEventListener("input", () => {
    titleInput.closest(".edit-field").classList.remove("is-error");
    box.querySelector(".edit-error").hidden = true;
  });
  setTimeout(() => titleInput.focus());

  box.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = new FormData(box);
    const title = String(f.get("title") ?? "").trim();
    if (!title) {
      titleInput.closest(".edit-field").classList.add("is-error");
      box.querySelector(".edit-error").hidden = false;
      titleInput.focus();
      return;
    }
    const assignee = Number(box.querySelector("[name=assignee]").value);
    const due = f.get("due") || null;
    const difficulty = Number(f.get("diff"));
    const submitBtn = box.querySelector("[type=submit]");
    submitBtn.disabled = true;
    try {
      if (adding) {
        const body = { title, difficulty, assignee_id: assignee };
        if (due) body.due_date = due;
        let created = await api.post(`/teams/${team.id}/tasks`, body);
        if (ctx.status === "DOING") created = await changeStatus(created, "DOING");
        close();
        ctx.onChange(created);
        toast.success("새 작업을 추가했어요");
      } else {
        const body = {};
        if (title !== task.title) body.title = title;
        if (difficulty !== task.difficulty) body.difficulty = difficulty;
        if (due && due !== task.due_date) body.due_date = due;
        if (!due && task.due_date) body.clear_due_date = true; // 마감일 삭제 (due_date: null은 "변경 안 함")
        if (assignee !== task.assignee_id) body.assignee_id = assignee;
        const updated = Object.keys(body).length ? await api.patch(`/tasks/${task.id}`, body) : task;
        close();
        ctx.onChange(updated);
        if (Object.keys(body).length) toast.success("할 일을 수정했어요");
      }
    } catch (err) {
      submitBtn.disabled = false;
      toast.error(err.message);
    }
  });
}
