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
/js/common.js          # parseUtc, fmtKst, download 등 공통 함수
/js/pages/*.js         # 화면별 로직 (화면 하나당 파일 하나)
/assets/               # Figma에서 내보낸 이미지·아이콘
/docs/API.md
/docs/BACKEND_REQUESTS.md
/docs/DESIGN_REQUESTS.md
/docs/worklog/YYYY-MM-DD.md
/TROUBLESHOOTING.md
```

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
  4. `gh pr create --base dev` 로 PR 생성, 본문에 `Closes #이슈번호`, 변경 내용, 확인 방법
  5. 사용자 확인 후 dev에 머지
- `main`에는 직접 커밋 금지. dev가 안정되면 **dev → main PR**로만 올림
- `main`에 머지되면 Vercel이 자동 배포 (Vercel 프로덕션 브랜치 = `main`)

## 7. 트러블 슈팅 기록
- 문제를 해결할 때마다 **`TROUBLESHOOTING.md`에 추가** (해당 기능 PR에 같이 커밋)
- 형식:
  ```
  ## [날짜] 문제 제목
  - 상황:
  - 원인:
  - 해결:
  - 관련 PR/이슈: #
  ```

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

## 8-1. 디자이너에게 요청할 것
- 기능은 있는데 Figma에 화면·상태가 없으면 기존 화면 스타일로 임시 구현하고 **`docs/DESIGN_REQUESTS.md`에 기록**한 뒤 사용자에게 알릴 것

## 9. .gitignore (무조건 지킬 것)
- 커밋하기 전에 **항상 `.gitignore`부터 확인**하고, 올리면 안 되는 파일은 반드시 `.gitignore`에 추가
- 무조건 제외: `.env*`, `.vercel/`, `node_modules/`, `.claude/settings.local.json`, `CLAUDE.local.md`, OS·에디터 파일(`.DS_Store`, `Thumbs.db`), 로그 파일
- 새로운 도구나 파일이 생기면(예: 패키지 설치) 그때마다 `.gitignore` 갱신
- 실수로 이미 커밋된 파일은 `git rm --cached`로 추적에서 빼고 사용자에게 알릴 것
- 프론트 코드(JS)는 배포되면 누구나 볼 수 있으니 **비밀 키·토큰은 코드에 절대 넣지 말 것** (`.gitignore`로는 막을 수 없음)

## 9-1. 작업일지 (매일)
- 그날 작업 마지막에 **`docs/worklog/YYYY-MM-DD.md`** 작성 (한 일 / 결정 사항 / 문제·메모 / 다음 할 일)
- 그날 작업한 PR에 같이 커밋. 비밀 정보는 적지 말 것

## 10. 기타
- 모르는 부분은 추측하지 말고 사용자에게 먼저 질문
- 사용자에게 설명은 짧게 핵심만
