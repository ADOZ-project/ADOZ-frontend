// 할 일 상세(오른쪽 패널)·추가·수정 (Figma 17 할 일 상세, 18 완료 제출·승인·보완 요청, 19 자료)
import { api, download } from "./api.js";
import { escapeHtml, fmtKst, parseUtc, daysUntil, fmtDday, todayKst } from "./common.js";
import { toast, confirmModal, openShell } from "./ui.js";
import { avatarHtml, DIFFICULTY } from "./team.js";
import {
  columnOf,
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
const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

// 상태 칩 (17: 진행 중 파랑, 승인 대기 노랑, 완료 초록, 할 일 분홍)
const STATUS_CHIP = {
  DRAFT: { label: "초안", cls: "is-draft" },
  TODO: { label: "할 일", cls: "is-todo" },
  DOING: { label: "진행 중", cls: "is-doing" },
  REVIEW: { label: "승인 대기", cls: "is-review" },
  DONE: { label: "완료", cls: "is-done" },
};
const STATUS_TEXT = { DRAFT: "초안", TODO: "할 일", DOING: "진행 중", REVIEW: "검토 요청 (승인 대기)", DONE: "완료" };

// "12.18 (금)"
function dueLabel(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return `${m}.${d} (${WEEK[new Date(y, m - 1, d).getDay()]})`;
}

// 자료 올린 시각: 오늘 14:20 / 어제 21:05 / 12.14 21:05
function whenText(iso) {
  const t = parseUtc(iso);
  const day = t.toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
  const hm = fmtKst(iso, { hour: "2-digit", minute: "2-digit", hour12: false });
  const gap = daysUntil(day) - daysUntil(todayKst());
  if (gap === 0) return `오늘 ${hm}`;
  if (gap === -1) return `어제 ${hm}`;
  const [, m, d] = day.split("-");
  return `${Number(m)}.${Number(d)} ${hm}`;
}

// 보완 요청 사유: Task의 rejected_at / reject_reason / rejected_by_name (API.md 8장)
// 사유 없이 요청할 수도 있어서 받은 상태는 rejected_at으로 판단한다
const rejectionOf = (task) => (task.rejected_at ? { who: task.rejected_by_name, reason: task.reject_reason ?? "" } : null);

/**
 * 할 일 상세 패널 + 상태 변경·완료 제출·승인·보완 요청·수정·삭제
 * @param {object} task
 * @param {{team, me, onChange: (task|null, removedId?) => void}} ctx
 */
export function openTaskDetail(task, ctx) {
  const { team, me } = ctx;
  let cur = task;
  let flash = null; // 방금 한 일에 따른 안내 ("solo" = 혼자인 팀이라 바로 완료)

  const { box, close } = openShell(`<aside class="task-drawer"></aside>`, "task-title", "is-drawer");

  const update = (updated, message) => {
    cur = updated;
    ctx.onChange(updated);
    if (message) toast.success(message);
    draw();
  };

  const draw = () => {
    const task = cur;
    const col = columnOf(task.status);
    const assignee = team.members.find((m) => m.user_id === task.assignee_id);
    const name = assignee?.name ?? task.assignee_name ?? "미정";
    const mine = canChangeStatus(task, team, me);
    const reviewer = canReview(task, me);
    const leader = canEdit(team, me);
    const chip = STATUS_CHIP[task.status] ?? STATUS_CHIP.TODO;
    const draft = task.status === "DRAFT";
    const canUpload = !draft && (mine || reviewer);

    // 상태 칸: 담당자·팀장은 할 일 ↔ 진행 중을 고를 수 있다
    const picker = mine && (task.status === "TODO" || task.status === "DOING");
    const statusCell = picker
      ? `<div class="st-pick"><button type="button" class="st-btn" data-act="st-toggle" aria-haspopup="listbox" aria-expanded="false">${STATUS_TEXT[task.status]}${icon("chevron-down")}</button>
          <div class="st-pop" role="listbox" hidden>
            ${["TODO", "DOING"].map((s) => `<button type="button" role="option" class="st-opt${s === task.status ? " is-on" : ""}" data-set="${s}">${STATUS_TEXT[s]}${s === task.status ? icon("check") : ""}</button>`).join("")}
            <p>검토 요청은 '완료 제출'로,<br />완료는 팀원 승인으로 바뀌어요</p>
          </div></div>`
      : escapeHtml(STATUS_TEXT[task.status] ?? "");

    // 안내 배너
    let banner = "";
    if (flash === "solo" && task.status === "DONE") {
      banner = `<div class="task-banner is-ok">${icon("check-circle-fill")}<div><strong>바로 완료됐어요</strong><p>팀원이 나 혼자라 승인 없이 완료로 바뀌었어요</p></div></div>`;
    } else if (task.status === "REVIEW" && reviewer) {
      banner = `<div class="task-banner is-warn">${icon("alert-circle")}<div><strong>${escapeHtml(name)} 님이 완료를 제출했어요</strong><p>자료를 확인하고 승인하거나 보완을 요청해 주세요</p></div></div>`;
    } else if (task.status === "REVIEW") {
      banner = `<div class="task-banner is-info">${icon("info-circle")}<div><strong>팀원 승인을 기다리고 있어요</strong><p>다른 팀원이 승인하면 완료로 바뀌어요. 보완 요청이 오면 다시 알려 드릴게요</p></div></div>`;
    } else if (task.status === "DOING" && rejectionOf(task) && task.assignee_id === me.id) {
      banner = `<div class="task-banner is-warn">${icon("alert-circle")}<div><strong>${rejectionOf(task).who ? `${escapeHtml(rejectionOf(task).who)} 님이` : "팀원이"} 보완을 요청했어요</strong>${rejectionOf(task).reason ? `<p>“${escapeHtml(rejectionOf(task).reason)}”</p>` : ""}</div></div>`;
    } else if (picker && !leader) {
      banner = `<p class="task-lock">${icon("lock")}할 일 내용은 팀장만 수정할 수 있어요</p>`;
    } else if (!mine && !reviewer && task.status !== "DONE") {
      banner = `<p class="task-lock">${icon("lock")}담당자와 팀장만 상태를 바꿀 수 있어요</p>`;
    }

    // 아래 고정 버튼
    let foot = "";
    if (reviewer) {
      foot = `<button type="button" class="btn btn-outline" data-act="reject">보완 요청</button><button type="button" class="btn btn-primary" data-act="approve">승인</button>`;
    } else if (mine && (task.status === "TODO" || task.status === "DOING")) {
      foot = `<button type="button" class="btn btn-primary btn-block" data-act="submit">${task.status === "DOING" && rejectionOf(task) ? "다시 완료 제출" : "완료 제출"}</button>`;
    } else if (task.status === "REVIEW") {
      foot = `<button type="button" class="btn btn-gray btn-block" disabled>승인 대기 중</button>`;
    } else if (draft && task.meeting_id) {
      foot = `<a class="btn btn-soft btn-block" href="/pages/distributor.html?team=${team.id}&meeting=${task.meeting_id}">할 일 검토하러 가기</a>`;
    }
    const extras = [];
    if (mine && task.status === "REVIEW" && !reviewer) extras.push(["cancel", "제출 취소"]);
    if (mine && task.status === "DONE") extras.push(["reopen", "다시 진행하기"]);
    if (leader && !draft) extras.push(["delete", "삭제", true]);

    box.innerHTML = `
      <div class="drawer-top">
        <span class="chip ${chip.cls}">${chip.label}</span>
        <span class="chip is-diff is-diff${task.difficulty ?? 2}">난이도 ${(DIFFICULTY[task.difficulty] ?? DIFFICULTY[2]).label}</span>
        <span class="drawer-gap"></span>
        ${leader && task.status !== "DONE" && !draft ? `<button type="button" class="drawer-edit" data-act="edit">${icon("edit")}수정</button>` : ""}
        <button type="button" class="drawer-close" data-act="close" aria-label="닫기">${icon("close")}</button>
      </div>
      <h2 class="drawer-title" id="task-title">${escapeHtml(task.title)}</h2>
      ${task.description ? `<p class="drawer-desc">${escapeHtml(task.description)}</p>` : ""}
      <dl class="drawer-info">
        <dt>담당자</dt><dd>${assignee ? `${avatarHtml(assignee, "avatar-24")}${escapeHtml(assignee.name)}` : `<span class="${task.assignee_id == null ? "is-unassigned" : ""}">${task.assignee_id == null ? "담당자 미정" : escapeHtml(name)}</span>`}</dd>
        <dt>마감일</dt><dd>${task.due_date ? `${dueLabel(task.due_date)}${task.status === "DONE" ? "" : `<span class="chip is-dday">${fmtDday(task.due_date)}</span>`}` : `<span class="is-none">마감일 없음</span>`}</dd>
        <dt>난이도</dt><dd>${(DIFFICULTY[task.difficulty] ?? DIFFICULTY[2]).label} (${task.difficulty ?? 2})</dd>
        <dt>상태</dt><dd>${statusCell}</dd>
      </dl>
      ${banner}
      <section class="drawer-files" aria-label="자료">
        <h3>자료 <b data-count>0</b></h3>
        ${canUpload || draft ? `<button type="button" class="dropzone${draft ? " is-locked" : ""}" data-act="pick-file" ${draft ? "disabled" : ""}>${icon("upload")}<strong>${draft ? "할 일을 확정한 뒤에 자료를 올릴 수 있어요" : "파일을 끌다 놓거나 눌러서 올려 주세요"}</strong><small>txt md csv docx pdf 파일을 10MB까지 올릴 수 있어요 (hwp는 올릴 수 없어요)</small></button><p class="drop-error" role="alert" hidden>${icon("alert-circle")}<span class="drop-msg"></span></p><input type="file" accept=".txt,.md,.csv,.docx,.pdf" hidden />` : ""}
        <ul class="file-list"><li class="file-empty">불러오는 중…</li></ul>
      </section>
      ${extras.length ? `<div class="drawer-extras">${extras.map(([a, l, danger]) => `<button type="button" class="task-edit-btn${danger ? " is-danger" : ""}" data-act="${a}">${l}</button>`).join("")}</div>` : ""}
      ${foot ? `<div class="drawer-foot">${foot}</div>` : ""}`;
    setupFiles(box, task, team, me, canUpload, () => ctx.onChange(cur));
  };

  const run = async (work) => {
    box.querySelectorAll("button").forEach((b) => (b.disabled = true));
    try {
      await work();
    } catch (err) {
      toast.error(err.message);
      draw();
    }
  };

  box.addEventListener("click", async (e) => {
    const setBtn = e.target.closest("[data-set]");
    if (setBtn) {
      const status = setBtn.dataset.set;
      if (status === cur.status) return draw();
      return run(async () => update(await changeStatus(cur, status), status === "DOING" ? "진행 중으로 옮겼어요" : "할 일로 되돌렸어요"));
    }
    const btn = e.target.closest("[data-act]");
    const pop = box.querySelector(".st-pop");
    if (pop && !e.target.closest(".st-pick")) pop.hidden = true;
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === "close") return close();
    if (act === "st-toggle") {
      const open = pop.hidden;
      pop.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
      return;
    }
    if (act === "submit") {
      return run(async () => {
        const updated = await submitDone(cur);
        flash = updated.status === "DONE" ? "solo" : null;
        update(updated, submitMessage(updated)); // 요청값이 아니라 응답의 status를 반영
      });
    }
    if (act === "approve") return run(async () => update(await approve(cur), "승인했어요. 담당자의 기여도에 반영돼요"));
    if (act === "reject") return openRejectForm(cur, team, (reason) => run(async () => update(await reject(cur, reason), "보완 요청을 보냈어요")));
    if (act === "cancel" || act === "reopen") {
      const ok = await confirmModal({
        title: act === "cancel" ? "완료 제출을 취소할까요?" : "다시 진행할까요?",
        description:
          act === "cancel" ? "진행 중으로 돌아가요. 다시 제출하면 승인을 새로 받아야 해요." : "완료가 취소되고 진행 중으로 돌아가요. 기여도에서도 빠져요.",
        confirmText: act === "cancel" ? "제출 취소" : "다시 진행",
      });
      if (!ok) return;
      return run(async () => {
        flash = null;
        update(await changeStatus(cur, "DOING"), "진행 중으로 옮겼어요");
      });
    }
    if (act === "edit") {
      close();
      return openTaskForm({ ...ctx, task: cur });
    }
    if (act === "delete") {
      const ok = await confirmModal({
        title: "할 일을 삭제할까요?",
        description: `'${cur.title}'을(를) 지우면 되돌릴 수 없어요.`,
        confirmText: "삭제",
        danger: true,
      });
      if (!ok) return;
      return run(async () => {
        await api.del(`/tasks/${cur.id}`);
        close();
        ctx.onChange(null, cur.id);
        toast.success("할 일을 삭제했어요");
      });
    }
  });

  draw();
}

// 보완 요청 사유 창 (18-04)
function openRejectForm(task, team, onSend) {
  const who = team.members.find((m) => m.user_id === task.assignee_id)?.name ?? task.assignee_name ?? "담당자";
  const { box, close } = openShell(
    `<form class="modal reject-modal">
      <h2 class="modal-title" id="reject-title">보완을 요청할까요?</h2>
      <p class="modal-desc">${escapeHtml(who)} 님에게 보완 요청이 전달되고 할 일이 다시 진행 중으로 바뀌어요</p>
      <label class="edit-field">사유 <span class="opt">(선택)</span>
        <textarea name="reason" maxlength="200" rows="4"></textarea>
      </label>
      <div class="reject-hint"><span>비워 두어도 보낼 수 있어요</span><span data-count>0 / 200</span></div>
      <div class="modal-buttons">
        <button type="button" class="btn btn-gray" data-act="cancel">취소</button>
        <button type="submit" class="btn btn-primary">보완 요청하기</button>
      </div>
    </form>`,
    "reject-title",
  );
  const ta = box.querySelector("textarea");
  setTimeout(() => ta.focus());
  ta.addEventListener("input", () => (box.querySelector("[data-count]").textContent = `${ta.value.length} / 200`));
  box.querySelector("[data-act=cancel]").addEventListener("click", close);
  box.addEventListener("submit", (e) => {
    e.preventDefault();
    close();
    onSend(ta.value.trim());
  });
}

const UPLOAD_EXT = [".txt", ".md", ".csv", ".docx", ".pdf"];
const UPLOAD_MAX = 10 * 1024 * 1024;

// 자료 섹션: 목록 조회·업로드·다운로드 (API.md 5.6)
function setupFiles(box, task, team, me, canUpload, onFilesChange) {
  const list = box.querySelector(".file-list");
  const count = box.querySelector("[data-count]");
  const input = box.querySelector(".drawer-files input[type=file]");
  const zone = box.querySelector(".dropzone");
  const err = box.querySelector(".drop-error");
  let uploads = [];
  let sending = null; // { name, pct, abort }

  const showError = (msg) => {
    if (!err) return;
    err.querySelector(".drop-msg").textContent = msg;
    err.hidden = !msg;
    zone?.classList.toggle("is-error", !!msg);
  };

  const render = () => {
    count.textContent = uploads.length;
    const ext4 = (n) => (n.split(".").pop() || "").slice(0, 4).toUpperCase();
    const progress = sending
      ? `<li class="file-item is-sending">
          <span class="file-ext">${escapeHtml(ext4(sending.name))}</span>
          <span class="file-text"><strong title="${escapeHtml(sending.name)}">${escapeHtml(sending.name)}</strong>
            <span class="file-bar"><i style="width:${sending.pct}%"></i></span>
            <small>올리는 중 ${sending.pct}%</small></span>
          <button type="button" class="file-cancel" data-cancel>취소</button>
        </li>`
      : "";
    list.innerHTML = progress + (uploads.length
      ? uploads
          .map((u) => {
            const ext = (u.filename.split(".").pop() || "").slice(0, 4).toUpperCase();
            const who = team.members.find((m) => m.user_id === u.user_id)?.name ?? "팀원";
            return `<li class="file-item">
              <span class="file-ext">${escapeHtml(ext)}</span>
              <span class="file-text"><strong title="${escapeHtml(u.filename)}">${escapeHtml(u.filename)}</strong>
              <small>${whenText(u.created_at)} ${escapeHtml(who)} 님이 올렸어요 (${u.char_count.toLocaleString("ko-KR")}자)</small></span>
              <button type="button" class="file-down" data-down="${u.id}" aria-label="${escapeHtml(u.filename)} 받기">받기</button>
              ${u.user_id === me.id || canEdit(team, me) ? `<button type="button" class="file-del" data-del="${u.id}" aria-label="${escapeHtml(u.filename)} 삭제">삭제</button>` : ""}
            </li>`;
          })
          .join("")
      : sending ? "" : `<li class="file-empty">아직 올린 자료가 없어요</li>`);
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

  const upload = async (file) => {
    if (!file || sending) return;
    showError("");
    const ext = file.name.includes(".") ? file.name.slice(file.name.lastIndexOf(".")).toLowerCase() : "";
    if (!UPLOAD_EXT.includes(ext)) return showError(`'${file.name}'는 올릴 수 없어요. docx나 pdf로 바꿔서 올려 주세요`);
    if (file.size > UPLOAD_MAX) return showError(`'${file.name}'는 ${(file.size / 1024 / 1024).toFixed(1)}MB예요. 10MB 이하 파일만 올릴 수 있어요`);
    zone.disabled = true;
    zone.classList.add("is-busy");
    const req = api.uploadWithProgress(`/tasks/${task.id}/uploads`, file, {
      onProgress: (pct) => {
        if (sending) {
          sending.pct = pct;
          render();
        }
      },
    });
    sending = { name: file.name, pct: 0, abort: req.abort };
    render();
    try {
      const up = await req.promise;
      uploads.unshift(up);
      sending = null;
      render();
      toast.success(up.char_count ? "자료를 올렸어요. 기여도에 반영돼요" : "올렸지만 글자를 읽지 못했어요 (기여도 0)");
    } catch (e) {
      sending = null;
      render();
      if (!e.aborted) showError(e.message);
    } finally {
      zone.disabled = false;
      zone.classList.remove("is-busy");
    }
  };

  if (canUpload && zone) {
    zone.addEventListener("click", () => input.click());
    input.addEventListener("change", () => {
      const file = input.files[0];
      input.value = "";
      upload(file);
    });
    ["dragenter", "dragover"].forEach((t) =>
      zone.addEventListener(t, (e) => {
        e.preventDefault();
        zone.classList.add("is-over");
      }),
    );
    ["dragleave", "drop"].forEach((t) => zone.addEventListener(t, () => zone.classList.remove("is-over")));
    zone.addEventListener("drop", (e) => {
      e.preventDefault();
      upload(e.dataTransfer.files[0]);
    });
  }

  list.addEventListener("click", async (e) => {
    if (e.target.closest("[data-cancel]")) return sending?.abort();
    const del = e.target.closest("[data-del]");
    if (del) {
      const f = uploads.find((x) => x.id === Number(del.dataset.del));
      const ok = await confirmModal({ title: "자료를 삭제할까요?", description: `'${f.filename}'을(를) 지우면 되돌릴 수 없고, 기여도의 자료 점수에서도 빠져요.`, confirmText: "삭제", danger: true });
      if (!ok) return;
      try {
        await api.del(`/uploads/${f.id}`);
        uploads = uploads.filter((x) => x.id !== f.id);
        render();
        toast.success("자료를 삭제했어요");
        onFilesChange?.();
      } catch (err) {
        toast.error(err.message);
      }
      return;
    }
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

  let due = task?.due_date ?? "";
  const cur = () => choices.find((m) => m.user_id === selected) ?? choices[0];
  let pick = cur();
  const pickHtml = (m) => `${avatarHtml(m)}<span>${escapeHtml(m.name)}</span>`;

  const { box, close } = openShell(
    `<form class="modal task-form" novalidate>
      <header class="tf-head">
        <div>
          <h2 class="tf-title" id="form-title">${adding ? `새 작업 추가${where}` : "할 일 수정"}</h2>
          ${adding ? "" : `<p class="tf-sub">확정된 할 일은 팀장만 고칠 수 있어요</p>`}
        </div>
        <button type="button" class="tf-close" data-act="cancel" aria-label="닫기">${icon("close")}</button>
      </header>
      <label class="tf-field"><span class="tf-label">제목</span>
        <input name="title" maxlength="300" value="${escapeHtml(task?.title ?? "")}" placeholder="할 일을 입력해 주세요" autocomplete="off" />
        <span class="tf-hint is-error" hidden>할 일을 입력해 주세요</span>
      </label>
      <div class="tf-field"><span class="tf-label">담당자</span>
        <div class="tf-select" data-assignee>
          <button type="button" class="tf-control" aria-haspopup="listbox" aria-expanded="false" ${choices.length > 1 ? "" : "disabled"}>
            <span class="tf-value">${pick ? pickHtml(pick) : `<span class="is-empty">팀원 선택</span>`}</span>${icon("chevron-down")}
          </button>
          <ul class="tf-menu" role="listbox" hidden>
            ${choices.map((m) => `<li><button type="button" role="option" data-uid="${m.user_id}" aria-selected="${m.user_id === pick?.user_id}">${pickHtml(m)}${m.user_id === me.id ? `<em>나</em>` : ""}</button></li>`).join("")}
          </ul>
        </div>
        ${leader ? "" : `<span class="tf-hint">다른 팀원에게 배정하는 건 팀장만 할 수 있어요</span>`}
      </div>
      <div class="tf-field"><span class="tf-label">마감일 <small>(선택)</small></span>
        <div class="tf-control tf-date">
          <button type="button" class="tf-date-open" data-act="date">${icon("calendar")}<span class="tf-date-text"></span></button>
          <button type="button" class="tf-date-clear" data-act="clear-date" aria-label="마감일 지우기" hidden>${icon("close")}</button>
          ${icon("chevron-down")}
          <input type="date" name="due" tabindex="-1" aria-hidden="true" />
        </div>
        <span class="tf-hint" data-date-hint hidden>마감일을 지웠어요. 마감일 없이도 저장할 수 있어요</span>
      </div>
      <div class="tf-field" role="radiogroup" aria-label="난이도"><span class="tf-label">난이도</span>
        <div class="tf-seg">${[1, 2, 3]
          .map(
            (d) => `<label class="is-d${d}"><input type="radio" name="diff" value="${d}" ${d === diff ? "checked" : ""} />
              <span>${DIFFICULTY[d].label}</span></label>`,
          )
          .join("")}</div>
      </div>
      <div class="tf-buttons">
        <button type="button" class="tf-btn is-cancel" data-act="cancel">취소</button>
        <button type="submit" class="tf-btn is-submit">${adding ? "추가하기" : "저장하기"}</button>
      </div>
    </form>`,
    "form-title",
  );

  box.querySelectorAll("[data-act=cancel]").forEach((b) => b.addEventListener("click", close));
  const titleInput = box.querySelector("[name=title]");
  const submitBtn = box.querySelector("[type=submit]");
  const syncSubmit = () => (submitBtn.disabled = adding && !titleInput.value.trim());
  titleInput.addEventListener("input", () => {
    titleInput.closest(".tf-field").classList.remove("is-error");
    box.querySelector(".tf-hint.is-error").hidden = true;
    syncSubmit();
  });
  syncSubmit();
  setTimeout(() => titleInput.focus());

  // 담당자 드롭다운
  const sel = box.querySelector("[data-assignee]");
  const menu = sel.querySelector(".tf-menu");
  const selBtn = sel.querySelector(".tf-control");
  const setMenu = (open) => {
    menu.hidden = !open;
    selBtn.setAttribute("aria-expanded", open);
  };
  selBtn.addEventListener("click", () => setMenu(menu.hidden));
  menu.addEventListener("click", (e) => {
    const b = e.target.closest("[data-uid]");
    if (!b) return;
    pick = choices.find((m) => m.user_id === Number(b.dataset.uid));
    sel.querySelector(".tf-value").innerHTML = pickHtml(pick);
    menu.querySelectorAll("[data-uid]").forEach((x) => x.setAttribute("aria-selected", x === b));
    setMenu(false);
  });
  box.addEventListener("click", (e) => {
    if (!e.target.closest("[data-assignee]")) setMenu(false);
  });

  // 마감일 (달력은 숨긴 date input의 선택창을 연다)
  const dateInput = box.querySelector("[name=due]");
  const dateHint = box.querySelector("[data-date-hint]");
  const showDue = () => {
    const el = box.querySelector(".tf-date-text");
    const [y, m, d] = due ? due.split("-").map(Number) : [];
    el.textContent = due ? `${y}.${String(m).padStart(2, "0")}.${String(d).padStart(2, "0")} (${WEEK[new Date(y, m - 1, d).getDay()]})` : "마감일 없음";
    el.classList.toggle("is-empty", !due);
    box.querySelector(".tf-date-clear").hidden = !due;
    dateInput.value = due;
    dateHint.hidden = due || !task?.due_date;
  };
  showDue();
  box.querySelector("[data-act=date]").addEventListener("click", () => (dateInput.showPicker ? dateInput.showPicker() : dateInput.focus()));
  dateInput.addEventListener("change", () => {
    due = dateInput.value;
    showDue();
  });
  box.querySelector("[data-act=clear-date]").addEventListener("click", () => {
    due = "";
    showDue();
  });

  box.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = new FormData(box);
    const title = String(f.get("title") ?? "").trim();
    if (!title) {
      titleInput.closest(".tf-field").classList.add("is-error");
      box.querySelector(".tf-hint.is-error").hidden = false;
      titleInput.focus();
      return;
    }
    const assignee = pick?.user_id ?? me.id;
    const difficulty = Number(f.get("diff"));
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
