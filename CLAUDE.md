# ADOZ 프론트엔드 — Claude Code 작업 규칙

팀플 회의록 → AI 할 일 배정 → 기여도 측정 → PDF 리포트 서비스의 **웹 프론트엔드**.
- 마감: **2026-12-16** (시간이 없으니 핵심 기능부터, 가능하면 전 기능)
- 프론트: 정재희 / 백엔드: 하준

## 1. 기술 스택
- **순수 HTML / CSS / JavaScript만 사용** (프레임워크·번들러·TypeScript 사용 금지)
- JS는 ES Module(`<script type="module">`)로 파일 분리
- 빌드 없이 정적 파일 그대로 Vercel 배포

## 2. 참고 자료
- **API 명세서**: `docs/API.md` — 모든 API 호출은 이 문서 기준. 실제 응답이 다르면 Swagger(`{BASE_URL}/docs`)가 우선
- **디자인**: Figma https://www.figma.com/design/DXnFV9uVDBvN8PsXHDgmWk/2026-%EC%86%A6%EC%B1%8C (`01. Design Page`)
  - **section 01~14 + 미톤때 확정한 화면(메인·수신함·회의·리포트·AI 비서·오프닝)을 그대로 구현** (색·폰트·간격·문구 Figma와 동일하게)
  - Figma MCP로 각 화면의 디자인 정보·스크린샷을 먼저 확인하고 구현
  - 임의로 디자인을 바꾸지 말 것. 애매하면 사용자에게 질문

## 3. 폴더 구조 (권장)
```
/index.html            # 진입(로그인 여부에 따라 이동)
/pages/*.html          # 화면별 페이지
/css/common.css        # 색상·폰트 변수, 공통 컴포넌트
/css/*.css             # 화면별 스타일
/js/config.js          # API_BASE_URL
/js/api.js             # fetch 래퍼(토큰, 에러 처리)
/js/common.js          # parseUtc, fmtKst, 파일명·Blob 저장 등 공통 함수
/js/ui.js              # 토스트, 확인 모달, 스켈레톤 (Figma 11)
/js/layout.js          # 아이콘 바 + 메뉴 레이아웃
/pages/dev-components.html  # 공통 컴포넌트 미리보기 (?demo=success,modal 등)
/js/pages/*.js         # 화면별 로직 (화면 하나당 파일 하나)
/assets/               # Figma에서 내보낸 이미지·아이콘
/docs/API.md
/docs/BACKEND_REQUESTS.md
/docs/DESIGN_REQUESTS.md
/docs/worklog/YYYY-MM-DD.md
/docs/troubleshooting/      # 문제별 문서 + images/
```

## 3-1. 로컬 실행
- ES Module이라 `file://`로는 안 열림 → 프로젝트 폴더에서 `python -m http.server 5500` 후 http://127.0.0.1:5500
- 경로는 사이트 루트 기준 절대 경로(`/css/...`, `/js/...`) 사용 (Vercel과 동일)

## 4. 구현 우선순위
1. 공통: `config.js`, `api.js`, `utils.js`, 공통 CSS(Figma 색·폰트 변수)
2. 회원가입 / 로그인 / 토큰 저장 (`localStorage`) / 401이면 로그인 화면으로
3. 팀 생성 / 초대 코드로 참여 / 내 팀 목록 / 팀 상세
4. **회의록 등록 → AI 초안 검토(수정·삭제·추가) → 확정** ← 핵심
5. 내 할 일 / 팀 할 일 / 상태 변경 / 완료 제출 / 승인·보완 요청
6. 기여도 대시보드 + 이력 차트 + PDF 리포트 다운로드
7. 자료 업로드·목록·다운로드
8. 알림 (폴링 30~60초)
9. 팀 관리 (이름·마감일 수정, 팀장 위임, 나가기·내보내기)

## 5. API 구현 시 반드시 지킬 것 (명세서 8장 요약)
- 일시는 **`parseUtc`로 UTC 보정** 후 KST로 표시 (안 하면 9시간 어긋남)
- 완료 제출 후 **요청값이 아니라 응답의 `status`를 반영** (`DONE` 보내도 `REVIEW`가 옴)
- 승인 버튼은 `status === "REVIEW"` && `assignee_id !== 내 id` 일 때만
- 에러 `detail`: 문자열 / 422는 배열 / 회의록 확정 409는 객체(`task_ids`) — 따로 처리
- PDF·파일 다운로드는 **fetch + Blob**, 리포트는 **POST**
- 마감일 삭제는 `clear_due_date: true`, 팀 마감일 삭제는 `clear_deadline: true`
- 기여도 `Score` 비중은 0~1 → ×100, `history`는 이미 0~100, `user_id`별로 선 분리
- 회의록 분석은 로딩 UI + 클라이언트 타임아웃 90초 이상
- 회의록 입력 화면에 "이름: 내용" 형식 안내

## 6. Git / GitHub 작업 규칙 (무조건 지킬 것)
- 브랜치: `main`(배포) ← `dev`(통합) ← `feature/<기능명>` (예: `feature/auth`, `feature/meeting`)
- 기능 하나 작업할 때마다 순서:
  1. `gh issue create`로 **이슈 먼저 생성** (목적, 할 일 체크리스트)
  2. `dev`에서 `feature/<기능명>` 브랜치 생성
  3. 작업 + 커밋 (커밋 메시지: `feat: ...`, `fix: ...`, `style: ...`, `docs: ...`, `refactor: ...`)
  4. 동작 확인 + **실행 화면 캡처** (아래 6-1) 후 `gh pr create --base dev` 로 PR 생성 (본문 형식은 아래)
  5. 잘 동작하면 **dev에 머지**
- `main`에는 직접 커밋 금지. dev가 안정되면 **dev → main PR**로만 올리고, **main 머지는 반드시 사용자에게 먼저 말하고 허락받은 뒤** 진행
- `main`에 머지되면 Vercel이 자동 배포 (Vercel 프로덕션 브랜치 = `main`)
- PR 본문 형식 (참고: team-hippocrates/hama-frontend PR #75, #78)
  ```
  ## 작업 내용
  - 무엇을 했는지 한 줄씩 (Figma 화면 번호 포함)

  ## 실행 화면
  | 화면 이름 | 화면 이름 |
  | :---: | :---: |
  |  |  |        ← 사용자가 캡처본을 직접 넣음. 비워 두고 캡처 파일명을 참고에 적기

  ## 참고
  - 임시 처리, 백엔드·디자인 요청, 캡처 파일 위치 등

  close #이슈번호
  ```
- 릴리스 PR(dev → main) 본문: 작업 내용에 포함된 PR 링크 목록, 실행 화면은 "각 PR 참고", 참고에 "main에 합치면 Vercel 자동 배포"

## 6-1. 실행 화면 캡처 (화면을 만들거나 고칠 때마다)
- 저장 위치: **`C:\Users\sec\Pictures\Screenshots\ADOZ\<브랜치명>\`** (로컬 전용, 저장소에 커밋하지 않음)
- 파일명: `<Figma 번호>_<화면·상태>.png` (예: `01-01_login.png`, `01-03_login_error.png`), 고친 경우 `_before` / `_after`
- PR 본문 "참고"에 캡처 폴더와 파일명을 적어 사용자가 바로 넣을 수 있게 할 것

## 7. 트러블 슈팅 기록
- 문제를 해결할 때마다 **`docs/troubleshooting/YYYY-MM-DD-<영문-요약>.md`** 로 문서 하나 작성하고, `docs/troubleshooting/README.md` 표에 한 줄 추가 (해당 기능 PR에 같이 커밋)
- **오류 화면·콘솔(F12) 사진을 찍어 `docs/troubleshooting/images/`에 넣고 문서에 첨부** (고친 뒤 화면도). 사진에 토큰·비밀 정보가 보이면 가리거나 빼기
- 문서 형식: 제목 / 날짜·관련 이슈·상태 / 증상(사진, 콘솔 오류) / 원인 / 해결 / 확인 결과

## 8. 백엔드에 요청할 것
- 명세서에 없는 API나 필드가 필요하면 구현을 멈추지 말고 임시 처리(목데이터 등)한 뒤 **`docs/BACKEND_REQUESTS.md`에 기록**하고 사용자에게 알릴 것
- 하준에게 그대로 보낼 수 있는 형식으로:
  ```
  ## 요청: (한 줄 요약)
  - 필요한 화면: Figma 0X 페이지 (무엇을 보여줘야 하는지)
  - 원하는 API: METHOD /path
  - 요청 예시 / 원하는 응답 예시 (JSON)
  - 이유: 현재 명세서로는 왜 안 되는지
  ```

### 8-0. "여기서부터 추가" 표시 (백엔드 요청 보냈다고 하면)
- 사용자가 `docs/BACKEND_REQUESTS.md`를 하준에게 **보냈다고 말하면**: 파일 맨 아래(가장 마지막 요청 뒤)에 한 줄 `<!-- 여기서부터 추가 -->` 와 눈에 띄는 제목 `# ⬇️ 여기서부터 추가 (이 아래는 아직 보내지 않은 요청)`을 넣는다. 이전에 넣은 표시는 **지운다** (표시는 항상 파일에 하나만)
- 새 요청은 항상 그 표시 **아래**에 추가한다. 사용자가 또 보냈다고 하면 표시를 지우고 맨 아래에 다시 넣는다
- 사용자가 표시 위치를 말하지 않으면 지금 파일 맨 아래에 넣어도 되는지 한 번 확인한다

## 8-1. 디자이너에게 요청할 것
- 기능은 있는데 Figma에 화면·상태가 없으면 기존 화면 스타일로 임시 구현하고 **`docs/DESIGN_REQUESTS.md`에 기록**한 뒤 사용자에게 알릴 것
- `DESIGN_REQUESTS.md`도 8-0과 같은 "여기서부터 추가" 표시 규칙을 따른다 (사용자가 디자이너에게 보냈다고 하면 표시를 맨 아래로 옮기고, 새 요청은 표시 아래에 추가)

## 9. .gitignore (무조건 지킬 것)
- 커밋하기 전에 **항상 `.gitignore`부터 확인**하고, 올리면 안 되는 파일은 반드시 `.gitignore`에 추가
- 무조건 제외: `.env*`, `.vercel/`, `node_modules/`, `.claude/settings.local.json`, `CLAUDE.local.md`, OS·에디터 파일(`.DS_Store`, `Thumbs.db`), 로그 파일
- 새로운 도구나 파일이 생기면(예: 패키지 설치) 그때마다 `.gitignore` 갱신
- 실수로 이미 커밋된 파일은 `git rm --cached`로 추적에서 빼고 사용자에게 알릴 것
- 프론트 코드(JS)는 배포되면 누구나 볼 수 있으니 **비밀 키·토큰은 코드에 절대 넣지 말 것** (`.gitignore`로는 막을 수 없음)

## 9-1. 작업일지 (매일)
- 그날 작업 마지막에 **`docs/worklog/YYYY-MM-DD.md`** 작성 (한 일 / 결정 사항 / 문제·메모 / 다음 할 일)
- 그날 작업한 PR에 같이 커밋. 비밀 정보는 적지 말 것

## 9-2. 컨텍스트 아끼기 (무조건 지킬 것)
- 새 대화를 시작하면 **`docs/PROGRESS.md`부터** 읽을 것
- 파일은 필요한 부분만 읽고, `docs/API.md`는 **해당 API 섹션만** 찾아 읽을 것 (목차·grep 활용)
- Figma는 **지금 작업하는 페이지만** 볼 것
- 기능 하나가 끝나면 **`docs/PROGRESS.md` 갱신** (같은 PR에 커밋)

## 10. 기타
- 모르는 부분은 추측하지 말고 사용자에게 먼저 질문
- 사용자에게 설명은 짧게 핵심만
