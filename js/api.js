// fetch 래퍼: 토큰, 타임아웃, 에러 처리 (API.md 1.2, 1.4)
import { API_BASE_URL, TIMEOUT_DEFAULT_MS, PAGES } from "./config.js";
import { collectCharacters } from "./characters.js";
import { filenameFromDisposition, saveBlob } from "./common.js";

const TOKEN_KEY = "adoz_token";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

// 로그인 안 했으면 로그인 화면으로 (로그인이 필요한 페이지 맨 위에서 호출)
export function requireLogin() {
  if (!getToken()) {
    goLogin();
    return false;
  }
  return true;
}

function goLogin() {
  const next = encodeURIComponent(location.pathname + location.search);
  location.replace(`${PAGES.login}?next=${next}`);
}

// API 에러. message는 화면에 그대로 보여줄 수 있는 문장
export class ApiError extends Error {
  constructor(status, detail) {
    super(detailToMessage(status, detail));
    this.status = status;
    this.detail = detail;
    // 회의록 확정 409: {message, task_ids}
    this.taskIds = detail && typeof detail === "object" && !Array.isArray(detail)
      ? detail.task_ids ?? [] : [];
    // 422: 필드명 → 메시지
    this.fields = Array.isArray(detail)
      ? Object.fromEntries(detail.map((e) => [e.loc?.[e.loc.length - 1], e.msg]))
      : {};
  }
}

// detail: 문자열 / 422는 배열 / 회의록 확정 409는 객체
function detailToMessage(status, detail) {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return "입력한 내용을 다시 확인해 주세요.";
  if (detail && typeof detail === "object" && detail.message) return detail.message;
  if (status === 0) return "서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.";
  if (status === 408) return "응답이 너무 오래 걸려요. 잠시 후 다시 시도해 주세요.";
  if (status >= 500) return "서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.";
  return "요청을 처리하지 못했어요. 다시 시도해 주세요.";
}

/**
 * 공통 요청
 * @param {string} path  "/teams" 처럼 API 경로
 * @param {object} opts  method, body(JSON 또는 FormData), query, timeout, raw(응답을 그대로 반환), auth
 */
export async function request(path, opts = {}) {
  const { method = "GET", body, query, timeout = TIMEOUT_DEFAULT_MS, raw = false, auth = true } = opts;

  const url = new URL(API_BASE_URL + path);
  if (query) {
    Object.entries(query).forEach(([k, v]) => {
      if (v !== undefined && v !== null) url.searchParams.set(k, v);
    });
  }

  const headers = {};
  const token = getToken();
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  let payload;
  if (body instanceof FormData) {
    payload = body; // Content-Type은 브라우저가 boundary 포함해서 설정
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  let res;
  try {
    res = await fetch(url, { method, headers, body: payload, signal: controller.signal });
  } catch (e) {
    throw new ApiError(e.name === "AbortError" ? 408 : 0, null);
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 401 && auth) {
    clearToken();
    goLogin();
    throw new ApiError(401, "로그인이 필요해요.");
  }

  if (!res.ok) {
    let detail = null;
    try {
      detail = (await res.json()).detail;
    } catch {
      /* 본문이 JSON이 아님 */
    }
    throw new ApiError(res.status, detail);
  }

  if (raw) return res;
  if (res.status === 204) return null;
  const json = await res.json();
  useDisplayName(json); // 바꾼 이름(display_name)을 name 자리에 반영
  saveNames();
  collectCharacters(json); // 서버에 저장된 캐릭터를 아바타에 반영
  return json;
}

// 서버는 name(가입 이름)과 display_name(바꾼 이름)을 따로 준다.
// ① display_name이 있는 사람 객체는 name을 display_name으로 바꾸고, user_id별로 기억해 둔다
// ② 기여도·할 일처럼 display_name 없이 user_id + name만 주는 응답도 기억해 둔 이름으로 바꾼다
const NAMES_KEY = "adoz_display_names";
let displayNames = {};
try {
  displayNames = JSON.parse(localStorage.getItem(NAMES_KEY)) || {};
} catch {
  displayNames = {};
}
let namesDirty = false;
function useDisplayName(v) {
  if (Array.isArray(v)) v.forEach(useDisplayName);
  else if (v && typeof v === "object") {
    const id = v.user_id ?? (typeof v.email === "string" ? v.id : undefined);
    if (id != null && typeof v.name === "string") {
      if (typeof v.display_name === "string" && v.display_name) {
        if (displayNames[id] !== v.display_name) {
          displayNames[id] = v.display_name;
          namesDirty = true;
        }
        v.name = v.display_name;
      } else if (v.display_name === null && displayNames[id]) {
        delete displayNames[id]; // 이름을 되돌린 경우
        namesDirty = true;
      } else if (displayNames[id]) v.name = displayNames[id];
    }
    Object.values(v).forEach((x) => x && typeof x === "object" && useDisplayName(x));
  }
}
function saveNames() {
  if (namesDirty) localStorage.setItem(NAMES_KEY, JSON.stringify(displayNames));
  namesDirty = false;
}

export const api = {
  get: (path, query, opts) => request(path, { ...opts, query }),
  post: (path, body, opts) => request(path, { ...opts, method: "POST", body }),
  put: (path, body, opts) => request(path, { ...opts, method: "PUT", body }),
  patch: (path, body, opts) => request(path, { ...opts, method: "PATCH", body }),
  del: (path, opts) => request(path, { ...opts, method: "DELETE" }),
  upload: (path, file, opts) => {
    const fd = new FormData();
    fd.append("file", file);
    return request(path, { ...opts, method: "POST", body: fd });
  },
  // 진행률·취소가 필요한 업로드 (fetch는 업로드 진행률을 못 줘서 XHR). abort()로 취소하면 reject(AbortError 상태 499)
  uploadWithProgress: (path, file, { onProgress, timeout = 60000 } = {}) => {
    const xhr = new XMLHttpRequest();
    const done = new Promise((resolve, reject) => {
      xhr.open("POST", API_BASE_URL + path);
      const token = getToken();
      if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      xhr.timeout = timeout;
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
      xhr.onload = () => {
        let json = null;
        try {
          json = JSON.parse(xhr.responseText);
        } catch {
          /* JSON이 아님 */
        }
        if (xhr.status === 401) {
          clearToken();
          goLogin();
          return reject(new ApiError(401, "로그인이 필요해요."));
        }
        if (xhr.status >= 200 && xhr.status < 300) return resolve(json);
        reject(new ApiError(xhr.status, json?.detail ?? null));
      };
      xhr.onerror = () => reject(new ApiError(0, null));
      xhr.ontimeout = () => reject(new ApiError(408, null));
      xhr.onabort = () => reject(Object.assign(new ApiError(499, "취소했어요."), { aborted: true }));
      const fd = new FormData();
      fd.append("file", file);
      xhr.send(fd);
    });
    return { promise: done, abort: () => xhr.abort() };
  },
};

// PDF·파일 다운로드: fetch + Blob (리포트는 POST)
export async function download(path, { method = "GET", fallbackName = "download", timeout = 60000 } = {}) {
  const res = await request(path, { method, raw: true, timeout });
  const name = filenameFromDisposition(res.headers.get("Content-Disposition"), fallbackName);
  saveBlob(await res.blob(), name);
  return name;
}
