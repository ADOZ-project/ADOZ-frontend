# 자료 올리기 오류 안내 문구가 보이지 않음 (빨간 느낌표만 보임)

- 날짜: 2026-12-15 / 관련 이슈: #81 / 상태: ✅ 해결

## 증상
- hwp 파일을 올리면 업로드 칸 아래에 빨간 느낌표(!)만 보이고 안내 문장이 안 보임
- 콘솔에는 오류 없음. 요소를 확인하면 `textContent`에는 문장이 들어 있었음
- 사진: `images/2026-12-15-upload-error-text-missing-before.jpg` (문구 없음), `images/2026-12-15-upload-error-text-missing-after.jpg` (고친 뒤)

## 원인
- 안내 줄 구조가 `<p class="drop-error"><span class="icon">…</span><span></span></p>`
- 문구를 넣는 코드가 `querySelector("span")`이라 **첫 번째 span(아이콘 span)** 에 글자를 넣었음
- `.icon`은 `mask`로 모양을 오려내는 스타일이라, 그 안의 글자는 마스크에 가려져 안 보임

## 해결
- 문구용 span에 `class="drop-msg"`를 붙이고 `querySelector(".drop-msg")`로 찾도록 변경 (`js/task-modal.js`)

## 확인 결과
- hwp·13MB 파일 모두 Figma 19-03·19-04와 같은 문장이 표시됨
- 교훈: 아이콘도 `span`이라, 문구와 같은 태그를 쓸 때는 클래스로 구분할 것
