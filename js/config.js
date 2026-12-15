// API 서버 주소 (비밀 키·토큰은 절대 넣지 말 것)
// 로컬 백엔드·목 서버로 테스트할 때: 개발자 도구에서 localStorage.setItem("adoz_api_base", "http://localhost:8000")
export const API_BASE_URL = localStorage.getItem("adoz_api_base") || "https://adoz-backend-production.up.railway.app";

// 구글 로그인 OAuth 클라이언트 ID (공개 값. 서버의 GOOGLE_CLIENT_ID와 같아야 함, API.md 5.1)
export const GOOGLE_CLIENT_ID = "480142019804-84k3l95p59e191bge85av460vp75od61.apps.googleusercontent.com";

// 회의록 AI 분석은 최대 60초 → 클라이언트는 90초 이상 기다린다 (API.md 5.4)
export const TIMEOUT_DEFAULT_MS = 15000;
export const TIMEOUT_MEETING_MS = 95000;

// 알림 폴링 간격 (API.md 5.2: 30~60초)
export const NOTIFICATION_POLL_MS = 45000;

// 페이지 경로 (pages/ 기준 상대 경로가 아니라 사이트 루트 기준)
// 배포된 프론트 주소 (로컬에서 만든 초대 링크도 팀원이 열 수 있게)
export const SITE_URL = "https://adoz-frontend-iota.vercel.app";

export const PAGES = {
  login: "/pages/login.html",
  verifyEmail: "/pages/verify-email.html",
  character: "/pages/character.html",
  main: "/pages/main.html",
  teamStart: "/pages/team-start.html",
  teamJoined: "/pages/team-joined.html",
  project: "/pages/project.html",
  teamManage: "/pages/team-manage.html",
  invite: "/pages/invite.html",
  report: "/pages/report.html",
  inbox: "/pages/inbox.html",
  meetings: "/pages/meetings.html",
  meetingList: "/pages/meeting-list.html",
  distributor: "/pages/distributor.html",
  mypage: "/pages/mypage.html",
};

// 팀 최대 인원 (Figma 13 초대 모달 "최대 8명". 서버 제한은 없음)
export const TEAM_MAX = 8;
