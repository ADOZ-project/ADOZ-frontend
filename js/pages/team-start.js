// 07-02 팀 시작하기: 새 팀 만들기(POST /teams) / 초대 코드로 들어가기(POST /teams/join)
import { api, requireLogin } from "../api.js";
import { mountReceivedInvites } from "../received-invites.js";
import { getUser } from "../session.js";
import { PAGES } from "../config.js";
import { toast } from "../ui.js";
import { characterHtml, normalizeCode, projectUrl, setLastTeamId } from "../team.js";
import { escapeHtml } from "../common.js";

requireLogin();

const $ = (id) => document.getElementById(id);
const ERROR_ICON = `<img src="/assets/icons/error.svg" alt="" />`;

const me = getUser();
if (me) $("me-avatar").innerHTML = characterHtml({ user_id: me.id });

function setMsg(el, text) {
  el.className = "field-msg" + (text ? " is-error" : "");
  el.innerHTML = text ? ERROR_ICON + escapeHtml(text) : "";
}

function setBusy(btn, on, label) {
  btn.disabled = on;
  btn.innerHTML = on ? `<img class="spinner" src="/assets/icons/spinner.svg" alt="" />${label}` : btn.dataset.label;
}
document.querySelectorAll(".auth-btn").forEach((b) => (b.dataset.label = b.textContent));

// ---------- 새 팀 만들기 ----------
const nameInput = $("team-name");
nameInput.addEventListener("input", () => {
  $("name-box").classList.remove("is-error");
  setMsg($("name-msg"), "");
});

$("create-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = nameInput.value.trim();
  if (!name) {
    $("name-box").classList.add("is-error");
    setMsg($("name-msg"), "팀 이름을 입력해 주세요");
    nameInput.focus();
    return;
  }
  const btn = $("create-btn");
  setBusy(btn, true, "만드는 중...");
  try {
    const team = await api.post("/teams", { name });
    setLastTeamId(team.id);
    // Figma 13 "새 프로젝트 생성 및 팀원 초대": 만들고 바로 초대 모달
    location.href = projectUrl(team.id, { invite: 1 });
  } catch (err) {
    setBusy(btn, false);
    if (err.status === 422) {
      $("name-box").classList.add("is-error");
      setMsg($("name-msg"), "팀 이름은 100자까지 쓸 수 있어요");
    } else {
      toast.error(err.message);
    }
  }
});

// ---------- 6자리 코드 ----------
const boxesEl = $("code-boxes");
boxesEl.innerHTML = Array.from(
  { length: 6 },
  (_, i) => `<input class="code-box" type="text" inputmode="text" maxlength="1" autocomplete="off"
              autocapitalize="characters" spellcheck="false" aria-label="${i + 1}번째 글자" />`,
).join("");
const boxes = [...boxesEl.querySelectorAll(".code-box")];
const codeValue = () => boxes.map((b) => b.value).join("");

function clearCodeError() {
  boxesEl.classList.remove("is-error");
  setMsg($("code-msg"), "");
}

// 여러 글자를 한 번에 채우기 (붙여넣기·자동완성)
function fillFrom(index, text) {
  const chars = normalizeCode(text).replace(/[^A-Z0-9]/g, "").split("");
  let i = index;
  for (const ch of chars) {
    if (i >= boxes.length) break;
    boxes[i++].value = ch;
  }
  boxes[Math.min(i, boxes.length - 1)].focus();
}

boxes.forEach((box, i) => {
  box.addEventListener("input", () => {
    clearCodeError();
    const v = box.value;
    if (v.length > 1) {
      box.value = "";
      fillFrom(i, v);
      return;
    }
    box.value = normalizeCode(v).replace(/[^A-Z0-9]/g, "");
    if (box.value && i < boxes.length - 1) boxes[i + 1].focus();
  });
  box.addEventListener("keydown", (e) => {
    if (e.key === "Backspace" && !box.value && i > 0) {
      boxes[i - 1].value = "";
      boxes[i - 1].focus();
      e.preventDefault();
    } else if (e.key === "ArrowLeft" && i > 0) boxes[i - 1].focus();
    else if (e.key === "ArrowRight" && i < boxes.length - 1) boxes[i + 1].focus();
  });
  box.addEventListener("paste", (e) => {
    e.preventDefault();
    clearCodeError();
    fillFrom(i, e.clipboardData.getData("text"));
  });
  box.addEventListener("focus", () => box.select());
});

function showCodeError(text) {
  boxesEl.classList.add("is-error");
  setMsg($("code-msg"), text);
}

$("join-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const code = codeValue();
  if (code.length < 6) {
    showCodeError("6자리 코드를 모두 입력해 주세요");
    boxes[code.length]?.focus();
    return;
  }
  const btn = $("join-btn");
  setBusy(btn, true, "들어가는 중...");
  try {
    const team = await api.post("/teams/join", { invite_code: code });
    setLastTeamId(team.id);
    location.href = `${PAGES.teamJoined}?team=${team.id}`;
  } catch (err) {
    setBusy(btn, false);
    if (err.status === 404) showCodeError("초대 코드가 올바르지 않아요. 다시 확인해 주세요");
    else if (err.status === 409) {
      toast.info("이미 참여한 팀이에요");
      // 409엔 팀 id가 없어서 내 팀 목록에서 코드로 찾음
      const teams = await api.get("/teams").catch(() => []);
      const team = teams.find((t) => t.invite_code === code);
      if (team) setTimeout(() => (location.href = projectUrl(team.id)), 900);
    } else toast.error(err.message);
  }
});

// ?code= 로 들어오면 코드 칸 채우기 (초대 링크 → "초대 코드로 들어가기")
const preset = new URLSearchParams(location.search).get("code");
if (preset) fillFrom(0, preset);

// 받은 초대 (사용자 검색으로 초대받은 경우, API.md 5.4)
mountReceivedInvites(document.getElementById("recv-invites"));
