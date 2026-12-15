// 빈 상태·오류 안내 (Figma 24-01~06): 캐릭터 원 + 제목 + 설명 + 버튼
//  - 회의록 없음(d), 할 일 없음(a), 기여도 없음(d), 권한 없음(z), 서버 연결 실패(o), 404(회색 d)
import { escapeHtml } from "./common.js";
import { characterByKey } from "./team.js";

/**
 * @param {{char: "a"|"d"|"o"|"z", gray?: boolean, title: string, lines?: string[], buttons?: Array<{label: string, href?: string, act?: string, kind?: "primary"|"line"|"soft", icon?: string}>}} o
 */
export function stateViewHtml({ char, gray = false, title, lines = [], buttons = [] }) {
  const c = characterByKey(char);
  const btn = (b) => {
    const cls = `sv-btn sv-${b.kind ?? "primary"}`;
    const ico = b.icon ? `<span class="icon" style="--icon-url:url('/assets/icons/${b.icon}.svg')" aria-hidden="true"></span>` : "";
    return b.href
      ? `<a class="${cls}" href="${escapeHtml(b.href)}">${ico}${escapeHtml(b.label)}</a>`
      : `<button type="button" class="${cls}" data-sv="${escapeHtml(b.act ?? "")}">${ico}${escapeHtml(b.label)}</button>`;
  };
  return `<div class="state-view" role="status">
    <span class="sv-ring${gray ? " is-gray" : ""}" style="--ring:${c.bg}"><img src="/assets/images/characters/${c.key}.svg" alt="" /></span>
    <h2 class="sv-title">${escapeHtml(title)}</h2>
    ${lines.length ? `<p class="sv-desc">${lines.map(escapeHtml).join("<br />")}</p>` : ""}
    ${buttons.length ? `<div class="sv-buttons">${buttons.map(btn).join("")}</div>` : ""}
  </div>`;
}

export const FORBIDDEN = {
  char: "z",
  title: "이 팀에 들어갈 수 없어요",
  lines: ["팀원만 볼 수 있는 페이지예요.", "초대 코드를 받았다면 먼저 팀에 들어가 주세요"],
  buttons: [
    { label: "초대 코드 입력", href: "/pages/team-start.html", kind: "line" },
    { label: "내 팀으로 가기", href: "/pages/main.html", kind: "primary" },
  ],
};
export const SERVER_FAIL = {
  char: "o",
  title: "서버에 연결하지 못했어요",
  lines: ["잠시 후 다시 시도해 주세요.", "작성 중이던 내용은 화면을 닫지 않으면 그대로 남아 있어요"],
  buttons: [{ label: "다시 시도", act: "retry", kind: "primary" }],
};

/**
 * API 오류를 화면 한가운데 안내로 보여 줌. 403이면 권한 없음, 연결 실패·서버 오류면 다시 시도
 * @returns {boolean} 안내를 그렸으면 true (그 밖의 오류는 호출한 쪽에서 토스트 등으로 처리)
 */
export function showApiError(host, err, { retry } = {}) {
  let view;
  if (err?.status === 403) view = FORBIDDEN;
  else if (err?.status === 0 || err?.status === 408 || err?.status >= 500) view = SERVER_FAIL;
  else return false;
  host.innerHTML = `<div class="sv-card">${stateViewHtml(view)}</div>`;
  host.querySelector('[data-sv="retry"]')?.addEventListener("click", () => (retry ? retry() : location.reload()));
  return true;
}
