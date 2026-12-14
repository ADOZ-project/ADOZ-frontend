// 팀 관리 모달: 팀 이름·마감일 수정, 팀장 위임, 팀원 내보내기, 팀 나가기 (API.md 5.3)
// Figma에 화면이 없어서 11-02 모달 스타일로 임시 구현 (DESIGN_REQUESTS.md)
import { api } from "./api.js";
import { escapeHtml } from "./common.js";
import { PAGES } from "./config.js";
import { toast, confirmModal, openShell } from "./ui.js";
import { avatarHtml } from "./team.js";

const icon = (name) => `<span class="icon" style="--icon-url:url('/assets/icons/${name}.svg')" aria-hidden="true"></span>`;

/**
 * @param {{team: object, me: {id:number}, onChange: (team: object) => void}} ctx
 *   onChange: 이름·마감일·팀원이 바뀔 때마다 새 팀 정보와 함께 호출
 */
export function openTeamManage(ctx) {
  let team = ctx.team;
  const me = ctx.me;
  const isLeader = () => team.members.some((m) => m.user_id === me.id && m.role === "leader");

  const { box, close } = openShell(`<div class="modal manage-modal"></div>`, "manage-title");

  function render() {
    const leader = isLeader();
    const others = team.members.filter((m) => m.user_id !== me.id);
    box.innerHTML = `
      <button type="button" class="task-modal-close" data-act="close" aria-label="닫기">${icon("close")}</button>
      <h2 class="modal-title" id="manage-title">팀 관리</h2>

      <form class="manage-form" novalidate>
        <label class="edit-field">팀 이름
          <input name="name" maxlength="100" value="${escapeHtml(team.name)}" ${leader ? "" : "readonly"} />
          <span class="edit-error" hidden>팀 이름을 입력해 주세요</span>
        </label>
        <label class="edit-field">마감일
          <span class="date-row">
            <input name="deadline" type="date" value="${team.deadline ?? ""}" ${leader ? "" : "readonly"} />
            ${leader && team.deadline ? `<button type="button" class="task-edit-btn" data-act="clear-deadline">마감일 지우기</button>` : ""}
          </span>
        </label>
        <label class="edit-field">교과목 · 소속
          <input name="subject" maxlength="100" placeholder="예: 소프트웨어 (디자인 3조)" value="${escapeHtml(team.subject ?? "")}" ${leader ? "" : "readonly"} />
        </label>
        ${
          leader
            ? `<button type="submit" class="btn btn-primary manage-save">저장</button>`
            : `<p class="task-note">팀 이름·마감일·교과목은 팀장만 바꿀 수 있어요.</p>`
        }
      </form>

      <section class="manage-members" aria-label="팀원">
        <h3>팀원 ${team.members.length}명</h3>
        <ul>${team.members
          .map((m) => {
            const mine = m.user_id === me.id;
            return `<li>
              ${avatarHtml(m)}
              <span class="member-name">${escapeHtml(m.name)}${mine ? " (나)" : ""}</span>
              <span class="member-role">${m.role === "leader" ? "팀장" : "팀원"}</span>
              ${
                leader || mine
                  ? `<input class="position-input" data-pos="${m.user_id}" maxlength="50" placeholder="역할 설명" aria-label="${escapeHtml(m.name)}의 역할 설명" value="${escapeHtml(m.position ?? "")}" />`
                  : m.position
                    ? `<span class="position-text">${escapeHtml(m.position)}</span>`
                    : ""
              }
              ${
                leader && !mine
                  ? `<span class="member-tools"><button type="button" class="task-edit-btn" data-act="transfer" data-id="${m.user_id}">팀장 위임</button><button type="button" class="task-edit-btn is-danger" data-act="kick" data-id="${m.user_id}">내보내기</button></span>`
                  : ""
              }
            </li>`;
          })
          .join("")}</ul>
        ${leader && !others.length ? `<p class="task-note">초대 링크로 팀원을 초대하면 팀장을 위임할 수 있어요.</p>` : ""}
      </section>

      <div class="manage-leave">
        <button type="button" class="task-edit-btn is-danger" data-act="leave">팀 나가기</button>
        ${leader ? `<span class="task-note">팀장은 다른 팀원에게 팀장을 위임한 뒤 나갈 수 있어요.</span>` : ""}
      </div>`;
    const nameInput = box.querySelector("[name=name]");
    nameInput.addEventListener("input", () => {
      nameInput.closest(".edit-field").classList.remove("is-error");
      box.querySelector(".edit-error").hidden = true;
    });
  }

  // 서버에서 받은 최신 팀 정보로 갱신
  const apply = (updated) => {
    team = updated;
    ctx.onChange(team);
    render();
  };
  const busy = (on) => box.querySelectorAll("button").forEach((b) => (b.disabled = on));
  const run = async (work) => {
    busy(true);
    try {
      await work();
    } catch (err) {
      toast.error(err.message);
    } finally {
      if (box.isConnected) busy(false);
    }
  };

  box.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const act = btn.dataset.act;
    const target = team.members.find((m) => m.user_id === Number(btn.dataset.id));

    if (act === "close") return close();

    if (act === "clear-deadline") {
      return run(async () => {
        apply(await api.patch(`/teams/${team.id}`, { clear_deadline: true })); // deadline: null은 "변경 안 함"이라 쓰면 안 됨
        toast.success("마감일을 지웠어요");
      });
    }

    if (act === "transfer") {
      const ok = await confirmModal({
        title: `${target.name} 님에게 팀장을 위임할까요?`,
        description: "나는 팀원이 되고, 팀 이름·마감일 수정과 팀원 내보내기는 새 팀장만 할 수 있어요.",
        confirmText: "위임하기",
      });
      if (!ok) return;
      return run(async () => {
        apply(await api.post(`/teams/${team.id}/leader`, { user_id: target.user_id }));
        toast.success(`${target.name} 님이 새 팀장이에요`);
      });
    }

    if (act === "kick") {
      const ok = await confirmModal({
        title: `${target.name} 님을 내보낼까요?`,
        description: "맡고 있던 끝나지 않은 할 일은 담당자 없음으로 바뀌어요. 팀장이 다시 배정해야 해요.",
        confirmText: "내보내기",
        danger: true,
      });
      if (!ok) return;
      return run(async () => {
        await api.del(`/teams/${team.id}/members/${target.user_id}`);
        apply(await api.get(`/teams/${team.id}`));
        toast.success(`${target.name} 님을 내보냈어요`);
      });
    }

    if (act === "leave") {
      if (isLeader()) {
        return toast.info("팀장은 다른 팀원에게 팀장을 위임한 뒤 나갈 수 있어요");
      }
      const ok = await confirmModal({
        title: "팀에서 나갈까요?",
        description: "내가 맡은 끝나지 않은 할 일은 담당자 없음으로 바뀌고, 이 팀의 화면을 더 이상 볼 수 없어요.",
        confirmText: "나가기",
        danger: true,
      });
      if (!ok) return;
      return run(async () => {
        await api.del(`/teams/${team.id}/members/${me.id}`);
        close();
        toast.success("팀에서 나왔어요");
        setTimeout(() => location.replace(PAGES.main), 600);
      });
    }
  });

  // 역할 설명: 입력칸에서 나가거나 Enter를 누르면 저장 (PATCH /teams/{id}/members/{uid})
  box.addEventListener("change", async (e) => {
    const input = e.target.closest("[data-pos]");
    if (!input) return;
    const uid = Number(input.dataset.pos);
    const member = team.members.find((m) => m.user_id === uid);
    const position = input.value.trim();
    if (position === (member.position ?? "")) return;
    try {
      const updated = await api.patch(`/teams/${team.id}/members/${uid}`, { position });
      member.position = updated.position;
      ctx.onChange(team);
      toast.success("역할 설명을 저장했어요");
    } catch (err) {
      input.value = member.position ?? "";
      toast.error(err.message);
    }
  });
  box.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.matches("[data-pos]")) {
      e.preventDefault();
      e.target.blur();
    }
  });

  box.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const name = String(f.get("name") ?? "").trim();
    const deadline = f.get("deadline") || null;
    if (!name) {
      e.target.querySelector(".edit-field").classList.add("is-error");
      box.querySelector(".edit-error").hidden = false;
      return e.target.querySelector("[name=name]").focus();
    }
    const body = {};
    const subject = String(f.get("subject") ?? "").trim();
    if (subject !== (team.subject ?? "")) body.subject = subject; // 빈 문자열이면 서버가 삭제
    if (name !== team.name) body.name = name;
    if (deadline && deadline !== team.deadline) body.deadline = deadline;
    // 입력칸을 비우고 저장하면 마감일 삭제
    if (!deadline && team.deadline) body.clear_deadline = true;
    if (!Object.keys(body).length) return toast.info("바뀐 내용이 없어요");
    run(async () => {
      apply(await api.patch(`/teams/${team.id}`, body));
      toast.success("팀 정보를 저장했어요");
    });
  });

  render();
}
