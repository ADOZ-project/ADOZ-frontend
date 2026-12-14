// AI 비서 (미톤 확정 화면: "AI 비서_팀플 전용 챗봇 선택 4개", "선택된 챗봇과 대화하는 화면")
// ?bot= 없으면 카드 4장 선택 화면, 있으면 그 캐릭터와 대화. 챗봇 API가 없어 Q&A 임시 챗봇 규칙을 빌려 씀
import { api, requireLogin } from "../api.js";
import { getUser, refreshMe } from "../session.js";
import { mountLayout } from "../layout.js";
import { escapeHtml, fmtDday, getQuery } from "../common.js";
import { toast } from "../ui.js";
import { getLastTeamId, setLastTeamId, reportUrl } from "../team.js";
import { PAGES } from "../config.js";
import { tryHandlers, callName } from "../qna-bot.js";
import { msgHtml, typingHtml, fmtDay, dayKey } from "../chat-ui.js";

requireLogin();
mountLayout();
const $ = (id) => document.getElementById(id);
const SOON = "아직 준비 중인 기능이에요";
const MAX_KEEP = 100;

// 카드 문구는 Figma 그대로. use: 빌려 쓰는 Q&A 규칙 (a 아티·d 도도·o 오리·z 지니)
const BOTS = [
  {
    key: "a", name: "아티", en: "A-ti", role: "불꽃 마감 독촉 비서", color: "#FF5E7C", bg: "#FFE9EE", tint: "#FFDCE5",
    desc: "미루기는 이제 그만! 당장 해야 할 작업부터 빠르게 해치워요.",
    help: "마감이 급한 일부터 아티가 챙겨 드릴게요!", example: "이번 주 내 할 일 정리해 줘", use: ["a"],
    suggest: ["이번 주 내 할 일 정리해 줘", "오늘 마감 있는 거 알려 줘", "팀원들 진행 상황 보여 줘"],
  },
  {
    key: "d", name: "도도", en: "Do-do", role: "아이디어 & 기획 코치", color: "#F5A524", bg: "#FFF4DC", tint: "#FFEBC2",
    desc: "아이디어가 막히셨나요? 교수님 시선을 사로잡을 참신한 기획을 함께 해요.",
    help: "막막한 기획부터 아이디어 정리까지 도도가 도와드릴게요!", example: "주제 아이디어 정리하는 방법 알려 줘", use: [],
    suggest: ["주제 아이디어 정리하는 방법 알려 줘", "기획서 목차 짜 줘", "새 회의 시작하기"],
  },
  {
    key: "o", name: "오리", en: "O-ri", role: "회의 요약 & 데이터 팩트체커", color: "#975CFF", bg: "#F1E9FF", tint: "#E6DAFF",
    desc: "팀원들의 발언과 자료를 빈틈없이 분석해서 할 일과 핵심만 요약해 드릴게요.",
    help: "회의 내용과 역할 분배를 오리가 꼼꼼히 확인해 드릴게요!", example: "최근 회의 요약해 줘", use: ["d", "o"],
    suggest: ["최근 회의 요약해 줘", "회의에서 정해진 할 일 알려 줘", "팀원별 포인트 비교해 줘"],
  },
  {
    key: "z", name: "지니", en: "Z-ni", role: "최종 발표 & 리포터", color: "#3795FF", bg: "#E5F0FF", tint: "#D6E6FF",
    desc: "마지막 발표 대본과 제출 리포트를 완벽하게 다듬어 드려요!",
    help: "발표 준비와 기여도 리포트를 지니가 함께 다듬어 드릴게요!", example: "기여도 리포트 만들어 줘", use: ["z"],
    suggest: ["기여도 리포트 만들어 줘", "발표 대본 구성 알려 줘", "팀 자료실 어디서 봐?"],
  },
];
const botOf = (key) => BOTS.find((b) => b.key === key);

const state = { me: null, teams: [], team: null, bot: null, log: {}, typing: null };

// ---------- 도도·지니 전용 답변 (Q&A에 없는 역할) ----------
const has = (t, ...w) => w.some((x) => t.includes(x));
async function extra(botKey, text, { team }) {
  if (botKey === "d") {
    if (has(text, "새 회의", "회의 시작")) return { text: "좋아요, 회의에서 나온 아이디어는 제가 같이 정리해 볼게요!", link: { href: PAGES.meetings, label: "회의 화면 열기" } };
    if (has(text, "목차", "기획서"))
      return { text: "기획서는 이 순서로 써 보세요.\n1. 문제 정의 — 누가, 왜 불편한가\n2. 해결 아이디어 — 한 문장 요약\n3. 핵심 기능 3가지\n4. 차별점 — 비슷한 서비스와 비교\n5. 일정·역할 분배\n6. 기대 효과" };
    if (has(text, "아이디어", "주제", "브레인"))
      return { text: "아이디어가 막힐 땐 이렇게 해 봐요.\n1. 팀원마다 불편했던 경험을 3개씩 적기\n2. 비슷한 것끼리 묶고 투표로 2개 고르기\n3. 각 아이디어를 '누가 · 언제 · 왜 쓰는지' 한 줄로 쓰기\n회의 화면에서 이야기하면 제가 할 일로 정리해 둘게요!", link: { href: PAGES.meetings, label: "회의 화면 열기" } };
  }
  if (botKey === "z") {
    if (has(text, "리포트", "기여도", "보고서")) {
      const scores = await api.get(`/teams/${team.id}/contributions`);
      const top = scores[0];
      return {
        text: top ? `'${team.name}' 팀 기여도는 ${top.name} 님이 ${Math.round(top.total)}점으로 가장 높아요. 리포트 생성기에서 PDF로 받을 수 있어요.` : "아직 기여도 데이터가 없어요. 할 일을 끝내면 리포트를 만들 수 있어요.",
        cards: scores.slice(0, 4).map((s) => ({ dday: `${Math.round(s.total)}점`, tone: "blue", title: s.name, sub: s.persona })),
        link: { href: reportUrl(team.id), label: "리포트 생성기 열기" },
      };
    }
    if (has(text, "발표", "대본"))
      return { text: "발표 대본은 이렇게 짜 보세요 (5분 기준).\n1. 도입 30초 — 공감 가는 문제 상황 한 장면\n2. 문제 1분 — 숫자나 인터뷰로 근거\n3. 해결 2분 — 시연 중심으로 핵심 기능 3개\n4. 성과 1분 — 기여도 리포트·결과물\n5. 마무리 30초 — 한 문장으로 다시 정리" };
  }
  return null;
}

async function reply(botKey, text) {
  const b = botOf(botKey);
  const ctx = { me: state.me, team: state.team };
  const res = (await extra(botKey, text, ctx)) ?? (await tryHandlers(b.use, text, ctx));
  return res ?? { text: `음, 그건 아직 잘 모르겠어요. 저는 ${b.role}라서 아래 질문을 잘 대답할 수 있어요!`, suggest: b.suggest };
}

// ---------- 저장 ----------
const storeKey = () => `adoz_asst_${state.me.id}_${state.team.id}`;
const loadLog = () => {
  try {
    state.log = JSON.parse(localStorage.getItem(storeKey()) || "{}");
  } catch {
    state.log = {};
  }
};
const saveLog = () => {
  const keep = {};
  for (const [k, l] of Object.entries(state.log)) keep[k] = l.slice(-MAX_KEEP);
  localStorage.setItem(storeKey(), JSON.stringify(keep));
};
const msgs = (key = state.bot) => (state.log[key] ??= []);
const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

// ---------- 선택 화면 ----------
function renderPick() {
  $("deck").innerHTML = BOTS.map(
    (b, i) => `
    <li class="pcard pcard-${b.key}${b.key === "z" ? " is-focus" : ""}" style="--c:${b.color};--cbg:${b.tint}">
      <span class="pcard-no">#${i + 1}</span>
      <h2 class="pcard-name">${b.name} ${b.en}</h2>
      <strong class="pcard-role">${b.role}</strong>
      <p class="pcard-desc">${b.desc}</p>
      <img class="pcard-img" src="/assets/images/characters/${b.key}-mascot.svg" alt="" />
      <a class="pcard-go" href="?bot=${b.key}" data-go="${b.key}">${b.name}와 대화 시작하기
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
    </li>`,
  ).join("");
}

// ---------- 대화 화면 ----------
function renderTabs() {
  $("tabs").innerHTML = BOTS.map((b) => {
    const on = b.key === state.bot;
    return `<a class="tab${on ? " is-active" : ""}" href="?bot=${b.key}" data-go="${b.key}" ${on ? 'aria-current="page"' : ""}>
        <img src="/assets/images/characters/${b.key}-mascot.svg" alt="" /><span>${b.name} ${b.en}</span>
        ${on ? `<button type="button" class="tab-x" data-close aria-label="${b.name}와 대화 닫기">×</button>` : ""}</a>`;
  }).join("");
}

function renderProjects() {
  $("proj-title").textContent = `내 프로젝트 (${state.teams.length})`;
  $("proj-list").innerHTML = state.teams
    .map((t) => {
      const on = t.id === state.team.id;
      const due = t.deadline ? `마감 ${fmtDday(t.deadline)}` : "마감일 없음";
      return `<li class="proj${on ? " is-on" : ""}">
        <div><strong>${escapeHtml(t.name)}</strong>${on ? "" : `<small>${due}</small>`}</div>
        ${on ? `<span class="proj-state">연결됨</span>` : `<button type="button" class="proj-link" data-team="${t.id}">연결하기</button>`}
      </li>`;
    })
    .join("");
}

function renderStage() {
  const b = botOf(state.bot);
  const stage = $("stage");
  stage.style.setProperty("--tint", b.tint);
  stage.style.setProperty("--c", b.color);
  $("ask-input").placeholder = `${b.name}에게 무엇이든 물어보세요! (예: ${b.example})`;
  $("stage-note").textContent = `${b.name}(${b.en})는 프로젝트 데이터를 기반으로 답변하며, 중요한 제출 전에는 팀원들과 한 번 더 확인해 주세요.`;

  const list = msgs();
  const body = $("stage-body");
  if (!list.length && !state.typing) {
    body.classList.add("is-hello");
    body.innerHTML = `
      <div class="hello2">
        <i class="spark spark-1" aria-hidden="true"></i><i class="spark spark-2" aria-hidden="true"></i>
        <img src="/assets/images/characters/${b.key}-mascot.svg" alt="" />
        <h1>반가워요, ${escapeHtml(callName(state.me.name))}님! ${b.role} <em>${b.name}</em>예요.</h1>
        <p>오늘은 어떤 팀플 작업을 함께 해볼까요? ${b.help}</p>
      </div>`;
    return;
  }
  body.classList.remove("is-hello");
  let prev = "";
  const html = list.map((m) => {
    const d = dayKey(m.at);
    const sep = d !== prev ? `<div class="day-sep"><span>${fmtDay(m.at)}</span></div>` : "";
    prev = d;
    return sep + msgHtml(m, b);
  });
  if (state.typing === state.bot) html.push(typingHtml(b));
  body.innerHTML = html.join("");
  body.scrollTop = body.scrollHeight;
}

function show() {
  const key = getQuery("bot");
  state.bot = botOf(key)?.key ?? null;
  $("pick").hidden = !!state.bot;
  $("talk").hidden = !state.bot;
  document.title = state.bot ? `${botOf(state.bot).name} | AI 비서 | ADOZ` : "AI 비서 | ADOZ";
  if (!state.bot) return renderPick();
  renderTabs();
  renderProjects();
  renderStage();
}

function go(botKey) {
  history.pushState(null, "", botKey ? `?bot=${botKey}` : location.pathname);
  show();
  if (botKey) $("ask-input").focus();
}

// ---------- 보내기 ----------
async function send(text) {
  const bot = state.bot;
  if (state.typing) return toast.info("답장을 다 쓸 때까지 잠시만 기다려 주세요");
  msgs(bot).push({ id: newId(), from: "me", text, at: new Date().toISOString() });
  if (!navigator.onLine) {
    msgs(bot).at(-1).status = "failed";
    saveLog();
    return renderStage();
  }
  state.typing = bot;
  saveLog();
  renderStage();
  const started = Date.now();
  let r;
  try {
    r = { id: newId(), from: "bot", ...(await reply(bot, text)) };
  } catch {
    r = { id: newId(), from: "bot", error: true, text: "" };
  }
  await new Promise((res) => setTimeout(res, Math.max(0, 800 - (Date.now() - started))));
  r.at = new Date().toISOString();
  msgs(bot).push(r);
  state.typing = null;
  saveLog();
  if (state.bot === bot) renderStage();
}

// ---------- 이벤트 ----------
const input = $("ask-input");
const syncSend = () => ($("ask-send").disabled = !input.value.trim());
input.addEventListener("input", syncSend);
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    $("ask").requestSubmit();
  }
});
$("ask").addEventListener("submit", (e) => {
  e.preventDefault();
  const t = input.value.trim();
  if (!t) return;
  if (state.typing) return toast.info("답장을 다 쓸 때까지 잠시만 기다려 주세요");
  input.value = "";
  syncSend();
  send(t);
});

document.addEventListener("click", (e) => {
  if (e.target.closest("[data-close]")) {
    e.preventDefault();
    return go(null);
  }
  const g = e.target.closest("[data-go]");
  if (g && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    return go(g.dataset.go);
  }
  if (e.target.closest("[data-soon]")) return toast.info(SOON);
  const ask = e.target.closest("[data-ask]");
  if (ask && state.bot) return send(ask.dataset.ask);
  const retry = e.target.closest("[data-retry]");
  if (retry) {
    const list = msgs();
    const m = list.find((x) => x.id === retry.dataset.retry);
    if (!m) return;
    state.log[state.bot] = list.filter((x) => x !== m);
    return send(m.text);
  }
  const rm = e.target.closest("[data-remove]");
  if (rm) {
    state.log[state.bot] = msgs().filter((x) => x.id !== rm.dataset.remove);
    saveLog();
    return renderStage();
  }
  const link = e.target.closest("[data-team]");
  if (link) {
    const t = state.teams.find((x) => x.id === Number(link.dataset.team));
    if (!t || state.typing) return;
    state.team = t;
    setLastTeamId(t.id);
    loadLog();
    renderProjects();
    renderStage();
    toast.success(`'${t.name}' 프로젝트와 연결했어요`);
  }
});
window.addEventListener("popstate", show);

// ---------- 시작 ----------
async function init() {
  state.me = getUser();
  try {
    state.me = await refreshMe();
  } catch (e) {
    if (!state.me) return toast.error(e.message);
  }
  try {
    state.teams = await api.get("/teams");
  } catch (e) {
    return toast.error(e.message);
  }
  if (!state.teams.length) return location.replace(PAGES.teamStart);
  const last = getLastTeamId();
  state.team = state.teams.find((t) => t.id === last) ?? state.teams[0];
  loadLog();
  show();
}
init();

