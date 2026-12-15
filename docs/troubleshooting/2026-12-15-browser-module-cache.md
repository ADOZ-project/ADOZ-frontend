# 고친 JS가 반영되지 않음 (`api.uploadWithProgress is not a function`)

- 날짜: 2026-12-15 / 관련 이슈: #81 / 상태: ✅ 해결

## 증상
- `js/api.js`에 `uploadWithProgress`를 추가했는데 브라우저에서 업로드가 멈추고 업로드 칸이 계속 비활성(`is-busy`)
- 콘솔: `TypeError: api.uploadWithProgress is not a function (task-modal.js:342)`
- 파일(`js/api.js`)에는 함수가 분명히 있음

## 원인
- `python -m http.server`가 `Cache-Control` 없이 `Last-Modified`만 보내서, 브라우저가 이전에 받은 `api.js`(ES Module)를 그대로 재사용함
- 이미 열려 있던 탭은 새 `task-modal.js`만 받고 옛 `api.js`를 씀 → 서로 안 맞음

## 해결
- 개발 중에는 페이지에서 `fetch('/js/api.js', {cache: 'reload'})`로 캐시를 갱신한 뒤 새로고침 (또는 F12 → Network → "Disable cache" 켠 채로 작업)
- 배포(Vercel)에서는 새 배포마다 파일이 새로 받아져서 해당 없음

## 확인 결과
- 갱신 뒤 업로드 진행률이 0% → 100%로 올라가고 자료 목록에 추가됨
- 교훈: 모듈을 고쳤는데 `is not a function`이 나오면 코드보다 먼저 캐시를 의심할 것
