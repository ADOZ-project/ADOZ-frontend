// 02 팀 초대 링크
//  02-01 로그인 전: 가입하고 팀 들어가기 / 로그인
//  02-02 로그인 후: 이 계정으로 팀 들어가기 (POST /teams/join)
//  02-03 쓸 수 없는 코드(404)
// 로그인 전에는 팀 정보를 볼 API가 없어서, 링크에 담긴 팀 이름·초대한 사람(team, by)을 보여준다
import { api, clearToken } from "../api.js";
import { getUser, isLoggedIn } from "../session.js";
import { PAGES } from "../config.js";
import { escapeHtml, getQuery } from "../common.js";
import { characterHtml, normalizeCode, projectUrl, setLastTeamId } from "../team.js";
import { toast } from "../ui.js";

const card = document.getElementById("card");
const code = normalizeCode(getQuery("code") || "");
const teamName = (getQuery("team") || "").slice(0, 100);
const inviter = (getQuery("by") || "").slice(0, 30);
const here = location.pathname + location.search;

// 초대한 사람 + 팀 이름 → Figma 문구, 없으면 짧게
const inviteTitle = () =>
  teamName
    ? `${inviter ? `${inviter} 님이 ` : ""}'${teamName}' 팀에\n초대했어요`
    : "팀에 초대받았어요";

// 팀원 캐릭터 자리 (팀원 정보를 볼 수 없어 초대한 사람만)
const avatars = () =>
  `<div class="invite-avatars">${
    inviter
      ? characterHtml({ user_id: [...inviter].reduce((n, c) => n + c.charCodeAt(0), 0) })
      : `<span class="avatar avatar-unknown" aria-hidden="true">?</span>`
  }</div>`;

function renderExpired() {
  card.innerHTML = `
    <img class="invite-icon" src="/assets/images/characters/o-mascot.svg" alt="" />
    <h1 class="team-title">초대 링크가 만료됐어요</h1>
    <p class="team-desc">초대 코드가 바뀌었거나 쓸 수 없는 링크예요.\n${
      inviter ? `${escapeHtml(inviter)} 님에게` : "팀장에게"
    } 새 링크를 보내 달라고 해 주세요.</p>
    <a class="btn btn-primary auth-btn" href="/index.html">ADOZ 처음 화면으로</a>
    <a class="btn auth-btn btn-soft" href="${PAGES.teamStart}">초대 코드로 들어가기</a>`;
}

function renderGuest() {
  const next = encodeURIComponent(here);
  card.innerHTML = `
    ${avatars()}
    <h1 class="team-title">${escapeHtml(inviteTitle())}</h1>
    <div class="chips"><span class="chip">초대 코드 ${escapeHtml(code)}</span></div>
    <a class="btn btn-primary auth-btn" href="/pages/signup.html?next=${next}">가입하고 팀 들어가기</a>
    <a class="btn auth-btn btn-soft" href="${PAGES.login}?next=${next}">이미 계정이 있어요 · 로그인</a>`;
}

function renderMember() {
  const me = getUser() || {};
  card.innerHTML = `
    ${avatars()}
    <h1 class="team-title">${escapeHtml(inviteTitle())}</h1>
    <div class="chips"><span class="chip">초대 코드 ${escapeHtml(code)}</span></div>
    <div class="account">
      ${characterHtml({ user_id: me.id })}
      <span class="account-text">
        <span class="account-name">${escapeHtml(me.name || "")}</span>
        <span class="account-email">${escapeHtml(me.email || "")}</span>
      </span>
      <button type="button" class="account-switch" id="switch">다른 계정</button>
    </div>
    <p class="hint">이미 만든 캐릭터 그대로 팀에 들어가요</p>
    <button type="button" class="btn btn-primary auth-btn" id="join">이 계정으로 팀 들어가기</button>`;

  // 다른 계정: 로그아웃하고 이 초대 링크로 돌아오도록
  document.getElementById("switch").addEventListener("click", () => {
    clearToken();
    localStorage.removeItem("adoz_user");
    location.href = `${PAGES.login}?next=${encodeURIComponent(here)}`;
  });

  const btn = document.getElementById("join");
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    btn.innerHTML = `<img class="spinner" src="/assets/icons/spinner.svg" alt="" />들어가는 중...`;
    try {
      const team = await api.post("/teams/join", { invite_code: code });
      setLastTeamId(team.id);
      location.replace(`${PAGES.teamJoined}?team=${team.id}`);
    } catch (err) {
      if (err.status === 404) return renderExpired();
      if (err.status === 409) {
        // 이미 들어간 팀이면 바로 그 팀으로
        const teams = await api.get("/teams").catch(() => []);
        const team = teams.find((t) => t.invite_code === code);
        toast.info("이미 참여한 팀이에요");
        if (team) return setTimeout(() => location.replace(projectUrl(team.id)), 900);
      } else toast.error(err.message);
      btn.disabled = false;
      btn.textContent = "이 계정으로 팀 들어가기";
    }
  });
}

if (!/^[A-Z0-9]{6}$/.test(code)) renderExpired();
else if (isLoggedIn()) renderMember();
else renderGuest();
