// 공통 레이아웃: 왼쪽 아이콘 바(80px) + 메뉴(226px)
// 사용법: <div class="app" data-rail="home" data-menu="inbox"> ... <main class="app-main"> ... </main></div>
//        import { mountLayout } from "/js/layout.js"; mountLayout();
import { escapeHtml } from "./common.js";

const ICON = (name) => `/assets/icons/${name}.svg`;

// 아이콘 바 항목. href는 각 화면이 생기면 채운다.
const RAIL = [
  { key: "home", label: "홈", icon: "nav-home", href: "/pages/main.html" },
  { key: "ai", label: "AI 도구", icon: "nav-ai", href: "/pages/distributor.html" },
  { key: "project", label: "프로젝트", icon: "nav-project", href: "/pages/project.html" },
  { key: "chat", label: "퀵메모", icon: "nav-chat", href: "/pages/memo.html" }, // Figma 22: 말풍선 아이콘 = AI 회의 아카이브 & 퀵메모 (AI 비서·Q&A는 번개 아이콘 메뉴)
  { key: "my", label: "마이페이지", icon: "nav-my", href: "/pages/mypage.html" },
];

// 아이콘 바별 메뉴 (Figma 메인·수신함·AI 업무 분배기 화면 기준)
const MENUS = {
  home: [
    { key: "main", label: "메인", icon: "menu-main", href: "/pages/main.html" },
    { key: "inbox", label: "수신함", icon: "menu-inbox", href: "/pages/inbox.html" },
    { key: "meeting", label: "회의", icon: "menu-meeting", href: "/pages/meeting-list.html" },
  ],
  ai: [
    { key: "qna", label: "팀플 전용 Q&A", icon: "menu-qna", href: "/pages/assistant.html" },
    { key: "distributor", label: "AI 업무 분배기", icon: "menu-distributor", href: "/pages/distributor.html" },
  ],
  // Figma 14: 챗봇 선택·대화 화면은 AI 도구 > 팀플 전용 Q&A 안에 있음 → 아이콘 바 AI 비서도 같은 메뉴를 씀
  chat: [
    { key: "qna", label: "팀플 전용 Q&A", icon: "menu-qna", href: "/pages/assistant.html" },
    { key: "distributor", label: "AI 업무 분배기", icon: "menu-distributor", href: "/pages/distributor.html" },
    { key: "memo", label: "퀵메모", icon: "menu-meeting", href: "/pages/memo.html" },
  ],
};

const iconSpan = (name) => `<span class="icon" style="--icon-url:url('${ICON(name)}')" aria-hidden="true"></span>`;

function railHtml(activeRail) {
  const links = RAIL.map(
    (r) => `<a class="rail-link${r.key === activeRail ? " is-active" : ""}" href="${r.href}"
              title="${r.label}" aria-label="${r.label}"${r.key === activeRail ? ' aria-current="page"' : ""}>
              ${iconSpan(r.icon)}</a>`,
  ).join("");
  return `
    <nav class="rail" aria-label="주 메뉴">
      <button type="button" class="rail-toggle" aria-label="메뉴 접기" data-toggle-menu>${iconSpan("nav-toggle")}</button>
      <div class="rail-nav">${links}</div>
      <a class="rail-help" href="#" title="도움말" aria-label="도움말">${iconSpan("help")}</a>
    </nav>`;
}

/**
 * 메뉴 영역 HTML
 * @param {Array<{key,label,icon,href}>} items
 * @param {string} activeKey
 */
export function menuHtml(items, activeKey) {
  const list = items
    .map(
      (m) => `<li><a class="side-link${m.key === activeKey ? " is-active" : ""}" href="${m.href}"
                ${m.key === activeKey ? 'aria-current="page"' : ""}>
                ${m.icon ? iconSpan(m.key === activeKey ? `${m.icon}-fill` : m.icon) : ""}<span>${escapeHtml(m.label)}</span></a></li>`,
    )
    .join("");
  return `
    <aside class="side-menu" aria-label="하위 메뉴">
      <a href="/pages/main.html" aria-label="ADOZ 메인으로"><img class="side-logo" src="/assets/images/logo.svg" alt="ADOZ" /></a>
      <ul class="side-list">${list}</ul>
    </aside>`;
}

/**
 * 레이아웃 붙이기
 * @param {{rail?: string, menu?: string, items?: Array, menuHtml?: string}} opts
 *   items를 주면 기본 메뉴 대신 사용, menuHtml을 주면 메뉴 영역 전체를 그 HTML로 (프로젝트 목록 등)
 */
export function mountLayout(opts = {}) {
  mountNarrowNotice();
  const app = document.querySelector(".app");
  const rail = opts.rail ?? app.dataset.rail;
  const menu = opts.menu ?? app.dataset.menu;
  const items = opts.items ?? MENUS[rail] ?? [];

  const side_ = opts.menuHtml ?? (items.length ? menuHtml(items, menu) : "");
  app.insertAdjacentHTML("afterbegin", railHtml(rail) + side_);

  const side = app.querySelector(".side-menu");
  // Figma 26-01: 1280~1439는 메뉴 패널을 접고 레일만 (메뉴 버튼을 누르면 패널이 화면 위로 열림)
  if (side && window.innerWidth < 1440) side.classList.add("is-hidden");
  app.querySelector("[data-toggle-menu]").addEventListener("click", (e) => {
    if (!side) return;
    const hidden = side.classList.toggle("is-hidden");
    e.currentTarget.setAttribute("aria-label", hidden ? "메뉴 펼치기" : "메뉴 접기");
  });
}

// Figma 26-02: 가로 1280 미만은 지원하지 않고 안내 화면만 (CSS가 폭에 맞춰 보여 줌)
function mountNarrowNotice() {
  if (document.getElementById("narrow-notice")) return;
  document.body.insertAdjacentHTML(
    "beforeend",
    `<div class="narrow-notice" id="narrow-notice" role="alertdialog" aria-labelledby="narrow-title">
      <img class="narrow-logo" src="/assets/images/logo.svg" alt="ADOZ" />
      <div class="narrow-body">
        <span class="narrow-ring"><img src="/assets/images/characters/z.svg" alt="" /></span>
        <h2 id="narrow-title">ADOZ는 PC 화면에 맞춰져 있어요</h2>
        <p>노트북이나 데스크톱에서<br />가로 1280px 이상으로 열어 주세요</p>
        <button type="button" class="narrow-copy" id="narrow-copy">주소 복사하기</button>
      </div>
    </div>`,
  );
  document.getElementById("narrow-copy").addEventListener("click", async (e) => {
    try {
      await navigator.clipboard.writeText(location.href);
      e.currentTarget.textContent = "복사했어요";
    } catch {
      e.currentTarget.textContent = "주소창의 주소를 직접 복사해 주세요";
    }
  });
}
