// 홈 화면(메인·수신함) 상단바: 검색 + 알림 + 설정 + 내 프로필
import { api } from "./api.js";
import { escapeHtml } from "./common.js";
import { toast } from "./ui.js";
import { PAGES } from "./config.js";
import { avatarHtml, characterHtml, projectUrl } from "./team.js";

const icon = (name) => `<span class="icon" style="--icon-url:url('/assets/icons/${name}.svg')" aria-hidden="true"></span>`;
const SOON = "아직 준비 중인 기능이에요";

/**
 * @param {HTMLElement} host
 * @param {{me:{id:number,name:string}, teams?:Array, tasks?:Array, avatar?:"char"|"letter"}} opts
 * @returns {{setUnread:(n:number)=>void, setData:(d:{teams?:Array,tasks?:Array})=>void}}
 */
export function mountTopbar(host, { me, teams = [], tasks = [], avatar = "char" }) {
  const data = { teams, tasks };
  const who = { user_id: me.id, name: me.name };
  host.classList.add("topbar");
  host.innerHTML = `
    <div class="search-wrap">
      <label class="search-box">
        ${icon("search")}
        <input type="search" placeholder="작업 및 프로젝트 검색" aria-label="작업 및 프로젝트 검색" autocomplete="off" />
      </label>
      <ul class="search-pop" hidden></ul>
    </div>
    <a class="top-icon" href="${PAGES.inbox}" aria-label="수신함">${icon("mail")}<i class="top-dot" hidden></i></a>
    <button type="button" class="top-icon" data-soon aria-label="설정">${icon("settings")}</button>
    <button type="button" class="top-avatar" data-soon aria-label="내 프로필">
      ${avatar === "char" ? characterHtml(who) : avatarHtml(who, "avatar-34")}
    </button>`;

  host.querySelectorAll("[data-soon]").forEach((b) => b.addEventListener("click", () => toast.info(SOON)));

  const input = host.querySelector("input");
  const pop = host.querySelector(".search-pop");
  const render = () => {
    const q = input.value.trim().toLowerCase();
    if (!q) return (pop.hidden = true);
    const hitTeams = data.teams.filter((t) => t.name.toLowerCase().includes(q)).slice(0, 4);
    const hitTasks = data.tasks.filter((t) => t.title.toLowerCase().includes(q)).slice(0, 6);
    const teamName = (id) => data.teams.find((t) => t.id === id)?.name ?? "";
    const rows = [
      ...hitTeams.map((t) => `<li><a href="${projectUrl(t.id)}">${icon("folder")}<span>${escapeHtml(t.name)}</span><small>프로젝트</small></a></li>`),
      ...hitTasks.map((t) => `<li><a href="${projectUrl(t.team_id)}">${icon("check-circle")}<span>${escapeHtml(t.title)}</span><small>${escapeHtml(teamName(t.team_id))}</small></a></li>`),
    ];
    pop.innerHTML = rows.length ? rows.join("") : `<li class="search-none">검색 결과가 없어요</li>`;
    pop.hidden = false;
  };
  input.addEventListener("input", render);
  input.addEventListener("focus", render);
  document.addEventListener("click", (e) => {
    if (!host.querySelector(".search-wrap").contains(e.target)) pop.hidden = true;
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      input.value = "";
      pop.hidden = true;
    }
  });

  return {
    setUnread: (n) => (host.querySelector(".top-dot").hidden = !n),
    setData: (d) => Object.assign(data, d),
  };
}

// 화면 진입 시 안 읽은 알림 수 (메인 상단바 배지용)
export async function fetchUnreadCount() {
  const list = await api.get("/me/notifications", { unread_only: true }).catch(() => []);
  return list.length;
}
