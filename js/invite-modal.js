// 13 팀원 초대하기 모달: 초대 링크·6자리 코드 복사, 참여 중인 팀원
import { escapeHtml } from "./common.js";
import { TEAM_MAX } from "./config.js";
import { toast } from "./ui.js";
import { avatarHtml, fmtCode, inviteUrl } from "./team.js";

const icon = (name) => `<span class="icon" style="--icon-url:url('/assets/icons/${name}.svg')" aria-hidden="true"></span>`;
const SOON = "아직 준비 중인 기능이에요";

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // http 등 clipboard API를 못 쓰는 환경
    const ta = Object.assign(document.createElement("textarea"), { value: text });
    ta.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

/**
 * @param {object} team GET /teams/{id}
 * @param {{id:number, name:string}} me
 */
export function openInviteModal(team, me) {
  const prevFocus = document.activeElement;
  const link = inviteUrl(team, me?.name);
  const members = [...team.members].sort((a, b) => (b.user_id === me?.id) - (a.user_id === me?.id));

  const rows = members
    .map(
      (m) => `<li class="member-row">
        ${avatarHtml(m)}
        <span class="member-name">${escapeHtml(m.name)}${m.user_id === me?.id ? " (나)" : ""}</span>
        <span class="member-role">${m.role === "leader" ? "팀장" : "팀원"}</span>
        <span class="member-state">${icon("check")}참여 완료</span>
      </li>`,
    )
    .join("");

  const dim = document.createElement("div");
  dim.className = "modal-dim";
  dim.innerHTML = `
    <div class="invite-modal" role="dialog" aria-modal="true" aria-labelledby="invite-title" tabindex="-1">
      <button type="button" class="invite-close" data-act="close" aria-label="닫기">${icon("close")}</button>
      <div class="invite-head">
        <span class="mini-chars" aria-hidden="true">${["a", "d", "o", "z"]
          .map((c) => `<img src="/assets/images/characters/${c}-mascot.svg" alt="" />`)
          .join("")}</span>
        <h2 id="invite-title">팀원 초대하기</h2>
        <p>함께할 팀원을 초대하고 공정한 팀플을 시작해보세요! (최대 ${TEAM_MAX}명)</p>
      </div>

      <div class="share-box">
        <div>
          <label class="share-label" for="invite-link">초대 링크 공유</label>
          <div class="share-row">
            <div class="share-link">${icon("link")}<input id="invite-link" type="text" readonly value="${escapeHtml(link)}" /></div>
            <button type="button" class="copy-btn" data-act="copy-link">${icon("copy")}링크 복사</button>
          </div>
        </div>
        <div class="share-divider"></div>
        <div class="code-row">
          <div class="code-text">
            <small>6자리 참여 코드</small>
            <strong class="code-value" aria-label="참여 코드 ${escapeHtml(team.invite_code.split("").join(" "))}">${escapeHtml(fmtCode(team.invite_code))}</strong>
          </div>
          <button type="button" class="copy-btn is-outline" data-act="copy-code">${icon("copy")}코드 복사</button>
          <button type="button" class="kakao-btn" data-act="soon" aria-label="카카오톡으로 공유">${icon("kakao")}</button>
        </div>
      </div>

      <form class="direct-invite" data-act-form>
        ${icon("search")}
        <label class="sr-only" for="invite-search">팀원 이메일 또는 닉네임</label>
        <input id="invite-search" type="text" placeholder="팀원 이메일 또는 닉네임 검색..." autocomplete="off" />
        <button type="submit" class="send-btn">초대 발송</button>
      </form>

      <div>
        <div class="members-head">
          <h3>현재 참여 중인 팀원</h3>
          <span class="count-pill">${team.members.length} / ${TEAM_MAX}명</span>
        </div>
        <ul class="member-list">${rows}</ul>
        ${
          team.members.length < TEAM_MAX
            ? `<p class="empty-slot"><b aria-hidden="true">+</b>빈 슬롯: 새 팀원이 들어오면 캐릭터가 자동 배정돼요!</p>`
            : ""
        }
      </div>
    </div>`;

  const close = () => {
    document.removeEventListener("keydown", onKey);
    dim.remove();
    prevFocus?.focus?.();
  };
  const onKey = (e) => e.key === "Escape" && close();

  dim.addEventListener("click", async (e) => {
    if (e.target === dim) return close();
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "close") close();
    else if (act === "copy-link") {
      (await copyText(link)) ? toast.success("초대 링크를 복사했어요") : toast.error("복사하지 못했어요");
    } else if (act === "copy-code") {
      (await copyText(team.invite_code)) ? toast.success("참여 코드를 복사했어요") : toast.error("복사하지 못했어요");
    } else if (act === "soon") toast.info(SOON);
  });
  // 이메일로 직접 초대: API 없음 (BACKEND_REQUESTS.md)
  dim.querySelector("[data-act-form]").addEventListener("submit", (e) => {
    e.preventDefault();
    toast.info(SOON);
  });
  dim.querySelector("#invite-link").addEventListener("focus", (e) => e.target.select());

  document.addEventListener("keydown", onKey);
  document.body.appendChild(dim);
  dim.querySelector(".invite-modal").focus();
  return close;
}
