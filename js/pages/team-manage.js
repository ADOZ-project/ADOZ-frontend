// 팀 관리 페이지 (Figma 21-01~07): 팀 이름·마감일·교과목 수정, 팀장 위임, 팀원 내보내기, 팀 나가기 (API.md 5.3)
// 교과목·역할 설명 입력은 Figma 21에 없지만 API에 있어서 같은 스타일로 넣음 (DESIGN_REQUESTS.md)
import { api, requireLogin } from "../api.js";
import { getUser, refreshMe } from "../session.js";
import { mountLayout } from "../layout.js";
import { escapeHtml } from "../common.js";
import { PAGES } from "../config.js";
import { toast, confirmModal } from "../ui.js";
import { characterHtml, projectUrl, resolveTeam } from "../team.js";
import { projectMenuHtml } from "../project-menu.js";

requireLogin();
const $ = (id) => document.getElementById(id);
const icon = (name) => `<span class="icon" style="--icon-url:url('/assets/icons/${name}.svg')" aria-hidden="true"></span>`;
const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

const state = { team: null, me: null, deadline: "" };
const isLeader = () => state.team.members.some((m) => m.user_id === state.me.id && m.role === "leader");

const fmtDate = (s) => {
  if (!s) return "";
  const [y, m, d] = s.split("-");
  return `${y}.${m}.${d} (${WEEK[new Date(`${s}T00:00:00Z`).getUTCDay()]})`;
};

function render() {
  const t = state.team;
  const leader = isLeader();
  const others = t.members.filter((m) => m.user_id !== state.me.id);
  $("crumb-team").textContent = t.name;
  $("crumb-team").href = projectUrl(t.id);
  $("tm-desc").textContent = leader ? "팀 정보와 팀원을 관리해요" : "팀 정보와 팀원을 확인할 수 있어요";
  document.title = `팀 관리 · ${t.name} | ADOZ`;

  const lock = leader ? "" : " is-locked";
  const dateEmpty = !state.deadline;
  const info = `
    <form class="tm-card" id="tm-form" novalidate>
      <div class="tm-card-head"><h2>팀 정보</h2>${leader ? "" : "<small>팀장만 고칠 수 있어요</small>"}</div>
      <div class="tm-field">
        <span class="tm-label">팀 이름</span>
        <div class="tm-input${lock}"><input name="name" maxlength="100" value="${escapeHtml(t.name)}" ${leader ? "" : "readonly"} aria-label="팀 이름" />${leader ? "" : icon("lock")}</div>
        <p class="tm-error" id="name-error" hidden>팀 이름을 입력해 주세요</p>
      </div>
      <div class="tm-field">
        <span class="tm-label">팀 마감일 <small>(선택)</small></span>
        <div class="tm-input${lock}">${icon("calendar")}
          <span class="tm-date-text${dateEmpty ? " is-empty" : ""}">${dateEmpty ? "마감일 없음" : fmtDate(state.deadline)}</span>
          ${leader ? `<input class="tm-date-input" type="date" name="deadline" value="${state.deadline}" aria-label="팀 마감일" />` : ""}
          ${leader ? (state.deadline ? `<button type="button" class="tm-clear" data-act="clear-deadline" aria-label="마감일 지우기">${icon("close")}</button>` : "") : icon("lock")}
        </div>
        ${leader ? '<p class="tm-hint">마감일은 비워 둘 수 있어요</p>' : ""}
      </div>
      <div class="tm-field">
        <span class="tm-label">교과목 · 소속 <small>(선택)</small></span>
        <div class="tm-input${lock}"><input name="subject" maxlength="100" placeholder="예: 소프트웨어 (디자인 3조)" value="${escapeHtml(t.subject ?? "")}" ${leader ? "" : "readonly"} aria-label="교과목·소속" />${leader ? "" : icon("lock")}</div>
      </div>
      <div class="tm-field">
        <span class="tm-label">초대 코드</span>
        <div class="tm-code"><b>${escapeHtml(t.invite_code ?? "")}</b><button type="button" data-act="copy-code">코드 복사</button></div>
      </div>
      ${leader ? '<button type="submit" class="tm-save">변경 사항 저장</button>' : ""}
    </form>`;

  const rows = t.members
    .map((m) => {
      const mine = m.user_id === state.me.id;
      const editable = leader || mine;
      return `<li class="tm-member" data-uid="${m.user_id}">
        ${characterHtml({ user_id: m.user_id, character: m.character })}
        <span class="tm-name">${escapeHtml(m.name)}</span>
        ${m.role === "leader" ? `<span class="tm-badge is-leader">${icon("crown")}팀장</span>` : ""}
        ${mine ? '<span class="tm-badge is-me">나</span>' : ""}
        ${
          editable
            ? `<input class="tm-position" data-pos="${m.user_id}" maxlength="50" placeholder="역할 설명" aria-label="${escapeHtml(m.name)}의 역할 설명" value="${escapeHtml(m.position ?? "")}" />`
            : m.position
              ? `<input class="tm-position" readonly value="${escapeHtml(m.position)}" aria-label="역할 설명" />`
              : ""
        }
        ${
          leader && !mine
            ? `<span class="tm-tools"><button type="button" class="tm-chip" data-act="transfer" data-id="${m.user_id}">팀장 위임</button><button type="button" class="tm-chip is-danger" data-act="kick" data-id="${m.user_id}">내보내기</button></span>`
            : ""
        }
      </li>`;
    })
    .join("");
  const members = `
    <section class="tm-card" aria-label="팀원">
      <div class="tm-card-head"><h2>팀원<b>${t.members.length}명</b></h2></div>
      <ul class="tm-members">${rows}</ul>
      ${leader && !others.length ? '<p class="tm-hint">초대 코드로 팀원을 초대하면 팀장을 위임할 수 있어요</p>' : ""}
    </section>`;
  $("tm-grid").innerHTML = info + members;

  $("tm-leave").innerHTML = `
    <div><h2>팀 나가기</h2><p>${leader ? "팀장은 다른 팀원에게 팀장을 넘긴 뒤 나갈 수 있어요" : "나가면 이 팀의 할 일과 회의록을 더 이상 볼 수 없어요"}</p></div>
    <button type="button" class="tm-leave-btn" data-act="leave">팀 나가기</button>`;
}

const apply = (updated) => {
  state.team = updated;
  state.deadline = updated.deadline ?? "";
  render();
};
async function run(work) {
  document.querySelectorAll("button").forEach((b) => (b.disabled = true));
  try {
    await work();
  } catch (err) {
    toast.error(err.message);
  } finally {
    document.querySelectorAll("button").forEach((b) => (b.disabled = false));
  }
}

// ---------- 이벤트 ----------
document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-act]");
  if (!btn) return;
  const act = btn.dataset.act;
  const t = state.team;
  const target = t.members.find((m) => m.user_id === Number(btn.dataset.id));

  if (act === "copy-code") {
    try {
      await navigator.clipboard.writeText(t.invite_code);
      toast.success("초대 코드를 복사했어요");
    } catch {
      toast.error("복사하지 못했어요. 코드를 직접 선택해 복사해 주세요");
    }
    return;
  }

  if (act === "clear-deadline") {
    const ok = await confirmModal({ title: "팀 마감일을 지울까요?", description: "마감일 없이 저장돼요.\n필요하면 언제든 다시 정할 수 있어요.", confirmText: "지우기" });
    if (!ok) return;
    return run(async () => {
      apply(await api.patch(`/teams/${t.id}`, { clear_deadline: true })); // deadline: null은 "변경 안 함"이라 쓰면 안 됨
      toast.success("마감일을 지웠어요");
    });
  }

  if (act === "transfer") {
    const ok = await confirmModal({
      title: `${target.name} 님에게 팀장을 넘길까요?`,
      description: `할 일 수정이나 팀원 내보내기 같은 팀장 권한이\n${target.name} 님에게 넘어가요.`,
      confirmText: "위임하기",
    });
    if (!ok) return;
    return run(async () => {
      apply(await api.post(`/teams/${t.id}/leader`, { user_id: target.user_id }));
      toast.success(`${target.name} 님이 새 팀장이에요`);
    });
  }

  if (act === "kick") {
    const ok = await confirmModal({
      title: `${target.name} 님을 내보낼까요?`,
      description: `내보내면 ${target.name} 님은 이 팀에\n더 이상 접근할 수 없어요.`,
      confirmText: "내보내기",
      danger: true,
    });
    if (!ok) return;
    return run(async () => {
      await api.del(`/teams/${t.id}/members/${target.user_id}`);
      apply(await api.get(`/teams/${t.id}`));
      toast.success(`${target.name} 님을 내보냈어요`);
    });
  }

  if (act === "leave") {
    if (isLeader()) {
      const first = t.members.find((m) => m.user_id !== state.me.id);
      if (!first) return toast.info("팀원이 없어서 팀장을 위임할 수 없어요");
      const go = await confirmModal({
        title: "먼저 팀장을 위임해 주세요",
        description: "팀장은 바로 나갈 수 없어요.\n다른 팀원에게 팀장을 넘긴 뒤 나갈 수 있어요.",
        confirmText: "팀장 위임하기",
        cancelText: "닫기",
      });
      if (go) {
        const row = document.querySelector(`.tm-member[data-uid="${first.user_id}"]`);
        row?.scrollIntoView({ behavior: "smooth", block: "center" });
        row?.classList.add("is-flash");
      }
      return;
    }
    const ok = await confirmModal({
      title: "이 팀에서 나갈까요?",
      description: `나가면 '${t.name}'의 할 일과\n회의록을 더 이상 볼 수 없어요.`,
      confirmText: "나가기",
      danger: true,
    });
    if (!ok) return;
    return run(async () => {
      await api.del(`/teams/${t.id}/members/${state.me.id}`);
      toast.success("팀에서 나왔어요");
      setTimeout(() => location.replace(PAGES.main), 600);
    });
  }
});

// 날짜 고르기 → 화면 글자 바꾸기 (저장은 '변경 사항 저장')
document.addEventListener("change", async (e) => {
  if (e.target.matches('input[name="deadline"]')) {
    state.deadline = e.target.value;
    const text = document.querySelector(".tm-date-text");
    text.textContent = state.deadline ? fmtDate(state.deadline) : "마감일 없음";
    text.classList.toggle("is-empty", !state.deadline);
    return;
  }
  const input = e.target.closest("[data-pos]");
  if (!input) return;
  // 역할 설명: 입력칸에서 나가면 저장 (PATCH /teams/{id}/members/{uid})
  const uid = Number(input.dataset.pos);
  const member = state.team.members.find((m) => m.user_id === uid);
  const position = input.value.trim();
  if (position === (member.position ?? "")) return;
  try {
    const updated = await api.patch(`/teams/${state.team.id}/members/${uid}`, { position });
    member.position = updated.position;
    toast.success("역할 설명을 저장했어요");
  } catch (err) {
    input.value = member.position ?? "";
    toast.error(err.message);
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.matches("[data-pos]")) {
    e.preventDefault();
    e.target.blur();
  }
});
document.addEventListener("click", (e) => {
  // 날짜 칸 어디를 눌러도 달력이 열리게
  const box = e.target.closest(".tm-input");
  if (box?.querySelector(".tm-date-input") && !e.target.closest(".tm-clear")) box.querySelector(".tm-date-input").showPicker?.();
});
document.addEventListener("input", (e) => {
  if (e.target.name === "name") {
    e.target.closest(".tm-input").classList.remove("is-error");
    $("name-error").hidden = true;
  }
});

document.addEventListener("submit", (e) => {
  if (e.target.id !== "tm-form") return;
  e.preventDefault();
  const f = new FormData(e.target);
  const name = String(f.get("name") ?? "").trim();
  if (!name) {
    e.target.querySelector('[name="name"]').closest(".tm-input").classList.add("is-error");
    $("name-error").hidden = false;
    return e.target.querySelector('[name="name"]').focus();
  }
  const t = state.team;
  const body = {};
  const subject = String(f.get("subject") ?? "").trim();
  if (subject !== (t.subject ?? "")) body.subject = subject; // 빈 문자열이면 서버가 삭제
  if (name !== t.name) body.name = name;
  if (state.deadline && state.deadline !== t.deadline) body.deadline = state.deadline;
  if (!state.deadline && t.deadline) body.clear_deadline = true;
  if (!Object.keys(body).length) return toast.info("바뀐 내용이 없어요");
  run(async () => {
    apply(await api.patch(`/teams/${t.id}`, body));
    toast.success("팀 정보를 저장했어요");
  });
});

// ---------- 시작 ----------
async function init() {
  state.me = getUser() || (await refreshMe().catch(() => null));
  let resolved;
  try {
    resolved = await resolveTeam();
  } catch (err) {
    mountLayout({ menuHtml: projectMenuHtml([], null) });
    toast.error(err.message);
    return;
  }
  if (!resolved) return;
  mountLayout({ menuHtml: projectMenuHtml(resolved.teams, resolved.current.id) });
  try {
    apply(await api.get(`/teams/${resolved.current.id}`));
  } catch (err) {
    toast.error(err.message);
  }
}
init();
