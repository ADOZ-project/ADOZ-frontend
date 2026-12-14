// 나만의 캐릭터 만들기 (Figma 06-01~06-09)
// 서버(PATCH /me)에는 몸통(character)만 저장. 표정·색·이름은 이 기기에만 저장 (BACKEND_REQUESTS.md)
import { api, requireLogin } from "../api.js";
import { PAGES } from "../config.js";
import { getUser, refreshMe, safeNext } from "../session.js";
import { setCharacter } from "../characters.js";
import { characterOf, normalizeCode } from "../team.js";
import { KEYS, NAMES, COLORS, TONES, mascotSvg, getLook, saveLook } from "../mascot.js";
import { escapeHtml } from "../common.js";
import { toast } from "../ui.js";

requireLogin();

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const fromMypage = params.get("back") === "mypage";
const isGoogle = params.get("src") === "google";
const NAME_MAX = 8;

let me = getUser() || { id: 0, name: "" };
const state = { body: "a", face: "a", color: "a", name: "" };
let team = null; // 초대 링크로 가입한 경우 { name, count, max, members }

// ---------- 단계 표시 (이메일 가입 3단계 / 구글·애플 2단계 06-09) ----------
function renderSteps() {
  const steps = isGoogle ? ["계정 확인", "캐릭터 만들기"] : ["계정 만들기", "이메일 인증", "캐릭터 만들기"];
  const last = steps.length - 1;
  $("steps").hidden = fromMypage;
  $("steps").innerHTML = steps
    .map((label, i) => {
      const done = i < last;
      const num = done ? `<img src="/assets/icons/check.svg" alt="" />` : i + 1;
      const line = i < last ? `<li class="step-line${i < last - 1 || done ? " is-done" : ""}" aria-hidden="true"></li>` : "";
      return `<li class="step${done ? " is-done" : " is-current"}"${done ? "" : ' aria-current="step"'}><span class="step-num">${num}</span>${label}</li>${line}`;
    })
    .join("");
}

// ---------- 그리기 ----------
const svg = (look) => mascotSvg(look);
const look = () => ({ body: state.body, face: state.face, color: state.color });

function render() {
  const tone = TONES[state.color];
  $("stage").style.setProperty("--stage-bg", tone.bg);
  $("stage").style.setProperty("--stage-glow", tone.glow);
  $("stage").style.setProperty("--tone-text", tone.text);
  $("art-char").innerHTML = svg(look());
  $("name-text").textContent = state.name;
  $("body-name").textContent = NAMES[state.body];

  $("body-row").innerHTML = KEYS.map(
    (k) => `<button type="button" class="body-card${k === state.body ? " is-selected" : ""}" role="radio" aria-checked="${k === state.body}" data-body="${k}">
      ${svg({ body: k })}<span>${NAMES[k]}</span></button>`,
  ).join("");

  $("face-row").innerHTML = KEYS.map(
    (k) => `<button type="button" class="face-card${k === state.face ? " is-selected" : ""}" role="radio" aria-checked="${k === state.face}" data-face="${k}">
      ${svg({ body: state.body, face: k, color: state.color })}<span>${NAMES[k]} 표정</span></button>`,
  ).join("");

  $("color-row").innerHTML = KEYS.map(
    (k) => `<button type="button" class="color-dot${k === state.color ? " is-selected" : ""}" role="radio" aria-checked="${k === state.color}" data-color="${k}"
      style="--dot:${COLORS[k].body}" aria-label="${NAMES[k]} 색">${k === state.color ? `<img src="/assets/icons/check.svg" alt="" />` : ""}</button>`,
  ).join("");

  renderTeam();
}

// 06-01·06-09: 합류할 팀과 팀원 캐릭터 (초대 링크로 가입한 경우만, 06-08은 없음)
function renderTeam() {
  const card = $("team-card");
  if (!team || fromMypage) return (card.hidden = true);
  const members = team.members.map((m) => ({ name: m.name, key: m.character ?? characterOf(m.user_id).key }));
  const slots = [
    `<div class="slot is-me" style="--slot-bg:${TONES[state.color].bg}"><span class="face">${svg(look())}</span>나</div>`,
    ...members.map(
      (m) => `<div class="slot" style="--slot-bg:${TONES[m.key].bg}"><span class="face">${svg({ body: m.key })}</span>${escapeHtml(m.name)}</div>`,
    ),
  ];
  while (slots.length < team.max) slots.push(`<div class="slot is-empty" aria-hidden="true"><span class="face">+</span>초대하기</div>`);
  const shown = Math.min(team.count + 1, team.max);
  card.hidden = false;
  card.innerHTML = `<div class="team-head"><h3>'${escapeHtml(team.name)}' 팀에 합류해요</h3><span class="count-pill">${shown} / ${team.max}명</span></div>
    <div class="slots">${slots.join("")}</div>
    <p class="team-note">초대 링크로 최대 ${team.max}명까지 함께할 수 있어요</p>`;
}

// ---------- 고르기 ----------
$("body-row").addEventListener("click", (e) => {
  const k = e.target.closest("[data-body]")?.dataset.body;
  if (!k) return;
  // 캐릭터를 고르면 그 캐릭터의 표정·색으로 맞춰지고, 그다음 섞는다 (06-02~04)
  Object.assign(state, { body: k, face: k, color: k });
  render();
});
$("face-row").addEventListener("click", (e) => {
  const k = e.target.closest("[data-face]")?.dataset.face;
  if (k) (state.face = k), render();
});
$("color-row").addEventListener("click", (e) => {
  const k = e.target.closest("[data-color]")?.dataset.color;
  if (k) (state.color = k), render();
});
const pick = () => KEYS[Math.floor(Math.random() * KEYS.length)];
$("random").addEventListener("click", () => {
  Object.assign(state, { body: pick(), face: pick(), color: pick() });
  render();
});

// ---------- 이름 수정 (06-07) ----------
const input = $("name-input");
function openName() {
  $("name-chip").hidden = true;
  $("name-form").hidden = false;
  $("name-hint").hidden = false;
  input.value = state.name;
  updateCount();
  input.focus();
  input.select();
}
function closeName(save) {
  if (save) {
    const v = input.value.trim().slice(0, NAME_MAX);
    if (v) state.name = v;
  }
  $("name-form").hidden = true;
  $("name-hint").hidden = true;
  $("name-chip").hidden = false;
  render();
}
const updateCount = () => ($("name-count").textContent = `${Math.min(input.value.length, NAME_MAX)}/${NAME_MAX}`);
$("name-edit").addEventListener("click", openName);
$("name-chip").addEventListener("dblclick", openName);
input.addEventListener("input", updateCount);
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter") (e.preventDefault(), closeName(true));
  else if (e.key === "Escape") closeName(false);
});
input.addEventListener("blur", () => !$("name-form").hidden && closeName(true));
$("name-form").addEventListener("submit", (e) => e.preventDefault());

// ---------- 저장·이동 ----------
const goNext = () => location.replace(fromMypage ? PAGES.mypage : safeNext(PAGES.teamStart));
$("later").addEventListener("click", goNext);
$("go").addEventListener("click", async () => {
  const btn = $("go");
  btn.disabled = true;
  $("msg").hidden = true;
  try {
    const updated = await api.patch("/me", { character: state.body });
    setCharacter(updated.id, updated.character);
    saveLook(me.id, { face: state.face, color: state.color, name: state.name });
    await refreshMe().catch(() => {});
    goNext();
  } catch (err) {
    btn.disabled = false;
    $("msg").querySelector("span").textContent = err.message;
    $("msg").hidden = false;
  }
});

// ---------- 시작 ----------
async function loadTeam() {
  // 초대 링크로 가입하면 next가 초대 페이지 → 그 팀 정보를 미리보기 API로 가져옴 (로그인 전에도 되는 API)
  if (fromMypage) return;
  try {
    const next = new URL(params.get("next") || "", location.origin);
    if (next.pathname !== PAGES.invite) return;
    const code = normalizeCode(next.searchParams.get("code") || "");
    if (!code) return;
    const p = await api.get(`/invites/${code}`, undefined, { auth: false });
    team = { name: p.team_name, count: p.member_count, max: p.max_members, members: p.members ?? [] };
  } catch {
    team = null;
  }
}

(async () => {
  renderSteps();
  $("go").textContent = fromMypage ? "저장하기" : team ? "이 캐릭터로 팀 입장하기  ›" : "다음: 팀 시작하기  ›";
  $("later").textContent = fromMypage ? "취소" : "나중에 꾸밀게요";
  me = (await refreshMe().catch(() => me)) || me;
  const saved = getLook(me.id);
  const body = me.character ?? characterOf(me.id).key;
  Object.assign(state, { body, face: saved?.face ?? body, color: saved?.color ?? body, name: (saved?.name ?? me.name ?? "").slice(0, NAME_MAX) });
  render();
  await loadTeam();
  $("go").textContent = fromMypage ? "저장하기" : team ? "이 캐릭터로 팀 입장하기  ›" : "다음: 팀 시작하기  ›";
  render();
})();
