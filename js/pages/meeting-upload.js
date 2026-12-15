// 홈 > 회의 > 회의록 올리기 (Figma 12-01~04) → AI 분석 중 (Figma 13-01·02)
//  - 회의록을 붙여넣고 "이름: 내용" 줄 수를 화면에서 세어 보여 줌 (10자 이상 · 60,000자 이하일 때만 분석 가능)
//  - POST /teams/{id}/meetings (AI 분석, 클라이언트 타임아웃 95초) → 끝나면 09 AI 업무 분배기로 이동
import { api, requireLogin } from "../api.js";
import { TIMEOUT_MEETING_MS } from "../config.js";
import { mountLayout } from "../layout.js";
import { escapeHtml, todayKst } from "../common.js";
import { toast } from "../ui.js";
import { characterHtml, resolveTeam } from "../team.js";
import { fmtMeetingDate, saveRaw } from "../meeting-log.js";
import { getUser } from "../session.js";

requireLogin();
mountLayout();
const $ = (id) => document.getElementById(id);
const me = getUser();
const MIN_TEXT = 10; // raw_text 최소 길이 (API)
const MAX_TEXT = 60000;
const fmtNum = (n) => n.toLocaleString("ko-KR");

const state = { team: null, meetingsCount: 0, busy: false };

// ---------- "이름: 내용" 줄 세기 (백엔드와 같은 이름 규칙: 전체 이름 / 성 뺀 이름 / 뒤의 님·씨) ----------
const LINE_RE = /^\s*\[?([^:：\]\n]{1,20}?)\]?\s*[:：]\s*(.*)$/;
function matchMember(raw) {
  const name = raw.trim().replace(/\s*(님|씨)$/, "");
  const members = state.team?.members ?? [];
  return (
    members.find((m) => m.name === name) || members.find((m) => m.name.length >= 3 && m.name.slice(1) === name) || null
  );
}
function scan(text) {
  let lines = 0; // 팀원으로 확인된 발언 줄
  let others = 0; // "이름: 내용" 형식이지만 팀원 이름과 다른 줄
  const who = new Set();
  for (const row of text.split(/\r?\n/)) {
    const m = row.match(LINE_RE);
    if (!m || !m[2].trim()) continue;
    const member = matchMember(m[1]);
    if (member) {
      lines += 1;
      who.add(member.user_id);
    } else others += 1;
  }
  return { lines, others, people: who.size };
}

// ---------- 입력 상태 (12-01 기본 · 12-02 붙여넣은 뒤 · 12-03 10자 미만 · 12-04 60,000자 초과) ----------
const raw = $("raw");
function validate() {
  const text = raw.value;
  const n = text.length;
  const msg = $("foot-msg");
  let kind = ""; // ok | error | warn | ""
  let text2 = "“이름: 내용” 형식이면 발언 기여도까지 집계돼요";
  let ok = false;

  if (n > MAX_TEXT) {
    kind = "error";
    text2 = `60,000자까지 분석할 수 있어요. ${fmtNum(n - MAX_TEXT)}자를 줄여 주세요`;
  } else if (n > 0 && text.trim().length < MIN_TEXT) {
    kind = "error";
    text2 = "회의록은 10자 이상 붙여넣어 주세요";
  } else if (n > 0) {
    ok = true;
    const s = scan(text);
    if (s.lines) {
      kind = "ok";
      text2 = `팀원 ${s.people}명의 발언 ${s.lines}줄을 찾았어요`;
      if (s.others) text2 += ` (팀원 이름과 다른 ${s.others}줄은 발언 기여도에서 빠져요)`;
    } else if (s.others) {
      kind = "warn";
      text2 = "팀원 이름과 같은 발언을 찾지 못했어요. 오른쪽 ‘우리 팀 이름’과 똑같이 적어 주세요";
    } else {
      kind = "warn";
      text2 = "“이름: 내용” 형식을 찾지 못했어요. 이대로도 할 일은 찾지만 발언 기여도는 집계되지 않아요";
    }
  }

  const tooLong = n > MAX_TEXT;
  const tooShort = n > 0 && text.trim().length < MIN_TEXT;
  raw.classList.toggle("is-error", tooLong || tooShort);
  $("count").classList.toggle("is-error", tooLong || tooShort);
  $("count-n").textContent = fmtNum(n);
  msg.textContent = text2;
  msg.className = `mup-msg${kind ? ` is-${kind}` : ""}`;
  $("submit").disabled = !ok || state.busy;
}
raw.addEventListener("input", validate);

// ---------- 날짜 ----------
function setDate(value) {
  $("date").value = value;
  $("date-text").textContent = fmtMeetingDate(value);
  $("date-today").hidden = value !== todayKst();
}
$("date-btn").addEventListener("click", () => {
  const d = $("date");
  try {
    d.showPicker();
  } catch {
    d.focus(); // showPicker를 못 쓰는 브라우저
  }
});
$("date").addEventListener("change", (e) => e.target.value && setDate(e.target.value));

// ---------- 분석 중 화면 (13-01·02) ----------
const PHASES = [
  { from: 0, bubble: "대화에서 발언을 나누는 중이에요…", title: "도도가 회의록을 꼼꼼히 읽고 있어요", step: 0 },
  { from: 15, bubble: "누가 무슨 일을 맡았는지 찾는 중이에요…", title: "도도가 회의록을 꼼꼼히 읽고 있어요", step: 1 },
  { from: 70, bubble: "거의 다 됐어요! 할 일 초안을 정리하고 있어요", title: "도도가 분석을 마무리하고 있어요", step: 2 },
];
const TIPS = [
  { key: "d", who: "도도", text: "AI가 뽑은 할 일은 확정하기 전에 얼마든지 고칠 수 있어요" },
  { key: "d", who: "도도", text: "회의록에 마감일을 적어 두면 할 일에 그대로 넣어 드려요" },
  { key: "z", who: "지니", text: "담당자를 못 찾은 할 일은 노란색으로 표시해 둘게요" },
];
const TIP_BG = { d: "#fff4dc", z: "#e5f0ff" };

function showTip(i) {
  const t = TIPS[i % TIPS.length];
  $("tip-who").textContent = `기다리는 동안 읽어 볼 ${t.who}의 팁`;
  $("tip-text").textContent = t.text;
  $("tip-char").style.background = TIP_BG[t.key];
  $("tip-char").innerHTML = `<img src="/assets/images/characters/${t.key}.svg" alt="" />`;
}

function startWaiting() {
  $("form-view").hidden = true;
  $("wait-view").hidden = false;
  $("page-title").textContent = "회의록 분석 중";
  $("page-desc").hidden = true;
  const title = $("title").value.trim() || `${state.meetingsCount + 1}차 회의`;
  $("crumb").innerHTML =
    `<span>${escapeHtml(state.team.name)}</span><i class="sep"></i><span>회의</span><i class="sep"></i><span>${escapeHtml(title)}</span>`;
  window.scrollTo(0, 0);

  const t0 = Date.now();
  let phase = -1;
  let tipIdx = -1;
  const paint = (pct, sec) => {
    const p = PHASES.findLast((x) => pct >= x.from);
    if (PHASES.indexOf(p) !== phase) {
      phase = PHASES.indexOf(p);
      $("wait-bubble").textContent = p.bubble;
      $("wait-title").textContent = p.title;
      [...$("steps").querySelectorAll("li:not(.mup-step-line)")].forEach((li, i) => {
        li.classList.toggle("is-done", i < p.step);
        li.classList.toggle("is-active", i === p.step);
        li.querySelector("i").textContent = i + 1;
      });
      showTip(phase === 2 ? 2 : phase);
    }
    $("wait-sec").textContent = `${sec}초 지남`;
    $("wait-pct").textContent = `${Math.round(pct)}%`;
    $("wait-fill").style.width = `${pct}%`;
    $("wait-progress").setAttribute("aria-valuenow", String(Math.round(pct)));
  };
  // 진행률은 실제 값이 아니라 시간에 따라 천천히 차오름 (서버 응답 전까지 95%에서 멈춤)
  const tick = () => {
    const sec = Math.floor((Date.now() - t0) / 1000);
    paint(Math.min(95, sec * 1.8), sec);
    if (sec > 0 && sec % 12 === 0 && phase < 2 && tipIdx !== sec) {
      tipIdx = sec;
      showTip(Math.floor(sec / 12));
    }
  };
  tick();
  const timer = setInterval(tick, 1000);
  return {
    finish() {
      clearInterval(timer);
      paint(100, Math.floor((Date.now() - t0) / 1000));
    },
    stop() {
      clearInterval(timer);
      $("form-view").hidden = false;
      $("wait-view").hidden = true;
      $("page-title").textContent = "회의록 올리기";
      $("page-desc").hidden = false;
      $("crumb").innerHTML = `<span>${escapeHtml(state.team.name)}</span><i class="sep"></i><span>회의</span>`;
    },
  };
}

// ---------- 분석 시작 ----------
$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (state.busy || $("submit").disabled || !state.team) return;
  const text = raw.value.trim();
  if (text.length < MIN_TEXT || text.length > MAX_TEXT) return;

  state.busy = true;
  $("submit").disabled = true;
  const wait = startWaiting();
  try {
    const body = { raw_text: text, meeting_date: $("date").value || todayKst() };
    const title = $("title").value.trim();
    if (title) body.title = title;
    const meeting = await api.post(`/teams/${state.team.id}/meetings`, body, { timeout: TIMEOUT_MEETING_MS });
    saveRaw(meeting.id, text, me.id); // 목록·상세의 원문·발언 횟수·올린 사람용 (API에 없음)
    wait.finish();
    setTimeout(() => (location.href = `/pages/distributor.html?team=${state.team.id}&meeting=${meeting.id}`), 400);
  } catch (err) {
    wait.stop(); // 입력한 내용은 그대로 남겨 두고 다시 시도할 수 있게
    state.busy = false;
    validate();
    toast.error(err.message);
  }
});

// ---------- 시작 ----------
async function init() {
  setDate(todayKst());
  validate();
  try {
    const resolved = await resolveTeam();
    if (!resolved) return;
    state.team = resolved.current;
    document.title = `회의록 올리기 · ${state.team.name} | ADOZ`;
    $("crumb").innerHTML = `<span>${escapeHtml(state.team.name)}</span><i class="sep"></i><span>회의</span>`;
    $("members").innerHTML = state.team.members
      .map((m) => `<li>${characterHtml(m)}${escapeHtml(m.name)}</li>`)
      .join("");
    validate();
    api
      .get(`/teams/${state.team.id}/meetings`)
      .then((list) => (state.meetingsCount = list.length))
      .catch(() => {});
  } catch (err) {
    toast.error(err.message);
  }
}
init();
