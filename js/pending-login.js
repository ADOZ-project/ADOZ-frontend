// 이메일 인증을 마치고 바로 로그인하기 위해 비밀번호를 탭이 닫힐 때까지만 잠깐 보관 (sessionStorage)
const KEY = "adoz_pending_login";

export function keepPendingLogin(email, password) {
  sessionStorage.setItem(KEY, JSON.stringify({ email: email.toLowerCase(), password }));
}

// 같은 이메일일 때만 비밀번호를 돌려줌. keep=true면 지우지 않음
export function takePendingLogin(email, keep = false) {
  try {
    const d = JSON.parse(sessionStorage.getItem(KEY) || "null");
    if (!d || d.email !== email.toLowerCase()) return null;
    if (!keep) sessionStorage.removeItem(KEY);
    return d.password;
  } catch {
    return null;
  }
}
