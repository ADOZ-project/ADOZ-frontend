# ADOZ 백엔드 API 명세서

팀플 회의록 → AI 할 일 배정 → 기여도 측정 → PDF 리포트 서비스의 REST API.

| 항목 | 내용 |
|---|---|
| 기준 코드 | `ADOZ-project/ADOZ-backend` `main` (c31adb0, 완료 승인·팀 관리 API 포함) + **프론트 요청 반영분**(비밀번호 재설정·가입 이메일 인증·구글 로그인·초대·코멘트 등, 머지되면 `main`에 포함) |
| 작성일 / 갱신일 | 2026-12-10 / 2026-12-14 (프론트 요청 사항 반영) |
| 엔드포인트 수 | 51개 |
| Base URL | 배포: `https://adoz-backend-production.up.railway.app` · 로컬 개발: `http://localhost:8000` |
| 실시간 문서 | `/docs`(Swagger UI), `/openapi.json` — 코드가 바뀌면 이 문서보다 **Swagger가 항상 최신** |

> 이 문서의 응답 예시는 서버를 실제로 실행해서 받은 값이다. 표기가 헷갈리거나 응답이 다르면 백엔드 담당에게 알려줄 것.

---

## 목차
1. [공통 규칙](#1-공통-규칙)
2. [상태값·용어](#2-상태값용어)
3. [데이터 모델](#3-데이터-모델)
4. [권한 요약](#4-권한-요약)
5. [API 상세](#5-api-상세)
6. [화면 흐름별 호출 순서](#6-화면-흐름별-호출-순서)
7. [기여도 계산 규칙](#7-기여도-계산-규칙)
8. [프론트 구현 체크리스트](#8-프론트-구현-체크리스트)
9. [알려진 한계](#9-알려진-한계)

### 엔드포인트 한눈에 보기

| 분류 | Method | Path | 설명 | 인증 |
|---|---|---|---|---|
| 인증 | POST | `/auth/register` | 회원가입 | - |
| | POST | `/auth/login` | 로그인(토큰 발급) | - |
| | POST | `/auth/password-reset` | 비밀번호 재설정 인증번호 메일 발송 | - |
| | POST | `/auth/password-reset/confirm` | 인증번호 확인 + 새 비밀번호로 변경 | - |
| | POST | `/auth/email-code` | 가입 이메일 인증번호 발송 | - |
| | POST | `/auth/email-code/verify` | 가입 이메일 인증번호 확인 | - |
| | POST | `/auth/oauth/{provider}` | 간편 로그인 (구글. 애플은 501) | - |
| | GET | `/me` | 내 정보 | ✅ |
| | PATCH | `/me` | 내 프로필(캐릭터) 수정 | ✅ |
| | PUT | `/me/fcm-token` | 푸시 토큰 등록 (웹은 사용 안 함) | ✅ |
| 알림 | GET | `/me/notifications` | 내 알림 목록 | ✅ |
| | POST | `/me/notifications/read` | 알림 모두 읽음 처리 | ✅ |
| 사용자 | GET | `/users/search` | 팀원 초대용 사용자 검색 | ✅ |
| 팀 | POST | `/teams` | 팀 생성 | ✅ |
| | POST | `/teams/join` | 초대 코드로 참여 | ✅ |
| | GET | `/teams` | 내 팀 목록 | ✅ |
| | GET | `/teams/{team_id}` | 팀 상세 | ✅ |
| | PATCH | `/teams/{team_id}` | 팀 이름·마감일·교과목 수정 (팀장) | ✅ |
| | POST | `/teams/{team_id}/leader` | 팀장 위임 (팀장) | ✅ |
| | PATCH | `/teams/{team_id}/members/{user_id}` | 팀원 역할 설명 수정 (본인·팀장) | ✅ |
| | DELETE | `/teams/{team_id}/members/{user_id}` | 팀 나가기 / 내보내기 | ✅ |
| | POST | `/teams/{team_id}/invite-code/renew` | 초대 코드 재발급 (팀장) | ✅ |
| 초대 | GET | `/invites/{invite_code}` | 초대 링크 미리보기 (로그인 전) | - |
| | POST | `/teams/{team_id}/invites` | 사용자에게 직접 초대 보내기 | ✅ |
| | GET | `/me/invites` | 내가 받은 초대 | ✅ |
| | POST | `/me/invites/{invite_id}/accept` | 초대 수락 | ✅ |
| | POST | `/me/invites/{invite_id}/decline` | 초대 거절 | ✅ |
| 회의록 | POST | `/teams/{team_id}/meetings` | 회의록 등록 + AI 분석 | ✅ |
| | GET | `/teams/{team_id}/meetings` | 회의록 목록 | ✅ |
| | GET | `/meetings/{meeting_id}` | 회의록 상세 | ✅ |
| | POST | `/meetings/preview` | 실시간 미리보기 (저장 안 함) | ✅ |
| | POST | `/meetings/{meeting_id}/agree` | 배분 결과에 동의 | ✅ |
| | POST | `/meetings/{meeting_id}/confirm` | 할 일 초안 확정·배정 | ✅ |
| | DELETE | `/meetings/{meeting_id}` | 회의록 삭제 | ✅ |
| 할 일 | GET | `/me/tasks` | 내 할 일 | ✅ |
| | GET | `/teams/{team_id}/tasks` | 팀 할 일 | ✅ |
| | POST | `/teams/{team_id}/tasks` | 할 일 직접 추가 | ✅ |
| | GET | `/tasks/{task_id}` | 할 일 상세 | ✅ |
| | PATCH | `/tasks/{task_id}` | 할 일 수정 / 상태 변경 / 완료 제출 | ✅ |
| | POST | `/tasks/{task_id}/approve` | 완료 승인 | ✅ |
| | POST | `/tasks/{task_id}/reject` | 보완 요청 | ✅ |
| | DELETE | `/tasks/{task_id}` | 할 일 삭제 | ✅ |
| 코멘트 | GET | `/teams/{team_id}/comments` | 팀 코멘트 목록 | ✅ |
| | POST | `/teams/{team_id}/comments` | 코멘트 작성 | ✅ |
| 자료 | POST | `/tasks/{task_id}/uploads` | 자료 업로드 | ✅ |
| | GET | `/tasks/{task_id}/uploads` | 자료 목록 | ✅ |
| | GET | `/uploads/{upload_id}/file` | 원본 파일 다운로드 | ✅ |
| 기여도 | GET | `/teams/{team_id}/contributions` | 팀원별 기여도 | ✅ |
| | GET | `/teams/{team_id}/contributions/history` | 기여도 변화 이력(차트용) | ✅ |
| | POST | `/teams/{team_id}/report` | 기여도 리포트 PDF 생성 | ✅ |
| 기타 | GET | `/health` | 서버 상태 확인 | - |

---

## 1. 공통 규칙

### 1.1 요청·응답 형식
- 요청·응답 본문은 `application/json; charset=utf-8`. 파일 업로드만 `multipart/form-data`.
- 경로의 `{team_id}`, `{task_id}` 등은 정수 ID.
- 목록 API에는 **페이지네이션이 없다**(전체를 한 번에 반환). 단, `/me/notifications`는 최신 100개까지만 반환.

### 1.2 인증
- 아래를 제외한 **모든 API는 로그인 필요**: `/auth/*`(가입·로그인·인증번호·간편 로그인), `GET /invites/{invite_code}`(초대 미리보기), `/health`.
- 로그인으로 받은 `access_token`을 헤더에 넣는다.

```
Authorization: Bearer <access_token>
```

- 토큰은 JWT(HS256), **발급 후 7일간 유효**. 리프레시 토큰은 없으며 만료되면 다시 로그인한다.
- 토큰이 없거나, 잘못되었거나, 만료되었으면 `401`.
- `login` 응답에는 사용자 정보가 없다. 로그인 직후 `GET /me`로 조회한다.

### 1.3 날짜·시간

| 종류 | 형식 | 기준 | 해당 필드 |
|---|---|---|---|
| 날짜 | `YYYY-MM-DD` | **한국 날짜(KST) 그대로**, 시간대 변환하지 말 것 | `due_date`, `deadline`, `meeting_date` |
| 일시 | ISO 8601, **항상 `Z`로 끝나는 UTC** | UTC | `completed_at`, `created_at`, `confirmed_at`, `invite_expires_at`, `expires_at`, 이력의 `at` |

예: `2026-12-12T05:38:00Z` 또는 `2026-12-12T05:38:00.123456Z`(소수점 이하는 있을 수도 없을 수도 있다). 모든 일시 필드가 `Z`로 끝나므로 `new Date(값)`으로 바로 파싱하면 된다. 화면에는 한국 시간으로 표시한다.

```js
const fmtKst = (s) => new Date(s).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
```

> 이전 버전은 응답마다 `Z`가 있기도 하고 없기도 했다. 이번 업데이트로 **전부 `Z`로 통일**되었다. 예전에 만든 보정 함수(`parseUtc`)는 `Z`가 있으면 그대로 두므로 계속 써도 문제없다.

---

### 1.4 에러 응답

| 상태 | 의미 | `detail` 형식 |
|---|---|---|
| 400번대 비즈니스 오류 | 아래 표 참고 | 문자열: `{"detail": "메시지"}` |
| 422 (입력값 형식 오류) | 필드 검증 실패 | 배열: `{"detail": [{"type", "loc", "msg", "input", "ctx"}]}` |
| 409 (회의록 확정 시 담당자 미정) | 예외적으로 객체 | `{"detail": {"message": "...", "task_ids": [3]}}` |

```json
{"detail": "이미 가입된 이메일입니다"}
```

```json
{"detail": [{"type": "string_too_short", "loc": ["body", "password"],
             "msg": "String should have at least 8 characters",
             "input": "1", "ctx": {"min_length": 8}}]}
```

`detail`이 문자열인 경우 **그대로 사용자에게 보여줘도 되는 한국어 문장**이다. 422 배열은 `loc`의 마지막 값이 오류가 난 필드명이다.

| 코드 | 언제 |
|---|---|
| 200/201/204 | 성공 (201 = 생성, 204 = 본문 없음) |
| 400 | 인증번호가 맞지 않음 (비밀번호 재설정·가입 이메일 인증) |
| 401 | 로그인 필요 / 토큰 오류·만료 / 로그인 정보 불일치 / 구글 토큰 검증 실패 |
| 403 | 팀 멤버가 아님 / 권한 없음(팀장 전용 등) / 본인 할 일을 스스로 승인 / **이메일 인증 전 로그인** / **팀 정원(8명) 초과** |
| 404 | 대상이 없음 (초대 코드, 회의록, 할 일, 파일, 받은 초대) |
| 409 | 현재 상태에서 불가능한 요청 (이미 가입, 이미 참여, 이미 초대함, 상태 충돌, 다시 돌리기 재사용 등) |
| 410 | 인증번호가 만료되었거나 오답 횟수 초과 → 새 인증번호를 받아야 함 / **초대 링크 만료** |
| 413 | 업로드 파일이 10MB 초과 |
| 415 | 지원하지 않는 파일 형식 |
| 422 | 입력값 오류 / 팀원이 아닌 사용자를 지정 |
| 429 | 너무 자주 요청함 (인증번호 재전송은 60초 간격). `Retry-After` 헤더에 남은 초 |
| 501 | 애플 로그인 (아직 지원하지 않음) |
| 503 | 구글 로그인이 서버에 아직 설정되지 않음 |

### 1.5 CORS와 파일 다운로드
- 허용된 출처: Vercel 주소와 `localhost:5500`·`127.0.0.1:5500` (다른 주소는 백엔드에 요청). `Content-Disposition` 헤더는 브라우저에서 읽을 수 있게 노출되어 있다.
- **PDF 리포트와 업로드 파일 다운로드는 `Authorization` 헤더가 필요**해서 `<a href>`나 `window.open`으로는 받을 수 없다. `fetch`로 받아서 Blob으로 저장한다.

```js
async function download(url, token) {
  const res = await fetch(url, { method: url.endsWith("/report") ? "POST" : "GET",
                                 headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error((await res.json()).detail);

  // 파일명: Content-Disposition: attachment; filename*=UTF-8''%EB%AA%85...
  const cd = res.headers.get("Content-Disposition") || "";
  const m = cd.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  const filename = m ? decodeURIComponent(m[1]) : "download";

  const a = document.createElement("a");
  a.href = URL.createObjectURL(await res.blob());
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
```

---

## 2. 상태값·용어

### 2.1 할 일 상태 `status`

| 값 | 의미 |
|---|---|
| `DRAFT` | AI가 추출했거나 수동으로 만든 **초안**. 회의록 확정 전. 담당자에게 보이지 않는다. |
| `TODO` | 확정되어 배정됨, 시작 전 |
| `DOING` | 진행 중 |
| `REVIEW` | 담당자가 완료를 **제출**했고, 다른 팀원의 **승인 대기** 중 |
| `DONE` | 승인 완료. 이때부터 기여도(할 일 점수)에 반영된다 |

```
 (AI 추출 / 수동 초안)   회의록 confirm      담당자가 PATCH status=DONE     다른 팀원 approve
     DRAFT ───────────────▶ TODO ◀──▶ DOING ─────────────────▶ REVIEW ───────────────▶ DONE
                                         ▲                          │
                                         └──── reject (보완 요청) ───┘
```

- `TODO ↔ DOING`은 담당자(또는 팀장)가 `PATCH`로 자유롭게 변경.
- `REVIEW`/`DONE`에서 `TODO`/`DOING`으로 `PATCH`하면 제출·완료가 취소된다(`completed_at`이 `null`로 초기화).
- **팀원이 1명뿐인 팀**은 승인할 사람이 없으므로 제출 즉시 `DONE`.
- `status`에 `DRAFT`를 직접 지정할 수는 없다.

### 2.2 팀 역할 `role`
`leader`(팀장) / `member`(팀원). 팀 생성자가 최초 팀장이며 위임할 수 있다.

### 2.3 알림 종류 `kind`

| kind | 받는 사람 | 발생 시점 |
|---|---|---|
| `assigned` | 담당자 | 회의록 확정 시, 또는 팀장이 다른 팀원에게 직접 할 일을 추가했을 때 |
| `review` | 담당자를 제외한 모든 팀원 | 담당자가 완료를 제출했을 때 (승인 요청) |
| `praise` | 담당자 | 마감 내(또는 마감일 없음)에 제출한 할 일이 승인되었을 때, 또는 1인 팀에서 마감 내 완료 |
| `approved` | 담당자 | 마감을 넘겨 제출한 할 일이 승인되었을 때 |
| `rejected` | 담당자 | 보완 요청을 받았을 때 (사유가 있으면 `message` 끝에 `(사유)`로 붙음) |
| `invited` | 초대받은 사람 | 팀원이 검색으로 팀 초대를 보냈을 때 (`task_id`는 `null`) |
| `invite_accepted` | 초대한 사람 | 상대가 초대를 수락했을 때 (`task_id`는 `null`) |
| `due_soon` | 담당자 | 마감 **하루 전** (매일 오전 9시 KST 점검) |
| `due_today` | 담당자 | 마감 **당일** |
| `overdue` | 담당자 | 마감이 **지났는데** `TODO`/`DOING`인 할 일 (지난 동안 매일) |

`message`는 서버가 마스코트 말투로 만들어서 내려준다. 프론트는 그대로 표시하면 된다.

### 2.4 회의록 `ai_source`
`rule` = AI를 사용하지 못해 **규칙 기반으로 분석**한 결과(AI 키 미설정이거나 AI 호출 실패 시 자동 폴백). 그 외 값(`openai`, `groq` 등)은 AI 제공자 이름. `rule`일 때는 요약이 회의록 앞부분 발췌 수준이라 품질이 낮다.

### 2.5 성향 라벨 `persona`
기여도 수치로 정해지는 고정 라벨: `탐색 중인 새싹형`, `칼마감 지킴이형`, `아이디어 뱅크형`, `든든한 실행가형`, `꼼꼼한 문서 장인형`.

---

## 3. 데이터 모델

### User
| 필드 | 타입 | 설명 |
|---|---|---|
| `id` | int | |
| `name` | string | 1~30자 |
| `email` | string | 소문자로 저장됨 |
| `character` | `"a"` \| `"d"` \| `"o"` \| `"z"` \| null | 선택한 캐릭터. `null`이면 프론트가 user_id로 자동 배정 |
| `email_verified` | bool | 가입 이메일 인증을 마쳤는지. 기존 가입자·구글 로그인 사용자는 `true` |

### Team
| 필드 | 타입 | 설명 |
|---|---|---|
| `id` | int | |
| `name` | string | 1~100자 |
| `invite_code` | string | 6자리. 영문 대문자+숫자(헷갈리는 `I O 0 1` 제외). **팀원 누구나 볼 수 있음** |
| `invite_expires_at` | datetime \| null | 초대 코드 만료 시각(UTC). 만들거나 재발급한 시점부터 **7일** |
| `deadline` | date \| null | 팀 프로젝트 마감일 |
| `subject` | string \| null | 교과목·소속 (최대 100자, 리포트의 "프로젝트 정보") |
| `created_at` | datetime | 팀을 만든 시각(UTC) — 진행 기간의 시작일 |
| `max_members` | int | 팀 정원 (현재 8) |
| `members` | Member[] | |
| `pending_invites` | PendingInvite[] | 직접 초대를 보냈고 아직 수락·거절하지 않은 사람 ("수락 대기중") |

### Member
| 필드 | 타입 | 설명 |
|---|---|---|
| `user_id` | int | |
| `name` | string | |
| `role` | `"leader"` \| `"member"` | |
| `position` | string \| null | 역할 설명 (예: `"UI/UX 설계"`, 최대 50자) |
| `character` | `"a"`\|`"d"`\|`"o"`\|`"z"` \| null | 그 사람의 캐릭터 |

### PendingInvite
| 필드 | 타입 | 설명 |
|---|---|---|
| `id` | int | 초대 ID |
| `user_id`, `name`, `character` | | 초대받은 사람 |
| `status` | `"pending"` | 목록에는 대기중인 초대만 나온다 |
| `created_at` | datetime | |

### Task
| 필드 | 타입 | 설명 |
|---|---|---|
| `id` | int | |
| `team_id` | int | |
| `meeting_id` | int \| null | 출처 회의록. 직접 추가했거나 회의록이 삭제되면 `null` |
| `assignee_id` | int \| null | 담당자. 미정이면 `null` |
| `assignee_name` | string \| null | 담당자 이름 |
| `assignee_name_raw` | string \| null | AI가 회의록에서 뽑은 **담당자 원문**. 팀원과 매칭에 실패하면 `assignee_id`는 `null`인데 이 값은 남아 있어 "AI는 '김철수'로 인식함" 같은 안내에 쓸 수 있다. 직접 추가한 할 일은 `null` |
| `title` | string | 최대 300자 |
| `due_date` | date \| null | |
| `difficulty` | int | 1(쉬움)~3(어려움), 기본 2. 기여도 가중치로 쓰인다 |
| `status` | string | [2.1](#21-할-일-상태-status) 참고 |
| `category` | string \| null | 카드 위 태그 (최대 20자. 예: "기획", "디자인", "개발", "자료조사") |
| `description` | string \| null | 제목 아래 한 줄 설명 (최대 200자) |
| `progress` | int | 작업 진행률 0~100 (상태와 별개로 담당자·팀장이 직접 입력, 기본 0) |
| `reroll_used` | bool | 룰렛 "다시 돌리기"를 이미 썼는지 (할 일마다 1번) |
| `comment_count` | int | 이 할 일에 달린 코멘트 수 |
| `completed_at` | datetime \| null | **완료 제출 시각**(승인 시각이 아님). 마감 준수 판정 기준 |

### MeetingBrief
| 필드 | 타입 | 설명 |
|---|---|---|
| `id` | int | |
| `title` | string | |
| `meeting_date` | date | |
| `confirmed` | bool | 할 일 초안이 확정되었는지 |
| `confirmed_at` | datetime \| null | 확정한 시각(UTC). 확정 전이면 `null` |
| `ai_source` | string | [2.4](#24-회의록-ai_source) 참고 |

### Meeting (= MeetingBrief + 아래)
| 필드 | 타입 | 설명 |
|---|---|---|
| `team_id` | int | |
| `summary` | string | AI 요약 |
| `utterance_count` | int | 인식된 발언(줄) 수 |
| `agreed_user_ids` | int[] | 배분 결과에 동의한 팀원 (지금 팀원인 사람만) |
| `tasks` | Task[] | 이 회의에서 나온 할 일 (초안 포함 모든 상태) |

### Upload
| 필드 | 타입 | 설명 |
|---|---|---|
| `id` | int | |
| `task_id` | int | |
| `user_id` | int | 업로드한 사람 (기여도는 업로더 기준) |
| `filename` | string | 원본 파일명 |
| `char_count` | int | 공백 제외 글자 수 |
| `created_at` | datetime | UTC |

### Comment
| 필드 | 타입 | 설명 |
|---|---|---|
| `id`, `team_id` | int | |
| `task_id` | int \| null | 특정 할 일에 단 코멘트면 그 ID, 팀 공용이면 `null` |
| `user_id`, `name`, `character` | | 작성자 |
| `content` | string | 1~200자 |
| `created_at` | datetime | UTC |

### Score (기여도)
| 필드 | 타입 | 설명 |
|---|---|---|
| `user_id`, `name` | int, string | |
| `total` | float | **종합 기여도, 0~100** (소수점 정리 안 됨 → 화면에서 반올림) |
| `speech_share` | float | 발언 비중 **0~1** |
| `task_share` | float | 할 일 비중 **0~1** |
| `upload_share` | float | 자료 작성 비중 **0~1** |
| `speech_chars` | int | 회의 발언 글자 수 |
| `upload_chars` | int | 업로드 자료 글자 수 |
| `tasks_assigned` | int | 배정된 할 일 수 (초안 제외) |
| `tasks_done` | int | 승인 완료(`DONE`)한 할 일 수 |
| `on_time_rate` | float \| null | 마감 준수율 **0~1**. 평가 대상 할 일이 없으면 `null` |
| `persona` | string | [2.5](#25-성향-라벨-persona) 참고 |
| `feedback_count` | int | 완료 **승인 + 보완 요청 + 코멘트**를 남긴 횟수 (이 기능 도입 전의 승인·보완 요청은 기록이 없어 세지 않음) |
| `feedback_share` | float | 팀 전체 피드백 중 내 비중 **0~1**. 아직 피드백이 없으면 전원 0 |
| `ai_comment` | string | "AI 평가 코멘트". 수치에 근거한 1~2문장 (AI를 쓸 수 없으면 템플릿 문장). 기여도 수치가 바뀐 뒤 처음 조회할 때 새로 만들어져서 **그 호출만 수 초 걸릴 수 있다** |

> `feedback_count`·`feedback_share`는 5각형 "피드백 기여도" 축용이며 **종합 점수 `total`에는 반영되지 않는다.**

> ⚠️ `Score`의 비중은 **0~1**, `history`의 값은 **0~100**이다. 단위가 다르다.

### Notification
| 필드 | 타입 | 설명 |
|---|---|---|
| `id` | int | |
| `task_id` | int \| null | 관련 할 일 |
| `kind` | string | [2.3](#23-알림-종류-kind) 참고 |
| `message` | string | 표시용 문장 |
| `is_read` | bool | |
| `created_at` | datetime | UTC |

---

## 4. 권한 요약

로그인한 사용자가 **그 팀의 멤버가 아니면 팀 하위 모든 API가 403**이다.

| 기능 | 팀원 | 담당자 | 팀장 | 비고 |
|---|:-:|:-:|:-:|---|
| 팀·회의록·할 일·기여도 조회 | ✅ | ✅ | ✅ | |
| 회의록 등록 | ✅ | | ✅ | |
| 회의록 확정(confirm) | ✅ | | ✅ | 팀원 누구나 가능 |
| 회의록 삭제 | 작성자만 | | ✅ | |
| **초안(DRAFT) 할 일** 수정·삭제 | ✅ | | ✅ | 팀원 누구나 |
| 할 일 직접 추가 (초안) | ✅ | | ✅ | 확정 전 회의록에 붙일 때 |
| 할 일 직접 추가 (바로 배정) | 본인에게만 | | 누구에게나 | |
| **확정된** 할 일의 내용 수정(제목·마감일·난이도·담당자·카테고리·설명) | ❌ | ❌ | ✅ | |
| 할 일 상태 변경 / 완료 제출 | ❌ | ✅ | ✅ | |
| 할 일 삭제(확정 후) | ❌ | ❌ | ✅ | 업로드 자료가 있으면 삭제 불가 |
| 완료 승인 / 보완 요청 | ✅ (본인 제외) | ❌ | ✅ (본인 제외) | **담당자 본인은 불가** |
| 자료 업로드·목록·다운로드 | ✅ | ✅ | ✅ | 다른 사람의 할 일에도 업로드 가능 |
| 팀 이름·마감일·교과목 수정, 팀장 위임, 초대 코드 재발급 | ❌ | | ✅ | |
| 팀원 역할 설명(position) 수정 | 본인만 | | ✅ (누구나) | |
| 사용자에게 직접 초대 보내기 | ✅ | | ✅ | 정원이 차면 불가 |
| 배분 결과 동의(agree) | ✅ | | ✅ | 확정 전 회의록만 |
| 할 일 진행률(progress) 변경 | ❌ | ✅ | ✅ | 확정된 할 일만 |
| 룰렛 다시 돌리기(reroll) | ✅ | | ✅ | 확정 전(DRAFT) 할 일만, 할 일마다 1번 |
| 코멘트 조회·작성 | ✅ | ✅ | ✅ | 팀원만 |
| 팀 나가기 | ✅ | | 위임 후 | 팀장은 다른 팀원이 있으면 먼저 위임해야 함 |
| 팀원 내보내기 | ❌ | | ✅ | |

---

## 5. API 상세

표기: **Body 필수**는 굵게. 필드 옆 `?`는 선택.

### 5.1 인증 / 내 정보

#### `POST /auth/register` — 회원가입
**Body**

| 필드 | 타입 | 규칙 |
|---|---|---|
| **name** | string | 1~30자 |
| **email** | string | 이메일 형식 |
| **password** | string | 8~128자 |

**201** → `User`
```json
{"id": 1, "name": "국다인", "email": "dain@adoz.kr", "character": null, "email_verified": false}
```
**에러**: `409` 이미 가입된 이메일입니다 · `422` 입력 형식 오류

> 가입 응답에는 토큰이 없다. 이어서 이메일 인증([아래](#post-authemail-code--가입-이메일-인증번호-발송))을 거친 뒤 `/auth/login`을 호출한다. (서버의 `EMAIL_VERIFICATION_REQUIRED`가 꺼져 있으면 인증 없이도 바로 로그인된다.)

#### `POST /auth/login` — 로그인
**Body**: **email**, **password**

**200**
```json
{"access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...", "token_type": "bearer"}
```
**에러**: `401` 이메일 또는 비밀번호가 올바르지 않습니다 (이메일 없음/비번 틀림을 구분하지 않음) · `403` **이메일 인증이 필요해요** (서버에서 이메일 인증을 필수로 켠 경우, 비밀번호는 맞지만 인증을 안 한 계정 → 인증번호 입력 화면으로 보내고 `POST /auth/email-code`로 재발송)

#### `POST /auth/password-reset` — 비밀번호 재설정 인증번호 요청
**Body**: **email**

가입된 이메일이면 **6자리 인증번호가 담긴 메일**을 보낸다(유효시간 10분). 새로 요청하면 이전 인증번호는 무효가 된다.

- **가입되지 않은 이메일이어도 똑같이 `204`** 를 반환한다(가입 여부를 외부에 노출하지 않기 위함). 화면에서도 "가입된 이메일이면 메일을 보냈어요"처럼 **가입 여부를 단정하지 않는 문구**를 쓸 것.
- **재전송은 60초 간격.** 그 안에 다시 요청하면 `429` + `Retry-After: <남은 초>` 헤더 → 재전송 버튼의 쿨다운 타이머에 활용한다. (가입되지 않은 이메일에도 똑같이 적용된다.)
- 메일은 서버가 백그라운드로 보내므로 응답은 즉시 오지만, 실제 도착까지 수 초가 걸릴 수 있다. 스팸함으로 들어갈 수 있으니 안내 문구에 포함하면 좋다.

**204** (본문 없음)
**에러**: `422` 이메일 형식 오류 · `429` 잠시 후 다시 요청해 주세요

#### `POST /auth/password-reset/confirm` — 인증번호 확인 + 새 비밀번호 설정
**Body**

| 필드 | 타입 | 규칙 |
|---|---|---|
| **email** | string | 인증번호를 받은 이메일 |
| **code** | string | 메일로 받은 6자리 숫자 (4~10자 허용) |
| **new_password** | string | 8~128자 |

**204** (본문 없음) — 비밀번호가 변경된다. 인증번호는 **1회용**이라 성공하면 사라진다. **자동 로그인은 되지 않으므로** 이어서 `/auth/login`을 호출한다.

**에러**

| 상태 | `detail` | 화면 처리 |
|---|---|---|
| `400` | 인증번호가 맞지 않아요 | "코드 틀림" 상태. **오답 5번째에는 410으로 바뀐다** (아래) |
| `410` | 인증번호가 만료되었어요. 새 인증번호를 받아주세요 | 10분이 지남 → "시간 지남" 상태, 재전송 유도 |
| `410` | 인증번호를 여러 번 틀렸어요. 새 인증번호를 받아주세요 | **5번 틀리면** 그 코드는 폐기됨 → 재전송 유도 |
| `422` | (검증 오류 배열) | 새 비밀번호 8자 미만 등. **인증번호는 소모되지 않는다** |

- 가입되지 않은 이메일이거나, 인증번호를 요청한 적이 없거나, 이미 사용한 코드면 모두 똑같이 `400 인증번호가 맞지 않아요`다.
- **코드 확인과 비밀번호 변경이 한 번의 호출이다.** 인증번호를 입력하는 화면에서 바로 검증되지 않으므로, 코드 입력 화면에서 받은 코드를 보관했다가 새 비밀번호 화면에서 함께 전송하고, `400`/`410`이면 코드 입력(또는 재전송) 화면으로 되돌린다. 비밀번호를 바꾸기 *전에* 코드만 먼저 검증하는 API가 필요하면 백엔드에 요청할 것.
- 비밀번호를 바꿔도 **이미 발급된 로그인 토큰은 만료(7일)까지 계속 유효**하다.

#### `POST /auth/email-code` — 가입 이메일 인증번호 발송
**Body**: **email**

회원가입 **직후** 호출한다. 가입된 이메일이고 아직 인증 전이면 **6자리 인증번호 메일**(유효 10분)이 간다. 새로 요청하면 이전 번호는 무효.

- **가입 여부·인증 여부와 상관없이 항상 `204`** (비밀번호 재설정과 같은 이유). 이미 인증을 마친 계정이나 가입 안 된 이메일에는 메일이 가지 않는다.
- **재전송 60초 간격**: 그 안에 다시 요청하면 `429` + `Retry-After`.

**204** · **에러**: `422` 이메일 형식 · `429`

#### `POST /auth/email-code/verify` — 가입 이메일 인증번호 확인
**Body**: **email**, **code** (메일로 받은 6자리)

**200**
```json
{"email": "dain@adoz.kr", "verified": true}
```
성공하면 그 계정의 `email_verified`가 `true`가 된다. **자동 로그인은 되지 않으므로** 이어서 `/auth/login`을 호출한다. (가입 화면에서 입력한 이메일·비밀번호를 잠시 들고 있다가 바로 로그인하면 "가입 완료" 화면으로 자연스럽게 이어진다.)

| 상태 | `detail` | 화면 처리 |
|---|---|---|
| `400` | 인증번호가 맞지 않아요 | "코드 틀림" 상태. **오답 5번째에는 410으로 바뀐다** |
| `410` | 인증번호가 만료되었어요. 새 인증번호를 받아주세요 | 10분이 지남 → "시간 지남" 상태 |
| `410` | 인증번호를 여러 번 틀렸어요. 새 인증번호를 받아주세요 | 5번 틀리면 코드 폐기 → 재전송 유도 |

- 인증번호는 **1회용**. 가입되지 않은 이메일·요청한 적 없는 코드는 모두 똑같이 `400`.
- **권장 순서**: `register` → `email-code`(발송) → 코드 입력 → `email-code/verify` → `login`.
- 비밀번호 재설정용 인증번호와는 **별개**라서 서로 바꿔 쓸 수 없다.

#### `POST /auth/oauth/{provider}` — 간편 로그인
`provider`: `google` (현재 지원) · `apple` (**미지원 → `501`**).
**Body**: **id_token** — 프론트가 구글 로그인으로 받은 ID 토큰(JWT)

서버가 구글 서명·발급자·만료·**우리 클라이언트 ID(audience)** 를 검증한 뒤 로그인시킨다.
- 처음 보는 구글 계정이면 **계정을 만들고** `is_new: true`. 이름은 구글 프로필 이름, 비밀번호는 아무도 모르는 임의 값(이메일·비밀번호 로그인은 불가, 나중에 "비밀번호 재설정"으로 설정 가능).
- 같은 이메일로 이미 가입한 계정이 있으면 **그 계정에 연결**하고 `is_new: false` (구글이 확인한 이메일이므로 이메일 인증도 완료 처리).
- 구글 로그인은 `email_verified`가 항상 `true`라서 이메일 인증 화면이 필요 없다.

**200**
```json
{"access_token": "eyJhbGciOiJIUzI1NiIs...", "token_type": "bearer", "is_new": true}
```
**에러**: `401` 구글 로그인에 실패했어요 (토큰 위조·만료·다른 서비스용) · `501` 애플 로그인은 아직 지원하지 않아요 · `503` 구글 로그인이 아직 설정되지 않았어요 (서버에 `GOOGLE_CLIENT_ID`가 없음) · `422` provider가 `google`/`apple`이 아님

> **프론트가 알아야 할 것**: 구글 로그인 버튼은 **프론트가 쓰는 OAuth 클라이언트 ID와 서버의 `GOOGLE_CLIENT_ID`가 같아야** 동작한다 (다르면 `401`). 클라이언트 ID는 구글 클라우드 콘솔의 "OAuth 2.0 클라이언트 ID(웹 애플리케이션)"이고, 승인된 JavaScript 원본에 `http://localhost:포트`를 등록해야 한다. 애플 버튼은 "준비 중"으로 두면 된다.

#### `GET /me` — 내 정보
**200** → `User`  · **에러**: `401`

#### `PATCH /me` — 내 프로필 수정
**Body**: `character?` — `"a"` \| `"d"` \| `"o"` \| `"z"`

**200** → `User`
```json
{"id": 1, "name": "국다인", "email": "dain@adoz.kr", "character": "a", "email_verified": false}
```
**에러**: `422` 캐릭터 값이 a/d/o/z가 아님

#### `PUT /me/fcm-token` — 푸시 토큰 등록
**Body**: **token** (10~512자) → **204**
> 푸시 발송은 아직 구현되지 않았다(서버 로그만 남김). **웹에서는 호출할 필요 없음.** 알림은 `/me/notifications`를 조회해서 보여준다.

---

### 5.2 알림

#### `GET /me/notifications` — 내 알림 목록
**Query**: `unread_only` (bool, 기본 `false`)

최신순(id 내림차순) **최대 100개**. 

**200** → `Notification[]`
```json
[{"id": 5, "task_id": 1, "kind": "praise",
  "message": "[수정됨] 마감 전에 끝내다니… 팀의 에이스 등장입니다.",
  "is_read": false, "created_at": "2026-12-10T13:05:39.119450Z"}]
```
> 푸시가 없으므로 헤더의 알림 배지는 **화면 진입 시 또는 30~60초 간격 폴링**으로 갱신한다.

#### `POST /me/notifications/read` — 모두 읽음 처리
본문 없음 → **204**. 개별 알림만 읽음 처리하는 API는 없다.

---

### 5.3 팀

#### `POST /teams` — 팀 생성
**Body**: **name** (1~100자), `deadline?` (date), `subject?` (교과목·소속, 최대 100자)

생성한 사용자가 팀장(`leader`)이 된다. 초대 코드는 **7일간** 유효. **201** → `Team`
```json
{"id": 1, "name": "소프트웨어 챌린지", "invite_code": "D4Q9AK",
 "invite_expires_at": "2026-12-21T13:37:36.978659Z", "deadline": "2026-12-17",
 "subject": "소프트웨어 (디자인 3조)", "created_at": "2026-12-14T13:37:36.979679Z", "max_members": 8,
 "members": [{"user_id": 1, "name": "국다인", "role": "leader", "position": null, "character": "a"}],
 "pending_invites": []}
```

#### `POST /teams/join` — 초대 코드로 참여
**Body**: **invite_code** (대소문자·앞뒤 공백 무시)

**200** → `Team`

| 상태 | `detail` | 화면 |
|---|---|---|
| `404` | 초대 코드가 올바르지 않습니다 | 없는 코드 |
| `409` | 이미 참여한 팀입니다 | 이미 팀원 (정원이 차 있어도 이 코드가 우선) |
| `410` | 초대 링크가 만료되었어요 | 02-03 "초대 링크는 7일 동안만 쓸 수 있어요" |
| `403` | 팀이 꽉 찼어요 | 02-04 "8 / 8명". **이미 참여(409)와 구분됨** |

> 확인 순서: 없는 코드(404) → 이미 참여(409) → 만료(410) → 정원 초과(403).

#### `GET /teams` — 내 팀 목록
**200** → `Team[]` (내가 속한 모든 팀)

#### `GET /teams/{team_id}` — 팀 상세
**200** → `Team` · **에러**: `403` 해당 팀의 멤버가 아닙니다

`pending_invites`에는 직접 초대([5.4](#54-초대))를 보냈고 아직 수락·거절하지 않은 사람이 들어 있다 ("수락 대기중" 표시용).

#### `PATCH /teams/{team_id}` — 팀 정보 수정 (팀장)
**Body** (모두 선택): `name` (1~100자), `deadline` (date), `clear_deadline` (bool, `true`면 마감일 삭제), `subject` (최대 100자, **빈 문자열 `""`이면 삭제**)

> 마감일을 지우려면 `"deadline": null`이 아니라 **`"clear_deadline": true`** 를 보낸다. (`null`은 "변경 안 함"으로 처리됨)

**200** → `Team` · **에러**: `403` 팀장만 할 수 있습니다

#### `POST /teams/{team_id}/leader` — 팀장 위임 (팀장)
**Body**: **user_id** (새 팀장, 같은 팀 멤버)

나는 `member`가 되고 대상이 `leader`가 된다. **200** → `Team`
**에러**: `403` 팀장만 할 수 있습니다 · `422` 팀원이 아닌 사용자입니다

#### `PATCH /teams/{team_id}/members/{user_id}` — 팀원 역할 설명 수정
팀장은 누구의 것이든, 팀원은 **본인 것만** 수정할 수 있다.
**Body**: `position?` — 최대 50자 (예: `"UI/UX 설계"`), **빈 문자열 `""`이면 삭제**

**200** → `Member`
```json
{"user_id": 1, "name": "국다인", "role": "leader", "position": "UI/UX 설계", "character": "a"}
```
**에러**: `403` 다른 팀원의 역할은 팀장만 수정할 수 있습니다 · `404` 팀원이 아닙니다

#### `DELETE /teams/{team_id}/members/{user_id}` — 팀 나가기 / 내보내기
- `user_id`가 **본인**이면 팀 나가기, **다른 사람**이면 내보내기(팀장만).
- 나가는 사람이 맡은 **끝나지 않은 할 일(DONE 제외)은 담당자 없음(`assignee_id: null`)으로 바뀐다.** 팀장이 다시 배정해야 한다.
- 기여도 이력(`history`)에 새 스냅샷이 쌓인다.

**204** · **에러**: `403` 다른 팀원을 내보내는 것은 팀장만 가능합니다 · `404` 팀원이 아닙니다 · `409` 팀장은 다른 팀원에게 팀장을 위임한 뒤 나갈 수 있습니다

#### `POST /teams/{team_id}/invite-code/renew` — 초대 코드 재발급 (팀장)
새 초대 코드를 만들고 **7일 유효기간을 다시 부여**한다. **이전 코드는 즉시 쓸 수 없다**(404). 만료된 링크를 다시 열 때 쓴다.
**200** → `Team` (새 `invite_code`, `invite_expires_at`) · **에러**: `403` 팀장만 할 수 있습니다

> 이 업데이트 이전에 만든 팀은 **업데이트한 시점부터 7일**의 유효기간이 부여된다.

---

### 5.4 초대

#### `GET /invites/{invite_code}` — 초대 링크 미리보기 (로그인 전)
**인증 불필요.** 초대 링크를 연 사람(로그인 전)에게 팀을 보여주기 위한 API. 코드는 대소문자 무관.

**200**
```json
{"team_name": "소프트웨어 챌린지", "inviter_name": "국다인", "member_count": 2, "max_members": 8,
 "is_full": false,
 "members": [{"user_id": 1, "name": "국다인", "character": "a"}, {"user_id": 2, "name": "이하준", "character": null}],
 "next_due": {"title": "와이어프레임 초안", "due_date": "2026-12-25"},
 "expires_at": "2026-12-21T13:37:36.978659Z"}
```
- `inviter_name`은 **팀장** 이름 (링크는 팀 단위라 개별 초대자가 없다).
- `next_due`: 오늘 이후 마감이 가장 가까운 확정된 할 일(초안·완료 제외). 없으면 `null` → 마감 칩을 숨긴다.
- **정원이 차도 `200`** 이고 `is_full: true` → 화면에서 "8 / 8명"과 참여 불가 안내. 실제 참여 시도는 `POST /teams/join`이 `403`을 돌려준다.
- **에러**: `404` 초대 코드가 올바르지 않습니다 · `410` 초대 링크가 만료되었어요
- 초대 코드(`invite_code`) 자체는 응답에 없다.

#### `GET /users/search` — 팀원 초대용 사용자 검색
**Query**: **q** (2~100자), `team_id?` (주면 **그 팀의 팀원만** 호출 가능, 이미 팀원인 사람은 결과에서 제외)

**이름(일부 일치)** 또는 **이메일(정확히 일치)** 로 찾는다. 본인은 제외, 최대 10명, 이름순.

**200**
```json
[{"id": 3, "name": "정재희", "email": "ja***@e-mirim.hs.kr", "character": null}]
```
- **개인정보 보호**: 이메일을 **정확히 입력해서** 찾은 경우가 아니면 이메일 일부가 `***`로 가려진다. 이메일을 정확히 입력하면 가리지 않은 값이 온다. 부분 이메일(`jaehee`)로는 찾을 수 없다.
- **에러**: `422` q가 2자 미만 · `403` team_id의 팀원이 아님

#### `POST /teams/{team_id}/invites` — 사용자에게 직접 초대 보내기
검색으로 찾은 사용자에게 초대를 보낸다. **팀원 누구나** 보낼 수 있다. 상대에게 `invited` 알림이 가고, 팀 정보의 `pending_invites`에 나타난다.
**Body**: **user_id**

**201** → `PendingInvite`
```json
{"id": 1, "user_id": 3, "name": "정재희", "character": null, "status": "pending", "created_at": "2026-12-14T13:37:37.064792Z"}
```
**에러**: `409` 이미 팀원이에요 / 이미 초대했어요 · `403` 팀이 꽉 찼어요 / 팀원이 아님 · `422` 초대할 수 없는 사용자입니다(본인·없는 사용자)
> 예전에 거절했거나 팀을 나간 사람은 **다시 초대할 수 있다.**

#### `GET /me/invites` — 내가 받은 초대
수락 대기중인 초대만, 최신순. **200**
```json
[{"id": 1, "team_id": 1, "team_name": "소프트웨어 챌린지", "inviter_name": "이하준", "created_at": "2026-12-14T13:37:37.064792Z"}]
```
알림(`/me/notifications`의 `kind: "invited"`)과 함께 "받은 초대" UI에 쓴다.

#### `POST /me/invites/{invite_id}/accept` — 초대 수락
팀에 참여한다. 초대한 사람에게 `invite_accepted` 알림이 간다. **200** → `Team` (참여한 팀 상세)
**에러**: `404` 받은 초대를 찾을 수 없어요 (남의 초대·이미 처리한 초대) · `403` 팀이 꽉 찼어요 (초대받은 뒤 정원이 참)

#### `POST /me/invites/{invite_id}/decline` — 초대 거절
**204** · **에러**: `404`

---

### 5.5 회의록

#### `POST /teams/{team_id}/meetings` — 회의록 등록 + AI 분석
**Body**

| 필드 | 타입 | 규칙 |
|---|---|---|
| **raw_text** | string | 10~60,000자. 아래 입력 형식 참고 |
| `title?` | string | 최대 200자, 기본 `"팀 회의"` |
| `meeting_date?` | date | 기본값 오늘(KST). 상대 기한("금요일까지")을 날짜로 바꿀 때 기준이 된다 |

**raw_text 입력 형식 — 한 줄에 `이름: 내용`**
```
국다인: 이번 주 금요일까지 API 명세서는 제가 끝낼게요.
이하준: 저는 발표 자료 초안을 다음 주 수요일까지 만들게요.
```
- `[이름]: 내용`, 전각 콜론(`：`)도 인식. 콜론이 없는 줄은 **직전 발언에 이어 붙는다.**
- 화자 이름은 **가입한 팀원 이름과 일치해야** 발언량이 그 사람에게 집계된다. 성을 뺀 이름("다인"), 뒤의 "님/씨"도 인식. 일치하지 않는 화자는 아무에게도 집계되지 않는다.
- 이름 없이 통째로 붙여넣으면 발언량(기여도)이 집계되지 않으니, 입력 화면에서 형식 안내를 보여줄 것.

**동작**
1. 발언을 화자별로 저장 → 2. AI가 요약과 "누가·언제까지·무엇을" 추출 → 3. 추출된 할 일을 **`DRAFT` 초안**으로 저장(배정·알림은 아직 안 됨).
- AI 호출에는 **수 초에서 최대 60초**가 걸릴 수 있다(타임아웃 60초). 로딩 UI를 두고, 클라이언트 타임아웃은 **90초 이상**으로 설정할 것. AI가 실패하면 자동으로 규칙 기반 분석으로 대체되며(`ai_source: "rule"`) 에러가 나지 않는다.
- 담당자를 팀원과 매칭하지 못한 초안은 `assignee_id: null`.

**201** → `Meeting`
```json
{"id": 1, "title": "1차 회의", "meeting_date": "2026-12-10", "confirmed": false, "confirmed_at": null,
 "ai_source": "rule", "team_id": 1, "agreed_user_ids": [],
 "summary": "이번 주 금요일까지 API 명세서는 제가 끝낼게요. ...",
 "utterance_count": 3,
 "tasks": [
  {"id": 1, "team_id": 1, "meeting_id": 1, "assignee_id": 1, "assignee_name": "국다인",
   "assignee_name_raw": "국다인", "title": "이번 주 금요일까지 API 명세서는 제가 끝낼게요",
   "due_date": "2026-12-11", "difficulty": 2, "status": "DRAFT", "category": null, "description": null,
   "progress": 0, "reroll_used": false, "comment_count": 0, "completed_at": null}
 ]}
```
**에러**: `403` 팀 멤버 아님 · `422` `raw_text`가 10자 미만 등

#### `GET /teams/{team_id}/meetings` — 회의록 목록
최신순. **200** → `MeetingBrief[]` (요약·할 일은 포함되지 않음 → 상세 API로 조회)

#### `GET /meetings/{meeting_id}` — 회의록 상세
**200** → `Meeting` (초안 포함 모든 할 일) · **에러**: `404` 회의록을 찾을 수 없습니다 · `403`

#### `POST /meetings/preview` — 실시간 미리보기 (저장 안 함)
회의 화면의 "실시간 자동 감지된 할 일"·"실시간 발언 점유율"용. **아무것도 저장하지 않고**, AI도 호출하지 않는 **규칙 기반**이라 빠르다(회의가 끝난 뒤의 실제 할 일은 `POST /teams/{id}/meetings`의 AI 결과를 쓴다).
**Body**: **raw_text** (1~60,000자, "이름: 내용" 형식), `team_id?` — 주면 발언자·담당자를 팀원과 연결해 `user_id`를 채운다(그 팀의 팀원만 가능)

**200**
```json
{"tasks": [{"assignee_name": "국다인", "title": "자료조사는 내가 금요일까지 할게요"},
           {"assignee_name": "이하준", "title": "발표 자료는 제가 만들게요"}],
 "share": [{"user_id": 1, "name": "국다인", "ratio": 0.692}, {"user_id": 2, "name": "이하준", "ratio": 0.308}]}
```
- `share`: 발언 글자 수(공백 제외) 비율, 많은 순, 합은 약 1. `team_id`가 없거나 팀원과 연결되지 않은 발언자는 `user_id: null`(이름은 회의록의 표기 그대로).
- 발언이 하나도 없으면 `{"tasks": [], "share": []}`.
- 입력이 바뀔 때마다 호출하되, **너무 자주 부르지 말고(예: 2~3초 간격 디바운스)** 쓸 것.
- **에러**: `403` team_id의 팀원이 아님 · `422` raw_text가 비었거나 너무 김

#### `POST /meetings/{meeting_id}/agree` — 배분 결과에 동의
확정 전 회의록의 할 일 배분 결과에 **팀원 각자가 동의**한다 (09-05 "모두 동의했어요"). 여러 번 호출해도 한 번으로 취급.
**200**
```json
{"agreed_user_ids": [2, 1], "member_count": 3}
```
- `agreed_user_ids.length === member_count`이면 "모두 동의했어요" 화면.
- **배분 내용이 바뀌면 동의가 초기화**된다: 초안 할 일의 제목·마감일·난이도·담당자·카테고리·설명 수정, 초안 추가·삭제, 다시 돌리기. 바뀐 뒤에 다시 동의받아야 한다.
- ⚠️ **`/confirm`은 동의 여부를 확인하지 않는다.** 모두 동의했을 때만 확정 버튼을 활성화하는 것은 프론트가 `agreed_user_ids`로 판단한다. (동의 단계를 건너뛰고 바로 `/confirm`을 호출하는 기존 방식도 그대로 동작한다.)
- 팀을 나간 사람의 동의는 목록에서 빠진다.
- **에러**: `409` 이미 확정된 회의록이에요 · `404` · `403`

#### `POST /meetings/{meeting_id}/confirm` — 초안 확정·배정
이 회의의 `DRAFT` 할 일을 모두 `TODO`로 바꾸고, **각 담당자에게 `assigned` 알림**을 보낸다. `confirmed`가 `true`가 되고 **`confirmed_at`에 확정 시각(UTC)** 이 기록된다(09-06 "12월 13일 오전 9:05에 확정됐어요"). 이미 확정된 회의록에 다시 호출해도 `confirmed_at`은 처음 값을 유지한다. 팀원 누구나 호출할 수 있다.

> **확정 전에 모든 초안에 담당자가 있어야 한다.** 담당자 없는 초안이 하나라도 있으면 아무것도 바뀌지 않고 409를 반환한다. 이때 `task_ids`로 어떤 초안인지 알려주니, 해당 항목을 강조하고 `PATCH /tasks/{id}`로 `assignee_id`를 지정한 뒤 다시 호출한다.

**200** → `Meeting`
**에러(409)**
```json
{"detail": {"message": "담당자가 정해지지 않은 할 일이 있습니다", "task_ids": [3]}}
```

#### `DELETE /meetings/{meeting_id}` — 회의록 삭제
작성자 또는 팀장만. **204**
- 회의록의 발언이 지워지므로 **발언 기여도가 줄어든다.** 동의 기록도 함께 지워진다.
- `DRAFT` 할 일은 함께 삭제. **이미 확정된 할 일은 삭제되지 않고 `meeting_id`만 `null`로** 바뀐다.

**에러**: `403` 회의록은 작성자 또는 팀장만 삭제할 수 있습니다 · `404`

---

### 5.6 할 일

#### `GET /me/tasks` — 내 할 일
**Query**: `status?` (`TODO`/`DOING`/`REVIEW`/`DONE`, 대소문자 무관)

내가 담당자인 할 일을 **모든 팀에 걸쳐** 반환한다. **초안(`DRAFT`)은 제외.** 마감일 빠른 순, 마감일 없는 항목은 맨 뒤. **200** → `Task[]`

#### `GET /teams/{team_id}/tasks` — 팀 할 일
**Query**: `include_draft?` (bool, 기본 `false`) · **200** → `Task[]` (마감일 순)

#### `POST /teams/{team_id}/tasks` — 할 일 직접 추가
AI가 놓친 할 일을 추가하거나, 회의 없이 할 일을 만들 때 쓴다.

**Body**

| 필드 | 타입 | 규칙 |
|---|---|---|
| **title** | string | 1~300자 |
| `assignee_id?` | int | 팀원이어야 함 |
| `due_date?` | date | |
| `difficulty?` | int | 1~3, 기본 2 |
| `category?` | string | 최대 20자 (카드 위 태그) |
| `description?` | string | 최대 200자 (제목 아래 한 줄 설명) |
| `meeting_id?` | int | 같은 팀의 회의록 |

**`meeting_id`에 따라 동작이 갈린다.**

| 경우 | 결과 상태 | 담당자 | 알림 |
|---|---|---|---|
| `meeting_id` + 그 회의록이 **아직 확정 전** | `DRAFT` (초안으로 추가) | 선택(없어도 됨) | 없음 |
| `meeting_id` 없음, 또는 이미 확정된 회의록 | `TODO` (바로 배정) | **필수** | 담당자가 본인이 아니면 `assigned` |

바로 배정 시 **팀장이 아니면 본인에게만** 배정할 수 있다.

**201** → `Task`
**에러**: `403` 다른 팀원에게 할 일을 배정하는 것은 팀장만 가능합니다 · `404` 회의록을 찾을 수 없습니다 · `422` 담당자를 지정해야 합니다 / 팀원이 아닌 사용자입니다

#### `GET /tasks/{task_id}` — 할 일 상세
**200** → `Task` · **에러**: `404` 할 일을 찾을 수 없습니다 · `403`

#### `PATCH /tasks/{task_id}` — 수정 / 상태 변경 / 완료 제출
**Body** (모두 선택, 보낸 필드만 바뀜)

| 필드 | 타입 | 설명 |
|---|---|---|
| `title` | string | 최대 300자 |
| `due_date` | date | 변경할 마감일 |
| `clear_due_date` | bool | `true`면 마감일 삭제 (`due_date: null`은 "변경 안 함") |
| `difficulty` | int | 1~3 |
| `assignee_id` | int | 팀원만. **담당자를 비우는 것은 불가**(다른 팀원으로 교체만 가능) |
| `category` | string | 최대 20자. **빈 문자열 `""`이면 삭제** (`null`은 "변경 안 함") |
| `description` | string | 최대 200자. **빈 문자열 `""`이면 삭제** |
| `progress` | int | 작업 진행률 0~100. **담당자·팀장만**, 확정된 할 일만(초안은 409). 상태(`status`)와 별개로 움직이며 서버가 자동으로 바꾸지 않는다 |
| `reroll` | bool | 룰렛 "다시 돌리기". `true`를 보내면 **그 할 일은 다시 돌릴 수 없게** 된다(`reroll_used: true`). 새 담당자는 **같은 요청의 `assignee_id`로 함께** 보낸다. 이미 썼으면 `409`, 확정된 할 일이면 `409`. `false`는 무시 |
| `status` | string | `TODO` / `DOING` / `REVIEW` / `DONE` |

**권한**
- `DRAFT`: 팀원 누구나 내용(제목·마감일·난이도·담당자·카테고리·설명) 수정 가능, 다시 돌리기 가능. **상태·진행률은 변경 불가**(409).
- 확정 후: 내용 수정은 **팀장만**, 상태 변경은 **담당자 또는 팀장**, 진행률은 **담당자 또는 팀장**.

**⚠️ 완료 처리 — `status`로 `DONE`을 보내도 응답의 `status`는 `REVIEW`일 수 있다.**
- 담당자가 `DONE`(또는 `REVIEW`)을 보내면 `completed_at`에 **제출 시각**이 기록된다.
- **팀원이 2명 이상**이면 상태는 `REVIEW`(승인 대기)가 되고, 담당자를 제외한 팀원들에게 `review` 알림이 간다. 승인(`/approve`)을 받아야 `DONE`.
- **팀원이 1명**이면 바로 `DONE`.
- 이미 `REVIEW`/`DONE`인 할 일에 다시 `DONE`을 보내도 상태가 바뀌지 않는다. **스스로 `DONE`으로 만들 수는 없다.**
- 프론트는 **요청한 값이 아니라 응답의 `status`를 그대로 화면에 반영**할 것.

**200** → `Task`
```json
{"id": 1, "team_id": 1, "meeting_id": 1, "assignee_id": 1, "assignee_name": "국다인",
 "assignee_name_raw": "국다인", "title": "수정됨", "due_date": "2026-12-11", "difficulty": 2,
 "status": "REVIEW", "category": "기획", "description": null, "progress": 75, "reroll_used": false,
 "comment_count": 0, "completed_at": "2026-12-10T13:05:39.064331Z"}
```
**에러**: `403` 확정된 할 일의 내용 변경은 팀장만 가능합니다 / 담당자 또는 팀장만 상태·진행률을 변경할 수 있습니다 · `409` 초안은 회의록 확정 후 상태를 변경할 수 있습니다 / 확정된 할 일만 진행률을 바꿀 수 있어요 / **다시 돌리기는 할 일마다 한 번만 쓸 수 있어요** / 확정된 할 일은 다시 돌릴 수 없어요 · `422` status 값 오류, 팀원이 아닌 담당자, progress가 0~100 밖

#### `POST /tasks/{task_id}/approve` — 완료 승인
`REVIEW` 상태의 할 일을 `DONE`으로. **담당자 본인은 불가**, 담당자 외 팀원 누구나 가능. **본문 없음.**
- **마감 준수 여부는 승인 시각이 아니라 제출 시각(`completed_at`) 기준**이다. 승인이 늦어져도 담당자가 불이익을 받지 않는다.
- 담당자에게 알림: 마감 내면 `praise`, 지났으면 `approved`. 기여도 이력에 스냅샷이 쌓인다.
- 승인·보완 요청을 한 횟수는 `Score.feedback_count`에 반영된다.

**200** → `Task`
**에러**: `403` 본인 할 일은 다른 팀원이 승인해야 합니다 · `409` 승인 대기 중인 할 일이 아닙니다

#### `POST /tasks/{task_id}/reject` — 보완 요청
`REVIEW` 상태의 할 일을 `DOING`으로 되돌리고 `completed_at`을 비운다. 권한은 승인과 같다.

**Body (선택)**: `reason` (최대 200자) — 담당자 알림 문장 끝에 `(사유)`로 붙는다.
```json
{"reason": "예시를 더 추가해 주세요"}
```
**200** → `Task` · **에러**: `403`, `409` (승인과 동일)

#### `DELETE /tasks/{task_id}` — 할 일 삭제
`DRAFT`는 팀원 누구나, **확정된 할 일은 팀장만**. **업로드된 자료가 있으면 삭제할 수 없다.** 달려 있던 코멘트와 승인 기록은 함께 삭제된다. → **204**
**에러**: `403` 확정된 할 일은 팀장만 삭제할 수 있습니다 · `409` 업로드된 자료가 있는 할 일은 삭제할 수 없습니다

---

#### `GET /teams/{team_id}/comments` — 팀 코멘트 목록
**Query**: `task_id?` — 주면 그 할 일의 코멘트만, 안 주면 팀 전체(할 일 코멘트 + 팀 공용 `task_id: null`)

**최신순**, 최대 100개. **200** → `Comment[]`
```json
[{"id": 1, "team_id": 1, "task_id": 2, "user_id": 2, "name": "이하준", "character": null,
  "content": "기여도 로직 API 연동 완료했어요.", "created_at": "2026-12-14T13:37:37.184154Z"}]
```
화면이 오래된 것부터 보여주려면 프론트에서 뒤집는다. **에러**: `403` 팀 멤버 아님

#### `POST /teams/{team_id}/comments` — 코멘트 작성
**Body**: **content** (1~200자, 공백만은 불가), `task_id?` (같은 팀의 할 일. 없으면 팀 공용 코멘트)
**201** → `Comment` · **에러**: `404` 할 일을 찾을 수 없습니다 (없거나 다른 팀의 할 일) · `403` · `422`
> 코멘트는 `Task.comment_count`(카드의 말풍선 숫자)와 `Score.feedback_count`에 반영된다. 알림은 가지 않는다. 수정·삭제 API는 없다.

---

### 5.7 자료 업로드

#### `POST /tasks/{task_id}/uploads` — 자료 업로드
`multipart/form-data`, 파일 필드명은 **`file`**.

```js
const fd = new FormData();
fd.append("file", fileInput.files[0]);
await fetch(`/tasks/${taskId}/uploads`, {
  method: "POST", headers: { Authorization: `Bearer ${token}` }, body: fd,
  // Content-Type은 직접 지정하지 말 것 (브라우저가 boundary 포함해서 설정)
});
```

| 제한 | 값 |
|---|---|
| 형식 | `.txt` `.md` `.csv` `.docx` `.pdf` (**hwp 불가**) |
| 크기 | 10MB 이하 |
| 대상 | **확정된 할 일**만 (`DRAFT`는 불가) |

서버가 파일에서 텍스트를 추출해 **공백 제외 글자 수**를 계산하고, 이 값이 업로더의 `upload_chars`(기여도)가 된다. 이미지로 된 PDF처럼 텍스트가 없는 파일은 글자 수가 0이다.

**201** → `Upload`
```json
{"id": 1, "task_id": 1, "user_id": 1, "filename": "명세서.txt", "char_count": 220,
 "created_at": "2026-12-10T13:04:46.107893Z"}
```
**에러**: `409` 확정되지 않은 할 일에는 업로드할 수 없습니다 · `413` 파일은 10MB 이하여야 합니다 · `415` 지원하지 않는 형식입니다. (.txt, .md, .csv, .docx, .pdf) · `422` 파일에서 텍스트를 읽지 못했습니다(손상된 파일)

#### `GET /tasks/{task_id}/uploads` — 자료 목록
**200** → `Upload[]`

#### `GET /uploads/{upload_id}/file` — 원본 다운로드
같은 팀원만. 응답은 파일 본문(바이너리), `Content-Disposition: attachment; filename*=utf-8''...`.
**[1.5](#15-cors와-파일-다운로드)의 `fetch` + Blob 방식**으로 받는다.
**에러**: `404` 파일을 찾을 수 없습니다 / 서버에 파일이 없습니다 · `403`

---

### 5.8 기여도 · 리포트

#### `GET /teams/{team_id}/contributions` — 팀원별 기여도
**종합 점수 내림차순**. **200** → `Score[]`
```json
[{"user_id": 1, "name": "국다인", "total": 81.37931034482759,
  "speech_share": 0.3793103448275862, "task_share": 1.0, "upload_share": 1.0,
  "speech_chars": 22, "upload_chars": 220, "tasks_assigned": 2, "tasks_done": 1,
  "on_time_rate": 1.0, "persona": "든든한 실행가형",
  "feedback_count": 2, "feedback_share": 1.0,
  "ai_comment": "종합 기여도 81.4%, 마감 준수율 100%, 완료한 할 일 1/2건."},
 {"user_id": 2, "name": "이하준", "total": 18.620689655172416,
  "speech_share": 0.6206896551724138, "task_share": 0.0, "upload_share": 0.0,
  "speech_chars": 36, "upload_chars": 0, "tasks_assigned": 3, "tasks_done": 0,
  "on_time_rate": null, "persona": "아이디어 뱅크형",
  "feedback_count": 0, "feedback_share": 0.0,
  "ai_comment": "종합 기여도 18.6%, 완료한 할 일 0/3건, 회의 논의를 주도함."}]
```
계산 방식은 [7장](#7-기여도-계산-규칙).

- `ai_comment`는 **기여도 수치가 바뀐 뒤 처음 조회할 때** AI가 새로 만든다(AI 호출 때문에 수 초 걸릴 수 있음). 수치가 그대로면 저장해 둔 문장을 바로 돌려준다. AI 키가 없거나 실패하면 수치로 만든 템플릿 문장이 온다. 리포트 PDF의 코멘트와 같은 문장이다.
- 5각형 "피드백 기여도" 축에는 `feedback_share`(0~1)를 쓴다.

#### `GET /teams/{team_id}/contributions/history` — 기여도 변화 이력
차트용 시계열. 시간 오름차순. 회의록 등록·삭제, 할 일 `DONE`, 자료 업로드, 팀원 이탈 시마다 **팀원 전원의 스냅샷이 한 줄씩** 쌓인다.

**200**
```json
[{"at": "2026-12-10T13:04:45.978774Z", "user_id": 1, "total": 37.9, "speech": 37.9, "task": 0.0, "upload": 0.0},
 {"at": "2026-12-10T13:04:45.978778Z", "user_id": 2, "total": 62.1, "speech": 62.1, "task": 0.0, "upload": 0.0}]
```
- 값(`total`, `speech`, `task`, `upload`)은 **0~100**, 소수 첫째 자리 반올림. (`Score`의 0~1과 단위가 다름)
- **같은 시점의 스냅샷인데 팀원마다 `at`이 마이크로초 단위로 다르다.** 시각으로 묶으려 하지 말고 **`user_id`별로 필터링해 사용자마다 선을 하나씩 그린다.**
- 페이지네이션이 없어 활동이 많으면 응답이 커진다.

#### `POST /teams/{team_id}/report` — 기여도 리포트 PDF 생성
> **GET이 아니라 POST**, 요청 본문 없음. 응답은 JSON이 아니라 **PDF 파일**(`application/pdf`).

리포트 내용: 팀원별 종합 기여도 표·그래프, 역할별 달성률과 AI 코멘트, 회의록 요약, 작업 타임라인, 기여도 변화 이력, 성향 라벨. 파일명은 `Content-Disposition`에 `{팀이름}_기여도리포트.pdf`로 온다.

**200** → 바이너리 PDF. **[1.5](#15-cors와-파일-다운로드)의 `fetch` + Blob 방식**으로 받는다. 생성에 수 초가 걸릴 수 있다(AI 코멘트 생성 포함).

---

### 5.9 기타

#### `GET /health`
**200** → `{"status": "ok"}` (인증 불필요. 서버 연결 확인용)

---

## 6. 화면 흐름별 호출 순서

**① 가입 → 이메일 인증 → 팀 만들기**
```
POST /auth/register → POST /auth/email-code (인증번호 메일) → 코드 입력 → POST /auth/email-code/verify
→ POST /auth/login → GET /me → POST /teams (초대 코드를 팀원에게 공유)
```
구글 간편 로그인: 구글 버튼 → `id_token` → `POST /auth/oauth/google` → (`is_new`면 가입 직후 화면) → `GET /me`
비밀번호 찾기: `POST /auth/password-reset` → 코드 입력 → `POST /auth/password-reset/confirm` → `POST /auth/login`

**① -2 팀 참여 (초대 링크)**
```
링크 열기(로그인 전):  GET /invites/{code}   → 02-01 팀 미리보기 (404/410이면 만료·없는 코드 화면, is_full이면 02-04)
로그인/가입 후:        POST /teams/join {invite_code}   → 403 팀이 꽉 찼어요 / 410 만료 / 409 이미 참여
검색으로 초대:         GET /users/search?q=&team_id= → POST /teams/{id}/invites {user_id}
                       (받는 사람) GET /me/invites → POST /me/invites/{id}/accept | decline
```

**② 회의록 → 할 일 배정 (핵심 흐름)**
```
POST /teams/{id}/meetings        ← 회의록 붙여넣기, AI 분석 (로딩 UI)
        │ 응답의 tasks(DRAFT)를 "AI가 뽑은 할 일" 검토 화면으로 표시
        ├─ 틀린 항목:    PATCH  /tasks/{id}               (담당자·마감일·제목 수정)
        ├─ 필요 없는 항목: DELETE /tasks/{id}
        ├─ 빠진 항목:    POST   /teams/{id}/tasks  + meeting_id
        ├─ 룰렛 다시 돌리기: PATCH /tasks/{id} {"reroll": true, "assignee_id": 새담당자}  (할 일마다 1번, 둘째는 409)
        ▼
POST /meetings/{id}/agree        ← 팀원마다 "동의" (agreed_user_ids가 전원이면 "모두 동의했어요")
        ▼
POST /meetings/{id}/confirm      ← 확정(confirmed_at 기록). 409(task_ids)면 해당 항목에 담당자 지정 후 재시도
```
회의 진행 중 화면: 입력할 때마다 `POST /meetings/preview` (디바운스) → 할 일 후보·발언 점유율 표시. 회의가 끝나면 `POST /teams/{id}/meetings`로 정식 등록.

**③ 할 일 수행 → 완료 승인**
```
내 대시보드:  GET /me/tasks
진행 시작:    PATCH /tasks/{id}  {"status": "DOING"}
진행률:       PATCH /tasks/{id}  {"progress": 75}
코멘트:       GET/POST /teams/{id}/comments  (task_id 지정 시 카드의 말풍선 숫자 = comment_count)
자료 첨부:    POST  /tasks/{id}/uploads
완료 제출:    PATCH /tasks/{id}  {"status": "DONE"}   → 응답 status는 "REVIEW" (승인 대기)
승인 화면:    GET /teams/{id}/tasks  → status == "REVIEW" 이면서 내가 담당자가 아닌 항목에 승인/보완 버튼
              POST /tasks/{id}/approve   또는   POST /tasks/{id}/reject {"reason": "..."}
```

**④ 기여도 대시보드 / 리포트**
`GET /teams/{id}/contributions` (카드·막대) + `GET /teams/{id}/contributions/history` (추이 그래프) + `POST /teams/{id}/report` (PDF 다운로드)

**⑤ 알림**
`GET /me/notifications` (화면 진입 시 / 주기적 폴링) → 열람 후 `POST /me/notifications/read`

---

## 7. 기여도 계산 규칙

종합 점수 `total`(0~100)은 세 항목의 **팀 내 비율**을 가중 합산한다.

```
total = 100 × (0.3 × 발언 비중 + 0.4 × 할 일 비중 + 0.3 × 자료 비중) / (사용된 가중치 합)
```

| 항목 | 계산 |
|---|---|
| 발언 비중 | 팀원의 회의 발언 글자 수(공백 제외) ÷ 팀 전체 발언 글자 수. **이름이 인식된 발언만** 집계 |
| 할 일 비중 | 승인 완료(`DONE`)한 할 일의 `난이도 × (기한 내 제출 1.0 / 기한 초과 0.5)` 합 ÷ 팀 전체 합 |
| 자료 비중 | 업로드한 문서의 글자 수(공백 제외) ÷ 팀 전체 업로드 글자 수 |

- **데이터가 아직 없는 항목은 계산에서 빼고** 나머지 가중치로 다시 정규화한다. (예: 업로드가 아직 없으면 발언·할 일만으로 100%)
- 합계는 항상 **100**이 된다.
- `REVIEW`(승인 대기) 상태의 할 일은 **승인되기 전까지 점수와 마감 준수율에 반영되지 않는다.**
- `on_time_rate` = 기한 내 제출해 승인된 할 일 ÷ (승인 완료된 할 일 + 마감이 지났는데 아직 끝나지 않은 할 일). 평가할 할 일이 없으면 `null`.
- 가중치(0.3/0.4/0.3)는 서버 설정이며 바뀔 수 있다.
- 성향 라벨(`persona`)은 수치로 정해진다: 승인된 할 일 2개 이상 & 준수율 100% → `칼마감 지킴이형`, 그 외에는 비중이 가장 큰 항목에 따라 발언 → `아이디어 뱅크형`, 할 일 → `든든한 실행가형`, 자료 → `꼼꼼한 문서 장인형`, 데이터가 전혀 없으면 `탐색 중인 새싹형`.

## 7-1. 캐릭터 꾸미기 (표정·색상·이름) — 새 필드

새 엔드포인트는 없고 **필드만 추가**됐다. (엔드포인트 수 52개 그대로)

### 새 필드 (Avatar, 4개)
사용자가 나오는 **모든 응답**에 같은 이름으로 함께 들어 있다.

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `character` | `"a"` \| `"d"` \| `"o"` \| `"z"` \| `null` | 몸통 4종 (기존 필드). `null`이면 `user_id`로 자동 배정 |
| `character_face` | int(1~4) \| `null` | 표정 4종 중 몇 번째인지 (Figma 06 순서) |
| `character_color` | int(1~4) \| `null` | 색상 4종 중 몇 번째인지 (Figma 06 순서) |
| `display_name` | string \| `null` | 팀원에게 보이는 이름(1~20자). `null`이면 `name`(실명) 사용 |

**들어 있는 곳**
- `GET /me`, `PATCH /me`, 로그인 후 내 정보 → `User`
- `GET /teams`, `GET /teams/{team_id}` → `members[]`, `pending_invites[]`
- `GET /invites/{invite_code}` (초대 미리보기) → `members[]`
- `GET /teams/{team_id}/comments` → 각 코멘트 작성자
- `GET /users/search` → 검색 결과

화면에 이름을 띄울 때는 `display_name ?? name`. `name`(가입 실명)은 리포트·PDF에 그대로 쓰인다. 회의록에 닉네임으로 쓴 줄(`다인쓰: …`)도 그 사람의 발언·할 일로 연결된다. (실명을 먼저 찾고, 없으면 닉네임과 정확히 같은 한 사람)

### `PATCH /me` — 내 프로필(캐릭터 꾸미기) 수정
보낸 필드만 바뀐다. Figma 06 저장 버튼에서 한 번에 보내면 된다.

| 필드 | 값 |
| --- | --- |
| `character?` | `"a"` \| `"d"` \| `"o"` \| `"z"` (몸통) |
| `character_face?` | 1~4 (표정) |
| `character_color?` | 1~4 (색상) |
| `display_name?` | 최대 20자, 앞뒤 공백 제거. 빈 문자열 `""`이면 지움(→ `name` 표시) |

**요청**
```json
{"character": "o", "character_face": 3, "character_color": 2, "display_name": "다인쓰"}
```

**200 → `User`**
```json
{"id": 1, "name": "국다인", "email": "dain@adoz.kr", "character": "o", "character_face": 3,
 "character_color": 2, "display_name": "다인쓰", "email_verified": false}
```

**에러**: `422` 캐릭터가 a/d/o/z가 아님 · 표정·색상이 1~4가 아님 · 이름이 20자 초과

**예시 코드**
```js
const res = await fetch(`${BASE_URL}/me`, {
  method: "PATCH",
  headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  body: JSON.stringify({ character: "o", character_face: 3, character_color: 2, display_name: "다인쓰" }),
});
const me = await res.json();
```

### 응답 예시 — 팀원 목록
```json
"members": [
  {"user_id": 1, "name": "국다인", "role": "leader", "position": "UI/UX 설계",
   "character": "o", "character_face": 3, "character_color": 2, "display_name": "다인쓰"},
  {"user_id": 2, "name": "이하준", "role": "member", "position": null,
   "character": null, "character_face": null, "character_color": null, "display_name": null}
]
```

### 프론트 체크
- [ ] `character`가 `null`이면 `user_id`로 자동 배정, `character_face`·`character_color`가 `null`이면 기본 표정·색상
- [ ] 이름은 `display_name ?? name`
- [ ] 표정·색상 번호(1~4)가 Figma 06의 어떤 표정·색상인지 프론트에서 정해서 고정

---

## 8. 프론트 구현 체크리스트

- [ ] 모든 일시는 `Z`로 끝나는 **UTC**다 ([1.3](#13-날짜시간)). `new Date(값)`으로 파싱하고 표시할 때 `Asia/Seoul`로 변환한다.
- [ ] 완료 버튼 후에는 **응답의 `status`를 반영**한다 (`DONE`을 보냈는데 `REVIEW`가 올 수 있음).
- [ ] **승인 버튼**은 `status === "REVIEW"`이고 `assignee_id !== 내 id`일 때만 노출한다.
- [ ] 확정 전 초안 수정 UI와 확정 후 수정 UI를 나눈다 (확정 후 내용 수정은 팀장만).
- [ ] `409`의 `detail`이 **객체**인 경우(회의록 확정)를 따로 처리한다. 다른 에러의 `detail`은 문자열, `422`는 배열.
- [ ] PDF·파일 다운로드는 **fetch + Blob** ([1.5](#15-cors와-파일-다운로드)). 리포트는 **POST**.
- [ ] 마감일 삭제는 `clear_due_date: true` / 팀 마감일 삭제는 `clear_deadline: true`.
- [ ] 기여도 막대·표에서 `Score` 비중은 **×100** 해서 퍼센트로 표시, `total`은 반올림. 이력(`history`)은 이미 0~100.
- [ ] 이력 그래프는 **`user_id`별로 선을 분리**한다 (시각으로 묶지 말 것).
- [ ] 회의록 분석은 로딩 표시 + **클라이언트 타임아웃 90초 이상**.
- [ ] 회의록 입력 화면에 **"이름: 내용" 형식 안내**와 예시를 보여준다.
- [ ] 알림은 푸시가 없으므로 **진입 시 조회 또는 주기적 폴링**.
- [ ] `ai_source === "rule"`이면 "AI를 쓰지 못해 간단 분석으로 대체됨" 정도로 안내할 수 있다.
- [ ] 401을 받으면 토큰을 지우고 로그인 화면으로 보낸다 (토큰 유효기간 7일).
- [ ] 가입 후 이메일 인증 흐름(`register` → `email-code` → `verify` → `login`). 로그인이 `403 이메일 인증이 필요해요`면 인증 화면으로 보낸다. 구글 로그인 사용자는 인증 화면이 필요 없다.
- [ ] 구글 로그인: 프론트의 OAuth 클라이언트 ID = 서버의 `GOOGLE_CLIENT_ID`. `401`이면 "구글 로그인에 실패했어요", `503`이면 서버 설정 미완료. 애플 버튼은 "준비 중".
- [ ] 팀 참여 에러를 구분한다: `404` 없는 코드 / `410` 만료 / `403` 정원 초과 / `409` 이미 참여. 초대 미리보기(`GET /invites/{code}`)는 **토큰 없이** 호출한다.
- [ ] 초대 모달: 검색(`/users/search`)은 입력 후 짧게 디바운스, 이메일은 가려져 올 수 있다. 목록은 `pending_invites`("수락 대기중")를 표시한다.
- [ ] 룰렛: 다시 돌리기 때 `reroll: true`와 새 `assignee_id`를 **한 요청**으로 보낸다. 서버의 `reroll_used`로 버튼을 비활성화한다(다른 기기에서도 유지됨). 배분이 바뀌면 동의가 초기화됨에 유의.
- [ ] 확정 버튼은 `agreed_user_ids`가 전원일 때 활성화한다(서버는 강제하지 않음). 확정 후에는 `confirmed_at`을 표시한다.
- [ ] 캐릭터: `user.character`/`member.character`가 `null`이면 프론트에서 user_id로 자동 배정한다.
- [ ] 리포트 화면: 프로젝트 정보는 `team.subject`·`team.created_at`, 5각형 피드백 축은 `Score.feedback_share`, 분석 카드는 `Score.ai_comment`. `ai_comment`가 처음 만들어질 때 `/contributions` 응답이 수 초 걸릴 수 있어 로딩 표시를 둔다.
- [ ] 비밀번호 재설정: 인증번호 재전송은 **60초 쿨다운**(429의 `Retry-After` 사용), 안내 문구는 **가입 여부를 단정하지 않게** 쓴다. `400`(틀림)과 `410`(만료·횟수 초과)의 화면을 구분한다.

---

## 9. 알려진 한계

프론트 개발 중 마주칠 수 있는 현재 백엔드의 제약이다. 일부는 백엔드에서 개선할 예정이며, 개선되면 이 문서를 갱신한다.

| 항목 | 현재 동작 | 비고 |
|---|---|---|
| 푸시 알림 | 미구현 (웹에서는 폴링) | |
| 페이지네이션 | 없음 | 알림만 최신 100개 제한 |
| 알림 읽음 처리 | 전체 읽음만 가능 | 개별 읽음 API 없음 |
| 회의록 수정 | 불가 (삭제 후 재등록) | |
| 팀 삭제, 로그인 상태에서의 비밀번호 변경, 회원 탈퇴 | API 없음 (비밀번호는 "재설정"만 가능) | |
| 애플 로그인 | **미지원** (`501`) | 유료 Apple Developer 가입·배포용 HTTPS 도메인이 필요해서 이번 범위에서 제외. 버튼은 "준비 중" |
| 이메일 인증 강제 | 서버 설정 `EMAIL_VERIFICATION_REQUIRED`(기본 꺼짐)로 켜야 인증 전 로그인이 막힘 | 프론트 인증 화면 연결 후 켠다 |
| 음성 기록(STT)·실시간 화자 분리 | 미구현 (회의록은 텍스트로 입력) | 무료 음성 인식은 화자 분리를 지원하지 않아 보류. 텍스트 변환만이라면 추가 가능 |
| 초대 | 링크 코드는 팀 단위 하나(개별 초대자 없음), 직접 초대는 취소 API 없음 | 만료되면 팀장이 `invite-code/renew`로 재발급 |
| 사용자 검색 | 로그인한 누구나 이름으로 검색 가능(이메일은 일부만 노출) | |
| 코멘트 | 수정·삭제 API 없음 | |
| 피드백 지표 | 이 기능 도입 전의 승인·보완 요청은 기록이 없어 집계되지 않음 | |
| 로그인 | 리프레시 토큰 없음, 7일 후 재로그인 | |
| 업로드 형식 | hwp 불가, 스캔 PDF는 글자 수 0 | |
| 완료 승인 | 담당자 외 **아무 팀원 1명**의 승인이면 `DONE` | 다수결·지정 승인자 없음 |
| CORS | `https://adoz-frontend-iota.vercel.app`, `http://localhost:5500`, `http://127.0.0.1:5500` 허용 | 다른 주소가 필요하면 백엔드에 요청 |
