// 알림 종류(API.md 2.3) → 화면 분류·문구·이동
import { projectUrl } from "./team.js";
import { PAGES } from "./config.js";

// tab: 수신함 탭 / mascot: 알림 아이콘 캐릭터 / tag: 태그 색
export const NOTI = {
  due_soon: { tab: "deadline", mascot: "a", tag: "red", hint: "마감이 하루 남았어요", badge: "D-1", action: "바로 제출하기" },
  due_today: { tab: "deadline", mascot: "a", tag: "red", hint: "오늘이 마감이에요", badge: "D-DAY", action: "바로 제출하기" },
  overdue: { tab: "deadline", mascot: "a", tag: "red", hint: "마감이 지났어요", badge: "마감 지남", action: "지금 제출하기" },
  praise: { tab: "contrib", mascot: "o", tag: "yellow", hint: "마감 전에 승인됐어요" },
  approved: { tab: "contrib", mascot: "o", tag: "yellow", hint: "승인됐어요 (마감 후 제출)" },
  assigned: { tab: "meeting", mascot: "d", tag: "purple", hint: "새 할 일이 배정됐어요", action: "할 일 보기" },
  review: { tab: "team", mascot: "z", tag: "blue", hint: "승인을 기다리고 있어요", action: "승인하러 가기" },
  invited: { tab: "team", mascot: "z", tag: "blue", hint: "팀 초대를 받았어요" },
  invite_accepted: { tab: "team", mascot: "o", tag: "blue", hint: "초대를 수락했어요" },
  rejected: { tab: "team", mascot: "z", tag: "blue", hint: "보완 요청을 받았어요", action: "보완하러 가기" },
};
const FALLBACK = { tab: "team", mascot: "z", tag: "blue", hint: "" };
export const notiMeta = (kind) => NOTI[kind] ?? FALLBACK;

export const TABS = [
  { key: "all", label: "전체" },
  { key: "deadline", label: "마감 독촉" },
  { key: "contrib", label: "기여도" },
  { key: "meeting", label: "AI 회의록" },
  { key: "team", label: "팀 활동" },
];

// 알림을 눌렀을 때 갈 곳 (할 일이 속한 프로젝트)
export const notiHref = (n, task) => (task ? projectUrl(task.team_id) : PAGES.project);
