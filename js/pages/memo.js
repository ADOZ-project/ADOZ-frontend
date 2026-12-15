// AI 회의 아카이브 & 핵심 퀵메모 (Figma '핵심 퀵메모': 자유 보드 뷰 · 카드 그리드 뷰)
//  - 포스트잇은 서버 메모 API (GET·POST /teams/{id}/memos, PATCH·DELETE /memos/{id}) → 팀원 모두가 같은 보드를 봄 (10초마다 새로 불러옴)
//  - 서버에는 내용·색·위치만 있어서: 태그는 내용 첫 줄("#태그")에 같이 저장, 보드 분류·이모지 반응은 이 기기에만 저장
//  - 상단 'AI 핵심 회의 요약'은 가장 최근 회의록(GET /teams/{id}/meetings, GET /meetings/{id})의 요약
import { api, requireLogin } from "../api.js";
import { getUser } from "../session.js";
import { mountLayout } from "../layout.js";
import { escapeHtml } from "../common.js";
import { toast } from "../ui.js";
import { avatarHtml, characterHtml, projectUrl, resolveTeam } from "../team.js";
import { NAMES } from "../mascot.js";

requireLogin();
const $ = (id) => document.getElementById(id);
const me = getUser();
const icon = (name) => `<span class="icon" style="--icon-url:url('/assets/icons/${name}.svg')" aria-hidden="true"></span>`;

const COLORS = ["yellow", "pink", "purple", "blue"];
const REACTS = [
  ["fire", "🔥"],
  ["like", "👍"],
  ["heart", "❤️"],
];
const DEFAULT_BOARDS = [
  { id: "feedback", name: "팀원 피드백" },
  { id: "client", name: "클라이언트 피드백" },
  { id: "mine", name: "내 메모" },
];
const NOTE_W = 250;
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5];

const state = {
  team: null,
  meta: { boards: [], board: {}, react: {} },
  data: { boards: [], notes: [] },
  board: "all",
  view: localStorage.getItem("adoz_memo_view") === "grid" ? "grid" : "free",
  color: "yellow",
  selected: null,
  editing: null,
  zoom: 2, // ZOOMS 인덱스
  undo: [],
  addingBoard: false,
};

// ---------- 저장 (서버 + 이 기기 보조 정보) ----------
const metaKey = () => `adoz_memo_meta_${state.team.id}`;
const oldKey = () => `adoz_memo_${state.team.id}`; // 예전(서버 API 전)에 이 기기에만 저장하던 메모
function loadMeta() {
  let m = null;
  try {
    m = JSON.parse(localStorage.getItem(metaKey()));
  } catch {
    m = null;
  }
  state.meta = { boards: [], board: {}, react: {}, ...(m ?? {}) };
  if (!Array.isArray(state.meta.boards) || !state.meta.boards.length) state.meta.boards = structuredClone(DEFAULT_BOARDS);
  state.data.boards = state.meta.boards;
}
const saveMeta = () => localStorage.setItem(metaKey(), JSON.stringify(state.meta));

// 태그는 내용 첫 줄 "#태그"로 저장
const TAG_RE = /^#([^\s#][^\n]{0,11})\n/;
const packContent = (tag, text) => (tag ? `#${tag}\n${text}` : text);
function unpack(content = "") {
  const m = content.match(TAG_RE);
  return m ? { tag: m[1].trim(), text: content.slice(m[0].length) } : { tag: "", text: content };
}
const rotOf = (id) => ((Number(id) * 37) % 7) - 3; // 메모마다 정해진 살짝 기울기 (-3~3도)

function fromServer(r) {
  const { tag, text } = unpack(r.content);
  const mine = r.created_by === me.id;
  return {
    id: r.id,
    tag,
    text,
    color: COLORS.includes(r.color) ? r.color : "yellow",
    by: { id: r.created_by, name: r.created_by_name ?? "" },
    at: r.created_at,
    x: Math.round(r.x ?? 0),
    y: Math.round(r.y ?? 0),
    rot: rotOf(r.id),
    board: state.meta.board[r.id] ?? (mine ? "mine" : "feedback"),
    react: state.meta.react[r.id] ?? { fire: [], like: [], heart: [] },
  };
}

const isLeader = () => state.team?.members?.some((m) => m.user_id === me.id && m.role === "leader");
const canEdit = (n) => n.by?.id === me.id || isLeader();

async function load() {
  const list = await api.get(`/teams/${state.team.id}/memos`);
  state.data.notes = list.map(fromServer);
}

// 예전에 이 기기에 저장했던 내 메모를 서버로 한 번만 옮긴다
async function migrateOld() {
  let old = null;
  try {
    old = JSON.parse(localStorage.getItem(oldKey()));
  } catch {
    old = null;
  }
  if (!old) return;
  localStorage.removeItem(oldKey()); // 먼저 지워서 다른 탭·새로고침이 같은 메모를 또 올리지 않게 함 (실패하면 아래에서 되돌림)
  const mine = (old.notes ?? []).filter((n) => n.by?.id === me.id && (n.text || n.tag));
  try {
    for (const n of mine) {
      const r = await api.post(`/teams/${state.team.id}/memos`, {
        content: packContent(n.tag ?? "", n.text || " ").slice(0, 500),
        color: n.color,
        x: n.x ?? 0,
        y: n.y ?? 0,
      });
      if (n.board) state.meta.board[r.id] = n.board;
      if (n.react) state.meta.react[r.id] = n.react;
    }
    if (Array.isArray(old.boards) && old.boards.length) {
      state.meta.boards = old.boards;
      state.data.boards = old.boards;
    }
    saveMeta();
  } catch {
    localStorage.setItem(oldKey(), JSON.stringify(old)); // 실패하면 다음에 다시 시도
  }
}

// 되돌리기: 되돌리는 동작(함수)을 쌓아 둔다
function pushUndo(fn) {
  state.undo.push(fn);
  if (state.undo.length > 30) state.undo.shift();
  $("undo").disabled = false;
}
const apiErr = (err) => toast.error(err.status === 403 ? "쓴 사람이나 팀장만 고칠 수 있어요" : err.message || "저장하지 못했어요");

// ---------- 왼쪽 보드 메뉴 ----------
const noteCount = (boardId) => (boardId === "all" ? state.data.notes.length : state.data.notes.filter((n) => n.board === boardId).length);

function menuInner() {
  const board = (id, name) => `<li><button type="button" class="side-link${state.board === id ? " is-active" : ""}" data-board="${id}"
      ${state.board === id ? 'aria-current="true"' : ""}><span>${escapeHtml(name)}</span><i class="board-n">${noteCount(id)}</i></button></li>`;
  const members = (state.team?.members ?? [])
    .map(
      (m) => `<li>${characterHtml({ user_id: m.user_id, character: m.character })}<span>${escapeHtml(m.name)}</span>
        <small>${NAMES[m.character] ?? ""}</small>${m.user_id === me.id ? '<i class="dot" title="접속 중"></i>' : ""}</li>`,
    )
    .join("");
  return `
    <a href="/pages/main.html" aria-label="ADOZ 메인으로"><img class="side-logo" src="/assets/images/logo.svg" alt="ADOZ" /></a>
    ${
      state.addingBoard
        ? '<input class="board-input" id="board-input" maxlength="20" placeholder="보드 이름 (Enter)" aria-label="새 보드 이름" />'
        : `<button type="button" class="memo-newboard" id="new-board">${icon("plus")}보드 생성하기</button>`
    }
    <ul class="side-list">${board("all", "전체 메모")}${state.data.boards.map((b) => board(b.id, b.name)).join("")}</ul>
    <div class="memo-team"><p>팀원 · ${state.team?.members?.length ?? 0}명</p><ul>${members}</ul></div>`;
}
function renderMenu() {
  const side = document.querySelector(".memo-menu");
  side.innerHTML = menuInner();
  const input = $("board-input");
  if (input) {
    input.focus();
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        state.addingBoard = false;
        renderMenu();
      } else if (e.key === "Enter" && !e.isComposing) addBoard(input.value.trim());
    });
    input.addEventListener("blur", () => {
      if (state.addingBoard) {
        state.addingBoard = false;
        renderMenu();
      }
    });
  }
}
function addBoard(name) {
  state.addingBoard = false;
  if (name) {
    if (state.data.boards.some((b) => b.name === name)) toast.error("같은 이름의 보드가 이미 있어요");
    else {
      const b = { id: `b${Date.now()}`, name };
      state.data.boards.push(b);
      state.board = b.id;
      saveMeta();
      toast.success(`'${name}' 보드를 만들었어요`);
      render();
      return;
    }
  }
  renderMenu();
}

// ---------- 머리글·요약 ----------
function renderHead() {
  const members = state.team.members ?? [];
  $("avatars").innerHTML = members.slice(0, 4).map((m) => avatarHtml(m)).join("");
  $("member-count").textContent = `${members.length}명 팀원`;
}

const sentences = (text = "") =>
  text
    .split(/(?<=[.!?。])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

async function renderSummary() {
  const host = $("summary");
  const lead = (title, sub) => `<div class="ms-lead">${characterHtml({ user_id: 0, character: "o" })}<div><b>AI 핵심 회의 요약</b><small>${escapeHtml(title)}</small><small>${escapeHtml(sub)}</small></div></div>`;
  try {
    const list = await api.get(`/teams/${state.team.id}/meetings`);
    if (!list.length) {
      host.innerHTML = `${lead("아직 회의가 없어요", "회의를 마치면 오리가 정리해요")}<p class="ms-empty">회의록을 올리면 핵심 요약이 여기에 나와요. <a href="/pages/meeting-upload.html?team=${state.team.id}">회의록 올리기</a></p>`;
      return;
    }
    const latest = [...list].sort((a, b) => String(b.meeting_date).localeCompare(String(a.meeting_date)) || b.id - a.id)[0];
    const m = await api.get(`/meetings/${latest.id}`);
    const d = String(m.meeting_date ?? "").split("-");
    const when = d.length === 3 ? `${Number(d[1])}/${Number(d[2])}` : "";
    const picks = sentences(m.summary).slice(0, 2);
    const items = picks.map((s) => `<div class="ms-item"><span class="ms-check"></span><span><em>[요약]</em>${escapeHtml(s)}</span></div>`).join("");
    const n = (m.tasks ?? []).length;
    const sent = m.confirmed
      ? `<span>칸반보드 태스크로 ${n}건 자동 전송됨</span><a href="${projectUrl(state.team.id)}">보드로 이동 →</a>`
      : `<span>할 일 ${n}건이 확정을 기다려요</span><a href="/pages/distributor.html?team=${state.team.id}&meeting=${m.id}">검토하러 가기 →</a>`;
    host.innerHTML = `${lead(`${m.title} · ${when} · ${m.utterance_count ?? 0}줄`, "오리가 자동으로 정리했어요")}${items || '<p class="ms-empty">요약 내용이 아직 없어요</p>'}
      <div class="ms-item ms-send">${icon("check-circle")}${sent}</div>`;
  } catch (err) {
    host.innerHTML = `${lead("요약을 불러오지 못했어요", "")}<p class="ms-empty">${escapeHtml(err.message)}</p>`;
  }
}

// ---------- 포스트잇 ----------
const visibleNotes = () => state.data.notes.filter((n) => state.board === "all" || n.board === state.board);
const reactCount = (n, k) => (n.react?.[k] ?? []).length;
const totalReact = (n) => REACTS.reduce((s, [k]) => s + reactCount(n, k), 0);

function fmtAt(iso) {
  const d = new Date(iso);
  const p = new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Seoul" }).formatToParts(d);
  const g = (t) => p.find((x) => x.type === t)?.value ?? "";
  return `${g("month")}/${g("day")} ${g("dayPeriod")} ${g("hour")}:${g("minute")}`;
}

function noteHtml(n, hotId) {
  const blank = !n.text && state.editing !== n.id;
  const editing = state.editing === n.id;
  const mine = canEdit(n);
  const style = state.view === "free" ? `left:${n.x}px;top:${n.y}px;transform:rotate(${n.rot ?? 0}deg)` : "";
  const url = (n.text.match(/https?:\/\/[^\s]+/) ?? [])[0];
  let host = "";
  if (url) {
    try {
      host = new URL(url).hostname.replace(/^www\./, "");
    } catch {
      host = url;
    }
  }
  const tag = editing
    ? `<input class="note-edit-tag" id="edit-tag" maxlength="12" value="${escapeHtml(n.tag.replace(/^#/, ""))}" placeholder="태그 (예: 아이디어)" aria-label="태그" />`
    : `<span class="note-tag">${n.tag ? "#" + escapeHtml(n.tag.replace(/^#/, "")) : "#태그를 입력하세요"}</span>`;
  const body = editing
    ? `<textarea class="note-edit-body" id="edit-body" maxlength="300" placeholder="내용을 입력하세요" aria-label="메모 내용">${escapeHtml(n.text)}</textarea>`
    : `<div class="note-body">${n.text ? escapeHtml(n.text) : "더블클릭해서 내용을 입력하세요"}</div>${
        url ? `<a class="note-link" href="${escapeHtml(url)}" target="_blank" rel="noopener">${icon("link")}<span>${escapeHtml(host)}<small>${escapeHtml(url.replace(/^https?:\/\//, "").slice(0, 28))}</small></span></a>` : ""
      }`;
  const reacts = REACTS.map(
    ([k, e]) => `<button type="button" class="react${(n.react?.[k] ?? []).includes(me.id) ? " is-on" : ""}" data-react="${k}" aria-label="${e} 반응">${e}${reactCount(n, k) ? ` ${reactCount(n, k)}` : ""}</button>`,
  ).join("");
  return `<article class="note${blank ? " is-blank" : ""}${state.selected === n.id ? " is-selected" : ""}" data-id="${n.id}" data-color="${n.color}" style="${style}">
    ${n.id === hotId ? '<span class="note-hot" aria-label="반응이 많아요">🔥</span>' : ""}
    ${mine ? `<button type="button" class="note-del" data-del aria-label="메모 삭제">${icon("close")}</button>` : ""}
    <div class="note-top">${tag}<span class="note-by">${n.by ? escapeHtml(n.by.name) : ""}</span></div>
    ${body}
    <div class="note-foot"><span>${fmtAt(n.at)}</span><span class="note-react">${reacts}</span></div>
  </article>`;
}

function renderCanvas() {
  const c = $("canvas");
  const notes = visibleNotes();
  c.className = `memo-canvas is-${state.view}`;
  const z = ZOOMS[state.zoom];
  c.style.transform = state.view === "free" ? `scale(${z})` : "";
  c.style.width = state.view === "free" ? `${100 / z}%` : "";
  $("zoom-label").textContent = `${Math.round(z * 100)}%`;
  const hot = [...notes].sort((a, b) => totalReact(b) - totalReact(a))[0];
  const hotId = hot && totalReact(hot) >= 3 ? hot.id : null;
  c.innerHTML = notes.length
    ? notes.map((n) => noteHtml(n, hotId)).join("")
    : `<p class="memo-empty">아직 붙인 포스트잇이 없어요.<br />위의 '새 포스트잇 추가'로 아이디어를 붙여 보세요!</p>`;
  const ed = $("edit-body");
  if (ed) {
    ed.focus();
    ed.setSelectionRange(ed.value.length, ed.value.length);
  }
}

function render() {
  renderMenu();
  document.querySelectorAll(".memo-seg-btn").forEach((b) => {
    const on = b.dataset.view === state.view;
    b.classList.toggle("is-active", on);
    b.setAttribute("aria-selected", on);
  });
  $("zoom-out").disabled = $("zoom-in").disabled = state.view !== "free";
  $("colors").innerHTML = COLORS.map((c) => `<button type="button" class="mt-color${state.color === c ? " is-on" : ""}" data-color="${c}" style="--nc:${{ yellow: "#fff0b3", pink: "#ffd3e6", purple: "#ddcbfd", blue: "#b9e4ff" }[c]}" aria-label="${{ yellow: "노랑", pink: "분홍", purple: "보라", blue: "파랑" }[c]} 포스트잇"></button>`).join("");
  renderCanvas();
}

// ---------- 추가·수정·삭제 ----------
function freeSpot() {
  const board = $("canvas");
  const w = board.clientWidth / ZOOMS[state.zoom] || 1100;
  const placed = visibleNotes().length;
  const cols = Math.max(1, Math.floor((w - 100) / (NOTE_W + 40)));
  return { x: 50 + (placed % cols) * (NOTE_W + 40) + Math.round(Math.random() * 16), y: 50 + Math.floor(placed / cols) * 250 + Math.round(Math.random() * 16) };
}

function addNote() {
  // 서버는 빈 내용을 받지 않아서, 입력을 마칠 때(finishEdit)까지는 이 화면에만 있는 임시 메모
  const spot = freeSpot();
  const n = {
    id: "tmp",
    board: state.board === "all" ? "mine" : state.board,
    tag: "",
    text: "",
    color: state.color,
    by: { id: me.id, name: me.name },
    at: new Date().toISOString(),
    x: spot.x,
    y: spot.y,
    rot: Math.round((Math.random() * 6 - 3) * 10) / 10,
    react: { fire: [], like: [], heart: [] },
    fresh: true,
  };
  state.data.notes.push(n);
  state.selected = n.id;
  state.editing = n.id;
  render();
}

async function createOnServer(n) {
  const r = await api.post(`/teams/${state.team.id}/memos`, {
    content: packContent(n.tag, n.text).slice(0, 500),
    color: n.color,
    x: n.x,
    y: n.y,
  });
  if (n.board && n.board !== "mine") state.meta.board[r.id] = n.board;
  saveMeta();
  return fromServer(r);
}

async function finishEdit(cancel = false) {
  const id = state.editing;
  if (id == null) return;
  const i = state.data.notes.findIndex((x) => x.id === id);
  const n = state.data.notes[i];
  const body = $("edit-body");
  const tag = $("edit-tag");
  state.editing = null;
  if (!n) return render();
  const text = !cancel && body ? body.value.trim() : n.text;
  const tg = !cancel && body ? (tag?.value ?? "").trim().replace(/^#/, "").replace(/\s+/g, " ") : n.tag;
  delete n.fresh;

  if (id === "tmp") {
    if (cancel || !text) {
      state.data.notes.splice(i, 1);
      return render();
    }
    Object.assign(n, { text, tag: tg });
    render();
    try {
      const saved = await createOnServer(n);
      state.data.notes[state.data.notes.findIndex((x) => x.id === "tmp")] = saved;
      state.selected = saved.id;
      pushUndo(() => removeFromServer(saved, false));
    } catch (err) {
      state.data.notes = state.data.notes.filter((x) => x.id !== "tmp");
      apiErr(err);
    }
    return render();
  }

  if (cancel || (text === n.text && tg === n.tag)) return render();
  const before = { text: n.text, tag: n.tag };
  Object.assign(n, { text: text || n.text, tag: tg });
  render();
  try {
    await api.patch(`/memos/${id}`, { content: packContent(n.tag, n.text).slice(0, 500) });
    pushUndo(async () => {
      Object.assign(n, before);
      await api.patch(`/memos/${id}`, { content: packContent(before.tag, before.text).slice(0, 500) });
    });
  } catch (err) {
    Object.assign(n, before);
    apiErr(err);
  }
  render();
}

async function removeFromServer(n, withToast = true) {
  state.data.notes = state.data.notes.filter((x) => x.id !== n.id);
  if (state.selected === n.id) state.selected = null;
  render();
  try {
    await api.del(`/memos/${n.id}`);
  } catch (err) {
    state.data.notes.push(n);
    render();
    return apiErr(err);
  }
  if (withToast)
    toast.success("메모를 지웠어요", {
      action: "되돌리기",
      onAction: undo,
    });
}

function removeNote(id) {
  const n = state.data.notes.find((x) => x.id === id);
  if (!n) return;
  if (id === "tmp") {
    state.editing = null;
    state.data.notes = state.data.notes.filter((x) => x.id !== "tmp");
    return render();
  }
  pushUndo(async () => {
    const back = await createOnServer(n);
    state.data.notes.push(back);
  });
  removeFromServer(n);
}

async function undo() {
  const fn = state.undo.pop();
  if (!fn) return;
  state.editing = null;
  $("undo").disabled = !state.undo.length;
  try {
    await fn();
  } catch (err) {
    apiErr(err);
  }
  render();
}

function toggleReact(id, k) {
  const n = state.data.notes.find((x) => x.id === id);
  if (!n) return;
  const list = (n.react[k] ??= []);
  const i = list.indexOf(me.id);
  if (i >= 0) list.splice(i, 1);
  else list.push(me.id);
  state.meta.react[id] = n.react; // 반응은 서버에 없어서 이 기기에만 저장
  saveMeta();
  render();
}

// ---------- 이벤트 ----------
const idOf = (el) => (el.dataset.id === "tmp" ? "tmp" : Number(el.dataset.id));
$("add-note").addEventListener("click", () => {
  finishEdit();
  addNote();
});
document.querySelectorAll(".memo-seg-btn").forEach((b) =>
  b.addEventListener("click", () => {
    finishEdit();
    state.view = b.dataset.view;
    localStorage.setItem("adoz_memo_view", state.view);
    render();
  }),
);
$("colors").addEventListener("click", (e) => {
  const b = e.target.closest("[data-color]");
  if (!b) return;
  state.color = b.dataset.color;
  const sel = state.data.notes.find((n) => n.id === state.selected);
  if (sel && state.editing == null && sel.id !== "tmp" && sel.color !== state.color) {
    if (!canEdit(sel)) toast.error("쓴 사람이나 팀장만 색을 바꿀 수 있어요");
    else {
      const prev = sel.color;
      sel.color = state.color;
      api.patch(`/memos/${sel.id}`, { color: sel.color }).then(
        () => pushUndo(async () => {
          sel.color = prev;
          await api.patch(`/memos/${sel.id}`, { color: prev });
        }),
        (err) => {
          sel.color = prev;
          apiErr(err);
          render();
        },
      );
    }
  }
  render();
});
document.querySelectorAll("[data-soon]").forEach((b) => b.addEventListener("click", () => toast.error(`${b.dataset.soon}은(는) 아직 준비 중이에요`)));
$("undo").addEventListener("click", undo);
$("zoom-out").addEventListener("click", () => {
  state.zoom = Math.max(0, state.zoom - 1);
  render();
});
$("zoom-in").addEventListener("click", () => {
  state.zoom = Math.min(ZOOMS.length - 1, state.zoom + 1);
  render();
});

document.addEventListener("click", (e) => {
  const side = e.target.closest(".memo-menu");
  if (side) {
    if (e.target.closest("#new-board")) {
      state.addingBoard = true;
      renderMenu();
      return;
    }
    const b = e.target.closest("[data-board]");
    if (b) {
      finishEdit();
      state.board = b.dataset.board;
      render();
    }
  }
});

const canvas = $("canvas");
canvas.addEventListener("click", (e) => {
  const note = e.target.closest(".note");
  if (e.target.closest("[data-del]")) return removeNote(idOf(note));
  const r = e.target.closest("[data-react]");
  if (r) return toggleReact(idOf(note), r.dataset.react);
  if (!note) {
    if (state.editing != null) finishEdit();
    else if (state.selected != null) {
      state.selected = null;
      renderCanvas();
    }
    return;
  }
  const id = idOf(note);
  if (state.editing != null && state.editing !== id) finishEdit();
  if (state.selected !== id && state.editing == null) {
    state.selected = id;
    renderCanvas();
  }
});
canvas.addEventListener("dblclick", (e) => {
  const note = e.target.closest(".note");
  if (!note || e.target.closest("[data-react],[data-del],a")) return;
  const id = idOf(note);
  const n = state.data.notes.find((x) => x.id === id);
  if (!n || !canEdit(n)) return toast.error("다른 팀원이 붙인 메모는 고칠 수 없어요");
  state.selected = id;
  state.editing = id;
  renderCanvas();
});
canvas.addEventListener("keydown", (e) => {
  if (state.editing == null) return;
  if (e.key === "Escape") finishEdit(true);
  else if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.target.id === "edit-body") {
    e.preventDefault();
    finishEdit();
  }
});

// 자유 보드: 끌어서 옮기기
let drag = null;
canvas.addEventListener("pointerdown", (e) => {
  if (state.view !== "free" || state.editing != null) return;
  const note = e.target.closest(".note");
  if (!note || e.target.closest("button,a,input,textarea")) return;
  const n = state.data.notes.find((x) => x.id === idOf(note));
  if (!n || n.id === "tmp") return;
  drag = { n, el: note, sx: e.clientX, sy: e.clientY, ox: n.x, oy: n.y, moved: false };
  note.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", (e) => {
  if (!drag) return;
  const z = ZOOMS[state.zoom];
  const dx = (e.clientX - drag.sx) / z;
  const dy = (e.clientY - drag.sy) / z;
  if (!drag.moved && Math.hypot(dx, dy) < 4) return;
  if (!drag.moved) {
    drag.moved = true;
    drag.el.classList.add("is-dragging");
  }
  drag.n.x = Math.max(0, Math.round(drag.ox + dx));
  drag.n.y = Math.max(0, Math.round(drag.oy + dy));
  drag.el.style.left = `${drag.n.x}px`;
  drag.el.style.top = `${drag.n.y}px`;
});
const endDrag = () => {
  if (!drag) return;
  const { n, ox, oy, moved } = drag;
  drag.el.classList.remove("is-dragging");
  drag = null;
  if (!moved) return;
  // 드래그가 끝났을 때 한 번만 서버에 보낸다 (위치는 팀원 누구나 바꿀 수 있음)
  const nx = n.x;
  const ny = n.y;
  api.patch(`/memos/${n.id}`, { x: nx, y: ny }).then(
    () => pushUndo(async () => {
      n.x = ox;
      n.y = oy;
      await api.patch(`/memos/${n.id}`, { x: ox, y: oy });
    }),
    (err) => {
      n.x = ox;
      n.y = oy;
      apiErr(err);
      render();
    },
  );
};
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);

// ---------- 시작 ----------
async function init() {
  mountLayout({ menuHtml: '<aside class="side-menu memo-menu" aria-label="메모 보드"></aside>' });
  try {
    const resolved = await resolveTeam();
    if (!resolved) return;
    state.team = await api.get(`/teams/${resolved.current.id}`);
    document.title = `퀵메모 · ${state.team.name} | ADOZ`;
  } catch (err) {
    toast.error(err.message);
    return;
  }
  loadMeta();
  renderHead();
  render();
  renderSummary();
  try {
    await migrateOld();
    await load();
  } catch (err) {
    toast.error(err.message);
  }
  render();
  // 다른 팀원이 붙인 메모는 10초마다 새로 불러와 보여 준다 (입력·드래그 중에는 건너뜀)
  setInterval(async () => {
    if (document.hidden || state.editing != null || drag) return;
    try {
      await load();
      render();
    } catch {
      /* 다음 주기에 다시 */
    }
  }, 10000);
}
init();
