# 진행 상황

> 새 대화를 시작하면 이 문서부터 읽기. 기능 하나가 끝날 때마다 갱신.
> 마지막 갱신: 2026-12-15 밤 (12-01~04·13 완료)

## 완료한 기능

| 기능 | Figma | 이슈 | PR |
| --- | --- | --- | --- |
| 프로젝트 초기 세팅, 작업 규칙 | - | #1, #3 | #2, #4 |
| 공통 (api.js, common.js, ui.js, layout.js, common.css) | 11 | #5 | #6 |
| 로그인·회원가입·오프닝 | 01, 03, 11-02, 오프닝 | #7 | #8 |
| 팀 시작·초대 링크·팀 입장, 프로젝트 작업실 틀, 초대 모달 | 07, 02, 13 | #9 | #10 |
| 회의 화면 → AI 분석 → AI 업무 분배기(초안 검토·확정) | 543:142, 09 | #11 | #12 |
| 작업 보드(칸반), 상태 변경·완료 제출·승인·보완 요청, 진행률 패널 | 13 | #13 | #14 |
| 할 일 자료 업로드·목록·다운로드 | 13 (Figma 없음) | #15 | #17 |
| 리포트 생성기 (프로젝트 정보·5각형·막대·표·분석 카드·PDF) | 리포트생성기 | #18 | #19 |
| 수신함 (마감 임박·알림·기여도·회의록 요약) + 공통 상단바 | 08 | #20 | #21 |
| 메인 (내 작업·캘린더·최근 완료·팀 활동) | 543:775 | #22 | #23 |
| 팀 관리 (이름·마감일, 팀장 위임, 내보내기, 나가기) | Figma 없음 | #24 | #25 |
| 마이페이지 (프로필 카드·레벨·배지·기본 정보·협업 스타일·도구 연동·알림 설정) | 12 | #30 | #31 |
| 팀플 전용 Q&A (캐릭터 4명, 첫 대화·대화 중·새 메시지·답변 실패·전송 실패) | 10 | #32 | #33 |
| AI 비서 (카드 4장 선택, 캐릭터 탭 대화, 내 프로젝트 연결) | AI 비서 543:1361 | #36 | #37 |
| 배포 서버 연결 + 구글 로그인 | 01 | #40 | #41 |
| 비밀번호 재설정 | Figma 없음 | #42 | #43 |
| 초대 링크 localhost 수정 | 13 | #44 | #45 |
| 가입 이메일 인증 | 04 | #46, #50 | #47, #51 |
| 캐릭터 만들기 (표정·색 조합) | 06 | #48 | #52 |
| 초대 (미리보기·검색 초대·받은 초대) | 02, 13 | #54 | #55 |
| 회의 미리보기 + 배분 동의 | 09-05, 회의 | #57 | #58 |
| 팀 코멘트 | 프로젝트 화면 | #59 | #60 |
| 교과목·역할 설명·초대 코드 재발급 | 팀 관리, 13, 리포트 | #62 | #63 |
| 새 필드로 임시값 교체 | 리포트, 09, 보드 카드 | #64 | #65 |
| 할 일 상세 오른쪽 패널·완료 제출·승인·보완 요청 (실서버 테스트 계정 A·B로 확인) | 17, 18 | #76 | #77 |
| 새 작업 추가·할 일 수정 모달 (제목·담당자·마감일·난이도) | 17-05~08 | #79 | (PR) |
| 회의록 목록·상세 (탭·표·요약·발언·할 일·삭제·원문 보기) | 11 | #84 | #85 |
| 회의록 올리기(붙여넣기)·AI 분석 중 화면 | 12-01~04, 13 | #86 | #87 |
| 작업실 헤더 기간 '시작 – 마감' (나머지는 이미 Figma 16과 같음) | 16 | #91 | #92 |
| 홈 검색 (상단바 드롭다운·검색 결과·결과 없음, 최근 검색) | 09-10~12 | #93 | #94 |
| 일정 (월간 캘린더·일정 추가 모달, 이 기기에 저장) | 09-04·05 | #95 | #96 |
| 최근 완료·팀 활동 (표·통계·더보기 메뉴·활동 피드·팀원 선택) | 09-06~09 | #97 | #98 |
| 챗봇 선택·대화 합치기 (AI 도구 > 팀플 전용 Q&A = assistant, qna.html은 이동) | 14 | #99 | #100 |
| 보완 요청 사유 Task 필드·자료 삭제 API 연동 | 18-05, 19 | #102 | #103 |
| 실시간 회의 재디자인 (채팅 형식·일시정지·마이크 권한 없음·끝내기 확인) | 12-05~08 | #88 | #105 |
| 퀵메모 포스트잇 보드 (자유 보드·카드 그리드·AI 요약 띠·보드 메뉴, 이 기기에 저장) | 핵심 퀵메모(22) | #108 | #109 |
| 팀 관리 페이지 (모달 → 전용 페이지, 팀장·팀원 시점, 확인 창 문구) | 21-01~07 | #110 | (PR) |

## 실서버 테스트 계정
- 계정 A·B 이메일·비밀번호는 `.env.local`(커밋 금지). 팀 "소프트웨어 챌린지"(id 6)에 둘 다 들어 있음. 화면 캡처는 가짜 서버 말고 이 계정으로 실서버에서 찍을 것
- **2026-12-15 밤 Figma_update 폴더(새 번호 체계 전체)** 받음 → 신규 21 팀 관리 ✅, 24 빈 상태·오류, 26 화면 크기 안내, 20 리포트 확인 필요. 나머지는 옛 화면과 비교해 달라진 것만 수정
- 새로 받은 Figma(17~19 할 일·완료·자료, 11 회의록, 12·13 회의, 16 작업실, 09 홈, 14 챗봇 선택, 23 프로필 메뉴)는 `Pictures/Screenshots/ADOZ/figma/`에 있음. 구현 순서: ✅18·17·19 → ✅11 회의록 목록·상세 → ✅12-01~04·13 회의록 올리기·분석 중 → ✅16 작업실 → **09 홈: ✅검색·일정·최근 완료·팀 활동 모두 ✅ (09 홈 끝). 14 챗봇 합치기도 ✅**, 12-05~08 실시간 회의 재디자인 ✅(#88) → 16 → 09 홈 → 챗봇(Q&A = 선택→대화)

## 배포
- **프론트 주소: https://adoz-frontend-iota.vercel.app** (`adoz-frontend.vercel.app`은 다른 사람이 써서 `-iota`가 붙음)
- Vercel 프로젝트 `adoz-frontend` (GitHub `ADOZ-project/ADOZ-frontend` 연결, Production Branch = `main`, 프레임워크 Other·빌드 없음)
- 첫 배포: 2026-12-14 릴리스 PR #27 (dev → main). 이후 main에 머지하면 자동 배포
- CORS·구글 OAuth '승인된 JavaScript 원본'에 넣을 출처: `https://adoz-frontend-iota.vercel.app`, 로컬 `http://localhost:5500`, `http://127.0.0.1:5500`

## 새 API.md (2026-12-15 교체) — 임시 처리한 화면을 새 API로 바꿀 것
- `API_BASE_URL` = `https://adoz-backend-production.up.railway.app` (로컬 테스트는 `localStorage.adoz_api_base`로 바꿈), 구글 클라이언트 ID는 `config.js`
- 구글 로그인 완료 (#40). 애플은 서버 501 → "준비 중" 유지
- 바꿀 것 (우선순위 순)
  1. ✅ 실서버 확인 (2026-12-15, API 직접 호출): CORS(배포 주소·localhost:5500·127.0.0.1:5500 모두 허용), 가입→로그인→팀 생성→회의록 분석(2.5초)→확정→할 일 상태 변경→기여도·이력·PDF 리포트 정상. 프론트가 쓰는 필드(`raw_text`, 상태 `TODO/DOING/REVIEW/DONE`)도 서버와 일치. 업로드·브라우저 화면 확인은 아직
  2. ✅ 비밀번호 재설정(`/auth/password-reset`, `/confirm`) — `reset-password.html` (Figma 화면 없음, 임시 구현) (#42)
  3. ✅ 가입 이메일 인증(`/auth/email-code`, `/verify`) — `verify-email.html` (Figma 04-01~05 그대로) (#46, #50)
  4. ✅ 캐릭터 만들기 — `character.html` (Figma 06-01~09). 몸통은 `PATCH /me {character}`, 표정·색·이름은 이 기기에만(`adoz_look_{id}`) → 백엔드에 `face`·`color`·`nickname` 요청. `characterOf`는 서버 character 우선(`js/characters.js`). 마이페이지 프로필에 꾸민 모양 반영, 다른 화면 아바타는 아직 몸통만 (#48)
  5. ✅ 초대 미리보기 `GET /invites/{code}`(02), 사용자 검색·직접 초대·"수락 대기중"(13 초대 모달), 받은 초대 수락·거절(수신함·07, Figma 없음), 알림 `invited`·`invite_accepted` (#54)
  6. 회의 실시간 미리보기 `POST /meetings/preview`, 배분 동의 `POST /meetings/{id}/agree` — 회의 화면, 09-05
  7. ✅ 팀 코멘트 `GET·POST /teams/{id}/comments` (프로젝트 화면 코멘트 카드, #59) — 작업 보드 코멘트
  8. 팀원 역할 설명 `PATCH /teams/{id}/members/{uid}`, 초대 코드 재발급, 팀 교과목(`PATCH /teams`)
  9. ✅ `Team`·`Task`·`Score` 새 필드 반영: 리포트 피드백 축(`feedback_share`)·AI 코멘트(`ai_comment`)·진행 기간 시작(`created_at`), 분배기 `reroll_used`(한 요청 전송), 카드 `comment_count` (#64)
- 마이페이지의 학교·소개·협업 스타일 등은 여전히 API 없음 (`PATCH /me`는 캐릭터만)

## 진행 중
- 지금까지 PR은 모두 목 API로만 확인함. 백엔드 주소를 받으면 업로드·PDF·알림·팀 관리 실서버 테스트 (안 되면 fix 브랜치)
- 자료 업로드(#17)는 dev에 머지됨. 서버 배포 주소를 받으면 업로드·PDF 실서버 테스트 필요 (안 되면 fix 브랜치)
- 회의 화면 아이콘 4개(door, mic, pause, person-add)는 Figma 내보내기본으로 교체됨

## 남은 작업 (CLAUDE.md 우선순위 순)
1. 위 '새 API.md' 목록대로 임시 처리 화면 교체 → 실서버 테스트 → dev → main 배포
2. 구현됐는지 확인할 스크린샷: `AI 회의내용 & 핵심 퀵메모 _자유 뷰`, `카드 그리드 뷰`, `새 프로젝트 생성 및 팀원 초대 화면 (카드 UI)`, `호버하면 색상 나오게`, 13 메모 탭(682:5521, API 없음), 14 챗봇 대화(682:8760)

## Figma 페이지별 화면과 API

| Figma | 화면 | 파일 | 쓰는 API |
| --- | --- | --- | --- |
| 오프닝 543:1355 | 첫 화면 → 로그인/메인 | `index.html` | - (토큰 유무) |
| 01 로그인 669:153 | 로그인, 비밀번호 찾기 | `login.html`, `reset-password.html` | `POST /auth/login`, `GET /me`, `POST /auth/password-reset(/confirm)` |
| 02 팀 초대 링크 669:366 | 초대 링크 (로그인 전/후·만료·꽉 참) | `invite.html` | `GET /invites/{code}`, `POST /teams/join` |
| 03 회원가입 669:479 | 회원가입 | `signup.html` | `POST /auth/register` |
| 04 이메일 인증 669:1117 | 인증 코드 | `verify-email.html` | `POST /auth/email-code`, `/auth/email-code/verify` (로그인 403이면 이 화면으로) |
| 05 구글·애플 가입 669:1375 | 간편 가입 | - | 없음 ("준비 중") |
| 06 나만의 캐릭터 669:1503 | 캐릭터 만들기 (몸통·표정·색·이름) | `character.html` (`js/mascot.js`) | `PATCH /me {character}` (표정·색·이름은 로컬) |
| 07 팀 합류 669:2835 | 팀 시작하기·입장 완료 | `team-start.html`, `team-joined.html` | `POST /teams`, `POST /teams/join`, `GET /teams` |
| 08 수신함 669:2916 | 알림 목록 | `inbox.html` | `GET /me/notifications`, `POST /me/notifications/read` |
| 09 AI 업무 분배기 669:3986 | 초안 검토·룰렛·확정 | `distributor.html` | `GET /teams/{id}/meetings`, `GET /meetings/{id}`, `PATCH·POST·DELETE /tasks`, `POST /meetings/{id}/confirm` |
| 10 팀플 전용 Q&A 669:5551 | 캐릭터 챗봇 | `qna.html` (+ `js/qna-bot.js`) | 챗봇 API 없음 → `GET /me/tasks`, `GET /teams/{id}/tasks`, `GET /teams/{id}/meetings`, `GET /meetings/{id}`로 규칙 기반 답변, 기록은 localStorage `adoz_qna_{me}_{team}` |
| 11 공통 669:6397 | 로딩·확인 모달·토스트 | `js/ui.js` | - |
| 12 마이페이지 682:191 | 계정 및 프로필 설정 | `mypage.html` | `GET /me`, `GET /teams`, `GET /teams/{id}/contributions` (수정 API 없음 → localStorage `adoz_profile_{id}`) |
| 13 프로젝트 관리 682:427 | 작업실·작업 보드·초대 모달·리포트 생성기 | `project.html` | `GET /teams/{id}`, `GET /teams/{id}/tasks`, `POST /teams/{id}/tasks`, `PATCH /tasks/{id}`, `POST /tasks/{id}/approve·reject`, `GET /teams/{id}/contributions`, (예정) `POST /teams/{id}/report` |
| 13 메모 탭 682:5521 | 메모·팀 채팅 | - | 없음 |
| 14 챗봇 대화 682:8760 | 챗봇 | - | 없음 |
| 회의 543:142 | 회의 대화 입력 → AI 분석 | `meetings.html` | `POST /teams/{id}/meetings` (타임아웃 95초) |
| 메인 543:775 | 메인 대시보드 | `main.html` | `GET /me/tasks`, `GET /teams`, `GET /teams/{id}/tasks` |
| 리포트 543:388 | 리포트 생성기 | `report.html` | `GET /teams/{id}/contributions(/history)`, `POST /teams/{id}/report` |
| AI 비서 543:1361 | 챗봇 선택 4개·대화 | `assistant.html` | 챗봇 API 없음 → Q&A 규칙(`tryHandlers`) + `GET /teams/{id}/contributions`, 기록은 localStorage `adoz_asst_{me}_{team}` |

## 테스트 방법 메모
- 로컬 백엔드(SQLite)를 `uvicorn app.main:app --port 8000`으로 띄우고, 헤드리스 Chrome(CDP) 스크립트로 실제 API 테스트
- 프론트: `python -m http.server 5500` 또는 Live Server(5500)
