// 사용자가 고른 캐릭터 보관소: 서버가 준 user.character / member.character를 모아 두고
// characterOf()가 먼저 찾아본다. 없으면(null) user_id로 자동 배정 (API.md 5.1 프론트 규칙)
const KEY = "adoz_characters";
const VALID = ["a", "d", "o", "z"];

let map = {};
try {
  map = JSON.parse(localStorage.getItem(KEY)) || {};
} catch {
  map = {};
}

export const pickedCharacter = (userId) => map[userId] ?? null;

export function setCharacter(userId, key) {
  if (!userId || !VALID.includes(key) || map[userId] === key) return;
  map[userId] = key;
  localStorage.setItem(KEY, JSON.stringify(map));
}

// API 응답 안에서 { user_id, character } / { id, email, character } 를 찾아 등록
export function collectCharacters(data) {
  if (!data || typeof data !== "object") return;
  if (Array.isArray(data)) return data.forEach(collectCharacters);
  if (typeof data.character === "string") {
    if (data.user_id != null) setCharacter(data.user_id, data.character);
    else if (data.email != null && data.id != null) setCharacter(data.id, data.character);
  }
  for (const v of Object.values(data)) if (v && typeof v === "object") collectCharacters(v);
}
