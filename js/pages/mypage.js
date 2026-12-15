// 마이페이지 (Figma 12 계정 및 프로필 설정)
// 서버에는 GET /me(이름·이메일)만 있어서, 나머지 프로필·설정은 이 기기(localStorage)에 임시 저장 (BACKEND_REQUESTS.md)
import { api, requireLogin } from "../api.js";
import { getUser, refreshMe, updateName } from "../session.js";
import { mountLayout } from "../layout.js";
import { getLook, mascotSvg, TONES } from "../mascot.js";
import { escapeHtml } from "../common.js";
import { toast } from "../ui.js";
import { avatarHtml, characterOf } from "../team.js";

requireLogin();
mountLayout();
const $ = (id) => document.getElementById(id);
const form = $("my-form");
const SOON = "아직 준비 중인 기능이에요";

// ---------- 선택지 (Figma 문구 그대로) ----------
const STYLE_GROUPS = [
  { key: "role", label: "선호 역할", options: ["기획/디자인", "개발", "자료조사", "발표"] },
  { key: "work", label: "작업 스타일", options: ["마감 전 미리 끝내는 편", "마감에 맞춰 집중하는 편"] },
  { key: "time", label: "연락 가능 시간대", options: ["평일 저녁 / 주말", "평일 낮", "시간 조율 가능"] },
];

const TOOLS = [
  { key: "drive", name: "구글 드라이브 · 문서", type: "link" },
  { key: "figma", name: "피그마", type: "link" },
  { key: "calendar", name: "구글 캘린더", type: "switch" },
];
const TOOL_LOGO = {
  drive: `<svg viewBox="0 0 24 22" aria-hidden="true"><path d="M8 1h8l8 13.5h-8z" fill="#FFBA00"/><path d="M8 1 0 14.5l4 6.9L12 8z" fill="#0F9D58"/><path d="M4 21.4h16l4-6.9H8z" fill="#4285F4"/></svg>`,
  figma: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="5" fill="#1E1E1E"/><g transform="translate(7.5 4)"><path d="M0 2.67A2.67 2.67 0 0 1 2.67 0H4.5v5.33H2.67A2.67 2.67 0 0 1 0 2.67z" fill="#F24E1E"/><path d="M4.5 0h1.83a2.67 2.67 0 0 1 0 5.33H4.5z" fill="#FF7262"/><path d="M0 8A2.67 2.67 0 0 1 2.67 5.33H4.5v5.34H2.67A2.67 2.67 0 0 1 0 8z" fill="#A259FF"/><circle cx="6.33" cy="8" r="2.67" fill="#1ABCFE"/><path d="M0 13.33a2.67 2.67 0 0 1 2.67-2.66H4.5v2.66a2.25 2.25 0 0 1-4.5 0z" fill="#0ACF83"/></g></svg>`,
  calendar: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="1" y="1" width="22" height="22" rx="3" fill="#fff" stroke="#4285F4" stroke-width="2"/><path d="M1 4a3 3 0 0 1 3-3h16a3 3 0 0 1 3 3v3H1z" fill="#4285F4"/><text x="12" y="19" text-anchor="middle" font-size="10" font-weight="700" fill="#4285F4" font-family="Arial">31</text></svg>`,
};

// 기여도 레벨 (임시 기준: 내 팀들의 종합 기여도 평균 20점마다 한 단계)
const LEVELS = ["탐색 중인 새싹", "든든한 팀원", "믿음직한 협업가", "성실한 해결사", "팀플 마스터"];

// 배지 (임시 기준, 서버 배지 API가 생기면 교체)
const BADGES = [
  { emoji: "🚥", name: "무임승차 청정구역", rule: "승인 완료한 할 일 1개 이상", test: (s) => s.tasksDone >= 1 },
  { emoji: "⚡", name: "마감 요정", rule: "마감 준수율 90% 이상", test: (s) => s.onTime != null && s.onTime >= 0.9 },
  { emoji: "💡", name: "아이디어 뱅크", rule: "자료 작성 비중 30% 이상", test: (s) => s.upload >= 0.3 },
  { emoji: "🎙️", name: "회의록 마스터", rule: "회의 발언 비중 30% 이상", test: (s) => s.speech >= 0.3 },
];

const DEFAULTS = {
  school: "",
  major: "",
  contact: "",
  intro: "",
  tags: [],
  role: null,
  work: null,
  time: null,
  notiMeeting: true,
  notiUpload: true,
  notiMascot: true,
};
const MAX_TAGS = 5;

const state = { me: null, key: "", saved: { ...DEFAULTS }, draft: { ...DEFAULTS } };

const loadProfile = () => {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(state.key) || "{}") };
  } catch {
    return { ...DEFAULTS };
  }
};
const clone = (p) => ({ ...p, tags: [...p.tags] });
const isDirty = () => JSON.stringify(state.draft) !== JSON.stringify(state.saved);

// ---------- 그리기 ----------
function renderAccount() {
  const me = state.me;
  $("account").innerHTML = `
    ${avatarHtml({ user_id: me.id, name: me.name }, "avatar-36")}
    <div><strong>${escapeHtml(me.name)}</strong><small>개인 계정</small></div>`;
  const ch = characterOf(me.id);
  $("pf-char").style.setProperty("--char-bg", ch.bg);
  // 06에서 꾸민 표정·색이 있으면 그 모양으로 (이 기기에만 저장)
  const look = getLook(me.id);
  $("pf-char").style.setProperty("--char-bg", look ? TONES[look.color].bg : ch.bg);
  $("pf-char").innerHTML = look
    ? mascotSvg({ body: ch.key, face: look.face, color: look.color })
    : `<img src="/assets/images/characters/${ch.key}-mascot.svg" alt="" />`;
  $("pf-name").textContent = me.name;
  $("pf-mail").textContent = me.email;
  $("f-name").value = me.name;
}

function renderSchool() {
  const d = state.draft;
  const major = d.major.split("/")[0].trim();
  const text = [d.school.trim(), major].filter(Boolean).join(" ");
  $("pf-school").textContent = text;
  $("pf-school").hidden = !text;
}

function renderTags() {
  const tags = state.draft.tags;
  $("pf-tags").innerHTML =
    tags
      .map(
        (t, i) => `<li class="pf-tag">#${escapeHtml(t)}
          <button type="button" data-del-tag="${i}" aria-label="${escapeHtml(t)} 태그 지우기">×</button></li>`,
      )
      .join("") +
    (tags.length < MAX_TAGS ? `<li><button type="button" class="pf-tag pf-tag-add" id="tag-add">+ 태그</button></li>` : "");
}

function renderStyles() {
  $("styles").innerHTML = STYLE_GROUPS.map(
    (g) => `
      <div class="style-row" role="radiogroup" aria-label="${g.label}">
        <span class="style-label">${g.label}</span>
        <div class="style-opts">
          ${g.options
            .map(
              (o) => `<label class="style-opt">
                <input type="radio" name="${g.key}" value="${escapeHtml(o)}" ${state.draft[g.key] === o ? "checked" : ""} />
                <span>${escapeHtml(o)}</span></label>`,
            )
            .join("")}
        </div>
      </div>`,
  ).join("");
}

function renderTools() {
  // 연동 API가 없어서 모두 "연동 안 됨"으로 표시
  $("tools-count").textContent = "연동한 도구 0개";
  $("tools").innerHTML = TOOLS.map(
    (t) => `
      <li class="tool">
        <span class="tool-logo">${TOOL_LOGO[t.key]}</span>
        <span class="tool-name">${t.name}</span>
        <span class="tool-state">${t.type === "switch" ? "일정 자동 동기화 꺼짐" : "연동 안 됨"}</span>
        ${
          t.type === "switch"
            ? `<label class="sw-label"><input type="checkbox" class="sw-input" data-tool="${t.key}" aria-label="${t.name} 일정 자동 동기화" /><span class="sw" aria-hidden="true"></span></label>`
            : `<button type="button" class="tool-btn" data-tool="${t.key}">연동하기</button>`
        }
      </li>`,
  ).join("");
}

function fillForm() {
  const d = state.draft;
  for (const k of ["school", "major", "contact", "intro"]) form.elements[k].value = d[k];
  for (const k of ["notiMeeting", "notiUpload", "notiMascot"]) form.elements[k].checked = d[k];
  renderSchool();
  renderTags();
  renderStyles();
}

// ---------- 기여도 랭크·배지 ----------
async function loadRank() {
  $("rank").innerHTML = `<p class="rank-loading">기여도를 불러오는 중이에요…</p>`;
  let mine = [];
  try {
    const teams = await api.get("/teams");
    const lists = await Promise.all(teams.map((t) => api.get(`/teams/${t.id}/contributions`).catch(() => [])));
    mine = lists.map((l) => l.find((s) => s.user_id === state.me.id)).filter(Boolean);
  } catch (e) {
    $("rank").innerHTML = `<p class="rank-loading">기여도를 불러오지 못했어요. ${escapeHtml(e.message)}</p>`;
    return;
  }

  const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
  const onTimes = mine.map((s) => s.on_time_rate).filter((v) => v != null);
  const sum = {
    total: avg(mine.map((s) => s.total)),
    tasksDone: mine.reduce((a, s) => a + s.tasks_done, 0),
    onTime: onTimes.length ? avg(onTimes) : null,
    upload: avg(mine.map((s) => s.upload_share)),
    speech: avg(mine.map((s) => s.speech_share)),
  };

  const total = Math.max(0, Math.min(100, sum.total));
  const lv = Math.min(LEVELS.length, Math.floor(total / 20) + 1);
  const pct = lv === LEVELS.length ? 100 : Math.round(((total % 20) / 20) * 100);
  const hint = !mine.length
    ? "팀 프로젝트에 참여하면 기여도 레벨이 올라가요."
    : lv === LEVELS.length
      ? "최고 레벨이에요. 멋져요!"
      : `다음 레벨까지 ${100 - pct}% 남았어요. 조금만 더 힘내요!`;
  $("rank").innerHTML = `
    <span class="rank-cap">누적 기여도 레벨</span>
    <div class="rank-line"><strong>레벨 ${lv} ${LEVELS[lv - 1]}</strong><span>${pct}%</span></div>
    <div class="rank-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="다음 레벨까지 진행률">
      <i style="width:${pct}%"></i></div>
    <p class="rank-hint">${hint}</p>`;

  $("badges").innerHTML = BADGES.map((b) => {
    const got = mine.length > 0 && b.test(sum);
    return `<li class="badge${got ? "" : " is-locked"}" title="${b.rule}${got ? "" : " (아직 못 받았어요)"}">
      <span aria-hidden="true">${b.emoji}</span> ${b.name}</li>`;
  }).join("");

  if (sum.onTime != null) {
    $("pf-runner").textContent = `🔥 마감 엄수율 ${Math.round(sum.onTime * 100)}% 러너`;
    $("pf-runner").hidden = false;
  }
}

// ---------- 이벤트 ----------
form.addEventListener("input", (e) => {
  const el = e.target;
  if (!el.name || el.dataset.tool) return;
  if (el.type === "checkbox") state.draft[el.name] = el.checked;
  else if (el.type === "radio") state.draft[el.name] = el.value;
  else if (el.name in state.draft) state.draft[el.name] = el.value;
  if (el.name === "school" || el.name === "major") renderSchool();
});

$("pf-cam").addEventListener("click", () => (location.href = "/pages/character.html?back=mypage"));

$("tools").addEventListener("click", (e) => {
  const t = e.target.closest("[data-tool]");
  if (!t) return;
  if (t.type === "checkbox") t.checked = false;
  toast.info(SOON);
});

// 태그 추가·삭제
$("pf-tags").addEventListener("click", (e) => {
  const del = e.target.closest("[data-del-tag]");
  if (del) {
    state.draft.tags.splice(Number(del.dataset.delTag), 1);
    return renderTags();
  }
  const add = e.target.closest("#tag-add");
  if (!add) return;
  const li = add.parentElement;
  li.innerHTML = `<input class="pf-tag pf-tag-input" maxlength="10" placeholder="태그 입력" aria-label="새 태그" />`;
  const input = li.querySelector("input");
  input.focus();
  let done = false;
  const commit = () => {
    if (done) return;
    done = true;
    const v = input.value.trim().replace(/^#+/, "").replace(/\s+/g, "");
    if (v && !state.draft.tags.includes(v) && state.draft.tags.length < MAX_TAGS) state.draft.tags.push(v);
    renderTags();
  };
  input.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      commit();
    } else if (ev.key === "Escape") {
      input.value = "";
      commit();
    }
  });
  input.addEventListener("blur", commit);
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const newName = $("f-name").value.trim();
  const nameChanged = newName !== state.me.name;
  if (!isDirty() && !nameChanged) return toast.info("바뀐 내용이 없어요");
  if (nameChanged) {
    if (!newName) return toast.error("이름을 입력해 주세요");
    try {
      state.me = await updateName(newName);
      renderAccount();
    } catch (err) {
      return toast.error(err.message);
    }
  }
  state.saved = clone(state.draft);
  localStorage.setItem(state.key, JSON.stringify(state.saved));
  toast.success("변경사항을 저장했어요");
});

$("cancel").addEventListener("click", () => {
  $("f-name").value = state.me.name;
  if (!isDirty()) return;
  state.draft = clone(state.saved);
  fillForm();
  toast.info("변경사항을 되돌렸어요");
});

window.addEventListener("beforeunload", (e) => {
  if (isDirty()) e.preventDefault();
});

// ---------- 시작 ----------
async function init() {
  state.me = getUser();
  try {
    state.me = await refreshMe();
  } catch (e) {
    if (!state.me) return toast.error(e.message);
  }
  state.key = `adoz_profile_${state.me.id}`;
  state.saved = loadProfile();
  state.draft = clone(state.saved);
  renderAccount();
  renderTools();
  fillForm();
  loadRank();
}
init();
