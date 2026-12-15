// 홈 > 회의 > 새 회의 (Figma 12-05~08)
//  - 대화를 "이름: 내용"으로 입력·붙여넣기 → 채팅 줄, 참여자, 찾은 할 일, 발언 비율을 화면에서 바로 계산
//  - 일시정지(12-06), 마이크 권한 없음(12-07), 회의 끝내기 확인(12-08)
//  - 회의 끝내기 → POST /teams/{id}/meetings (AI 분석, 최대 60초) → 09 AI 업무 분배기로 이동
//  - 음성 인식·공유 화면은 아직 없음 → 마이크는 권한 상태만 확인, 공유 화면 탭은 "준비 중" 안내
import { api, requireLogin } from "../api.js";
import { getUser } from "../session.js";
import { TIMEOUT_MEETING_MS } from "../config.js";
import { mountLayout } from "../layout.js";
import { escapeHtml, todayKst } from "../common.js";
import { toast, confirmModal } from "../ui.js";
import { characterOf, projectUrl, resolveTeam } from "../team.js";
import { openInviteModal } from "../invite-modal.js";
import { saveRaw } from "../meeting-log.js";

requireLogin();
mountLayout();
const $ = (id) => document.getElementById(id);
const me = getUser();
const SOON = "아직 준비 중인 기능이에요";
const MIN_TEXT = 10; // raw_text 최소 길이 (API)
const MAX_TEXT = 60000;

const state = {
  team: null,
  lines: [], // {name, text, time}
  preview: null, // 서버 미리보기 {tasks, share} (POST /meetings/preview), 실패하면 null → 화면에서 계산
  startedAt: Date.now(),
  pausedMs: 0,
  pausedAt: null,
  micDenied: false, // 마이크 권한 거부 (12-07)
};

// ---------- 임시 저장 (새로고침해도 대화 유지) ----------
const draftKey = () => `adoz_meeting_draft_${state.team?.id}`;
function saveDraft() {
  if (!state.team) return;
  const data = { title: $("meet-title").value, lines: state.lines, startedAt: state.startedAt, pausedMs: state.pausedMs };
  localStorage.setItem(draftKey(), JSON.stringify(data));
}
function loadDraft() {
  try {
    const d = JSON.parse(localStorage.getItem(draftKey()) || "null");
    if (!d) return false;
    state.lines = d.lines || [];
    state.startedAt = d.startedAt || Date.now();
    state.pausedMs = d.pausedMs || 0;
    if (d.title) $("meet-title").value = d.title;
    return true;
  } catch {
    return false;
  }
}

// ---------- 이름 매칭 (백엔드와 같은 규칙: 전체 이름 / 성 뺀 이름 / 뒤의 님·씨) ----------
function matchMember(raw) {
  const name = raw.trim().replace(/\s*(님|씨)$/, "");
  const members = state.team?.members ?? [];
  return (
    members.find((m) => m.name === name) ||
    members.find((m) => m.name.length >= 3 && m.name.slice(1) === name) ||
    null
  );
}

// ---------- 입력 파싱: "이름: 내용", 전각 콜론·[이름] 허용, 콜론 없는 줄은 앞 발언에 이어 붙임 ----------
const LINE_RE = /^\s*\[?([^:：\]\n]{1,20}?)\]?\s*[:：]\s*(.*)$/;
function parseInput(text) {
  const out = [];
  for (const row of text.split(/\r?\n/)) {
    if (!row.trim()) continue;
    const m = row.match(LINE_RE);
    if (m && m[2].trim()) out.push({ name: m[1].trim(), text: m[2].trim() });
    else if (out.length) out[out.length - 1].text += `\n${row.trim()}`;
    else if (state.lines.length && !m) out.push({ append: true, text: row.trim() });
    else return { error: "첫 줄은 이름: 내용 형식으로 적어 주세요" };
  }
  return { items: out };
}

const nowTime = () =>
  new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Seoul" });

// ---------- 할 일 감지 (화면 미리보기용 간단 규칙. 실제 할 일은 회의 종료 후 AI가 뽑음) ----------
const PROMISE_RE = /(할게요|할께요|하겠습니다|할 ?게요|드릴게요|올릴게요|만들게요|맡을게요|끝낼게요|정리할게요|작성할게요|진행할게요|공유할게요|잡을게요|해 ?둘게요|해 ?올게요|볼게요)/;
function detectTasks() {
  if (state.preview) return state.preview.tasks.map((t) => ({ name: t.assignee_name, title: t.title }));
  const found = [];
  for (const l of state.lines) {
    for (const sentence of l.text.split(/(?<=[.!?。])\s+|\n/)) {
      if (!PROMISE_RE.test(sentence) || /\?$/.test(sentence.trim())) continue;
      const short = sentence
        .replace(/^(그럼|그러면|저는|제가|일단|네|좋아요)[,!\s]*/g, "")
        .replace(/[.!]+$/, "")
        .trim();
      found.push({ name: l.name, title: short });
    }
  }
  return found;
}

// ---------- 그리기 ----------
function faceHtml(name, size = 20) {
  const m = matchMember(name);
  if (!m) return `<span class="no-char" aria-hidden="true">?</span>`;
  return `<img src="/assets/images/characters/${characterOf(m.user_id).key}-mascot.svg" width="${size}" height="${size}" alt="" />`;
}

function renderLines() {
  const list = $("lines");
  if (!state.lines.length) {
    list.innerHTML = `<li class="lines-empty"><b>아직 나눈 대화가 없어요</b>회의 내용을 아래에 이름: 내용 형식으로 적거나<br />메신저·메모에 적어 둔 대화를 한 번에 붙여넣어 주세요</li>`;
    return;
  }
  list.innerHTML = state.lines
    .map(
      (l, i) => `<li class="line">
        <span class="line-face">${faceHtml(l.name)}</span>
        <div class="line-head">
          <span class="line-name">${escapeHtml(l.name)}</span>
          <span class="line-time">${escapeHtml(l.time)}</span>
          ${matchMember(l.name) ? "" : `<span class="line-unknown">팀원 이름과 달라서 발언량에 들어가지 않아요</span>`}
        </div>
        <p class="line-text">${escapeHtml(l.text)}</p>
        <button type="button" class="line-del" data-del="${i}" aria-label="${escapeHtml(l.name)}의 발언 지우기">
          <span class="icon" style="--icon-url:url('/assets/icons/close.svg')" aria-hidden="true"></span>
        </button>
      </li>`,
    )
    .join("");
  const chat = $("chat");
  chat.scrollTop = chat.scrollHeight;
}

// 화자별 글자 수
function shareBy() {
  const counts = new Map((state.team?.members ?? []).map((m) => [m.user_id, 0]));
  if (state.preview) {
    for (const s of state.preview.share) if (s.user_id != null && counts.has(s.user_id)) counts.set(s.user_id, s.ratio);
    return counts;
  }
  for (const l of state.lines) {
    const m = matchMember(l.name);
    if (m) counts.set(m.user_id, (counts.get(m.user_id) || 0) + l.text.replace(/\s/g, "").length);
  }
  return counts;
}

const clip = (t, n = 26) => (t.length > n ? `${t.slice(0, n)}…` : t);

// 지금 말하는 사람: 입력창에 "이름:"을 적는 중인 팀원
function talkingMember() {
  const m = input.value.match(LINE_RE);
  return m ? matchMember(m[1]) : null;
}

function renderSide() {
  const members = state.team?.members ?? [];
  const counts = shareBy();
  const talking = state.pausedAt ? null : talkingMember();
  $("people-count").textContent = `참여 중 ${members.length}명`;

  $("people").innerHTML = members
    .map((m) => {
      const spoke = counts.get(m.user_id) > 0;
      const off = state.micDenied && m.user_id === me.id; // 내 마이크가 꺼져 있음
      const isTalking = talking?.user_id === m.user_id;
      const tag = off ? `<span class="person-tag is-off">마이크 꺼짐</span>` : isTalking ? `<span class="person-tag">말하는 중</span>` : "";
      const mic = off || !spoke ? "mic-off" : "mic";
      return `<li class="person${spoke ? "" : " is-quiet"}${off ? " is-off" : ""}${isTalking ? " is-talking" : ""}${tag ? " has-tag" : ""}">
          <span class="person-face"><img src="/assets/images/characters/${characterOf(m.user_id).key}-mascot.svg" alt="" /></span>
          <span class="person-name">${escapeHtml(m.name)}</span>
          ${tag}
          <span class="icon" style="--icon-url:url('/assets/icons/${mic}.svg')" role="img"
                aria-label="${off ? "마이크 꺼짐" : spoke ? "발언함" : "아직 발언 없음"}"></span>
        </li>`;
    })
    .join("");

  // 찾은 할 일 (최근 4개)
  const tasks = detectTasks();
  $("detect-count").textContent = tasks.length;
  const shown = tasks.slice(-4);
  $("detected").innerHTML = shown.length
    ? shown
        .map((t) => {
          const m = matchMember(t.name);
          const face = m ? `<img src="/assets/images/characters/${characterOf(m.user_id).key}-mascot.svg" alt="" />` : "?";
          return `<li><span class="d-face">${face}</span><span class="d-title" title="${escapeHtml(t.title)}">${escapeHtml(clip(t.title))}</span></li>`;
        })
        .join("")
    : `<li class="d-empty">${state.lines.length ? "아직 찾은 할 일이 없어요" : "기록이 시작되면 대화에서 할 일을 찾아 드려요"}</li>`;
  const dots = `<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>`;
  $("detect-foot").innerHTML = !state.lines.length
    ? ""
    : state.pausedAt
      ? `${dots}기록이 멈춰서 할 일 찾기도 쉬는 중이에요`
      : `${dots}대화에서 할 일을 더 찾는 중이에요${tasks.length > shown.length ? ` (앞에서 ${tasks.length - shown.length}개 더 찾았어요)` : ""}`;

  // 발언 비율
  const total = [...counts.values()].reduce((s, v) => s + v, 0);
  $("share-bars").innerHTML = members
    .map((m) => {
      const pct = total ? Math.round((counts.get(m.user_id) / total) * 100) : 0;
      return `<li class="share-row" style="--bar:${characterOf(m.user_id).color}">
          <span class="name">${escapeHtml(m.name)}</span>
          <span class="share-track"><i style="width:${pct}%"></i></span>
          <span class="pct">${pct}%</span>
        </li>`;
    })
    .join("");
  $("share-note").textContent = total ? "" : "기록이 시작되면 누가 얼마나 말했는지 보여 드려요";

  renderStatus();
}

// 상태에 따른 머리말·말풍선·기록 표시·대화창 아래 안내
function renderStatus() {
  const waiting = state.micDenied && !state.lines.length; // 12-07: 마이크도 안 되고 대화도 없음
  const paused = !!state.pausedAt;
  $("rec").classList.toggle("is-paused", paused);
  $("rec").classList.toggle("is-wait", waiting);
  $("rec-label").textContent = waiting ? "기록 대기 중" : paused ? "일시정지" : "기록 중";
  $("mic-denied").hidden = !waiting;
  $("meet-bubble").textContent = waiting
    ? "마이크를 허용해 주면 바로 받아 적을게요!"
    : paused
      ? "잠깐 쉬는 중이에요! 다시 시작하면 이어서 받아 적을게요"
      : "할 일은 제가 받아 적을게요! 회의에만 집중하세요";

  const btn = $("pause-btn");
  btn.disabled = waiting;
  btn.classList.toggle("is-play", paused);
  btn.setAttribute("aria-label", paused ? "기록 다시 시작" : "기록 일시정지");
  $("pause-icon").style.setProperty("--icon-url", `url('/assets/icons/${paused ? "play" : "pause"}.svg')`);

  const who = talkingMember();
  const line = $("status-line");
  line.classList.toggle("is-paused", paused);
  line.hidden = !paused && !who;
  $("status-wave").hidden = paused;
  $("status-pause").hidden = !paused;
  $("status-text").textContent = paused ? "기록을 잠시 멈췄어요. 다시 시작하면 이어서 받아 적어요" : who ? `${who.name} 님이 말하는 중이에요` : "";

  const dateText = state.startedText || "";
  $("meet-date").textContent = waiting ? `${dateText} 회의를 준비하고 있어요` : `${dateText}에 시작했어요`;
  input.disabled = paused;
  input.placeholder = paused
    ? "기록이 일시정지됐어요. 다시 시작하면 이어서 적을 수 있어요"
    : "이름: 내용 형식으로 적고 Enter (여러 줄을 한 번에 붙여넣어도 돼요)";
}

function render() {
  renderLines();
  renderSide();
  schedulePreview();
}

// 서버 미리보기: 입력이 바뀔 때마다 부르되 2.5초 디바운스 (API.md 5.5, 저장 안 함)
let previewTimer = null;
let previewSeq = 0;
function schedulePreview() {
  clearTimeout(previewTimer);
  state.preview = null; // 입력이 바뀌었으니 새 결과가 올 때까지는 화면 계산
  if (!state.lines.length || !state.team) {
    state.preview = null;
    return;
  }
  previewTimer = setTimeout(async () => {
    const mine = ++previewSeq;
    const raw_text = state.lines.map((l) => `${l.name}: ${l.text.replace(/\n/g, " ")}`).join("\n").slice(0, 60000);
    try {
      const r = await api.post("/meetings/preview", { raw_text, team_id: state.team.id });
      if (mine !== previewSeq) return;
      state.preview = r;
    } catch {
      if (mine !== previewSeq) return;
      state.preview = null; // 서버가 안 되면 화면 계산으로
    }
    renderSide();
  }, 2500);
}

// ---------- 입력 ----------
const input = $("composer-input");
const hint = $("composer-hint");
const HINT = hint.innerHTML;

function autosize() {
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 160)}px`;
}

// "국다인 님이 말하는 중이에요"
function updateTalking() {
  renderSide();
}

function addFromInput() {
  const text = input.value;
  if (!text.trim()) return;
  const { items, error } = parseInput(text);
  if (error) {
    hint.textContent = error;
    hint.classList.add("is-error");
    input.focus();
    return;
  }
  const time = nowTime();
  for (const it of items) {
    if (it.append) state.lines[state.lines.length - 1].text += `\n${it.text}`;
    else state.lines.push({ name: it.name, text: it.text, time });
  }
  input.value = "";
  hint.innerHTML = HINT;
  hint.classList.remove("is-error");
  autosize();
  updateTalking();
  saveDraft();
  render();
}

input.addEventListener("input", () => {
  autosize();
  updateTalking();
  if (hint.classList.contains("is-error")) {
    hint.innerHTML = HINT;
    hint.classList.remove("is-error");
  }
});
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    addFromInput();
  }
});
$("composer").addEventListener("submit", (e) => {
  e.preventDefault();
  addFromInput();
});
$("lines").addEventListener("click", (e) => {
  const i = e.target.closest("[data-del]")?.dataset.del;
  if (i === undefined) return;
  state.lines.splice(Number(i), 1);
  saveDraft();
  render();
});
$("meet-title").addEventListener("input", saveDraft);

// ---------- 녹화 시간 (회의 진행 시간) ----------
const pad = (n) => String(n).padStart(2, "0");
function tick() {
  const end = state.pausedAt ?? Date.now();
  const s = Math.max(0, Math.floor((end - state.startedAt - state.pausedMs) / 1000));
  $("rec-time").textContent = `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
}
setInterval(tick, 1000);
$("pause-btn").addEventListener("click", () => {
  if (state.pausedAt) {
    state.pausedMs += Date.now() - state.pausedAt;
    state.pausedAt = null;
  } else state.pausedAt = Date.now();
  saveDraft();
  tick();
  renderSide();
  if (!state.pausedAt) input.focus();
});

// ---------- 회의 종료 → AI 분석 ----------
function rawText() {
  return state.lines.map((l) => `${l.name}: ${l.text.replace(/\n/g, " ")}`).join("\n");
}

function showAnalyzing() {
  const dim = document.createElement("div");
  dim.className = "modal-dim";
  dim.innerHTML = `
    <div class="analyzing" role="alertdialog" aria-modal="true" aria-labelledby="an-title" aria-describedby="an-desc" tabindex="-1">
      <img src="/assets/images/characters/a-mascot.svg" alt="" />
      <strong id="an-title">AI가 회의록을 분석하고 있어요</strong>
      <p id="an-desc">누가·언제까지·무엇을 할지 찾는 중이에요.<br />최대 1분 정도 걸릴 수 있어요. 창을 닫지 말아 주세요.</p>
      <span class="bar" aria-hidden="true"><i></i></span>
    </div>`;
  document.body.appendChild(dim);
  dim.querySelector(".analyzing").focus();
  // 60초 동안 90%까지 천천히 차오름 (실제 진행률이 아님)
  const bar = dim.querySelector(".bar i");
  const t0 = Date.now();
  const timer = setInterval(() => {
    const p = Math.min(90, ((Date.now() - t0) / 60000) * 90);
    bar.style.width = `${p}%`;
  }, 500);
  return () => {
    clearInterval(timer);
    dim.remove();
  };
}

async function endMeeting() {
  if (input.value.trim()) addFromInput();
  const raw = rawText();
  if (raw.length < MIN_TEXT) {
    toast.error("대화를 조금 더 입력해 주세요 (10자 이상)");
    input.focus();
    return;
  }
  if (raw.length > MAX_TEXT) {
    toast.error("회의록은 60,000자까지 올릴 수 있어요");
    return;
  }
  const unknown = [...new Set(state.lines.filter((l) => !matchMember(l.name)).map((l) => l.name))];
  const ok = await confirmModal({
    title: "회의를 끝낼까요?",
    description:
      "끝내면 기록이 저장되고\nAI가 할 일과 발언 기여도를 정리해요" +
      (unknown.length ? `\n(${unknown.join(", ")} 님은 팀원 이름과 달라서 발언량에 들어가지 않아요)` : ""),
    cancelText: "계속하기",
    confirmText: "회의 끝내기",
  });
  if (!ok) return;

  const hide = showAnalyzing();
  try {
    const body = { raw_text: raw, meeting_date: todayKst() };
    const title = $("meet-title").value.trim();
    if (title) body.title = title;
    const meeting = await api.post(`/teams/${state.team.id}/meetings`, body, { timeout: TIMEOUT_MEETING_MS });
    localStorage.removeItem(draftKey());
    saveRaw(meeting.id, raw, me.id); // 목록·상세의 원문·발언 횟수·올린 사람용 (API에 없음)
    location.href = `/pages/distributor.html?team=${state.team.id}&meeting=${meeting.id}`;
  } catch (err) {
    hide();
    toast.error(err.message);
  }
}
$("end-btn").addEventListener("click", endMeeting);

// ---------- 그 밖의 버튼 ----------
document.querySelectorAll("[data-soon]").forEach((b) => b.addEventListener("click", () => toast.info(SOON)));
$("invite-btn").addEventListener("click", () => state.team && openInviteModal(state.team, me));

// ---------- 시작 ----------
// "12월 14일 (월) 오후 2:00"
function fmtHeadDate(d) {
  const f = new Intl.DateTimeFormat("ko-KR", {
    month: "numeric",
    day: "numeric",
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Seoul",
  }).formatToParts(d);
  const p = Object.fromEntries(f.map((x) => [x.type, x.value]));
  return { date: `${p.month}월 ${p.day}일 (${p.weekday}) ${p.dayPeriod} ${p.hour}:${p.minute}`, clock: `${p.dayPeriod} ${p.hour}:${p.minute}` };
}

// 마이크 권한 (음성 인식은 아직 없음 → 권한 상태만 보여 줌)
async function checkMic() {
  try {
    const p = await navigator.permissions.query({ name: "microphone" });
    state.micDenied = p.state === "denied";
  } catch {
    state.micDenied = false; // 권한 조회가 안 되는 브라우저는 정상으로 둠
  }
}
$("mic-retry").addEventListener("click", async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    state.micDenied = false;
    toast.success("마이크를 허용했어요");
  } catch {
    state.micDenied = true;
    toast.error("아직 마이크를 쓸 수 없어요. 주소창 왼쪽 자물쇠에서 허용해 주세요");
  }
  renderSide();
});

async function init() {
  await checkMic();
  render();
  try {
    const resolved = await resolveTeam();
    if (!resolved) return;
    const [team, meetings] = await Promise.all([
      api.get(`/teams/${resolved.current.id}`),
      api.get(`/teams/${resolved.current.id}/meetings`).catch(() => []),
    ]);
    state.team = team;
    document.title = `회의 · ${team.name} | ADOZ`;
    $("team-name").textContent = team.name;
    if (!loadDraft()) $("meet-title").value = `${meetings.length + 1}차 회의`;
    const h = fmtHeadDate(new Date(state.startedAt));
    state.startedText = h.date;
    $("sys-pill").textContent = `${h.clock} 회의를 시작했어요`;
  } catch (err) {
    toast.error(err.message);
    $("team-name").textContent = "";
  }
  tick();
  render();
  input.focus();
}
init();
