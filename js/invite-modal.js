// 13 팀원 초대하기 모달: 초대 링크·6자리 코드 복사, 참여 중인 팀원
import { api } from "./api.js";
import { escapeHtml } from "./common.js";
import { TEAM_MAX } from "./config.js";
import { toast, confirmModal } from "./ui.js";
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
  let link = inviteUrl(team, me?.name);
  const leader = team.members.some((m) => m.user_id === me?.id && m.role === "leader");
  const expiryText = () => {
    if (!team.invite_expires_at) return "";
    const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(team.invite_expires_at) ? team.invite_expires_at : `${team.invite_expires_at}Z`);
    const kst = new Date(d.getTime() + 9 * 3600000);
    return `초대 링크·코드는 ${kst.getUTCMonth() + 1}월 ${kst.getUTCDate()}일까지 쓸 수 있어요`;
  };
  const members = [...team.members].sort((a, b) => (b.user_id === me?.id) - (a.user_id === me?.id));

  // 참여 중인 팀원 + 수락 대기중인 초대 (Figma 13: 4 / 8명에 대기중도 포함)
  const WAIT_ICON = `<svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><circle cx="6" cy="6" r="4.6" stroke="currentColor" stroke-width="1.2"/><path d="M6 3.4V6l1.7 1" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>`;
  const rowsHtml = () => {
    const joined = members
      .map(
        (m) => `<li class="member-row">
        ${avatarHtml(m)}
        <span class="member-name">${escapeHtml(m.name)}${m.user_id === me?.id ? " (나)" : ""}</span>
        <span class="member-role">${m.position ? escapeHtml(m.position) : m.role === "leader" ? "팀장" : "팀원"}</span>
        <span class="member-state">${icon("check")}참여 완료</span>
      </li>`,
      )
      .join("");
    const waiting = (team.pending_invites ?? [])
      .map(
        (p) => `<li class="member-row">
        ${avatarHtml({ user_id: p.user_id, name: p.name })}
        <span class="member-name">${escapeHtml(p.name)}</span>
        <span class="member-state is-wait">${WAIT_ICON}수락 대기중...</span>
      </li>`,
      )
      .join("");
    return joined + waiting;
  };
  const total = () => team.members.length + (team.pending_invites?.length ?? 0);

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
        <div class="code-meta"><span id="code-expiry">${expiryText()}</span>${leader ? `<button type="button" class="renew-btn" data-act="renew">코드 다시 만들기</button>` : ""}</div>
      </div>

      <form class="direct-invite" data-act-form>
        ${icon("search")}
        <label class="sr-only" for="invite-search">팀원 이메일 또는 닉네임</label>
        <input id="invite-search" type="text" placeholder="팀원 이메일 또는 닉네임 검색..." autocomplete="off" />
        <button type="submit" class="send-btn" id="send-btn">초대 발송</button>
      </form>
      <ul class="search-results" id="search-results" role="listbox" aria-label="검색 결과" hidden></ul>

      <div>
        <div class="members-head">
          <h3>현재 참여 중인 팀원</h3>
          <span class="count-pill" id="count-pill">${total()} / ${TEAM_MAX}명</span>
        </div>
        <ul class="member-list" id="member-list">${rowsHtml()}</ul>
        <p class="empty-slot" id="empty-slot" ${total() < TEAM_MAX ? "" : "hidden"}><b aria-hidden="true">+</b>빈 슬롯: 새 팀원이 들어오면 캐릭터가 자동 배정돼요!</p>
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
    else if (act === "renew") {
      const ok = await confirmModal({
        title: "초대 코드를 다시 만들까요?",
        description: "이전 링크와 코드는 바로 쓸 수 없게 돼요. 새 코드는 7일 동안 쓸 수 있어요.",
        confirmText: "다시 만들기",
      });
      if (!ok) return;
      const btn = e.target.closest("[data-act]");
      btn.disabled = true;
      try {
        const t = await api.post(`/teams/${team.id}/invite-code/renew`);
        team.invite_code = t.invite_code;
        team.invite_expires_at = t.invite_expires_at;
        link = inviteUrl(team, me?.name);
        dim.querySelector("#invite-link").value = link;
        const cv = dim.querySelector(".code-value");
        cv.textContent = fmtCode(team.invite_code);
        cv.setAttribute("aria-label", `참여 코드 ${team.invite_code.split("").join(" ")}`);
        dim.querySelector("#code-expiry").textContent = expiryText();
        toast.success("새 초대 코드를 만들었어요");
      } catch (err) {
        toast.error(err.message);
      } finally {
        btn.disabled = false;
      }
    }
  });
  // 검색해서 직접 초대 (API.md 5.4: GET /users/search → POST /teams/{id}/invites)
  const box = dim.querySelector("#search-results");
  const field = dim.querySelector("#invite-search");
  let results = [];
  let picked = null; // 목록에서 고른 사람
  let timer = null;
  let seq = 0;

  const refreshList = () => {
    dim.querySelector("#member-list").innerHTML = rowsHtml();
    dim.querySelector("#count-pill").textContent = `${total()} / ${TEAM_MAX}명`;
    dim.querySelector("#empty-slot").hidden = total() >= TEAM_MAX;
  };
  const renderResults = (msg) => {
    box.hidden = false;
    box.innerHTML = msg
      ? `<li class="search-empty">${escapeHtml(msg)}</li>`
      : results
          .map(
            (u, i) => `<li><button type="button" class="search-item${picked?.id === u.id ? " is-picked" : ""}" data-i="${i}" role="option">
            ${avatarHtml({ user_id: u.id, name: u.name })}
            <span class="member-name">${escapeHtml(u.name)}</span><span class="search-mail">${escapeHtml(u.email ?? "")}</span></button></li>`,
          )
          .join("");
  };
  const clearSearch = () => {
    results = [];
    picked = null;
    box.hidden = true;
    box.innerHTML = "";
  };

  field.addEventListener("input", () => {
    picked = null;
    clearTimeout(timer);
    const q = field.value.trim();
    if (q.length < 2) return clearSearch(); // 서버: 2자 이상
    timer = setTimeout(async () => {
      const mine = ++seq;
      try {
        const list = await api.get("/users/search", { q, team_id: team.id });
        if (mine !== seq) return; // 더 최근 검색이 있음
        // 이미 대기중인 사람은 목록에서 뺌
        const waiting = new Set((team.pending_invites ?? []).map((p) => p.user_id));
        results = list.filter((u) => !waiting.has(u.id));
        renderResults(results.length ? "" : "찾는 사람이 없어요. 이름이나 이메일을 다시 확인해 주세요");
      } catch (err) {
        if (mine === seq) renderResults(err.message);
      }
    }, 300);
  });

  box.addEventListener("click", (e) => {
    const i = e.target.closest("[data-i]")?.dataset.i;
    if (i == null) return;
    picked = results[Number(i)];
    field.value = picked.name;
    renderResults();
  });

  dim.querySelector("[data-act-form]").addEventListener("submit", async (e) => {
    e.preventDefault();
    const target = picked ?? (results.length === 1 ? results[0] : null);
    if (!target) return toast.info(results.length ? "목록에서 초대할 팀원을 골라 주세요" : "초대할 팀원을 먼저 검색해 주세요");
    const btn = dim.querySelector("#send-btn");
    btn.disabled = true;
    try {
      const inv = await api.post(`/teams/${team.id}/invites`, { user_id: target.id });
      (team.pending_invites ??= []).push(inv);
      toast.success(`${inv.name} 님에게 초대를 보냈어요`);
      field.value = "";
      clearSearch();
      refreshList();
    } catch (err) {
      toast.error(err.message); // 409 이미 팀원·이미 초대 / 403 꽉 참 / 422
    } finally {
      btn.disabled = false;
    }
  });
  dim.querySelector("#invite-link").addEventListener("focus", (e) => e.target.select());

  document.addEventListener("keydown", onKey);
  document.body.appendChild(dim);
  dim.querySelector(".invite-modal").focus();
  return close;
}
