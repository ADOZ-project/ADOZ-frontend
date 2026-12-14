// 할 일 공통: 상태 표시, 권한, 상태 변경·완료 제출·승인·보완 요청 (API.md 2.1, 4, 5.5)
import { api } from "./api.js";
import { parseUtc, fmtShortDate } from "./common.js";
import { pointsOf } from "./team.js";

// 작업 보드 칸 (Figma 13: 상태 점·개수 색 / 호버 배경색은 682:1389)
export const COLUMNS = [
  { status: "TODO", label: "할 일", color: "#f90d60", hover: "#ffdbe1" },
  { status: "DOING", label: "진행 중", color: "#458cff", hover: "#ddeaff" },
  { status: "REVIEW", label: "검토 요청", color: "#e9b43a", hover: "#fff3de" },
  { status: "DONE", label: "완료 및 자료실", color: "#4cc765", hover: "#e2ffe8" },
];
export const columnOf = (status) => COLUMNS.find((c) => c.status === status) ?? COLUMNS[0];

// 카드 위 태그. 카테고리(기획·디자인…) API가 없어서 난이도로 표시 (BACKEND_REQUESTS.md)
const DIFF_TAG = {
  3: { label: "난이도 상", bg: "#fcecf3", fg: "#d77f9f" },
  2: { label: "난이도 중", bg: "#edf0ff", fg: "#458cff" },
  1: { label: "난이도 하", bg: "#f1eefc", fg: "#9a83c6" },
};
export const diffTag = (task) => DIFF_TAG[task.difficulty] ?? DIFF_TAG[2];

export { pointsOf };

// 완료 제출 시각 → "12.08"
export const doneDate = (task) =>
  task.completed_at
    ? fmtShortDate(parseUtc(task.completed_at).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" }))
    : "";

// ---------- 권한 (API.md 4장) ----------

export const isLeaderOf = (team, me) => team?.members?.some((m) => m.user_id === me?.id && m.role === "leader");

/** 상태 변경·완료 제출: 담당자 또는 팀장 */
export const canChangeStatus = (task, team, me) => task.assignee_id === me?.id || isLeaderOf(team, me);

/** 승인·보완 요청: REVIEW이고 담당자 본인이 아닐 때만 (CLAUDE.md 5) */
export const canReview = (task, me) => task.status === "REVIEW" && task.assignee_id !== me?.id;

/** 확정된 할 일의 내용 수정·삭제: 팀장만 */
export const canEdit = (team, me) => isLeaderOf(team, me);

// ---------- API ----------

export const changeStatus = (task, status) => api.patch(`/tasks/${task.id}`, { status });

// 완료 제출: DONE을 보내도 팀원이 2명 이상이면 REVIEW가 온다 → 응답을 그대로 쓴다
export const submitDone = (task) => api.patch(`/tasks/${task.id}`, { status: "DONE" });

export const approve = (task) => api.post(`/tasks/${task.id}/approve`);

export const reject = (task, reason) => api.post(`/tasks/${task.id}/reject`, reason ? { reason } : {});

// 완료 제출 결과 안내 문구
export const submitMessage = (updated) =>
  updated.status === "DONE" ? "완료했어요! 기여도에 반영돼요" : "완료를 제출했어요. 팀원이 승인하면 완료돼요";
