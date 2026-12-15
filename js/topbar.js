// 홈 화면(메인·수신함) 상단바: 검색 + 알림 + 설정 + 내 프로필
import { api } from "./api.js";
import { escapeHtml } from "./common.js";
import { toast, confirmModal } from "./ui.js";
import { logout } from "./session.js";
import { PAGES } from "./config.js";
import { avatarHtml, characterHtml, projectUrl } from "./team.js";
import { loadSearchIndex, runSearch, highlight, dueBadge, dueText, getRecent, addRecent, removeRecent, searchUrl } from "./search.js";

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
    <div class="profile-wrap">
      <button type="button" class="top-avatar" aria-label="내 프로필 메뉴" aria-haspopup="menu" aria-expanded="false">
        ${avatar === "char" ? characterHtml(who) : avatarHtml(who, "avatar-34")}
      </button>
      <div class="profile-pop" role="menu" hidden>
        <div class="profile-who">
          ${avatarHtml(who, "avatar-34")}
          <div><strong>${escapeHtml(me.display_name || me.name)}</strong><small>${escapeHtml(me.email ?? "")}</small></div>
        </div>
        <a class="profile-item" role="menuitem" href="${PAGES.mypage}">${icon("nav-my")}마이페이지</a>
        <button type="button" class="profile-item is-danger" role="menuitem" data-logout>${icon("logout")}로그아웃</button>
      </div>
    </div>`;

  // 프로필 메뉴 (Figma 23): 마이페이지 / 로그아웃
  const profileBtn = host.querySelector(".top-avatar");
  const profilePop = host.querySelector(".profile-pop");
  const setProfile = (open) => {
    profilePop.hidden = !open;
    profileBtn.classList.toggle("is-open", open);
    profileBtn.setAttribute("aria-expanded", String(open));
  };
  profileBtn.addEventListener("click", () => setProfile(profilePop.hidden));
  document.addEventListener("click", (e) => {
    if (!host.querySelector(".profile-wrap").contains(e.target)) setProfile(false);
  });
  document.addEventListener("keydown", (e) => e.key === "Escape" && setProfile(false));
  host.querySelector("[data-logout]").addEventListener("click", async () => {
    setProfile(false);
    const ok = await confirmModal({
      title: "로그아웃할까요?",
      description: "언제든 다시 로그인해서\n이어서 쓸 수 있어요.",
      confirmText: "로그아웃",
    });
    if (ok) logout();
  });

  host.querySelectorAll("[data-soon]").forEach((b) => b.addEventListener("click", () => toast.info(SOON)));

  // 검색 (Figma 09-10): 최근 검색 + 할 일·회의록·자료 미리보기, Enter 또는 "모두 보기"는 검색 결과 화면으로
  const input = host.querySelector("input");
  const pop = host.querySelector(".search-pop");
  const goSearch = (q) => {
    addRecent(q);
    location.href = searchUrl(q);
  };
  const row = (href, ico, title, sub, badge = "") =>
    `<li><a class="sp-row" href="${href}" data-recent>${`<span class="sp-ico">${icon(ico)}</span>`}<span class="sp-text"><b>${title}</b><small>${sub}</small></span>${badge}</a></li>`;
  const badgeHtml = (b) => (b ? `<em class="sp-badge ${b.cls}">${b.text}</em>` : "");
  let seq = 0;
  const render = async () => {
    const q = input.value.trim();
    const recent = getRecent();
    const recentHtml = recent.length
      ? `<li class="sp-head">최근 검색</li><li class="sp-recent">${recent
          .map((r) => `<span class="sp-chip"><button type="button" data-q="${escapeHtml(r)}">${escapeHtml(r)}</button><button type="button" class="sp-x" data-rm="${escapeHtml(r)}" aria-label="${escapeHtml(r)} 지우기">×</button></span>`)
          .join("")}</li>`
      : "";
    if (!q) {
      pop.innerHTML = recentHtml;
      pop.hidden = !recent.length;
      return;
    }
    const mine = ++seq;
    pop.innerHTML = `${recentHtml}<li class="search-none">찾는 중이에요…</li>`;
    pop.hidden = false;
    let res;
    try {
      res = runSearch(await loadSearchIndex(), q);
    } catch {
      if (mine === seq) pop.innerHTML = `${recentHtml}<li class="search-none">검색하지 못했어요</li>`;
      return;
    }
    if (mine !== seq) return;
    const group = (title, items) => (items.length ? `<li class="sp-head">${title}</li>${items.join("")}` : "");
    const total = res.tasks.length + res.meetings.length + res.files.length;
    pop.innerHTML =
      recentHtml +
      group(
        "할 일",
        res.tasks.slice(0, 2).map((t) =>
          row(projectUrl(t.team_id), "circle-check", highlight(t.title, q), `${escapeHtml(t.team_name)} | ${escapeHtml(dueText(t))}`, badgeHtml(dueBadge(t))),
        ),
      ) +
      group(
        "회의록",
        res.meetings.slice(0, 1).map((m) =>
          row(`/pages/meeting-detail.html?team=${m.team_id}&meeting=${m.id}`, "message-square", highlight(m.title, q), m.snippet ? highlight(m.snippet, q) : escapeHtml(m.team_name)),
        ),
      ) +
      group(
        "자료",
        res.files.slice(0, 1).map((f) => row(projectUrl(f.team_id), "file-text", highlight(f.filename, q), `${escapeHtml(f.team_name)} | ${escapeHtml(f.who)} 님이 올렸어요`)),
      ) +
      (total ? "" : `<li class="search-none">'${escapeHtml(q)}'와 맞는 결과가 없어요</li>`) +
      `<li><a class="sp-all" href="${searchUrl(q)}" data-recent>${icon("search")}'${escapeHtml(q)}' 검색 결과 모두 보기</a></li>`;
  };
  input.addEventListener("input", render);
  input.addEventListener("focus", render);
  pop.addEventListener("click", (e) => {
    const rm = e.target.closest("[data-rm]");
    const chip = e.target.closest("[data-q]");
    if (rm) {
      removeRecent(rm.dataset.rm);
      render();
    } else if (chip) goSearch(chip.dataset.q);
    else if (e.target.closest("[data-recent]")) addRecent(input.value);
  });
  document.addEventListener("click", (e) => {
    if (!host.querySelector(".search-wrap").contains(e.target)) pop.hidden = true;
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.isComposing && input.value.trim()) goSearch(input.value);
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
