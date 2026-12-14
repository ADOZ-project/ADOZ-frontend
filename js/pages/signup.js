// 회원가입 (Figma 03-01 ~ 03-08, 11-02 나가기 확인)
import { api } from "../api.js";
import { login, isLoggedIn, safeNext } from "../session.js";
import { PAGES } from "../config.js";
import { keepPendingLogin } from "../pending-login.js";
import { toast, confirmModal } from "../ui.js";
import { escapeHtml } from "../common.js";

if (isLoggedIn()) location.replace(safeNext());

// 초대 링크 등에서 ?next=로 왔으면 로그인으로 가도 이어지게
const nextRaw = new URLSearchParams(location.search).get("next");
const nextQuery = nextRaw ? `&next=${encodeURIComponent(nextRaw)}` : "";
if (nextRaw) document.querySelector(".auth-footer-link").href += `?next=${encodeURIComponent(nextRaw)}`;

const $ = (id) => document.getElementById(id);
const form = $("form");
const submit = $("submit");
const inputs = { name: $("name"), email: $("email"), password: $("password"), confirm: $("confirm") };
const agree = $("agree");
const agreeMsg = $("agree-msg");
const rules = $("rules");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const touched = new Set(); // 한 번이라도 입력하고 벗어난 칸만 오류 표시
let duplicateEmail = null; // 이미 가입된 이메일 (03-07)

const passwordChecks = (v) => ({
  letter: /[A-Za-z]/.test(v),
  number: /\d/.test(v),
  length: v.length >= 8,
});

// 칸별 검사 → { ok, error, success }
function check(key) {
  const v = key === "password" || key === "confirm" ? inputs[key].value : inputs[key].value.trim();
  switch (key) {
    case "name":
      return v ? { ok: true } : { ok: false, error: "이름을 입력해 주세요" };
    case "email":
      if (!v) return { ok: false, error: "이메일을 입력해 주세요" };
      if (!EMAIL_RE.test(v)) return { ok: false, error: "이메일 형식이 올바르지 않아요" };
      if (duplicateEmail && v.toLowerCase() === duplicateEmail) return { ok: false, error: "duplicate" };
      return { ok: true, valid: true };
    case "password": {
      if (!v) return { ok: false, error: "비밀번호를 입력해 주세요" };
      const c = passwordChecks(v);
      if (!c.length) return { ok: false, error: "8자 이상 입력해 주세요" };
      if (!c.letter) return { ok: false, error: "영문을 포함해 주세요" };
      if (!c.number) return { ok: false, error: "숫자를 포함해 주세요" };
      return { ok: true };
    }
    case "confirm":
      if (!v) return { ok: false, error: "비밀번호를 한 번 더 입력해 주세요" };
      if (v !== inputs.password.value) return { ok: false, error: "비밀번호가 일치하지 않아요" };
      return { ok: true, valid: true, success: "비밀번호가 일치해요" };
  }
}

function render(key, force = false) {
  const field = document.querySelector(`[data-field="${key}"]`);
  const box = field.querySelector(".input-box");
  const msg = field.querySelector(".field-msg");
  const r = check(key);
  const show = force || touched.has(key);

  box.classList.toggle("is-error", show && !r.ok);
  box.classList.toggle("is-valid", !!r.valid && r.ok);

  if (show && !r.ok) {
    msg.className = "field-msg is-error";
    msg.innerHTML =
      `<img src="/assets/icons/error.svg" alt="" />` +
      (r.error === "duplicate"
        ? `이미 가입된 이메일이에요 <a href="/pages/login.html?email=${encodeURIComponent(inputs.email.value.trim())}&exists=1${nextQuery}" data-skip-leave>로그인하기</a>`
        : escapeHtml(r.error));
    msg.hidden = false;
  } else if (r.ok && r.success) {
    msg.className = "field-msg is-success";
    msg.textContent = r.success;
    msg.hidden = false;
  } else {
    msg.hidden = true;
  }
  return r.ok;
}

function renderRules() {
  const v = inputs.password.value;
  rules.hidden = !v;
  const c = passwordChecks(v);
  rules.querySelectorAll("[data-rule]").forEach((el) => el.classList.toggle("is-fail", !c[el.dataset.rule]));
}

function renderAgree(force = false) {
  const bad = !agree.checked && (force || touched.has("agree"));
  agree.classList.toggle("is-error", bad);
  agreeMsg.hidden = !bad;
  if (bad) agreeMsg.innerHTML = `<img src="/assets/icons/error.svg" alt="" />약관에 동의해야 가입할 수 있어요`;
}

const allOk = () => Object.keys(inputs).every((k) => check(k).ok) && agree.checked;
// 03-01: 다 채우기 전엔 회색 / 03-03: 빈 칸으로 눌러 오류가 보이는 동안은 파란색 유지
let showingSubmitErrors = false;
const updateButton = () => submit.classList.toggle("is-inactive", !allOk() && !showingSubmitErrors);

// 입력 중: 이미 오류가 보이는 칸은 바로 갱신, 비밀번호 조건·확인은 실시간
Object.entries(inputs).forEach(([key, el]) => {
  el.addEventListener("input", () => {
    showingSubmitErrors = false;
    if (key === "password") {
      renderRules();
      if (inputs.confirm.value) render("confirm", true);
    }
    if (key === "confirm" && el.value) touched.add("confirm");
    render(key);
    updateButton();
  });
  el.addEventListener("blur", () => {
    if (el.value) touched.add(key);
    render(key);
  });
});
agree.addEventListener("change", () => {
  showingSubmitErrors = false;
  touched.add("agree");
  renderAgree();
  updateButton();
});

// 비밀번호 보기
document.querySelectorAll("[data-eye]").forEach((btn) =>
  btn.addEventListener("click", () => {
    const input = inputs[btn.dataset.eye];
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    btn.setAttribute("aria-pressed", String(show));
  }),
);

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  // 03-03: 다 채우지 않고 누르면 모든 오류 표시
  const results = Object.keys(inputs).map((k) => [k, render(k, true)]);
  renderAgree(true);
  const firstBad = results.find(([, ok]) => !ok)?.[0];
  if (firstBad || !agree.checked) {
    showingSubmitErrors = true;
    updateButton();
    return (firstBad ? inputs[firstBad] : agree).focus();
  }

  const body = {
    name: inputs.name.value.trim(),
    email: inputs.email.value.trim(),
    password: inputs.password.value,
  };
  submit.disabled = true;
  try {
    await api.post("/auth/register", body, { auth: false });
    leaving = true;
    // 가입 → 이메일 인증번호 발송 → 인증(04) → 로그인 → 07-02 팀 시작하기 (캐릭터 06은 API 연결 전이라 건너뜀)
    keepPendingLogin(body.email, body.password);
    // 발송에 실패해도 인증 화면의 '다시 받기'로 이어갈 수 있으니 가입은 성공으로 처리
    await api.post("/auth/email-code", { email: body.email }, { auth: false }).catch(() => {});
    location.replace(`${PAGES.verifyEmail}?email=${encodeURIComponent(body.email)}${nextQuery}`);
  } catch (err) {
    submit.disabled = false;
    if (err.status === 409) {
      duplicateEmail = body.email.toLowerCase();
      render("email", true);
      updateButton();
      inputs.email.focus();
    } else if (err.status === 422 && Object.keys(err.fields).length) {
      toast.error("입력한 내용을 다시 확인해 주세요");
      Object.keys(err.fields).forEach((k) => k in inputs && render(k, true));
    } else {
      toast.error(err.message);
    }
  }
});

// 11-02: 작성 중에 다른 화면으로 가면 확인
let leaving = false;
const isDirty = () => Object.values(inputs).some((el) => el.value) || agree.checked;
document.addEventListener("click", async (e) => {
  const a = e.target.closest("a[href]");
  if (!a || a.hasAttribute("data-skip-leave") || leaving || !isDirty()) return;
  e.preventDefault();
  const ok = await confirmModal({
    title: "작성 중인 내용이 사라져요",
    description: "지금 나가면 입력한 정보가 저장되지 않아요.\n정말 나갈까요?",
    confirmText: "나가기",
    danger: true,
  });
  if (ok) {
    leaving = true;
    location.href = a.href;
  }
});

document.querySelectorAll("[data-todo]").forEach((btn) =>
  btn.addEventListener("click", () => toast.info("아직 준비 중인 기능이에요")),
);

inputs.name.focus();
