// 홈 검색 (Figma 09-10~12): 서버 통합 검색 API (GET /search) 사용
//  - 내가 속한 팀의 할 일·회의록(제목·요약·원문)·자료 파일명을 서버가 찾아 줌 (종류마다 최신순 최대 30개)
//  - 메모도 검색됨 (type=memo, 내용에서 찾고 최근 수정한 순)
import { api } from "./api.js";
import { escapeHtml, daysUntil } from "./common.js";

const RECENT_KEY = "adoz_recent_search";

// 팀 활동 화면이 쓰는 전체 데이터 묶음 (검색에는 쓰지 않음)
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

/**
 * @returns {Promise<{tasks:Array, meetings:Array, files:Array}>} 화면에서 쓰던 모양으로 맞춰 돌려줌
 */
export async function serverSearch(query, teamId = null) {
  const q = query.trim().slice(0, 100);
  const empty = { tasks: [], meetings: [], files: [], memos: [] };
  if (!q) return empty;
  const r = await api.get("/search", { q, ...(teamId ? { team_id: teamId } : {}) });
  return {
    tasks: (r.tasks ?? []).map((t) => ({ ...t, who: t.assignee_name ?? "" })),
    meetings: (r.meetings ?? []).map((m) => ({ ...m, snippet: m.snippet || null, speaker: null })),
    files: (r.uploads ?? []).map((u) => ({ ...u, who: u.uploader_name ?? "" })),
    // 내용 첫 줄이 "#태그"면 태그와 본문을 나눠 둠
    memos: (r.memos ?? []).map((m) => {
      const t = String(m.content ?? "").match(/^#([^\s#][^\n]{0,11})\n/);
      return { ...m, tag: t ? t[1].trim() : "", text: t ? m.content.slice(t[0].length) : m.content, who: m.created_by_name ?? "" };
    }),
  };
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
