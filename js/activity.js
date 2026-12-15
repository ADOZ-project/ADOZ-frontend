// 팀 활동 데이터 (Figma 09-08·09): 전용 API가 없어서 할 일 완료·코멘트·자료·회의록을 모아 시간순 피드로 만든다
//  → BACKEND_REQUESTS.md "팀 활동 피드" 요청 전까지 임시
import { api } from "./api.js";
import { parseUtc } from "./common.js";
import { loadSearchIndex } from "./search.js";

/**
 * @returns {Promise<{teams, events: Array<{type, at:Date, team_id, user_id, name, title, extra?}>}>}
 *  type: done | review | comment | upload | meeting
 */
export async function loadActivity() {
  const index = await loadSearchIndex();
  const nameOf = (teamId, userId) => index.teams.find((t) => t.id === teamId)?.members.find((m) => m.user_id === userId)?.name ?? "팀원";
  const events = [];

  for (const t of index.tasks) {
    if (t.completed_at && (t.status === "DONE" || t.status === "REVIEW")) {
      events.push({ type: t.status === "DONE" ? "done" : "review", at: parseUtc(t.completed_at), team_id: t.team_id, user_id: t.assignee_id, name: t.assignee_name ?? nameOf(t.team_id, t.assignee_id), title: t.title });
    }
  }
  // 코멘트
  const comments = await Promise.all(index.teams.map((tm) => api.get(`/teams/${tm.id}/comments`).catch(() => [])));
  comments.forEach((list, i) => {
    for (const c of list) events.push({ type: "comment", at: parseUtc(c.created_at), team_id: index.teams[i].id, user_id: c.user_id, name: c.name, title: c.content });
  });
  // 자료: 같은 사람이 같은 시간(분) 안에 올린 건 묶음
  const groups = new Map();
  for (const f of index.files) {
    const k = `${f.team_id}|${f.user_id}|${f.created_at.slice(0, 16)}`;
    const g = groups.get(k) ?? { type: "upload", at: parseUtc(f.created_at), team_id: f.team_id, user_id: f.user_id, name: nameOf(f.team_id, f.user_id), files: [] };
    g.files.push(f.filename);
    groups.set(k, g);
  }
  groups.forEach((g) => events.push({ ...g, title: g.files[0], extra: g.files.length }));
  // 회의록 (확정 시각이 있으면 그 시각, 없으면 회의 날짜)
  for (const m of index.meetings) {
    events.push({ type: "meeting", at: parseUtc(m.confirmed_at ?? `${m.meeting_date}T00:00:00Z`), team_id: m.team_id, title: m.title, name: "도도" });
  }
  events.sort((a, b) => b.at - a.at);
  return { index, events };
}
