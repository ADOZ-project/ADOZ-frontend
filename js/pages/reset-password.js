// 비밀번호 찾기 (Figma에 화면 없음 → 로그인 카드 스타일로 임시 구현, DESIGN_REQUESTS.md)
// API.md 5.1: POST /auth/password-reset → POST /auth/password-reset/confirm (코드 확인 + 새 비밀번호가 한 번의 호출)
import { api } from "../api.js";
import { PAGES } from "../config.js";
import { toast } from "../ui.js";

const $ = (id) => document.getElementById(id);
const COOLDOWN_SEC = 60;
let email = "";
let timer = null;

function showMsg(id, text, boxId) {
  const el = $(id);
  el.querySelector("span").textContent = text;
  el.hidden = false;
  if (boxId) $(boxId).classList.add("is-error");
}
function clearMsgs() {
  ["msg-email", "msg-reset"].forEach((id) => ($(id).hidden = true));
  document.querySelectorAll(".input-box.is-error").forEach((b) => b.classList.remove("is-error"));
}
const setBusy = (btn, on, label) => {
  btn.disabled = on;
  btn.textContent = on ? "잠시만요..." : label;
};

// 재전송 60초 쿨다운 (API.md: 429면 남은 시간 뒤에 다시)
function startCooldown(sec = COOLDOWN_SEC) {
  const btn = $("resend");
  clearInterval(timer);
  let left = sec;
  btn.disabled = true;
  const tick = () => {
    btn.textContent = left > 0 ? `인증번호 다시 받기 (${left}초)` : "인증번호 다시 받기";
    if (left-- <= 0) {
      clearInterval(timer);
      btn.disabled = false;
    }
  };
  tick();
  timer = setInterval(tick, 1000);
}

function goStep2() {
  $("form-email").hidden = true;
  $("form-reset").hidden = false;
  $("resend").hidden = false;
  $("resend-sep").hidden = false;
  $("sub").textContent = "메일로 받은 인증번호와 새 비밀번호를 입력해 주세요";
  // 가입 여부를 단정하지 않는 문구 (API.md)
  $("msg-sent").querySelector("span").textContent =
    `${email}이(가) 가입된 이메일이면 인증번호를 보냈어요. 10분 안에 입력해 주세요. 메일이 없으면 스팸함도 확인해 주세요.`;
  startCooldown();
  $("code").focus();
}

async function requestCode() {
  await api.post("/auth/password-reset", { email }, { auth: false });
}

$("form-email").addEventListener("submit", async (e) => {
  e.preventDefault();
  clearMsgs();
  email = $("email").value.trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) return showMsg("msg-email", "이메일 형식을 확인해 주세요", "email-box");
  setBusy($("send"), true);
  try {
    await requestCode();
    goStep2();
  } catch (err) {
    if (err.status === 429) showMsg("msg-email", "잠시 후 다시 요청해 주세요 (1분에 한 번만 보낼 수 있어요)", "email-box");
    else if (err.status === 422) showMsg("msg-email", "이메일 형식을 확인해 주세요", "email-box");
    else toast.error(err.message);
  } finally {
    setBusy($("send"), false, "인증번호 받기");
  }
});

$("resend").addEventListener("click", async () => {
  clearMsgs();
  try {
    await requestCode();
    toast.success("인증번호를 다시 보냈어요");
    $("code").value = "";
    startCooldown();
  } catch (err) {
    if (err.status === 429) {
      toast.info("잠시 후 다시 요청해 주세요");
      startCooldown();
    } else toast.error(err.message);
  }
});

$("form-reset").addEventListener("submit", async (e) => {
  e.preventDefault();
  clearMsgs();
  const code = $("code").value.trim();
  const pw = $("pw").value;
  if (!/^\d{4,10}$/.test(code)) return showMsg("msg-reset", "인증번호는 숫자 6자리예요", "code-box");
  if (pw.length < 8) return showMsg("msg-reset", "비밀번호는 8자 이상이어야 해요", "pw-box");
  if (pw !== $("pw2").value) return showMsg("msg-reset", "비밀번호가 서로 달라요", "pw2-box");
  setBusy($("change"), true);
  try {
    await api.post("/auth/password-reset/confirm", { email, code, new_password: pw }, { auth: false });
    toast.success("비밀번호를 바꿨어요. 새 비밀번호로 로그인해 주세요");
    setTimeout(() => location.replace(`${PAGES.login}?email=${encodeURIComponent(email)}`), 900);
  } catch (err) {
    setBusy($("change"), false, "비밀번호 변경하기");
    if (err.status === 400) {
      showMsg("msg-reset", "인증번호가 맞지 않아요", "code-box");
      $("code").select();
    } else if (err.status === 410) {
      // 만료 또는 5번 오답 → 새 코드 받기 유도
      showMsg("msg-reset", `${err.message}`, "code-box");
      $("resend").focus();
    } else if (err.status === 422) showMsg("msg-reset", "새 비밀번호는 8자 이상으로 입력해 주세요", "pw-box");
    else toast.error(err.message);
  }
});

$("email").focus();
