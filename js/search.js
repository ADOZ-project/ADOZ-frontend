// 홈 검색 (Figma 09-10~12): 검색 API가 없어서 내 팀들의 할 일·회의록·자료를 불러 와 화면에서 찾는다
//  - 할 일: GET /teams/{id}/tasks, 회의록: GET /teams/{id}/meetings (+ 상세의 요약·할 일, 이 기기에 저장된 원문), 자료: GET /tasks/{id}/uploads
//  - 메모는 API가 없어 검색하지 않음 (BACKEND_REQUESTS.md)
import { api } from "./api.js";
import { escapeHtml, daysUntil } from "./common.js";
import { loadRaw } from "./meeting-log.js";

const RECENT_KEY = "adoz_recent_search";
let indexPromise = null;

/** 내 팀 전체의 검색 대상 (한 번 만들면 페이지가 바뀔 때까지 재사용) */
export function loadSearchIndex() {
  indexPromise ??= build().catch((e) => {
    indexPromise = null;
    throw e;
  });
  return indexPromise;
}

async function build() {
  const teams = await api.get("/teams");
  const per = await Promise.all(
    teams.map(async (team) => {
      const [tasks, briefs] = await Promise.all([
        api.get(`/teams/${team.id}/tasks`).catch(() => []),
        api.get(`/teams/${team.id}/meetings`).catch(() => []),
      ]);
      const meetings = await Promise.all(
        briefs.map((b) => api.get(`/meetings/${b.id}`).then((d) => ({ ...b, ...d })).catch(() => b)),
      );
      const uploads = (
        await Promise.all(
          tasks.map((t) =>
            api
              .get(`/tasks/${t.id}/uploads`)
              .then((list) => list.map((u) => ({ ...u, task_title: t.title })))
              .catch(() => []),
          ),
        )
      ).flat();
      return { team, tasks, meetings, uploads };
    }),
  );
  return {
    teams,
    tasks: per.flatMap((p) => p.tasks.map((t) => ({ ...t, team_id: p.team.id }))),
    meetings: per.flatMap((p) => p.meetings.map((m) => ({ ...m, team_id: p.team.id }))),
    files: per.flatMap((p) => p.uploads.map((u) => ({ ...u, team_id: p.team.id }))),
  };
}

const memberName = (index, teamId, userId) =>
  index.teams.find((t) => t.id === teamId)?.members.find((m) => m.user_id === userId)?.name ?? "";

/**
 * @returns {{tasks:Array, meetings:Array, files:Array}} 각 결과에 팀·화면용 값이 붙어 있음
 */
export function runSearch(index, query, teamId = null) {
  const q = query.trim().toLowerCase();
  const empty = { tasks: [], meetings: [], files: [] };
  if (!q) return empty;
  const inTeam = (x) => !teamId || x.team_id === teamId;
  const has = (s) => String(s ?? "").toLowerCase().includes(q);
  const teamName = (id) => index.teams.find((t) => t.id === id)?.name ?? "";

  const tasks = index.tasks
    .filter((t) => inTeam(t) && (has(t.title) || has(t.description)))
    .map((t) => ({ ...t, team_name: teamName(t.team_id), who: memberName(index, t.team_id, t.assignee_id) }));

  const meetings = index.meetings
    .filter(inTeam)
    .map((m) => {
      const raw = loadRaw(m.id)?.raw ?? "";
      // 원문에서 검색어가 들어 있는 첫 발언 줄 (이 기기에서 올린 회의록만)
      const line = raw.split(/\r?\n/).find((l) => has(l));
      const lineMatch = line?.match(/^\s*\[?([^:：\]\n]{1,20}?)\]?\s*[:：]\s*(.*)$/);
      const hit =
        has(m.title) || has(m.summary) || !!line || (m.tasks ?? []).some((t) => has(t.title));
      if (!hit) return null;
      return {
        ...m,
        team_name: teamName(m.team_id),
        snippet: lineMatch ? lineMatch[2] : null,
        speaker: lineMatch ? lineMatch[1].trim() : null,
      };
    })
    .filter(Boolean);

  const files = index.files
    .filter((f) => inTeam(f) && has(f.filename))
    .map((f) => ({ ...f, team_name: teamName(f.team_id), who: memberName(index, f.team_id, f.user_id) }));

  return { tasks, meetings, files };
}

// ---------- 화면용 조각 ----------
/** 검색어를 <mark class="hl">로 감싼 HTML (이미 escape됨) */
export function highlight(text, query) {
  const s = String(text ?? "");
  const q = query.trim();
  if (!q) return escapeHtml(s);
  const i = s.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return escapeHtml(s);
  return `${escapeHtml(s.slice(0, i))}<mark class="hl">${escapeHtml(s.slice(i, i + q.length))}</mark>${escapeHtml(s.slice(i + q.length))}`;
}

/** 할 일 오른쪽 알약: 완료 / D-DAY / D-n / 지남 */
export function dueBadge(task) {
  if (task.status === "DONE") return { text: "완료", cls: "is-done" };
  if (!task.due_date) return null;
  const n = daysUntil(task.due_date);
  if (n < 0) return { text: `D+${-n}`, cls: "is-late" };
  if (n === 0) return { text: "D-DAY", cls: "is-today" };
  return { text: `D-${n}`, cls: n <= 3 ? "is-soon" : "is-far" };
}

export const dueText = (task) => {
  if (!task.due_date) return "마감일 없음";
  const [, m, d] = task.due_date.split("-");
  return `${Number(m)}.${d} ${task.status === "DONE" ? "완료" : "마감"}`;
};

// ---------- 최근 검색 (이 기기) ----------
export const getRecent = () => {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY)) || [];
  } catch {
    return [];
  }
};
export function addRecent(q) {
  const t = q.trim();
  if (!t) return;
  localStorage.setItem(RECENT_KEY, JSON.stringify([t, ...getRecent().filter((x) => x !== t)].slice(0, 5)));
}
export function removeRecent(q) {
  localStorage.setItem(RECENT_KEY, JSON.stringify(getRecent().filter((x) => x !== q)));
}

export const searchUrl = (q, teamId) =>
  `/pages/search.html?${new URLSearchParams({ q, ...(teamId ? { team: teamId } : {}) })}`;
