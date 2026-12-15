// 팀 공통: 글자 아바타, 초대 코드·링크, 최근 본 팀, 가장 가까운 마감
import { escapeHtml, todayKst } from "./common.js";
import { PAGES, SITE_URL } from "./config.js";
import { api } from "./api.js";
import { pickedCharacter } from "./characters.js";

// 캐릭터 API가 없어서 이름 글자 아바타로 표시 (Figma 13 상단 아바타 색)
const AVATAR_COLORS = [
  { bg: "#FFF1CA", fg: "#EBA646", line: "#F2D27A" },
  { bg: "#D7F7D8", fg: "#4CC460", line: "#B9E5C8" },
  { bg: "#E5E4FF", fg: "#8078E9", line: "#CDD1FA" },
  { bg: "#D4E7FF", fg: "#4B90E9", line: "#BCD6F7" },
];

// "맹제우" → "제" (Figma처럼 성을 뺀 첫 글자). 한글 이름이 아니거나 두 글자 이하면 첫 글자 ("QA테스터B" → "Q")
export const initialOf = (name = "") => {
  const n = name.trim();
  return n.length >= 3 && /^[가-힣]/.test(n) ? n[1] : n[0] || "?";
};

export const avatarColor = (userId) => AVATAR_COLORS[Math.abs(Number(userId) || 0) % AVATAR_COLORS.length];

/**
 * 글자 아바타
 * @param {{user_id:number, name:string}} m
 * @param {string} cls 크기·모양 클래스 (예: "avatar-34")
 */
export function avatarHtml(m, cls = "") {
  const c = avatarColor(m.user_id);
  return `<span class="avatar ${cls}" style="--av-bg:${c.bg};--av-fg:${c.fg};--av-line:${c.line}"
            title="${escapeHtml(m.name)}" aria-hidden="true">${escapeHtml(initialOf(m.name))}</span>`;
}

// 캐릭터 (Figma avatar/A·D·O·Z). 고른 캐릭터(서버 character)가 있으면 그것, null이면 user_id로 자동 배정
// color: 룰렛 조각·포인트 막대 색 (Figma 09)
const CHARACTERS = [
  { key: "a", bg: "#FFE9EE", color: "#FF5E7C" },
  { key: "d", bg: "#FFF4DC", color: "#FFC04A" },
  { key: "o", bg: "#F1E9FF", color: "#975CFF" },
  { key: "z", bg: "#E5F0FF", color: "#3795FF" },
];
export const characterOf = (userId, forceKey) =>
  CHARACTERS.find((c) => c.key === (forceKey ?? pickedCharacter(userId))) ?? CHARACTERS[Math.abs(Number(userId) || 0) % CHARACTERS.length];
export const characterByKey = (key) => CHARACTERS.find((c) => c.key === key) ?? CHARACTERS[0];

// 캐릭터별 그래프·글자 색 (리포트·수신함·메인 공통). chart: 막대·선, text: 카드 글자, bg: 카드 배경
const TONE = {
  a: { chart: "#FF5E7C", text: "#E8456B", bg: "#FFEFF3" },
  d: { chart: "#FFC04A", text: "#E8920C", bg: "#FFF7E6" },
  o: { chart: "#975CFF", text: "#7B3FE4", bg: "#F3EBFF" },
  z: { chart: "#3795FF", text: "#2F7BE5", bg: "#E6F1FF" },
};
export const toneOf = (userId) => {
  const ch = characterOf(userId);
  return { key: ch.key, charBg: ch.bg, ...TONE[ch.key] };
};

/**
 * 캐릭터 아바타 (원 배경 + 캐릭터)
 * @param {{user_id:number, name?:string}} m
 */
export function characterHtml(m, cls = "") {
  const c = characterOf(m.user_id, m.character);
  return `<span class="char ${cls}" style="--char-bg:${c.bg}" aria-hidden="true">
            <img src="/assets/images/characters/${c.key}.svg" alt="" /></span>`;
}

// "K2K3R7" → "K2K-3R7" (Figma "ADZ-829"처럼 3자리씩)
export const fmtCode = (code = "") => (code.length === 6 ? `${code.slice(0, 3)}-${code.slice(3)}` : code);

// 사용자가 붙여넣은 코드 정리: 공백·하이픈 제거 + 대문자
export const normalizeCode = (s = "") => s.replace(/[\s-]/g, "").toUpperCase();

/**
 * 초대 링크. 팀 이름·초대한 사람은 받는 사람 화면(02-01)에 보여주려고 같이 넣는다
 * (로그인 전에는 팀 정보를 볼 API가 없음 → BACKEND_REQUESTS.md)
 */
export function inviteUrl(team, inviterName) {
  const q = new URLSearchParams({ code: team.invite_code, team: team.name });
  if (inviterName) q.set("by", inviterName);
  // localhost에서 복사한 링크는 다른 사람이 못 열기 때문에 배포 주소로 바꿈
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  return `${local ? SITE_URL : location.origin}${PAGES.invite}?${q}`;
}

// 마지막으로 본 팀 (프로젝트 아이콘을 눌렀을 때 열 팀)
const LAST_TEAM_KEY = "adoz_last_team";
export const getLastTeamId = () => Number(localStorage.getItem(LAST_TEAM_KEY)) || null;
export const setLastTeamId = (id) => localStorage.setItem(LAST_TEAM_KEY, String(id));

export const projectUrl = (teamId, extra = {}) => `${PAGES.project}?${new URLSearchParams({ team: teamId, ...extra })}`;
export const manageUrl = (teamId) => `${PAGES.teamManage}?${new URLSearchParams({ team: teamId })}`;
export const reportUrl = (teamId) => `${PAGES.report}?${new URLSearchParams({ team: teamId })}`;

/**
 * 끝나지 않은 할 일 중 마감이 가장 가까운 것 (오늘 이후)
 * @param {Array} tasks GET /teams/{id}/tasks
 */
export function nearestTask(tasks = []) {
  const today = todayKst();
  return (
    tasks
      .filter((t) => t.due_date && t.status !== "DONE" && t.status !== "DRAFT" && t.due_date >= today)
      .sort((a, b) => a.due_date.localeCompare(b.due_date))[0] || null
  );
}

// 사람 이름 나열: ["이하준","국다인"] → "이하준, 국다인"
export const joinNames = (names) => names.join(", ");

/**
 * 지금 보고 있는 팀: ?team= → 마지막으로 본 팀 → 첫 팀. 팀이 없으면 07-02로 보냄
 * @returns {Promise<{teams: Array, current: object} | null>}
 */
export async function resolveTeam() {
  const teams = await api.get("/teams");
  if (!teams.length) {
    location.replace(PAGES.teamStart);
    return null;
  }
  const wanted = Number(new URLSearchParams(location.search).get("team")) || getLastTeamId();
  const current = teams.find((t) => t.id === wanted) || teams[0];
  setLastTeamId(current.id);
  return { teams, current };
}

// 축하 색종이 (Figma 07-01, 09-03 confetti)
const CONFETTI = [
  ["bar", 0, 36, "#FF5E7C", -25],
  ["", 7, 6, "#458CFF"],
  ["", 2, 98, "#FFC53D"],
  ["bar", 90, 4, "#20B26B", -15],
  ["bar", 98, 42, "#458CFF", 25],
  ["", 94, 108, "#9D5CFF"],
];
export const confettiHtml = () =>
  `<span class="confetti" aria-hidden="true">${CONFETTI.map(
    ([cls, x, y, color, rot = 0]) =>
      `<i class="${cls}" style="left:${x}%;top:${y}px;background:${color};transform:rotate(${rot}deg)"></i>`,
  ).join("")}</span>`;

// 난이도 → 포인트·표시 (Figma 09: 상 30P · 중 20P · 하 10P)
export const DIFFICULTY = {
  3: { label: "상", cls: "pill-hard" },
  2: { label: "중", cls: "pill-mid" },
  1: { label: "하", cls: "pill-easy" },
};
export const pointsOf = (task) => (task.difficulty || 2) * 10;
export const diffPill = (task) => {
  const d = DIFFICULTY[task.difficulty] || DIFFICULTY[2];
  return `<span class="pill ${d.cls}">${d.label} ${pointsOf(task)}P</span>`;
};

