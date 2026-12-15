// 홈 일정 (Figma 09-04·05): 서버 일정 API 사용 (GET /me/events, POST /teams/{id}/events, DELETE /events/{id})
//  - 화면 코드는 동기 함수(loadEvents)로 캐시를 읽고, 화면이 열릴 때 refreshEvents()로 서버에서 채운다
//  - 일정 = { id, title, team_id, date:"YYYY-MM-DD", start:"HH:MM"|"", end:"HH:MM"|"", memo, created_by, alarm }
//  - alarm(몇 분 전 알림)은 서버에 필드가 없어서 이 기기에만 저장한다 (일정 id별)
//  - 화면에는 일정 + 내 할 일 마감 + 프로젝트(팀) 마감을 같이 보여 준다
import { api } from "./api.js";
import { getUser } from "./session.js";
import { todayKst } from "./common.js";

let cache = [];
const alarmKey = () => `adoz_event_alarm_${getUser()?.id ?? "x"}`;
const alarms = () => {
  try {
    return JSON.parse(localStorage.getItem(alarmKey())) || {};
  } catch {
    return {};
  }
};
const setAlarm = (id, v) => localStorage.setItem(alarmKey(), JSON.stringify({ ...alarms(), [id]: v }));

const norm = (e) => ({
  id: e.id,
  team_id: e.team_id,
  title: e.title,
  date: e.date,
  start: e.start_time?.slice(0, 5) ?? "",
  end: e.end_time?.slice(0, 5) ?? "",
  memo: e.memo ?? "",
  created_by: e.created_by,
  alarm: alarms()[e.id] ?? 0,
});

export const loadEvents = () => cache;

/** 지난달 1일부터 약 1년치(서버 최대 범위)를 불러 캐시에 채운다 */
export async function refreshEvents() {
  const [y, m] = todayKst().split("-").map(Number);
  const from = new Date(Date.UTC(y, m - 2, 1));
  const to = new Date(from.getTime() + 360 * 86400000);
  const iso = (d) => d.toISOString().slice(0, 10);
  const list = await api.get("/me/events", { from: iso(from), to: iso(to) });
  cache = list.map(norm);
  return cache;
}

/** ev: { title, team_id, date, start?, end?, memo?, alarm? } → 저장된 일정 */
export async function addEvent(ev) {
  const saved = await api.post(`/teams/${ev.team_id}/events`, {
    title: ev.title,
    date: ev.date,
    start_time: ev.start || null,
    end_time: ev.end || null,
    memo: ev.memo || null,
  });
  if (ev.alarm) setAlarm(saved.id, ev.alarm);
  const n = norm(saved);
  cache = [...cache, n];
  return n;
}

export async function removeEvent(id) {
  await api.del(`/events/${id}`);
  cache = cache.filter((e) => e.id !== id);
}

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
    out.push({ kind: "event", id: e.id, title: e.title, team_id: e.team_id, time: e.start ? `${e.start} – ${e.end || e.start}` : "종일", sort: e.start || "00:00", alarm: e.alarm });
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
