// 02 팀 초대 링크
//  02-01 로그인 전: 가입하고 팀 들어가기 / 로그인   02-02 로그인 후: 이 계정으로 팀 들어가기 (POST /teams/join)
//  02-03 만료·없는 코드(404·410)                    02-04 팀 인원 꽉 참 (is_full)
// 팀 정보는 GET /invites/{code} (로그인 전에도 됨). 서버가 응답하지 않으면 링크에 담긴 team·by로 대신 보여준다
import { api, clearToken } from "../api.js";
import { getUser, isLoggedIn } from "../session.js";
import { PAGES } from "../config.js";
import { escapeHtml, fmtKst, daysUntil, getQuery } from "../common.js";
import { characterHtml, normalizeCode, projectUrl, setLastTeamId } from "../team.js";
import { toast } from "../ui.js";

const card = document.getElementById("card");
const code = normalizeCode(getQuery("code") || "");
const here = location.pathname + location.search;

// GET /invites/{code} 결과 (없으면 링크의 team·by)
let info = {
  team_name: (getQuery("team") || "").slice(0, 100),
  inviter_name: (getQuery("by") || "").slice(0, 30),
  member_count: null,
  max_members: 8,
  members: [],
  next_due: null,
  expires_at: null,
};

const inviteTitle = () =>
  info.team_name
    ? `${info.inviter_name ? `${info.inviter_name} 님이 ` : ""}'${info.team_name}' 팀에\n초대했어요`
    : "팀에 초대받았어요";

// 마감 칩: 오늘 / 내일 / 12월 25일 (API는 날짜만 줘서 시각은 못 보여줌)
function dueText(due) {
  const n = daysUntil(due);
  if (n === 0) return "오늘";
  if (n === 1) return "내일";
  const [, m, d] = due.split("-").map(Number);
  return `${m}월 ${d}일`;
}
function chips() {
  const list = [];
  if (info.member_count != null) list.push(`팀원 ${info.member_count}명`);
  else if (info.inviter_name) list.push(`초대 코드 ${code}`);
  if (info.next_due) list.push(`다음 마감 ${dueText(info.next_due.due_date)}`);
  return list.length ? `<div class="chips">${list.map((t) => `<span class="chip">${escapeHtml(t)}</span>`).join("")}</div>` : "";
}

// 팀원 캐릭터 (최대 4명 겹쳐서). 로그인 전이면 내가 들어올 자리 "?"
const avatars = (withUnknown) => {
  const shown = info.members.slice(0, 4).map((m) => characterHtml(m));
  if (!shown.length && info.inviter_name) shown.push(characterHtml({ user_id: [...info.inviter_name].reduce((n, c) => n + c.charCodeAt(0), 0) }));
  return `<div class="invite-avatars">${shown.join("")}${withUnknown ? `<span class="avatar avatar-unknown" aria-hidden="true">?</span>` : ""}</div>`;
};

const expiryNote = () =>
  info.expires_at
    ? `<p class="invite-note">초대 링크는 ${escapeHtml(fmtKst(info.expires_at, { month: "long", day: "numeric" }))}까지 쓸 수 있어요</p>`
    : "";

function renderExpired() {
  card.innerHTML = `
    <img class="invite-icon" src="/assets/images/characters/o-mascot.svg" alt="" />
    <h1 class="team-title">초대 링크가 만료됐어요</h1>
    <p class="team-desc">초대 코드가 바뀌었거나 쓸 수 없는 링크예요.\n${
      info.inviter_name ? `${escapeHtml(info.inviter_name)} 님에게` : "팀장에게"
    } 새 링크를 보내 달라고 해 주세요.</p>
    <a class="btn btn-primary auth-btn" href="/index.html">ADOZ 처음 화면으로</a>
    <a class="btn auth-btn btn-soft" href="${PAGES.teamStart}">초대 코드로 들어가기</a>`;
}

function renderFull() {
  card.innerHTML = `
    <img class="invite-icon" src="/assets/images/characters/z-mascot.svg" alt="" />
    <h1 class="team-title">팀이 꽉 찼어요</h1>
    <p class="team-desc">'${escapeHtml(info.team_name)}' 팀은 이미 ${info.max_members}명이 모두 들어와 있어요.\n팀장에게 자리를 확인해 달라고 해 주세요.</p>
    <div class="chips"><span class="chip">${info.member_count ?? info.max_members} / ${info.max_members}명</span></div>
    <a class="btn btn-primary auth-btn" href="/index.html">ADOZ 처음 화면으로</a>`;
}

function renderGuest() {
  const next = encodeURIComponent(here);
  card.innerHTML = `
    ${avatars(true)}
    <h1 class="team-title">${escapeHtml(inviteTitle())}</h1>
    ${chips()}
    <a class="btn btn-primary auth-btn" href="/pages/signup.html?next=${next}">가입하고 팀 들어가기</a>
    <a class="btn auth-btn btn-soft" href="${PAGES.login}?next=${next}">이미 계정이 있어요 · 로그인</a>
    ${expiryNote()}`;
}

function renderMember() {
  const me = getUser() || {};
  card.innerHTML = `
    ${avatars(false)}
    <h1 class="team-title">${escapeHtml(inviteTitle())}</h1>
    ${chips()}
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
      if (err.status === 404 || err.status === 410) return renderExpired();
      if (err.status === 403) {
        info.member_count = info.max_members;
        return renderFull(); // 가입 시도 중에 팀이 꽉 참 (02-04)
      }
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
else {
  card.innerHTML = `<p class="team-desc">초대 링크를 확인하고 있어요...</p>`;
  api
    .get(`/invites/${code}`, undefined, { auth: false })
    .then((p) => (info = { ...info, ...p }))
    .catch((err) => {
      if (err.status === 404 || err.status === 410) return "expired";
      return null; // 서버 문제면 링크에 담긴 정보로 계속
    })
    .then((r) => {
      if (r === "expired") return renderExpired();
      if (info.is_full) return renderFull();
      isLoggedIn() ? renderMember() : renderGuest();
    });
}
