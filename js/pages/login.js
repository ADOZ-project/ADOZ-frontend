// 로그인 (Figma 01-01 기본 / 01-02 로그인 중 / 01-03 불일치, 03-08 가입된 이메일로 이동)
import { login, loginWithGoogle, isLoggedIn, safeNext } from "../session.js";
import { mountGoogleButton } from "../google-login.js";
import { PAGES } from "../config.js";
import { toast } from "../ui.js";
import { keepPendingLogin } from "../pending-login.js";

if (isLoggedIn()) location.replace(safeNext());

const $ = (id) => document.getElementById(id);
const card = $("card");
const form = $("form");
const email = $("email");
const password = $("password");
const submit = $("submit");
const msg = $("msg");

function showError(text) {
  msg.querySelector("span").textContent = text;
  msg.hidden = false;
  $("password-box").classList.add("is-error");
}
function clearError() {
  msg.hidden = true;
  $("password-box").classList.remove("is-error");
}

function setLoading(on) {
  card.classList.toggle("is-loading", on);
  submit.disabled = on;
  email.readOnly = on;
  password.readOnly = on;
  submit.innerHTML = on
    ? `<img class="spinner" src="/assets/icons/spinner.svg" alt="" />로그인 중...`
    : "로그인";
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearError();
  if (!email.value.trim() || !password.value) {
    showError("이메일과 비밀번호를 입력해 주세요");
    (email.value.trim() ? password : email).focus();
    return;
  }
  setLoading(true);
  try {
    await login(email.value.trim(), password.value);
    location.replace(safeNext());
  } catch (err) {
    setLoading(false);
    if (err.status === 403) {
      // 이메일 인증이 필요한 계정 → 인증번호 입력 화면 (API.md 5.1)
      keepPendingLogin(email.value.trim(), password.value);
      const next = params.get("next");
      location.href = `${PAGES.verifyEmail}?email=${encodeURIComponent(email.value.trim())}&send=1${next ? `&next=${encodeURIComponent(next)}` : ""}`;
      return;
    }
    if (err.status === 401) {
      showError("이메일 또는 비밀번호가 맞지 않아요");
      password.select();
    } else {
      toast.error(err.message);
    }
  }
});

[email, password].forEach((el) => el.addEventListener("input", clearError));

// 회원가입에서 "이미 가입된 이메일 → 로그인하기"로 온 경우 (03-08)
const params = new URLSearchParams(location.search);
if (params.get("email")) {
  email.value = params.get("email");
  password.focus();
  if (params.get("exists")) toast.info("이미 가입된 계정이에요. 비밀번호를 입력해 로그인해 주세요");
} else {
  email.focus();
}

// 구글 로그인 (API.md 5.1). 처음 가입한 계정이면 팀 시작하기(07-02)로
mountGoogleButton($("google-btn"), {
  onToken: async (idToken) => {
    setLoading(true);
    try {
      const { isNew } = await loginWithGoogle(idToken);
      if (isNew) {
        const n = params.get("next");
        location.replace(`${PAGES.character}?src=google${n ? `&next=${encodeURIComponent(n)}` : ""}`);
      } else location.replace(safeNext());
    } catch (err) {
      setLoading(false);
      toast.error(err.message);
    }
  },
  onError: (m) => toast.error(m),
});

// API가 아직 없는 기능 (애플 로그인은 서버가 501, 추후 지원)
document.querySelectorAll("[data-todo]").forEach((btn) =>
  btn.addEventListener("click", () => toast.info("아직 준비 중인 기능이에요")),
);

// 초대 링크 등에서 ?next=로 왔으면 회원가입으로 가도 이어지게
const nextParam = params.get("next");
if (nextParam) document.querySelector("a.signup").href += `?next=${encodeURIComponent(nextParam)}`;
