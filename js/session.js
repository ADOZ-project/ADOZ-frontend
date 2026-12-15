// 로그인 세션: 토큰 + 내 정보 (API.md 5.1)
import { api, setToken, clearToken, getToken } from "./api.js";
import { PAGES } from "./config.js";

const USER_KEY = "adoz_user";

export const getUser = () => {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY));
  } catch {
    return null;
  }
};
// 서버의 display_name(팀원에게 보이는 이름)이 있으면 그 이름을 name으로 써서 모든 화면에 바로 반영
const setUser = (user) => localStorage.setItem(USER_KEY, JSON.stringify(user?.display_name ? { ...user, name: user.display_name } : user));

// 로그인 → 토큰 저장 → GET /me (login 응답엔 사용자 정보가 없음)
export async function login(email, password) {
  const { access_token } = await api.post("/auth/login", { email, password }, { auth: false });
  setToken(access_token);
  const me = await api.get("/me");
  setUser(me);
  return me;
}

// 구글 로그인: 구글이 준 ID 토큰 → POST /auth/oauth/google → 토큰 저장 → GET /me (API.md 5.1)
// 처음 보는 구글 계정이면 서버가 가입시키고 is_new: true
export async function loginWithGoogle(idToken) {
  const { access_token, is_new } = await api.post("/auth/oauth/google", { id_token: idToken }, { auth: false });
  setToken(access_token);
  const me = await api.get("/me");
  setUser(me);
  return { me, isNew: !!is_new };
}

// 내 정보 새로고침 (이름이 바뀌었을 수 있으니 화면 진입 시 호출)
export async function refreshMe() {
  const me = await api.get("/me");
  setUser(me);
  return me;
}

export function logout() {
  clearToken();
  localStorage.removeItem(USER_KEY);
  location.replace(PAGES.login);
}

export const isLoggedIn = () => !!getToken();

// ?next= 값이 우리 사이트 안의 경로일 때만 사용 (다른 사이트로 튕기는 것 방지)
export function safeNext(fallback = PAGES.main) {
  const next = new URLSearchParams(location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

// 이름 바꾸기 (PATCH /me display_name, 1~20자)
export async function updateName(name) {
  const me = await api.patch("/me", { display_name: name });
  setUser(me);
  return me;
}
