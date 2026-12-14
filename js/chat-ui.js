// 캐릭터 대화 공통 (팀플 전용 Q&A·AI 비서): 시간 표시, 캐릭터 얼굴, 말풍선 HTML
import { escapeHtml, parseUtc } from "./common.js";
import { msOf } from "./qna-bot.js";

// ---------- 시간 표시 ----------
const kst = (iso, opt) => parseUtc(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", ...opt });
export const dayKey = (iso) => parseUtc(iso).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
export const fmtTime = (iso) => kst(iso, { hour: "numeric", minute: "2-digit" }); // 오전 9:30
export const fmtDay = (iso) => kst(iso, { month: "long", day: "numeric", weekday: "long" }); // 12월 13일 일요일
export function fmtAgo(iso) {
  const s = (Date.now() - msOf(iso)) / 1000;
  if (s < 60) return "방금";
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  if (s < 172800) return "어제";
  return kst(iso, { month: "long", day: "numeric" });
}

export const face = (b, cls = "") =>
  `<span class="bot-face ${cls}" style="--bot-bg:${b.bg}" aria-hidden="true"><img src="/assets/images/characters/${b.key}-mascot.svg" alt="" /></span>`;

// ---------- 메시지 ----------
function cardHtml(c) {
  return `<li class="mcard"><span class="dday dday-${c.tone}">${escapeHtml(c.dday)}</span>
    <span><b>${escapeHtml(c.title)}</b><small>${escapeHtml(c.sub)}</small></span></li>`;
}

export function msgHtml(m, b) {
  if (m.from === "me") {
    const failed = m.status === "failed";
    return `<div class="msg msg-me${failed ? " is-failed" : ""}" data-id="${m.id}">
      ${failed
        ? `<div class="fail-box"><span class="fail-label"><i aria-hidden="true">!</i>전송 실패</span>
             <span><button type="button" data-retry="${m.id}">다시 보내기</button><button type="button" data-remove="${m.id}">삭제</button></span></div>`
        : `<time>${fmtTime(m.at)}</time>`}
      <p class="bubble">${escapeHtml(m.text)}</p></div>`;
  }
  const inner = m.error
    ? `<p class="bubble bubble-error"><i aria-hidden="true">!</i>앗, 답변을 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요</p>`
    : `<div class="bubble">
        <p>${escapeHtml(m.text)}</p>
        ${m.cards?.length ? `<ul class="mcards">${m.cards.map(cardHtml).join("")}</ul>` : ""}
        ${m.after ? `<p>${escapeHtml(m.after)}</p>` : ""}
        ${m.link ? `<a class="mlink" href="${escapeHtml(m.link.href)}">${escapeHtml(m.link.label)} →</a>` : ""}
        ${m.suggest ? `<div class="msuggest">${m.suggest.map((s) => `<button type="button" data-ask="${escapeHtml(s)}">${escapeHtml(s)}</button>`).join("")}</div>` : ""}
      </div>`;
  return `<div class="msg msg-bot" data-id="${m.id}">${face(b, "bot-face-40")}
    <div class="msg-col"><span class="msg-name" style="color:${b.color}">${b.name}</span>${inner}
    ${m.error ? "" : `<time>${fmtTime(m.at)}</time>`}</div></div>`;
}

// 답장 쓰는 중 (10-02)
export const typingHtml = (b) => `<div class="msg msg-bot is-typing">${face(b, "bot-face-40")}
  <span class="dots" style="--dot:${b.color}"><i></i><i></i><i></i></span>
  <span class="typing-text">${b.name}가 답장을 쓰고 있어요…</span></div>`;
