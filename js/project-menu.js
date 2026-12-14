// 프로젝트 화면(작업실·리포트)이 같이 쓰는 왼쪽 메뉴: 프로젝트 목록 + 리포트 생성기 링크
import { escapeHtml } from "./common.js";
import { PAGES } from "./config.js";
import { projectUrl, reportUrl } from "./team.js";

const icon = (name) => `<span class="icon" style="--icon-url:url('/assets/icons/${name}.svg')" aria-hidden="true"></span>`;

/**
 * @param {Array<{id:number,name:string}>} teams
 * @param {number|null} activeId 현재 팀
 * @param {"project"|"report"} page 지금 보고 있는 화면 (리포트 화면은 프로젝트를 눌러도 리포트로 이동, 새 프로젝트·안내 카드 없음)
 */
export function projectMenuHtml(teams, activeId, page = "project") {
  const onReport = page === "report";
  const links = teams
    .map((t) => {
      const href = onReport ? reportUrl(t.id) : projectUrl(t.id);
      const active = t.id === activeId;
      return `<a class="project-link${active ? " is-active" : ""}${active && onReport ? " is-quiet" : ""}" href="${href}"
                ${active && !onReport ? 'aria-current="page"' : ""}><span>${escapeHtml(t.name)}</span></a>`;
    })
    .join("");
  const reportHref = activeId ? reportUrl(activeId) : PAGES.report;

  return `
    <aside class="side-menu project-menu" aria-label="프로젝트 메뉴">
      <a href="${PAGES.main}" aria-label="ADOZ 메인으로"><img class="side-logo" src="/assets/images/logo.svg" alt="ADOZ" /></a>
      <nav class="project-list">
        <span class="project-list-head">${icon("folder")}프로젝트 목록</span>
        ${links}
        ${onReport ? "" : `<a class="project-new" href="${PAGES.teamStart}">${icon("plus")}새 프로젝트 생성</a>`}
        <a class="project-report-link${onReport ? " is-active" : ""}" href="${reportHref}" ${onReport ? 'aria-current="page"' : ""}>${icon("kanban")}기여도 &amp; 제출 리포트 생성기</a>
      </nav>
      ${
        onReport
          ? ""
          : `<div class="menu-promo">
        ${icon("award")}
        <strong>팀의 노력을, 한눈에</strong>
        <p>우리 팀의 협업 여정을 리포트로 정리해 보세요.</p>
        <a class="menu-promo-btn" href="${reportHref}">기여도 &amp; 제출 리포트 생성기</a>
      </div>`
      }
    </aside>`;
}
