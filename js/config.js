// API 서버 주소. 배포 서버가 정해지면 여기만 바꾼다. (비밀 키·토큰은 절대 넣지 말 것)
export const API_BASE_URL = "http://localhost:8000";

// 회의록 AI 분석은 최대 60초 → 클라이언트는 90초 이상 기다린다 (API.md 5.4)
export const TIMEOUT_DEFAULT_MS = 15000;
export const TIMEOUT_MEETING_MS = 95000;

// 알림 폴링 간격 (API.md 5.2: 30~60초)
export const NOTIFICATION_POLL_MS = 45000;

// 페이지 경로 (pages/ 기준 상대 경로가 아니라 사이트 루트 기준)
export const PAGES = {
  login: "/pages/login.html",
  main: "/pages/main.html",
  teamStart: "/pages/team-start.html",
  teamJoined: "/pages/team-joined.html",
  project: "/pages/project.html",
  invite: "/pages/invite.html",
  report: "/pages/report.html",
  inbox: "/pages/inbox.html",
  meetings: "/pages/meetings.html",
  distributor: "/pages/distributor.html",
  mypage: "/pages/mypage.html",
};

// 팀 최대 인원 (Figma 13 초대 모달 "최대 8명". 서버 제한은 없음)
export const TEAM_MAX = 8;
