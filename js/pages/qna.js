// AI 도구 > 팀플 전용 Q&A (Figma 10-01~05)
// 대화 기록은 이 기기(localStorage)에 팀·사람별로 저장. 답변은 js/qna-bot.js의 임시 챗봇
import { requireLogin } from "../api.js";
import { getUser, refreshMe } from "../session.js";
import { mountLayout } from "../layout.js";
import { escapeHtml, parseUtc } from "../common.js";
import { toast, confirmModal } from "../ui.js";
import { resolveTeam } from "../team.js";
import { BOTS, botOf, answer, msOf } from "../qna-bot.js";

requireLogin();
mountLayout();
const $ = (id) => document.getElementById(id);
const body = $("chat-body");
const LAST_BOT_KEY = "adoz_qna_bot";
const MAX_KEEP = 100; // 캐릭터별로 남길 메시지 수

const state = { me: null, team: null, bot: "a", log: {}, typing: null, unseen: 0, storeKey: "" };

// ---------- 저장 ----------
const save = () => {
  const keep = {};
  for (const [k, list] of Object.entries(state.log)) keep[k] = list.slice(-MAX_KEEP);
  localStorage.setItem(state.storeKey, JSON.stringify(keep));
};
const msgs = (key = state.bot) => (state.log[key] ??= []);
const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const nowIso = () => new Date().toISOString();

// ---------- 시간 표시 ----------
const kst = (iso, opt) => parseUtc(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", ...opt });
const dayKey = (iso) => parseUtc(iso).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
const fmtTime = (iso) => kst(iso, { hour: "numeric", minute: "2-digit" }); // 오전 9:30
const fmtDay = (iso) => kst(iso, { month: "long", day: "numeric", weekday: "long" }); // 12월 13일 일요일
function fmtAgo(iso) {
  const s = (Date.now() - msOf(iso)) / 1000;
  if (s < 60) return "방금";
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  if (s < 172800) return "어제";
  return kst(iso, { month: "long", day: "numeric" });
}

const face = (b, cls = "") =>
  `<span class="bot-face ${cls}" style="--bot-bg:${b.bg}" aria-hidden="true"><img src="/assets/images/characters/${b.key}-mascot.svg" alt="" /></span>`;

// ---------- 캐릭터 목록 ----------
function renderList() {
  $("bot-list").innerHTML = BOTS.map((b) => {
    const last = [...msgs(b.key)].reverse().find((m) => !m.error);
    const preview = last ? (last.from === "me" ? `나: ${last.text}` : last.text).split("\n")[0] : "아직 대화가 없어요";
    const on = b.key === state.bot;
    return `<li><button type="button" class="bot-item${on ? " is-active" : ""}" role="tab" aria-selected="${on}" data-bot="${b.key}">
        ${face(b)}
        <span class="bot-text">
          <span class="bot-name"><b style="color:${b.color}">${b.name}</b> ${b.role}</span>
          <span class="bot-preview">${escapeHtml(preview)}</span>
        </span>
        ${last ? `<time class="bot-time">${fmtAgo(last.at)}</time>` : ""}
      </button></li>`;
  }).join("");
}

// ---------- 대화 머리글·빠른 질문 ----------
function renderHead() {
  const b = botOf(state.bot);
  const talking = msgs().length > 0 || state.typing;
  $("chat-head").innerHTML = `
    ${face(b, "bot-face-52")}
    <div class="chat-who">
      <div class="chat-name">${b.name} · ${b.role} <span class="chat-state">${talking ? "대화 중" : "대화 가능"}</span></div>
      <p class="chat-sub">'${escapeHtml(state.team.name)}' 팀 일정과 연동돼 있어요</p>
    </div>
    <button type="button" class="head-btn" id="history">대화 기록</button>
    <button type="button" class="head-btn" id="switch">캐릭터 바꾸기</button>`;
  $("history").addEventListener("click", clearHistory);
  $("switch").addEventListener("click", () => {
    const i = BOTS.findIndex((x) => x.key === state.bot);
    selectBot(BOTS[(i + 1) % BOTS.length].key);
  });
  $("quick").innerHTML = b.quick.map((q) => `<button type="button" class="quick-chip" data-ask="${escapeHtml(q)}">${escapeHtml(q)}</button>`).join("");
  $("msg").placeholder = `${b.name}에게 메시지 보내기`;
}

// "대화 기록": 지금 캐릭터와의 기록 지우기 (Figma에 기록 화면이 없어 임시, DESIGN_REQUESTS.md)
async function clearHistory() {
  if (!msgs().length) return toast.info("아직 대화 기록이 없어요");
  const b = botOf(state.bot);
  const ok = await confirmModal({ title: `${b.name}와의 대화 기록을 지울까요?`, description: "이 기기에 저장된 대화가 모두 사라져요.", confirmText: "지우기", danger: true });
  if (!ok) return;
  state.log[state.bot] = [];
  save();
  renderAll();
}

// ---------- 메시지 ----------
function cardHtml(c) {
  return `<li class="mcard"><span class="dday dday-${c.tone}">${escapeHtml(c.dday)}</span>
    <span><b>${escapeHtml(c.title)}</b><small>${escapeHtml(c.sub)}</small></span></li>`;
}

function msgHtml(m, b) {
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

function renderBody({ stick = true } = {}) {
  const b = botOf(state.bot);
  const list = msgs();
  if (!list.length && !state.typing) {
    body.classList.add("is-empty");
    body.innerHTML = `
      <div class="hello">
        <img class="hello-face" src="/assets/images/characters/${b.key}-mascot.svg" alt="" />
        <h2>안녕하세요, 저는 ${b.name}예요</h2>
        <p>${b.intro}</p>
        <div class="hello-list">${b.suggest.map((s) => `<button type="button" data-ask="${escapeHtml(s)}"><span>${escapeHtml(s)}</span><span class="chev" aria-hidden="true">›</span></button>`).join("")}</div>
      </div>`;
    return;
  }
  body.classList.remove("is-empty");
  let prevDay = "";
  const html = list.map((m) => {
    const d = dayKey(m.at);
    const sep = d !== prevDay ? `<div class="day-sep"><span>${fmtDay(m.at)}</span></div>` : "";
    prevDay = d;
    return sep + msgHtml(m, b);
  });
  if (state.typing === state.bot) {
    html.push(`<div class="msg msg-bot is-typing">${face(b, "bot-face-40")}
      <span class="dots" style="--dot:${b.color}"><i></i><i></i><i></i></span>
      <span class="typing-text">${b.name}가 답장을 쓰고 있어요…</span></div>`);
  }
  body.innerHTML = html.join("");
  if (stick) scrollDown();
}

const nearBottom = () => body.scrollHeight - body.scrollTop - body.clientHeight < 80;
function scrollDown(smooth = false) {
  body.scrollTo({ top: body.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  state.unseen = 0;
  $("new-pill").hidden = true;
}

// 새 메시지가 왔을 때: 아래에 있으면 따라 내려가고, 위로 올려 보고 있으면 "새 메시지 N개" (10-03)
function showNew(count = 1) {
  const stay = nearBottom();
  const top = body.scrollTop;
  renderBody({ stick: stay });
  if (stay) return;
  body.scrollTop = top;
  state.unseen += count;
  const pill = $("new-pill");
  pill.innerHTML = `새 메시지 ${state.unseen}개 <span aria-hidden="true">↓</span>`;
  pill.hidden = false;
}

function renderAll() {
  renderList();
  renderHead();
  renderBody();
}

function selectBot(key) {
  state.bot = botOf(key).key;
  localStorage.setItem(LAST_BOT_KEY, state.bot);
  state.unseen = 0;
  $("new-pill").hidden = true;
  renderAll();
  $("msg").focus();
}

// ---------- 보내기 ----------
async function send(text, existing) {
  const bot = state.bot;
  const m = existing ?? { id: newId(), from: "me", text, at: nowIso() };
  if (existing) {
    m.status = undefined;
    m.at = nowIso();
  } else msgs(bot).push(m);

  if (!navigator.onLine) {
    m.status = "failed"; // 10-05 전송 실패
    save();
    renderList();
    return renderBody();
  }
  state.typing = bot;
  save();
  renderList();
  renderHead();
  renderBody();

  const started = Date.now();
  let reply;
  try {
    const res = await answer(bot, m.text, { me: state.me, team: state.team });
    reply = { id: newId(), from: "bot", ...res };
  } catch {
    reply = { id: newId(), from: "bot", error: true, text: "" }; // 10-04 답변 실패
  }
  // 바로 답하면 어색해서 최소 0.8초는 "쓰는 중" 표시
  await new Promise((r) => setTimeout(r, Math.max(0, 800 - (Date.now() - started))));
  reply.at = nowIso();
  msgs(bot).push(reply);
  if (state.typing === bot) state.typing = null;
  save();
  renderList();
  if (state.bot === bot) {
    renderHead();
    showNew();
  }
}

function ask(text) {
  const t = text.trim();
  if (!t) return;
  if (state.typing) return toast.info("답장을 다 쓸 때까지 잠시만 기다려 주세요");
  send(t);
}

$("composer").addEventListener("submit", (e) => {
  e.preventDefault();
  const input = $("msg");
  if (state.typing) return toast.info("답장을 다 쓸 때까지 잠시만 기다려 주세요");
  const t = input.value;
  input.value = "";
  ask(t);
});

document.querySelector(".chat").addEventListener("click", (e) => {
  const q = e.target.closest("[data-ask]");
  if (q) return ask(q.dataset.ask);
  const retry = e.target.closest("[data-retry]");
  if (retry) {
    if (state.typing) return toast.info("답장을 다 쓸 때까지 잠시만 기다려 주세요");
    const m = msgs().find((x) => x.id === retry.dataset.retry);
    if (m) send(m.text, m);
    return;
  }
  const rm = e.target.closest("[data-remove]");
  if (rm) {
    state.log[state.bot] = msgs().filter((x) => x.id !== rm.dataset.remove);
    save();
    renderList();
    renderHead();
    renderBody();
  }
});

$("bot-list").addEventListener("click", (e) => {
  const b = e.target.closest("[data-bot]");
  if (b && b.dataset.bot !== state.bot) selectBot(b.dataset.bot);
});

$("new-pill").addEventListener("click", () => scrollDown(true));
body.addEventListener("scroll", () => {
  if (state.unseen && nearBottom()) {
    state.unseen = 0;
    $("new-pill").hidden = true;
  }
});

// ---------- 시작 ----------
async function init() {
  state.me = getUser();
  try {
    state.me = await refreshMe();
  } catch (e) {
    if (!state.me) return toast.error(e.message);
  }
  let resolved;
  try {
    resolved = await resolveTeam();
  } catch (e) {
    return toast.error(e.message);
  }
  if (!resolved) return;
  state.team = resolved.current;
  state.storeKey = `adoz_qna_${state.me.id}_${state.team.id}`;
  try {
    state.log = JSON.parse(localStorage.getItem(state.storeKey) || "{}");
  } catch {
    state.log = {};
  }
  const wanted = new URLSearchParams(location.search).get("bot") || localStorage.getItem(LAST_BOT_KEY);
  state.bot = botOf(wanted).key;
  renderAll();
  setInterval(renderList, 60000); // "N분 전" 갱신
}
init();
