// 이메일 인증 (Figma 04-01 코드 보냄 / 04-02 입력 중 / 04-03 코드 틀림 / 04-04 시간 지남 / 04-05 가입 완료)
// API.md 5.1: register → POST /auth/email-code → 코드 입력 → POST /auth/email-code/verify → login
import { api } from "../api.js";
import { PAGES } from "../config.js";
import { login } from "../session.js";
import { toast } from "../ui.js";
import { takePendingLogin } from "../pending-login.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const email = params.get("email") || "";
const nextParam = params.get("next");
const withNext = (path) => (nextParam ? `${path}?next=${encodeURIComponent(nextParam)}` : path);

const CODE_LEN = 6;
const VALID_SEC = 10 * 60; // 서버: 인증번호 유효 10분 (Figma 예시는 5분)
const RESEND_SEC = 60; // 서버: 재전송 60초 간격
const MAX_TRIES = 5; // 서버: 5번 틀리면 코드 폐기(410)

if (!email) location.replace(PAGES.login);
$("mail").textContent = email;

let leftSec = VALID_SEC;
let resendLeft = RESEND_SEC;
let triesLeft = MAX_TRIES;
let expired = false;
let busy = false;

// ---------- 6칸 입력 ----------
const boxes = $("boxes");
boxes.innerHTML = Array.from(
  { length: CODE_LEN },
  (_, i) => `<input class="code-box" inputmode="numeric" maxlength="1" autocomplete="${i ? "off" : "one-time-code"}" aria-label="${i + 1}번째 숫자" />`,
).join("");
const cells = [...boxes.querySelectorAll("input")];
const getCode = () => cells.map((c) => c.value).join("");

function refresh() {
  const full = getCode().length === CODE_LEN;
  $("submit").classList.toggle("is-inactive", !expired && !full);
  $("submit").textContent = expired ? "새 코드 받기" : "인증하기";
}
function clearError() {
  $("msg").hidden = true;
  boxes.classList.remove("is-error");
}
function showError(text) {
  $("msg").querySelector("span").textContent = text;
  $("msg").hidden = false;
  boxes.classList.add("is-error");
}

cells.forEach((cell, i) => {
  cell.addEventListener("input", () => {
    cell.value = cell.value.replace(/\D/g, "").slice(-1);
    clearError();
    if (cell.value && i < CODE_LEN - 1) cells[i + 1].focus();
    refresh();
  });
  cell.addEventListener("keydown", (e) => {
    if (e.key === "Backspace" && !cell.value && i > 0) cells[i - 1].focus();
    else if (e.key === "ArrowLeft" && i > 0) cells[i - 1].focus();
    else if (e.key === "ArrowRight" && i < CODE_LEN - 1) cells[i + 1].focus();
  });
  cell.addEventListener("focus", () => cell.select());
  cell.addEventListener("paste", (e) => {
    const digits = (e.clipboardData.getData("text") || "").replace(/\D/g, "").slice(0, CODE_LEN);
    if (!digits) return;
    e.preventDefault();
    digits.split("").forEach((d, k) => (cells[k].value = d));
    cells[Math.min(digits.length, CODE_LEN - 1)].focus();
    clearError();
    refresh();
  });
});

// ---------- 타이머 ----------
const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
function renderTimers() {
  $("left").textContent = mmss(leftSec);
  $("left").classList.toggle("is-red", expired);
  const r = $("resend");
  r.disabled = resendLeft > 0;
  r.textContent = resendLeft > 0 ? `코드 다시 보내기 (${resendLeft}초)` : "코드 다시 보내기";
}
function setExpired(message) {
  expired = true;
  boxes.classList.remove("is-error");
  boxes.classList.add("is-expired");
  cells.forEach((c) => (c.disabled = true));
  showError(message ?? "인증 시간이 지났어요. 새 코드를 받아 주세요");
  boxes.classList.remove("is-error");
  refresh();
}
setInterval(() => {
  if (leftSec > 0) leftSec--;
  if (leftSec === 0 && !expired) setExpired();
  if (resendLeft > 0) resendLeft--;
  renderTimers();
}, 1000);

// ---------- 코드 받기 ----------
const sendCode = () => api.post("/auth/email-code", { email }, { auth: false });

async function resend() {
  try {
    await sendCode();
    toast.success("인증 코드를 다시 보냈어요");
  } catch (err) {
    if (err.status !== 429) return toast.error(err.message);
    toast.info("잠시 후 다시 요청해 주세요");
  }
  // 새 코드: 입력·시간·남은 횟수 초기화
  expired = false;
  leftSec = VALID_SEC;
  resendLeft = RESEND_SEC;
  triesLeft = MAX_TRIES;
  boxes.classList.remove("is-expired");
  cells.forEach((c) => {
    c.disabled = false;
    c.value = "";
  });
  $("msg").hidden = true;
  cells[0].focus();
  renderTimers();
  refresh();
}
$("resend").addEventListener("click", resend);

// ---------- 인증 ----------
async function showDone(name) {
  $("view-code").hidden = true;
  $("change-mail").hidden = true;
  $("view-done").hidden = false;
  $("step2").classList.remove("is-current");
  $("step2").classList.add("is-done");
  $("step2").querySelector(".step-num").innerHTML = `<img src="/assets/icons/check.svg" alt="" />`;
  $("line2").classList.add("is-done");
  $("who").textContent = name ? `${name} 님, ` : "";
  // 비밀번호가 없으면(다른 탭에서 온 경우) 로그인 화면으로
  const target = name ? withNext(PAGES.character) : `${PAGES.login}?email=${encodeURIComponent(email)}`;
  if (!name) $("go").textContent = "로그인하러 가기";
  let n = 3;
  const t = setInterval(() => {
    $("count").textContent = --n;
    if (n <= 0) {
      clearInterval(t);
      location.replace(target);
    }
  }, 1000);
  $("go").addEventListener("click", () => {
    clearInterval(t);
    location.replace(target);
  });
}

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (busy) return;
  if (expired) return resend();
  const code = getCode();
  if (code.length < CODE_LEN) return;
  busy = true;
  $("submit").textContent = "확인 중...";
  try {
    await api.post("/auth/email-code/verify", { email, code }, { auth: false });
    const pw = takePendingLogin(email);
    let name = null;
    if (pw) {
      try {
        name = (await login(email, pw)).name; // 인증 직후 바로 로그인
      } catch (err) {
        toast.error(err.message);
      }
    }
    await showDone(name);
  } catch (err) {
    busy = false;
    refresh();
    if (err.status === 400) {
      triesLeft = Math.max(0, triesLeft - 1);
      showError(`인증 코드가 맞지 않아요. 다시 확인해 주세요 (남은 횟수 ${triesLeft}번)`);
      cells[CODE_LEN - 1].focus();
    } else if (err.status === 410) {
      setExpired(err.message); // 만료 또는 5번 오답 → 새 코드 받기
    } else toast.error(err.message);
    return;
  }
  busy = false;
});

// 로그인 403으로 온 경우(send=1)에는 아직 코드를 안 보냈으므로 여기서 보냄
if (params.get("send")) sendCode().catch((err) => err.status !== 429 && toast.error(err.message));
renderTimers();
refresh();
cells[0].focus();
