// 공통 함수: 날짜·시간, 파일 다운로드, HTML 이스케이프

// ---------- 날짜·시간 (API.md 1.3) ----------

// 일시 문자열은 Z 표기가 없어도 모두 UTC → 항상 UTC로 해석
export const parseUtc = (s) =>
  new Date(/(Z|[+-]\d\d:\d\d)$/.test(s) ? s : s + "Z");

// 일시를 한국 시간으로 표시. 예) 2026. 12. 10. 오후 10:05
export const fmtKst = (s, options = {}) =>
  parseUtc(s).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", ...options });

// "방금 전", "3분 전", "6시간 전", "2일 전", 그 이상은 날짜
export function fmtRelative(s) {
  const diff = (Date.now() - parseUtc(s).getTime()) / 1000;
  if (diff < 60) return "방금 전";
  if (diff < 3600) return `${Math.floor(diff / 60)}분 전`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}시간 전`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}일 전`;
  return fmtKst(s, { year: "numeric", month: "long", day: "numeric" });
}

// 오늘 날짜(KST)를 YYYY-MM-DD로
export function todayKst() {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
}

// 날짜(YYYY-MM-DD, 이미 KST)까지 남은 일수. 오늘이면 0, 지났으면 음수
export function daysUntil(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [ty, tm, td] = todayKst().split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86400000);
}

// D-5 / D-DAY / D+2
export function fmtDday(dateStr) {
  const n = daysUntil(dateStr);
  if (n === 0) return "D-DAY";
  return n > 0 ? `D-${n}` : `D+${-n}`;
}

// 날짜(YYYY-MM-DD) → "12.16" 같은 짧은 표기
export function fmtShortDate(dateStr) {
  const [, m, d] = dateStr.split("-");
  return `${Number(m)}.${Number(d)}`;
}

// ---------- 파일 다운로드 (API.md 1.5) ----------

// Content-Disposition에서 파일명 꺼내기 (filename*=UTF-8''... 우선)
export function filenameFromDisposition(cd, fallback = "download") {
  if (!cd) return fallback;
  const star = cd.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (star) return decodeURIComponent(star[1].trim());
  const plain = cd.match(/filename\s*=\s*"?([^";]+)"?/i);
  return plain ? plain[1].trim() : fallback;
}

// Blob을 파일로 저장
export function saveBlob(blob, filename) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- 기타 ----------

// 사용자 입력을 innerHTML에 넣을 때 반드시 사용
export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// URL 쿼리 값 읽기
export const getQuery = (key) => new URLSearchParams(location.search).get(key);

/** 부를 이름: 한글 이름(3자 이상)이면 성을 떼고("맹제우" → "제우"), 그 밖의 이름은 그대로("QA테스터A") */
export const callName = (name = "") => {
  const n = name.trim();
  return n.length >= 3 && /^[가-힣]/.test(n) ? n.slice(1) : n;
};
