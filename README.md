# ADOZ-frontend

> **ADOZ(어도즈)** 프론트엔드 | 팀플 회의 정리 · 할 일 배정 · 기여도 분석 · PDF 리포트 서비스

**ADOZ** = A to Z(처음부터 끝까지) + Do(하다)
팀플 회의록을 올리면 AI가 요약하고 할 일을 나눠 주고, 진행 상황과 기여도를 기록해 제출용 리포트까지 만들어 줍니다.

- 배포 주소: https://adoz-frontend-iota.vercel.app
- 백엔드 API: https://adoz-backend-production.up.railway.app (Swagger: `/docs`)
- 디자인: [Figma](https://www.figma.com/design/DXnFV9uVDBvN8PsXHDgmWk/2026-%EC%86%A6%EC%B1%8C) (`01. Design Page`)

---

## 🛠 기술 스택

| 구분 | 내용 |
| --- | --- |
| 언어 | 순수 **HTML / CSS / JavaScript** (프레임워크·번들러·TypeScript 없음) |
| 모듈 | ES Module (`<script type="module">`), 화면마다 JS 파일 하나 |
| 빌드 | **없음** (정적 파일 그대로 배포) |
| 배포 | Vercel (`main` 브랜치에 머지하면 자동 배포) |
| 디자인 | Figma |

---

## 🚀 실행 방법

### 1. 준비물
- 최신 **Chrome** (또는 Edge 등 ES Module을 지원하는 브라우저)
- 로컬 서버용 **Python 3** (또는 VS Code의 Live Server 확장). Node.js·npm 설치는 필요 없습니다.

### 2. 내려받기
```bash
git clone https://github.com/ADOZ-project/ADOZ-frontend.git
cd ADOZ-frontend
```

### 3. 로컬 서버 실행
ES Module을 쓰기 때문에 `index.html`을 더블클릭(`file://`)하면 **동작하지 않습니다.** 반드시 서버로 여세요.

```bash
# 프로젝트 폴더에서
python -m http.server 5500
```

브라우저에서 http://127.0.0.1:5500 (또는 http://localhost:5500) 으로 접속합니다.

> VS Code **Live Server**를 쓸 때도 포트를 `5500`으로 맞추세요. 백엔드 CORS·구글 로그인이 이 주소들을 허용합니다.
> 허용된 출처: `https://adoz-frontend-iota.vercel.app`, `http://localhost:5500`, `http://127.0.0.1:5500`

### 4. 첫 화면 흐름
`index.html`이 로그인 상태(토큰)를 확인해서 자동으로 이동합니다.

- 로그인 안 됨 → `pages/login.html`
- 로그인 됨 → `pages/main.html`

회원가입 → 이메일 인증 → 캐릭터 만들기 → 팀 만들기(또는 초대 링크로 참여) 순서로 시작하면 됩니다.

### 5. 백엔드 주소 바꾸기 (선택)
기본값은 배포된 서버(`https://adoz-backend-production.up.railway.app`)입니다.
내 컴퓨터에서 돌리는 백엔드나 목 서버로 테스트하려면, 브라우저 개발자 도구(F12) 콘솔에서:

```js
localStorage.setItem("adoz_api_base", "http://localhost:8000");  // 로컬 백엔드로 변경
localStorage.removeItem("adoz_api_base");                        // 다시 배포 서버로 복귀
```

설정 후 새로고침하세요. (주소 기본값은 `js/config.js`의 `API_BASE_URL`)

### 6. 컴포넌트 미리보기
토스트·확인 모달·스켈레톤 같은 공통 UI는 `http://127.0.0.1:5500/pages/dev-components.html`에서 확인할 수 있습니다.
`?demo=success,modal` 처럼 쿼리로 특정 상태를 바로 띄울 수 있습니다.

### 7. 배포
- `main` 브랜치에 머지되면 Vercel이 자동 배포합니다. (프레임워크 **Other**, 빌드 명령 없음)
- 직접 배포·설정이 필요하면 Vercel 프로젝트 `adoz-frontend` (Production Branch = `main`)

---

## ✨ 주요 기능

### 시작하기
- **로그인 / 회원가입**: 이메일 가입 + 이메일 인증, 구글 로그인, 비밀번호 재설정 (애플 로그인은 준비 중)
- **캐릭터 만들기**: 몸통·표정·색·이름을 골라 나만의 마스코트 생성
- **팀 만들기·참여**: 초대 링크, 초대 코드, 이름 검색 초대, 받은 초대 수락·거절

### 회의 → 할 일
- **회의록 올리기**: 붙여넣기(`이름: 내용` 형식) 또는 **실시간 회의**(채팅 형식, 마이크 입력)
- **AI 분석**: 핵심 요약·결정사항·발언 정리 (분석 최대 60초 → 로딩 화면, 클라이언트 타임아웃 95초)
- **AI 업무 분배기**: AI가 만든 할 일 초안을 수정·삭제·추가하고 팀원 동의 후 **확정**
- **회의록 목록·상세**: 요약·표·발언·할 일·원문 보기, 삭제

### 작업실 (프로젝트)
- **작업 보드(칸반)**: `TODO → DOING → REVIEW → DONE`, 할 일 추가·수정(제목·담당자·마감일·난이도)
- **완료 제출 · 승인 · 보완 요청**: 담당자가 제출하면 다른 팀원이 승인하거나 사유와 함께 보완 요청
- **자료 업로드·다운로드**: 할 일별 파일 첨부
- **팀 코멘트**, **진행률 패널**, **팀 관리**(이름·마감일 수정, 팀장 위임, 내보내기, 나가기, 초대 코드 재발급)

### 홈 · 알림
- **메인**: 내 작업, 캘린더(일정 추가), 최근 완료, 팀 활동 피드
- **수신함**: 마감 임박·알림·기여도·회의록 요약 (30~60초 폴링)
- **검색**: 상단바 검색 드롭다운·결과 화면·최근 검색
- **퀵메모**: 포스트잇 보드(자유 보드·카드 그리드), AI 요약 띠

### 기여도 · 리포트
- **기여도 대시보드**: 팀원별 기여도(%)와 이력 차트
- **리포트 생성기**: 프로젝트 정보·5각형 차트·막대·표·AI 분석 카드를 모아 **PDF로 다운로드**

### AI 비서
- **팀플 전용 Q&A / AI 비서**: 캐릭터 4명 중 선택해 대화, 내 프로젝트와 연결해 할 일·회의 내용을 답변
- **마이페이지**: 프로필·레벨·배지·협업 스타일·알림 설정

> 일부 화면(마이페이지 세부 정보, 일정, 퀵메모 등)은 아직 서버 API가 없어 **이 기기의 `localStorage`에 저장**합니다.
> 백엔드에 요청한 항목은 [`docs/BACKEND_REQUESTS.md`](docs/BACKEND_REQUESTS.md)를 참고하세요.

---

## 📁 폴더 구조

```
/index.html               # 진입 (로그인 여부에 따라 이동)
/404.html                 # 없는 주소 안내
/pages/*.html             # 화면별 페이지 (login, main, project, meetings, report ...)
/css/common.css           # 색상·폰트 변수, 공통 컴포넌트
/css/*.css                # 화면별 스타일
/js/config.js             # API_BASE_URL, 구글 클라이언트 ID, 페이지 경로
/js/api.js                # fetch 래퍼 (토큰, 에러 처리, 401 → 로그인)
/js/common.js             # parseUtc, fmtKst, 파일명·Blob 저장 등 공통 함수
/js/ui.js                 # 토스트, 확인 모달, 스켈레톤
/js/layout.js, topbar.js  # 아이콘 바·메뉴·상단바 레이아웃
/js/pages/*.js            # 화면별 로직 (화면 하나당 파일 하나)
/assets/                  # Figma에서 내보낸 이미지·아이콘·마스코트
/docs/                    # API 명세, 진행 상황, 작업일지, 트러블슈팅
```

### 문서
| 문서 | 내용 |
| --- | --- |
| [`docs/API.md`](docs/API.md) | API 명세서 (실제 응답이 다르면 Swagger `{BASE_URL}/docs`가 우선) |
| [`docs/PROGRESS.md`](docs/PROGRESS.md) | 완료한 기능·남은 작업·Figma 화면별 API 표 |
| [`docs/BACKEND_REQUESTS.md`](docs/BACKEND_REQUESTS.md) | 백엔드에 요청한 API·필드 |
| [`docs/DESIGN_REQUESTS.md`](docs/DESIGN_REQUESTS.md) | 디자이너에게 요청한 화면·상태 |
| [`docs/TEST_CHECKLIST.md`](docs/TEST_CHECKLIST.md) | 화면별 테스트 체크리스트 |
| [`docs/worklog/`](docs/worklog) | 날짜별 작업일지 |
| [`docs/troubleshooting/`](docs/troubleshooting) | 문제 해결 기록 |

---

## ⚠️ 개발할 때 주의할 점 (API)

- **시간**: 서버의 일시는 UTC입니다. `parseUtc`로 보정한 뒤 KST로 표시하세요. (안 하면 9시간 어긋남)
- **완료 제출**: 요청값이 아니라 **응답의 `status`**를 화면에 반영합니다. (`DONE`을 보내도 `REVIEW`가 올 수 있음)
- **승인 버튼**: `status === "REVIEW"` 이고 `assignee_id !== 내 id` 일 때만 보입니다.
- **에러 `detail`**: 문자열 / 422는 배열 / 회의록 확정 409는 객체(`task_ids`)로 서로 다릅니다.
- **다운로드**: PDF·파일은 `fetch` + `Blob`으로 받고, 리포트는 **POST**입니다.
- **삭제 플래그**: 할 일 마감일 삭제는 `clear_due_date: true`, 팀 마감일 삭제는 `clear_deadline: true`.
- **기여도**: `Score` 비중은 0~1이라 ×100, `history`는 이미 0~100이며 `user_id`별로 선을 나눕니다.
- **비밀 정보**: 프론트 코드는 배포되면 누구나 볼 수 있으므로 **비밀 키·토큰을 코드에 넣지 않습니다.** (`.env*`는 `.gitignore`에 포함)

---

## 🌿 브랜치 · 협업 규칙

```
main (배포)  ←  dev (통합)  ←  feature/<기능명>
```

1. 기능 하나마다 GitHub **이슈**를 먼저 만듭니다. (목적, 할 일 체크리스트)
2. `dev`에서 `feature/<기능명>` 브랜치를 만들어 작업합니다.
3. 커밋 메시지: `feat:` `fix:` `style:` `docs:` `refactor:` 로 시작
4. 동작을 확인한 뒤 `dev`로 **PR**을 올리고 머지합니다.
5. `main`에는 직접 커밋하지 않습니다. `dev`가 안정되면 **dev → main PR**로만 올리고, 머지하면 Vercel이 자동 배포합니다.

---

## 🧯 자주 겪는 문제

| 증상 | 해결 |
| --- | --- |
| 화면이 하얗거나 JS가 안 불러와짐 | `file://`로 열지 말고 `python -m http.server 5500`으로 실행 |
| 로그인·API 호출이 CORS 오류 | 주소를 `localhost:5500` 또는 `127.0.0.1:5500`으로 접속 (다른 포트는 서버가 허용하지 않음) |
| 구글 로그인이 안 됨 | 허용된 출처(위 목록) 주소에서만 동작 |
| 갑자기 로그인 화면으로 이동 | 토큰 만료(401). 다시 로그인 |
| 로컬 백엔드로 바꿨는데 계속 배포 서버로 감 | 콘솔에서 `localStorage.getItem("adoz_api_base")` 확인 후 새로고침 |
| 회의록 분석이 오래 걸림 | AI 분석은 최대 60초. 로딩 화면이 끝날 때까지 기다리기 |
