// 내가 받은 초대 (API.md 5.4): GET /me/invites → 수락 POST …/accept / 거절 POST …/decline
// 수신함과 팀 시작하기(07)에서 같이 쓴다
import { api } from "./api.js";
import { PAGES } from "./config.js";
import { escapeHtml, fmtRelative } from "./common.js";
import { setLastTeamId } from "./team.js";
import { toast } from "./ui.js";

/**
 * @param {HTMLElement} el 카드를 그릴 자리
 * @param {{onCount?: (n:number)=>void}} opts
 */
export async function mountReceivedInvites(el, opts = {}) {
  let list = [];
  const render = () => {
    opts.onCount?.(list.length);
    el.hidden = !list.length;
    el.innerHTML = list.length
      ? `<h2 class="recv-title">받은 초대 <b>${list.length}</b></h2>
        <ul class="recv-list">${list
          .map(
            (i) => `<li class="recv-item" data-id="${i.id}">
              <div class="recv-text"><strong>'${escapeHtml(i.team_name)}' 팀</strong>
                <span>${escapeHtml(i.inviter_name)} 님이 초대했어요 · ${fmtRelative(i.created_at)}</span></div>
              <button type="button" class="recv-decline" data-act="decline">거절</button>
              <button type="button" class="recv-accept" data-act="accept">수락</button>
            </li>`,
          )
          .join("")}</ul>`
      : "";
  };

  try {
    list = await api.get("/me/invites");
  } catch {
    list = []; // 못 불러와도 화면은 계속 쓸 수 있게
  }
  render();

  el.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-act]");
    const row = btn?.closest("[data-id]");
    if (!btn || !row) return;
    const id = Number(row.dataset.id);
    const invite = list.find((i) => i.id === id);
    row.querySelectorAll("button").forEach((b) => (b.disabled = true));
    try {
      if (btn.dataset.act === "accept") {
        const team = await api.post(`/me/invites/${id}/accept`);
        setLastTeamId(team.id);
        toast.success(`'${invite?.team_name ?? team.name}' 팀에 들어왔어요`);
        setTimeout(() => location.assign(`${PAGES.teamJoined}?team=${team.id}`), 700);
        return;
      }
      await api.post(`/me/invites/${id}/decline`);
      list = list.filter((i) => i.id !== id);
      toast.info("초대를 거절했어요");
      render();
    } catch (err) {
      row.querySelectorAll("button").forEach((b) => (b.disabled = false));
      // 404: 이미 처리됐거나 없는 초대 → 목록에서 뺌, 403: 정원이 참
      if (err.status === 404) {
        list = list.filter((i) => i.id !== id);
        render();
      }
      toast.error(err.message);
    }
  });
}
