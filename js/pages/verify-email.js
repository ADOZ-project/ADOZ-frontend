// 가입 이메일 인증 (Figma 04는 호출 제한으로 못 봄 → 로그인 카드 스타일로 임시 구현, DESIGN_REQUESTS.md)
// API.md 5.1: register → POST /auth/email-code → 코드 입력 → POST /auth/email-code/verify → login
import { api } from "../api.js";
import { PAGES } from "../config.js";
import { login, safeNext } from "../session.js";
import { toast } from "../ui.js";
import { takePendingLogin } from "../pending-login.js";

// 캐릭터 고르기(06) 다음에 ?next= 로 이어 가도록 전달
const nextParam = new URLSearchParams(location.search).get("next");
const withNext = (path) => (nextParam ? `${path}?next=${encodeURIComponent(nextParam)}` : path);

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const email = params.get("email") || "";
const COOLDOWN_SEC = 60;
let timer = null;

if (!email) location.replace(PAGES.login);

$("msg-sent").querySelector("span").textContent =
  `${email}(으)로 인증번호를 보냈어요. 10분 안에 입력해 주세요. 메일이 없으면 스팸함도 확인해 주세요.`;

function showError(text) {
  $("msg").querySelector("span").textContent = text;
  $("msg").hidden = false;
  $("code-box").classList.add("is-error");
}
const clearError = () => {
  $("msg").hidden = true;
  $("code-box").classList.remove("is-error");
};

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

const sendCode = () => api.post("/auth/email-code", { email }, { auth: false });

// 인증 후 바로 로그인: 가입·로그인 화면에서 잠깐 들고 온 비밀번호를 쓴다. 없으면 로그인 화면으로
async function finish() {
  const pw = takePendingLogin(email);
  if (!pw) {
    toast.success("이메일 인증을 마쳤어요. 로그인해 주세요");
    setTimeout(() => location.replace(`${PAGES.login}?email=${encodeURIComponent(email)}`), 900);
    return;
  }
  try {
    await login(email, pw);
    location.replace(withNext(PAGES.character));
  } catch (err) {
    toast.error(err.message);
    location.replace(`${PAGES.login}?email=${encodeURIComponent(email)}`);
  }
}

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  clearError();
  const code = $("code").value.trim();
  if (!/^\d{4,10}$/.test(code)) return showError("인증번호는 숫자 6자리예요");
  const btn = $("submit");
  btn.disabled = true;
  btn.textContent = "확인 중...";
  try {
    await api.post("/auth/email-code/verify", { email, code }, { auth: false });
    await finish();
  } catch (err) {
    btn.disabled = false;
    btn.textContent = "인증하기";
    if (err.status === 400) {
      showError("인증번호가 맞지 않아요");
      $("code").select();
    } else if (err.status === 410) {
      showError(err.message); // 만료 또는 5번 오답 → 새 코드 받기
      $("resend").focus();
    } else toast.error(err.message);
  }
});

$("resend").addEventListener("click", async () => {
  clearError();
  try {
    await sendCode();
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

// 서버가 인증을 필수로 켜지 않았으면 인증 없이도 로그인된다
$("later").addEventListener("click", async () => {
  const pw = takePendingLogin(email, true);
  if (!pw) return location.replace(PAGES.login);
  try {
    await login(email, pw);
    location.replace(withNext(PAGES.character));
  } catch (err) {
    toast.info(err.status === 403 ? "이메일 인증을 마쳐야 로그인할 수 있어요" : err.message);
  }
});

// 로그인 403으로 온 경우(send=1)에는 아직 코드를 안 보냈으므로 여기서 보냄
if (params.get("send")) {
  sendCode().catch((err) => err.status !== 429 && toast.error(err.message));
}
startCooldown();
$("code").focus();
