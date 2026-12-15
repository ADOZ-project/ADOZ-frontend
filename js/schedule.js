// 홈 일정 (Figma 09-04·05): 일정 API가 없어서 이 기기(localStorage)에 저장한다 → BACKEND_REQUESTS.md "일정 API"
//  - 일정 = { id, title, team_id, date:"YYYY-MM-DD", start:"HH:MM", end:"HH:MM", alarm: 0|10|30|60 (분 전) }
//  - 화면에는 일정 + 내 할 일 마감 + 프로젝트(팀) 마감을 같이 보여 준다
import { getUser } from "./session.js";

const key = () => `adoz_events_${getUser()?.id ?? "x"}`;

export function loadEvents() {
  try {
    return JSON.parse(localStorage.getItem(key())) || [];
  } catch {
    return [];
  }
}
const save = (list) => localStorage.setItem(key(), JSON.stringify(list));

export function addEvent(ev) {
  const list = loadEvents();
  const saved = { ...ev, id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}` };
  list.push(saved);
  save(list);
  return saved;
}
export const removeEvent = (id) => save(loadEvents().filter((e) => e.id !== id));

// 프로젝트별 색 (Figma 09-04 범례: 노랑 → 초록 → 파랑 순)
const COLORS = [
  { dot: "#f5a524", bg: "#fff3d6", text: "#8a5a00" },
  { dot: "#20b26b", bg: "#e4f6ec", text: "#1c7a49" },
  { dot: "#458cff", bg: "#e8f0fe", text: "#2f6fd6" },
  { dot: "#975cff", bg: "#f1e9ff", text: "#6b3fc4" },
];
export const teamColor = (teams, teamId) => COLORS[Math.max(0, teams.findIndex((t) => t.id === teamId)) % COLORS.length];

/**
 * 하루치 항목 [{kind:"event"|"task"|"team", title, sub, team_id, time, color, href?}] (시간 있는 일정이 먼저)
 */
export function itemsOn(day, { teams, tasks }) {
  const out = [];
  for (const e of loadEvents().filter((x) => x.date === day)) {
    out.push({ kind: "event", id: e.id, title: e.title, team_id: e.team_id, time: `${e.start} – ${e.end}`, sort: e.start, alarm: e.alarm });
  }
  for (const t of tasks.filter((x) => x.due_date === day)) {
    out.push({ kind: "task", id: t.id, title: t.title, team_id: t.team_id, time: t.status === "DONE" ? "완료" : "마감", sort: "99:00", done: t.status === "DONE" });
  }
  for (const t of teams.filter((x) => x.deadline === day)) {
    out.push({ kind: "team", id: t.id, title: `${t.name} 마감`, team_id: t.id, time: "프로젝트 마감", sort: "99:50" });
  }
  return out.map((i) => ({ ...i, color: teamColor(teams, i.team_id) })).sort((a, b) => a.sort.localeCompare(b.sort));
}

export const hasItems = (day, ctx) => itemsOn(day, ctx).length > 0;
