// 13 프로젝트 작업실: 내 팀 목록(GET /teams) + 팀 정보(GET /teams/{id}) + 팀원 초대 모달
import { api, requireLogin } from "../api.js";
import { getUser, refreshMe } from "../session.js";
import { PAGES } from "../config.js";
import { mountLayout } from "../layout.js";
import { escapeHtml, getQuery, daysUntil } from "../common.js";
import { toast } from "../ui.js";
import { avatarHtml, getLastTeamId, setLastTeamId, projectUrl } from "../team.js";
import { openInviteModal } from "../invite-modal.js";

requireLogin();
const $ = (id) => document.getElementById(id);
const icon = (name) => `<span class="icon" style="--icon-url:url('/assets/icons/${name}.svg')" aria-hidden="true"></span>`;
const SOON = "아직 준비 중인 기능이에요";

function projectMenuHtml(teams, activeId) {
  const links = teams
    .map(
      (t) => `<a class="project-link${t.id === activeId ? " is-active" : ""}" href="${projectUrl(t.id)}"
                ${t.id === activeId ? 'aria-current="page"' : ""}><span>${escapeHtml(t.name)}</span></a>`,
    )
    .join("");
  return `
    <aside class="side-menu project-menu" aria-label="프로젝트 메뉴">
      <a href="${PAGES.main}" aria-label="ADOZ 메인으로"><img class="side-logo" src="/assets/images/logo.svg" alt="ADOZ" /></a>
      <nav class="project-list">
        <span class="project-list-head">${icon("folder")}프로젝트 목록</span>
        ${links}
        <a class="project-new" href="${PAGES.teamStart}">${icon("plus")}새 프로젝트 생성</a>
        <button type="button" class="project-report-link" data-soon>${icon("kanban")}기여도 &amp; 제출 리포트 생성기</button>
      </nav>
      <div class="menu-promo">
        ${icon("award")}
        <strong>팀의 노력을, 한눈에</strong>
        <p>우리 팀의 협업 여정을 리포트로 정리해 보세요.</p>
        <button type="button" data-soon>기여도 &amp; 제출 리포트 생성기</button>
      </div>
    </aside>`;
}

// "2026-12-17" → "2026.12.17"
const dotDate = (d) => d.replaceAll("-", ".");

function renderHeader(team, me, scores) {
  document.title = `${team.name} | ADOZ`;
  $("crumb-team").textContent = team.name;
  $("team-name").textContent = team.name;

  const tags = [];
  if (team.deadline) {
    const n = daysUntil(team.deadline);
    tags.push(
      `<span class="tag tag-due">${n > 0 ? `마감까지 ${n}일` : n === 0 ? "오늘 마감" : `마감 ${-n}일 지남`}</span>`,
    );
  }
  const rank = scores.findIndex((s) => s.user_id === me?.id);
  if (rank >= 0) {
    tags.push(`<span class="tag tag-me">내 기여도 ${Math.round(scores[rank].total)}% (${rank + 1}위)</span>`);
  }
  // 시작일은 API에 없어서 마감일만 표시 (BACKEND_REQUESTS.md)
  if (team.deadline) tags.push(`<span class="project-period">~ ${dotDate(team.deadline)}</span>`);
  $("team-status").innerHTML = tags.join("");

  const shown = team.members.slice(0, 4);
  const more = team.members.length - shown.length;
  $("avatar-stack").innerHTML =
    shown.map((m) => avatarHtml(m)).join("") +
    (more > 0 ? `<span class="avatar avatar-more" aria-hidden="true">+${more}</span>` : "");
  $("avatar-stack").setAttribute("aria-label", `팀원 ${team.members.length}명`);
  $("avatar-stack").setAttribute("role", "img");
}

async function init() {
  const me = getUser() || (await refreshMe().catch(() => null));
  let teams;
  try {
    teams = await api.get("/teams");
  } catch (err) {
    mountLayout({ menuHtml: projectMenuHtml([], null) });
    toast.error(err.message);
    return;
  }
  // 팀이 없으면 07-02 팀 시작하기로
  if (!teams.length) return location.replace(PAGES.teamStart);

  const wanted = Number(getQuery("team")) || getLastTeamId();
  const current = teams.find((t) => t.id === wanted) || teams[0];
  setLastTeamId(current.id);
  if (Number(getQuery("team")) !== current.id) history.replaceState(null, "", projectUrl(current.id));

  mountLayout({ menuHtml: projectMenuHtml(teams, current.id) });
  document.querySelectorAll("[data-soon]").forEach((b) => b.addEventListener("click", () => toast.info(SOON)));

  try {
    const [team, scores] = await Promise.all([
      api.get(`/teams/${current.id}`),
      api.get(`/teams/${current.id}/contributions`).catch(() => []),
    ]);
    renderHeader(team, me, scores);
    $("invite-btn").addEventListener("click", () => openInviteModal(team, me));
    $("report-btn").addEventListener("click", () => toast.info(SOON));

    // 팀을 막 만들었으면 바로 초대 모달 (Figma 13 "새 프로젝트 생성 및 팀원 초대")
    if (getQuery("invite")) {
      history.replaceState(null, "", projectUrl(team.id));
      openInviteModal(team, me);
    }
  } catch (err) {
    toast.error(err.message);
    $("team-name").textContent = current.name;
    $("team-status").innerHTML = "";
  }
}
init();
