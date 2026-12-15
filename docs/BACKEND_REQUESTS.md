# 백엔드 요청 사항

---

## 요청: 비밀번호 찾기(재설정) API

- 필요한 화면: Figma 01-04 비밀번호 찾기, 01-05 재설정 메일 보낸 뒤, 01-06 새 비밀번호 설정
- 원하는 API
  - `POST /auth/password-reset` — 재설정 메일(또는 인증번호) 보내기
  - `POST /auth/password-reset/confirm` — 새 비밀번호로 바꾸기
- 요청 예시
  ```json
  {"email": "dain@adoz.kr"}
  {"email": "dain@adoz.kr", "code": "123456", "new_password": "newpass123"}
  ```
- 원하는 응답: 둘 다 `204`. 코드가 틀리면 `400 {"detail": "인증번호가 맞지 않아요"}`, 만료면 `410`
- 이유: 현재 명세서에 비밀번호 변경·재설정 API가 없음 (9장 알려진 한계). 지금은 "준비 중" 토스트로 임시 처리

## 요청: 가입 이메일 인증 API

- 필요한 화면: Figma 04-01~05 이메일 인증 (코드 보냄 / 입력 중 / 코드 틀림 / 시간 지남 / 가입 완료)
- 원하는 API
  - `POST /auth/email-code` — 인증번호 보내기 `{"email": "..."}` → `204`
  - `POST /auth/email-code/verify` — `{"email": "...", "code": "123456"}` → `200`, 틀리면 `400`, 만료면 `410`
- 이유: 현재는 가입 즉시 사용 가능. 지금은 가입 후 이메일 인증 단계를 건너뛰고 바로 로그인 처리

## 요청: 구글·애플 간편 로그인

- 필요한 화면: Figma 01-01 간편 로그인 버튼, 05-01~03 구글·애플 가입
- 원하는 API: `POST /auth/oauth/{provider}` (provider = google | apple), 요청 `{"id_token": "..."}` → `{"access_token": "...", "token_type": "bearer", "is_new": true}`
- 이유: 현재 이메일·비밀번호 로그인만 있음. 지금은 "준비 중" 토스트로 임시 처리

## 요청: 초대 링크 미리보기 API (로그인 전)

- 필요한 화면: Figma 02-01 초대 링크(로그인 전), 02-02(로그인 후) — "이하준 님이 '소프트웨어 챌린지' 팀에 초대했어요", 팀원 캐릭터, "팀원 3명", "다음 마감 오늘 14:00", "초대 링크는 12월 20일까지"
- 원하는 API: `GET /invites/{invite_code}` (토큰 없이)
- 원하는 응답 예시
  ```json
  {
    "team_name": "소프트웨어 챌린지",
    "inviter_name": "이하준",
    "member_count": 3,
    "members": [{ "user_id": 2, "name": "이하준", "character": "d" }],
    "next_due": { "title": "와이어프레임 초안", "due_date": "2026-12-15" },
    "expires_at": "2026-12-20T15:00:00Z"
  }
  ```
  없는 코드 `404`, 만료 `410`
- 이유: 지금은 `GET /teams/{id}`가 팀원만 볼 수 있어서 초대받은 사람은 팀 정보를 못 봄. 임시로 초대 링크 주소에 팀 이름·초대한 사람을 넣어 보여주고, 팀원 수·마감 칩은 숨김

## 요청: 팀 인원 제한(8명)과 초대 링크 만료(7일)

- 필요한 화면: Figma 13 초대 모달 "최대 8명", 02-03 "초대 링크는 7일 동안만 쓸 수 있어요", 02-04 "팀이 꽉 찼어요 (8 / 8명)"
- 원하는 API: `POST /teams/join`에서 8명이면 `409 {"detail": "팀이 꽉 찼어요"}` 처럼 **이미 참여한 팀(409)과 구분되는** 코드(예: `403` 또는 `422`), 만료된 코드면 `410`
- 이유: 현재 인원 제한·만료가 없음. 지금은 화면에만 "최대 8명"으로 표시하고, 없는 코드(404)를 02-03 만료 화면으로 보여줌

## 요청: 이메일로 팀원 직접 초대

- 필요한 화면: Figma 13 초대 모달 "팀원 이메일 또는 닉네임 검색 · 초대 발송", 팀원 목록 "수락 대기중"
- 원하는 API
  - `GET /users/search?q=` → `[{"id": 3, "name": "정재희", "email": "..."}]`
  - `POST /teams/{team_id}/invites` `{"user_id": 3}` → 상대에게 알림, 목록에 `"status": "pending"`
- 이유: 현재 초대는 코드 공유만 가능. 지금은 "준비 중" 토스트로 임시 처리

## 요청: 팀 시작일(만든 날짜), 팀원 역할 설명, 캐릭터

- 필요한 화면: Figma 13 상단 "2026.12.01 – 2026.12.17", 초대 모달 "팀장 · UI/UX 설계", 06 캐릭터 만들기·모든 화면 캐릭터
- 원하는 필드
  - `Team.created_at` (datetime)
  - `Member.position` (string, 예: "UI/UX 설계") + 수정 API `PATCH /teams/{team_id}/members/{user_id}`
  - `User.character` (`"a" | "d" | "o" | "z"`) + `PATCH /me` `{"character": "a"}`
- 이유: 지금은 기간에 마감일만("~ 2026.12.17"), 역할 칸에 "팀장/팀원"만 표시. 캐릭터는 user_id로 자동 배정 중

## 요청: 분배 결과에 팀원 동의(09-05)

- 필요한 화면: Figma 09-05 "모두 동의했어요" — 배분 결과를 팀원마다 동의한 뒤 확정
- 원하는 API
  - `POST /meetings/{meeting_id}/agree` → `{"agreed_user_ids": [1, 3], "member_count": 4}`
  - `GET /meetings/{meeting_id}`에 `agreed_user_ids` 포함
- 이유: 지금은 동의 단계가 없어서 "배분 확정" 한 번에 `POST /meetings/{id}/confirm`으로 바로 확정 (09-05 건너뜀)

## 요청: 회의록 확정 시각

- 필요한 화면: Figma 09-06 "12월 13일 오전 9:05에 확정됐어요"
- 원하는 필드: `Meeting.confirmed_at` (datetime, UTC)
- 이유: 지금은 확정한 그 자리에서만 시각을 보여주고, 다시 들어오면 "확정된 회의록이에요"로 표시

## 요청: 룰렛 다시 돌리기 횟수 저장

- 필요한 화면: Figma 09-03·04 "다시 돌리기 (1번 남음)" — 할 일마다 1번
- 원하는 필드: `Task.reroll_used` (bool) 또는 `PATCH /tasks/{id}`에 `{"reroll": true}` → 두 번째면 `409`
- 이유: 지금은 브라우저 `sessionStorage`에만 저장해서 다른 기기·다른 팀원은 다시 돌릴 수 있음

## 요청: 음성 기록(STT)·공유 화면

- 필요한 화면: 홈 > 회의 (Figma 543:142) "음성 기록", "공유 화면 보기", "● REC 00:24:15", 참여자 마이크 상태
- 원하는 API: `POST /teams/{team_id}/meetings/audio` (음성 파일 → 화자 분리·텍스트) 또는 실시간 STT 웹소켓
- 이유: 지금은 대화를 "이름: 내용"으로 직접 입력·붙여넣기. 두 버튼은 "준비 중" 토스트, REC 시간은 이 화면을 연 뒤 지난 시간, 마이크는 발언 여부로 표시

## 요청: 실시간 할 일 감지·발언 점유율

- 필요한 화면: 홈 > 회의 "실시간 자동 감지된 할 일", "실시간 발언 점유율"
- 원하는 API: `POST /meetings/preview` `{"raw_text": "..."}` → `{"tasks": [{"assignee_name": "맹제우", "title": "대시보드 초안 제작"}], "share": [{"user_id": 1, "ratio": 0.36}]}` (저장하지 않음, AI 없이 규칙 기반이면 충분)
- 이유: 지금은 프론트에서 간단한 규칙("~할게요" 문장)과 글자 수로 계산. 회의 종료 후 실제 할 일은 `POST /teams/{id}/meetings`의 AI 결과를 씀

## 요청: 할 일 카테고리·설명

- 필요한 화면: Figma 13 작업 보드 카드 위 태그("기획", "디자인", "개발", "자료조사")와 제목 아래 한 줄 설명("실제 대학생들의 협업 경험을 알아봐요.")
- 원하는 필드: `Task.category` (string, 최대 20자), `Task.description` (string \| null, 최대 200자) — `POST /teams/{team_id}/tasks`, `PATCH /tasks/{id}`에서도 받기
- 요청 예시
  ```json
  {
    "title": "사용자 인터뷰 질문지 작성 및 타깃 검증",
    "category": "기획",
    "description": "실제 대학생들의 협업 경험을 알아봐요."
  }
  ```
- 이유: 지금은 태그 자리에 난이도("난이도 상/중/하")를 표시하고 설명은 숨김

## 요청: 할 일 작업 진행률(%)

- 필요한 화면: Figma 13 진행 중 카드 "작업 진행률 75%" 막대
- 원하는 필드: `Task.progress` (int, 0~100) + `PATCH /tasks/{id}` `{"progress": 75}` (담당자·팀장)
- 이유: 현재 상태값(TODO/DOING/REVIEW/DONE)만 있어서 진행률 막대는 숨김

## 요청: 팀 퀵 피드백 & 코멘트

- 필요한 화면: Figma 13 오른쪽 "팀 퀵 피드백 & 코멘트" (작성자, 시각, 내용, 입력칸) + 카드의 댓글 수(말풍선 아이콘 옆 숫자), 검토 요청 카드 "피드백 작성"
- 원하는 API
  - `GET /teams/{team_id}/comments?task_id=` → `[{"id": 1, "user_id": 2, "name": "이하준", "task_id": 5, "content": "기여도 로직 API 연동 완료했어요.", "created_at": "2026-12-12T05:38:00Z"}]`
  - `POST /teams/{team_id}/comments` `{"content": "...", "task_id": 5}` (task_id 선택, 최대 200자) → `201`
  - `Task.comment_count` (int)
- 이유: 지금은 코멘트 칸에 "코멘트 기능은 곧 열려요!" 안내만, 보내기는 "준비 중" 토스트. "피드백 작성"은 승인·보완 요청 창을 열고, 보완 요청 사유만 알림으로 전달됨

## 요청: 리포트 화면용 프로젝트 정보·AI 평가 코멘트·피드백 지표

- 필요한 화면: Figma 리포트 생성기(report.html) — "프로젝트 정보", "5각형 핵심 역량 비교", "ADOZ 팀원 분석 카드"
- 원하는 API / 필드
  - `Team.subject` (string, 교과목·소속) — 팀 생성·수정 시 입력 (예: `"소프트웨어 (디자인 3조)"`)
  - `Team.created_at` (datetime) — 진행 기간 시작일 (지금은 기여도 이력의 첫 기록 날짜로 대신 계산)
  - `Score.feedback_count` 또는 `Score.feedback_share` (0~1) — 5각형 "피드백 기여도" 축 (승인·보완 요청을 남긴 횟수 등)
  - `Score.ai_comment` (string) — 팀원 분석 카드의 "AI 평가 코멘트" (PDF에는 이미 AI 코멘트가 들어감)
- 이유: 현재 명세서로는 위 값을 알 수 없음. 지금은 교과목은 "-", 피드백 기여도 축은 0, 분석 카드 문장은 기여도 수치로 만든 문장으로 임시 처리

---

---

## 요청: 알림 개별 읽음 처리 + 알림에 보낸 사람·팀 정보

- 필요한 화면: Figma 08 수신함 — 알림마다 "읽음" 버튼, 알림 아이콘(보낸 팀원 캐릭터), 오른쪽 위 프로젝트 이름
- 원하는 API / 필드
  - `POST /me/notifications/{id}/read` → `204` (지금은 모두 읽음만 있음)
  - `POST /me/notifications/unread` 또는 `read` 취소 (모두 읽음 "되돌리기"용, 선택)
  - `Notification.team_id`, `Notification.team_name`, `Notification.actor_id` (알림을 일으킨 팀원), `Notification.task_title`
- 이유: 지금은 개별 읽음을 이 기기(localStorage)에만 기록하고, 모두 읽음은 5초 뒤에 서버로 보냄(되돌리기 가능하게). 팀 이름·할 일 제목은 알림마다 `GET /tasks/{id}`를 따로 불러와 채우는 중이라 알림이 많으면 느림. 보낸 사람이 없어서 알림 아이콘은 종류별 마스코트로 대신 표시

## 요청: 팀 활동 피드·일정(캘린더) API

- 필요한 화면: Figma 홈\_메인(main.html) — 캘린더 날짜별 일정(회의 시간 포함), "+ 일정 추가", "팀 활동 > 오늘" 피드, "현재 작업 중" 접속 표시
- 원하는 API
  - `GET /me/events?from=2026-12-01&to=2026-12-31` → `[{"id": 1, "team_id": 1, "title": "2차 팀 회의", "start": "2026-12-14T10:00:00Z", "end": "2026-12-14T11:00:00Z", "kind": "meeting"}]`, `POST /teams/{id}/events`
  - `GET /me/activities?date=2026-12-14` → `[{"id": 1, "team_id": 1, "actor_id": 3, "kind": "task_done", "message": "송아영 님이 시안 3개를 올렸어요", "created_at": "..."}]`
  - 팀원 접속 상태(`Member.online`) — 없으면 "작업 중" 표시는 DOING 상태 할 일로 대신함
- 이유: 현재 명세서에는 일정·활동 기록이 없음. 지금은 캘린더에 내 할 일 마감일·팀 마감일만 표시하고, 활동 피드는 팀 할 일의 `completed_at`이 오늘인 것으로 만들며, "+ 일정 추가"는 "준비 중" 안내로 임시 처리
- 참고: 메인 "내 작업" 카드의 프로젝트 소개 문구(예: "실시간 팀 협업 AI 매니저 개발…")는 `Team.description`이 없어서 "N명 참여 · 내 남은 할 일 N개"로 대신 표시

## 요청: 내 프로필 수정·조회 API (마이페이지)

- 필요한 화면: Figma 12 마이페이지(계정 및 프로필 설정) — 이름 변경, 소속 학교, 학과/학번, 연락처, 한 줄 소개, 관심 태그, 협업 스타일(선호 역할·작업 스타일·연락 가능 시간대), 알림 설정 3개, 캐릭터
- 원하는 API
  - `PATCH /me` 요청 예시:
    ```json
    {
      "name": "맹제우",
      "school": "미림마이스터고등학교",
      "major": "뉴미디어디자인과 / 2606",
      "contact": "kakao_id",
      "intro": "화면 디자인을 주로 맡습니다.",
      "tags": ["화면디자인", "리액트"],
      "style": {
        "role": "기획/디자인",
        "work": "마감 전 미리 끝내는 편",
        "time": "평일 저녁 / 주말"
      },
      "settings": {
        "noti_meeting": true,
        "noti_upload": true,
        "noti_mascot": true
      },
      "character": "d"
    }
    ```
  - 응답·`GET /me`: 위 필드가 포함된 `User` (팀원 프로필로도 보여야 하니 `GET /teams/{id}`의 `members`에도 `character`, `intro`가 있으면 좋음)
- 이유: 지금 `User`에는 `id·name·email`만 있고 수정 API가 없음. 그래서 이름은 읽기 전용으로 두고, 나머지는 이 기기(localStorage)에만 저장 중 → 다른 기기·팀원에게는 안 보임. 협업 스타일은 Figma에 "인공지능 매칭용"이라고 되어 있어 AI 배정에도 쓰일 수 있음

## 요청: 기여도 레벨·배지 (마이페이지)

- 필요한 화면: Figma 12 "내 협업 배지 및 기여도 랭크" — "레벨 4 성실한 해결사 85%", 배지(무임승차 청정구역·마감 요정·아이디어 뱅크·회의록 마스터)
- 원하는 API: `GET /me/rank` → `{"level": 4, "level_name": "성실한 해결사", "progress": 0.85, "badges": [{"key": "on_time", "name": "마감 요정", "earned_at": "..."}]}`
- 이유: 명세서에 레벨·배지 규칙이 없음. 지금은 내 모든 팀의 `GET /teams/{id}/contributions`를 불러와 임시 계산 중 (종합 기여도 평균 20점마다 1레벨, 배지: 승인 완료 1개 이상 / 마감 준수율 90%↑ / 자료 비중 30%↑ / 발언 비중 30%↑). 팀 수만큼 요청이 나가서 느릴 수 있음

## 요청: 외부 협업 도구 연동 (구글 드라이브·피그마·구글 캘린더)

- 필요한 화면: Figma 12 "외부 협업 도구 연동" — 연동 상태(연동한 계정 이메일), 연동·연동 해제, 구글 캘린더 일정 자동 동기화 켜기/끄기
- 원하는 API: `GET /me/integrations` → `[{"provider": "google_drive", "connected": true, "account": "a@b.com"}]`, `POST /me/integrations/{provider}` (OAuth 시작 URL 반환), `DELETE /me/integrations/{provider}`
- 이유: 명세서에 없음. 지금은 모두 "연동 안 됨"으로 표시하고 누르면 "준비 중" 안내



## 요청: 팀플 전용 Q&A 챗봇 API (캐릭터 4명)

- 필요한 화면: Figma 10-01~05 팀플 전용 Q&A — 캐릭터(아티 마감 매니저·도도 회의록 비서·오리 역할 분배 도우미·지니 자료 조사원)와 대화, 캐릭터별 마지막 메시지·시간, 답변 안의 할 일 카드(D-DAY 등), 캐릭터가 먼저 말 걸기("오늘 마감이 하나 있어서 먼저 말 걸었어요")
- 원하는 API
  - `POST /teams/{team_id}/chat` 요청: `{"bot": "ati", "message": "이번 주 내 할 일 정리해 줘"}`
    응답: `{"id": 12, "bot": "ati", "text": "이번 주 제우 님 할 일은 3개예요. 급한 순서로 정리했어요.", "task_ids": [4, 7, 9], "after": "와이어프레임은 4시간 30분 남았어요.", "created_at": "2026-12-13T00:31:00Z"}`
  - `GET /teams/{team_id}/chat?bot=ati&before=12&limit=30` → 대화 기록 (최신순, 페이지)
  - `GET /teams/{team_id}/chat/summary` → `[{"bot": "ati", "last_text": "오늘 14:00에 마감되는 일이 있어요", "last_at": "..."}]` (왼쪽 목록용)
  - 캐릭터가 먼저 보내는 메시지는 알림(`Notification`)이나 위 기록에 `from: "bot"`으로 들어오면 됨
- 이유: 명세서에 챗봇이 없음. 지금은 프론트에서 질문 문장을 키워드로 나눠 `GET /me/tasks`, `GET /teams/{id}/tasks`, `GET /teams/{id}/meetings`, `GET /meetings/{id}`로 답을 만들고(정해진 질문만 이해함), 대화 기록은 이 기기(localStorage)에만 저장. 지니(자료 조사)는 쓸 수 있는 API가 없어 안내 문구만 답함

## 요청: AI 비서 대화 API + 파일·플러그인·음성 입력
- 필요한 화면: 미톤 확정 "AI 비서" — 캐릭터 4명(아티 마감 독촉 비서·도도 아이디어 & 기획 코치·오리 회의 요약 & 데이터 팩트체커·지니 최종 발표 & 리포터)과 자유 대화, 오른쪽 "내 프로젝트" 연결, 입력창의 파일 첨부(+)·플러그인·문서 불러오기·음성 입력
- 원하는 API
  - 위 "팀플 전용 Q&A 챗봇 API"와 같은 형식에 `mode: "assistant"`만 붙여도 됨: `POST /teams/{team_id}/chat` `{"bot": "dodo", "mode": "assistant", "message": "소프트웨어 챌린지 발표 도입부 대본 짜줘", "attachments": [12]}`
  - 응답 예시: `{"id": 3, "bot": "dodo", "text": "도입부는 이렇게 시작해 보세요…", "created_at": "2026-12-15T01:00:00Z"}` (AI가 실제로 문장을 생성)
  - 파일 첨부: 기존 `POST /tasks/{id}/uploads`처럼 `POST /teams/{team_id}/chat/attachments` (multipart) → `{"id": 12, "filename": "기획서.pdf"}`
  - 음성 입력은 회의 STT 요청과 같은 API를 쓸 수 있으면 좋음
- 이유: 지금은 질문 키워드로 정해진 답만 함 (아티·오리는 Q&A 규칙 재사용, 도도는 기획서 목차·아이디어 정리 안내, 지니는 기여도 리포트 링크·발표 구성 안내). "프로젝트 연결"은 그 팀 데이터로 답하게 하는 것으로 처리하고, 대화 기록은 이 기기(localStorage)에 팀별로 저장. +·플러그인·문서·음성 버튼은 "준비 중"

---


## 요청: 팀 삭제 API
- 필요한 화면: Figma 13 프로젝트 관리 → 팀 관리 (팀장이 팀을 완전히 삭제). Figma에는 아직 없음, 팀 관리 모달에 "팀 삭제" 추가 예정
- 원하는 API: `DELETE /teams/{team_id}` (팀장만)
- 요청 예시: `DELETE /teams/3` (Body 없음)
- 원하는 응답 예시: `204` · 에러 `403` 팀장만 삭제할 수 있어요 · `404` 팀을 찾을 수 없어요
- 삭제할 때 팀의 회의록·할 일·자료·초대·알림도 함께 지워지는지(또는 `404` 처리되는지) 알려주세요
- 이유: 현재 명세서에는 팀원 내보내기·나가기·팀장 위임만 있고 팀을 지우는 API가 없습니다. 테스트로 만든 팀과 잘못 만든 팀을 정리할 수 없고, 팀장이 혼자 남아도 나가기만 가능합니다

---


## 요청: 캐릭터 꾸미기 (표정·색상·이름) 저장
- 필요한 화면: Figma 06 나만의 캐릭터 만들기 (몸통 4종 + 표정 4종 + 색상 4종 + 팀원에게 보이는 이름)
- 원하는 API: `PATCH /me` 에 필드 추가, `User`·`Team.members[]`·초대 미리보기 `members[]`에도 같이 내려주기
- 요청 예시:
```json
PATCH /me
{"character": "a", "face": "o", "color": "z", "nickname": "맹제우"}
```
- 원하는 응답 예시:
```json
{"id": 1, "name": "국다인", "email": "dain@adoz.kr", "character": "a", "face": "o", "color": "z", "nickname": "맹제우", "email_verified": true}
```
  - `face`, `color`: `"a"|"d"|"o"|"z"` (기본값 `null` → 몸통과 같음), `nickname`: 1~8자 (`null`이면 `name` 그대로)
  - 에러: `422` 값이 a/d/o/z가 아님·닉네임 길이
- 이유: 지금은 `character`(몸통) 하나만 저장돼서, 표정·색·이름은 이 기기에만 저장함. 다른 팀원 화면에는 내가 꾸민 모습이 안 보임

---

## 요청: 보완 요청 사유를 할 일(Task)에 담아 주세요 ✅ 반영됨 (API.md 8장)
- 필요한 화면: Figma 18-05 (보완 요청 받은 담당자 화면, "이하준 님이 보완을 요청했어요 / “사유”")
- 원하는 API: `Task`에 `reject_reason` (string|null), `rejected_by` (user_id|null), `rejected_at` 추가 (보완 요청을 받은 뒤 다시 제출하기 전까지만 값이 있으면 됨)
- 응답 예시: `{"id": 1, "status": "DOING", "reject_reason": "로그인 API 응답 예시가 빠져 있어요", "rejected_by": 2, ...}`
- 이유: 지금은 알림(`kind: rejected`) 문장("[제목] 팀원이 보완을 요청했어요. 다시 확인해 주세요. (사유)")에서 사유만 잘라 쓰고, 요청한 사람 이름은 알 수 없어 "팀원이"로 표시함. 문장 형식이 바뀌면 깨지고 알림 100개를 넘으면 못 찾음

---

## 요청: 회의록 목록·상세에 올린 사람·원문·발언자별 횟수·줄 수·할 일 수 ✅ 반영됨 (API.md 10장)
- 필요한 화면: Figma 11-01 회의록 목록(올린 사람·인식된 발언·할 일 열), 11-02~04 회의록 상세(올렸어요·원문 보기·인식된 발언 막대)
- 원하는 API
  - `MeetingBrief`에 `created_by`(user_id), `utterance_count`, `task_count` 추가 (목록에서 상세를 N번 부르지 않도록)
  - `Meeting`에 `raw_text`(string) 와 `speakers: [{"user_id": 1, "name": "국다인", "count": 4}]` 추가
- 응답 예시: `{"id": 3, "title": "API 연동 점검", "created_by": 2, "utterance_count": 18, "task_count": 3, "speakers": [{"user_id": 2, "name": "이하준", "count": 7}], ...}`
- 이유: 지금은 목록에 줄 수·할 일 수가 없어 회의마다 상세를 한 번씩 더 부르고, 올린 사람·원문·발언자별 횟수는 **이 기기에서 올린 회의록만** 저장해 둔 값으로 보여줌(다른 기기·다른 팀원이 올린 회의록은 "-", "원문 보기" 불가). 삭제 버튼도 작성자를 몰라서 팀장·이 기기에서 올린 사람에게만 보임

---

## 요청: 자료(업로드) 삭제 API (재요청) ✅ 반영됨 (API.md 8장)
- 이미 한 번 보낸 요청이에요. 배포 서버에서 다시 확인했더니 여전히 지울 방법이 없어서 다시 보냅니다
- 필요한 화면: Figma 19 자료 (자료 목록 각 항목의 삭제 버튼)
- 원하는 API: `DELETE /uploads/{upload_id}` (올린 사람 본인 또는 팀장)
- 요청 예시: `DELETE /uploads/3` (Body 없음)
- 원하는 응답 예시: `204` · 에러 `403` 올린 사람이나 팀장만 지울 수 있어요 · `404` 자료를 찾을 수 없어요
- 지우면 그 파일의 글자 수가 업로더의 `upload_chars`(기여도)에서도 빠지는지 알려주세요
- 이유: 업로드·목록·다운로드(`GET /uploads/{id}/file`)는 배포 서버에서 정상인데 삭제만 없습니다. 테스트하려고 올린 파일(예: `uploads` id 3)과 9.5MB 파일이 계속 남아 기여도 글자 수를 왜곡하고, 잘못 올린 파일을 되돌릴 수 없습니다. 최소한 이 API가 어렵다면 테스트 팀(id 6)의 업로드 id 3과 큰 파일(약 996만 자)을 서버에서 직접 지워 주세요

---

## 요청: 통합 검색 API (할 일·회의록·자료) + 메모 ✅ 검색은 반영됨 (API.md 10장, 메모는 아직)
- 필요한 화면: Figma 09-10~12 홈 검색 (할 일 / 회의록 / 자료 / 메모 탭, 프로젝트 필터)
- 원하는 API: `GET /search?q=와이어&team_id=6&type=task|meeting|upload|memo`
- 원하는 응답 예시: `{"tasks": [Task...], "meetings": [{"id": 3, "title": "...", "snippet": "메인 대시보드 와이어프레임 초안은...", "speaker": "맹제우", "team_id": 6}], "uploads": [Upload...], "memos": [...]}`
- 이유: 지금은 내 팀마다 할 일·회의록 상세·할 일별 자료 목록을 전부 불러 와 브라우저에서 찾습니다(팀·할 일이 많으면 요청 수십 개). 회의록 발언 검색은 원문이 API에 없어 이 기기에서 올린 회의록만 됩니다. 메모는 API가 없어 검색에서 뺐습니다

---

## 요청: 일정(Event) API ✅ 반영됨 (API.md 10장)
- 필요한 화면: Figma 09-04 일정(월간 캘린더), 09-05 일정 추가, 메인의 "N월 N일 일정" 카드
- 원하는 API: `GET /me/events?from=2026-12-01&to=2026-12-31` · `POST /teams/{team_id}/events` · `DELETE /events/{event_id}`
- 요청 예시: `{"title": "디자인 QA 회의", "date": "2026-12-16", "start_time": "14:00", "end_time": "15:00", "alarm_minutes_before": 30}` (참석자는 팀원 전체)
- 원하는 응답 예시: `{"id": 5, "team_id": 6, "title": "디자인 QA 회의", "date": "2026-12-16", "start_time": "14:00", "end_time": "15:00", "alarm_minutes_before": 30, "created_by": 2}`
- 이유: 지금은 일정을 이 기기(localStorage)에만 저장해서 다른 기기·다른 팀원에게 보이지 않고 알림도 못 보냅니다. 할 일 마감과 팀 마감일은 기존 API로 같이 보여 주고 있습니다. 알림은 `GET /me/notifications`에 `event_reminder` 타입으로 오면 좋겠습니다

## 요청: 퀵메모(포스트잇) 보드 API
- 필요한 화면: Figma '핵심 퀵메모' (자유 보드 뷰·카드 그리드 뷰) — 팀원이 같이 붙이고 보는 포스트잇. 지금은 이 기기(localStorage)에만 저장돼서 다른 팀원에게 안 보임
- 원하는 API
  - `GET /teams/{team_id}/memo-boards` / `POST` (보드: 팀원 피드백·클라이언트 피드백·내 메모 + 직접 만든 보드)
  - `GET /teams/{team_id}/memos?board_id=` / `POST /teams/{team_id}/memos` / `PATCH /memos/{id}` / `DELETE /memos/{id}`
  - `POST /memos/{id}/reactions` `{"kind": "fire"|"like"|"heart"}` (같은 사람이 다시 누르면 취소)
- 응답 예시: `{"id": 1, "board_id": 3, "tag": "아이디어", "text": "...", "color": "yellow|pink|purple|blue", "x": 120, "y": 80, "rotation": -2.0, "author_id": 2, "created_at": "...", "reactions": {"fire": [2, 5], "like": [], "heart": [3]}}`
- 이유: 명세서에 메모 API가 없어서 저장·공유가 불가능. 자유 보드의 위치(x, y)도 같이 저장돼야 함. 접속 중 표시용 접속 상태(presence)도 있으면 좋음

<!-- 여기서부터 추가 -->
# ⬇️ 여기서부터 추가 (이 아래는 아직 보내지 않은 요청)

## 최종 정리: 남은 백엔드 요청 한 번에 (2026-12-15)

> 지금까지 문서에 흩어져 있던 요청 중 **서버에 아직 없는 것**만 다시 모은 목록입니다. (서버 `/openapi.json` 57개 엔드포인트와 비교함)
> 이미 반영된 것(비밀번호 재설정·이메일 인증·구글 로그인·초대·코멘트·프로필·캐릭터·리포트 정보·자료 삭제·회의록 필드·일정·통합 검색·실시간 미리보기)은 뺐습니다.
> 앞의 번호가 낮을수록 시연·화면에서 더 급합니다. 프론트는 모두 임시 처리로 돌아가고 있어서, 되는 것부터 알려 주세요.

### 1. 퀵메모(포스트잇) 보드 API  ← 가장 급함
- 필요한 화면: Figma '핵심 퀵메모' (자유 보드 뷰·카드 그리드 뷰) — 팀원이 같이 붙이고 보는 포스트잇
- 원하는 API
  - `GET /teams/{team_id}/memo-boards` / `POST /teams/{team_id}/memo-boards` (기본 보드: 팀원 피드백·클라이언트 피드백·내 메모 + 직접 만든 보드)
  - `GET /teams/{team_id}/memos?board_id=` / `POST /teams/{team_id}/memos` / `PATCH /memos/{id}` / `DELETE /memos/{id}`
  - `POST /memos/{id}/reactions` `{"kind": "fire"|"like"|"heart"}` (같은 사람이 다시 누르면 취소)
  - `GET /search`의 `type`에 `memo` 추가 (응답에 `memos` 배열)
- 요청 예시: `POST /teams/6/memos` `{"board_id": 3, "tag": "아이디어", "text": "발표는 데모부터", "color": "yellow", "x": 120, "y": 80, "rotation": -2.0}`
- 응답 예시: `{"id": 1, "board_id": 3, "tag": "아이디어", "text": "...", "color": "yellow|pink|purple|blue", "x": 120, "y": 80, "rotation": -2.0, "author_id": 2, "created_at": "...", "reactions": {"fire": [2, 5], "like": [], "heart": [3]}}`
- 이유: 지금은 이 기기(localStorage)에만 저장돼서 다른 팀원에게 안 보입니다. 자유 보드의 위치(x, y)도 같이 저장돼야 합니다

### 2. 알림: 개별 읽음 + 보낸 사람·팀 정보 + 일정 알림
- 필요한 화면: Figma 10 수신함 — 알림마다 "읽음" 버튼, 보낸 팀원 캐릭터, 오른쪽 위 프로젝트 이름
- 원하는 API / 필드
  - `POST /me/notifications/{id}/read` → `204` (지금은 "모두 읽음"만 있음)
  - `Notification`에 `team_id`, `team_name`, `actor_id`(알림을 일으킨 팀원), `task_title` 추가
  - 일정 알림: `GET /me/notifications`에 `kind: "event_reminder"` (일정 시작 N분 전)
- 요청 예시: `POST /me/notifications/31/read`
- 이유: 지금은 개별 읽음을 이 기기에만 기록하고, 팀 이름·할 일 제목을 알림마다 `GET /tasks/{id}`로 따로 불러와 알림이 많으면 느립니다

### 3. 일정에 알림 시간 저장
- 필요한 화면: Figma 09-05 일정 추가 — "알림 없음 / 10분 전 / 30분 전 / 1시간 전"
- 원하는 필드: `POST /teams/{team_id}/events`와 `Event`에 `alarm_minutes_before` (int, 0이면 없음)
- 요청 예시: `{"title": "디자인 QA 회의", "date": "2026-12-16", "start_time": "14:00", "end_time": "15:00", "alarm_minutes_before": 30}`
- 이유: 지금은 알림 시간을 이 기기에만 저장합니다 (일정 자체는 서버 API로 잘 동작 중)

### 4. 팀 Q&A 챗봇 + AI 비서 대화 API
- 필요한 화면: Figma 팀플 전용 Q&A(캐릭터 4명과 대화, 답변 안의 할 일 카드), 미톤 확정 "AI 비서"(자유 대화·파일 첨부)
- 원하는 API
  - `POST /teams/{team_id}/chat` 요청 `{"bot": "ati"|"dodo"|"ori"|"zini", "mode": "qa"|"assistant", "message": "이번 주 내 할 일 정리해 줘", "attachments": [12]}`
  - 응답 `{"id": 12, "bot": "ati", "text": "이번 주 제우 님 할 일은 3개예요.", "task_ids": [4, 7, 9], "after": "와이어프레임은 4시간 30분 남았어요.", "created_at": "2026-12-13T00:31:00Z"}`
  - `GET /teams/{team_id}/chat?bot=ati&before=12&limit=30` → 대화 기록 (최신순)
  - `GET /teams/{team_id}/chat/summary` → `[{"bot": "ati", "last_text": "...", "last_at": "..."}]` (왼쪽 목록용)
  - `POST /teams/{team_id}/chat/attachments` (multipart) → `{"id": 12, "filename": "기획서.pdf"}`
- 이유: 지금은 프론트가 질문 키워드로 정해진 답만 만들고, 대화 기록도 이 기기에만 저장합니다. 지니(자료 조사)는 안내 문구만 답합니다. AI가 실제로 답을 생성하면 됩니다

### 5. 팀 활동 피드 + 접속 상태
- 필요한 화면: 홈 "팀 활동"(오늘 피드, 팀원 선택), "현재 작업 중" 접속 표시
- 원하는 API
  - `GET /me/activities?date=2026-12-15&team_id=` → `[{"id": 1, "team_id": 6, "actor_id": 3, "kind": "task_done", "message": "송아영 님이 시안 3개를 올렸어요", "created_at": "..."}]`
  - `Member.online` (접속 중 여부) — 퀵메모의 접속 표시에도 씀
- 이유: 지금은 팀마다 할 일·코멘트·회의록·자료를 모두 불러 와 화면에서 합쳐 만듭니다 (요청 수십 개)

### 6. 기여도 레벨·배지 (마이페이지)
- 필요한 화면: Figma 마이페이지 "내 협업 배지 및 기여도 랭크" — "레벨 4 성실한 해결사 85%", 배지 4종(무임승차 청정구역·마감 요정·아이디어 뱅크·회의록 마스터)
- 원하는 API: `GET /me/rank` → `{"level": 4, "level_name": "성실한 해결사", "progress": 0.85, "badges": [{"key": "on_time", "name": "마감 요정", "earned_at": "..."}]}`
- 이유: 레벨·배지 규칙이 서버에 없어서 지금은 내 모든 팀의 `GET /teams/{id}/contributions`를 불러 와 임시 계산합니다

### 7. 프로젝트 소개 문구
- 필요한 화면: 홈 "내 작업" 카드의 프로젝트 소개 (예: "실시간 팀 협업 AI 매니저 개발 및 디자인 프로젝트")
- 원하는 필드: `Team.description` (string | null, 최대 200자), `POST /teams`·`PATCH /teams/{id}`에서 받기
- 이유: 지금은 "N명 참여 · 내 남은 할 일 N개"로 대신 표시합니다

### 8. 보류해도 되는 것 (시연 범위 밖)
- **음성 기록(STT)**: `POST /teams/{team_id}/meetings/audio` (음성 파일 → 텍스트·화자 분리). 지금은 "이름: 내용"을 직접 입력·붙여넣기
- **애플 로그인**: `POST /auth/oauth/apple` (현재 501). 버튼은 "준비 중"
- **외부 협업 도구 연동**: `GET/POST/DELETE /me/integrations/{provider}` (구글 드라이브·피그마·구글 캘린더). 지금은 "준비 중"
- **팀 삭제**: 서버의 `DELETE /teams/{team_id}`는 확인했습니다. 프론트 연결은 Figma에 화면이 없어 디자이너 확인 후 진행 (요청 아님, 알림용)
