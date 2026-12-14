# Figma 이미지 내보내기 API가 4.6일 동안 막힘 (429)

- 날짜: 2026-12-14
- 관련 이슈: #9 팀 생성 / 초대 코드로 참여 / 내 팀 목록
- 상태: ✅ 해결 (다른 API로 우회)

## 증상
팀 화면(07, 02, 13)에 쓸 아이콘·캐릭터를 Figma에서 SVG로 받으려고 `GET /v1/images/{file}?format=svg`를 부르자 `429 Rate limit exceeded`가 왔다.
응답 헤더의 `Retry-After`가 **397358초(약 4.6일)** 로, 마감(12/16) 뒤에야 풀린다.

![429 오류](images/2026-12-14-figma-429-error.png)

## 원인
- Figma 파일이 **Starter 요금제**라 이미지 내보내기(`/v1/images`)는 한도가 아주 낮은 `low` 등급(`x-figma-rate-limit-type: low`)
- 앞 작업에서 화면 스크린샷·아이콘을 여러 번 내보내면서 한도를 다 씀

## 해결
`/v1/images` 대신 **노드 정보 API**(`GET /v1/files/{file}/nodes?ids=...&geometry=paths`)는 계속 쓸 수 있었다.
이 API는 도형마다 벡터 경로(`fillGeometry`, `strokeGeometry`)를 돌려주므로, 이걸로 SVG를 직접 만들었다.

1. 노드마다 `relativeTransform`(위치·회전)을 부모부터 곱해서 `<path transform="matrix(...)">`로 배치
2. 색은 `fills` / `strokes`의 첫 번째 단색, 투명도는 `opacity × color.a`
3. **캐릭터의 눈이 안 보였던 문제**: 한 벡터 안에서 일부 경로만 색이 다르면 `fillGeometry[].overrideID` → `fillOverrideTable[id].fills`에 색이 따로 있다. 이 표를 반영하니 흰자·눈동자가 나옴
4. 아이콘은 색을 `currentColor`로 바꿔 CSS(`.icon` 마스크)에서 색을 정하게 함
5. 이미지 마스크로 된 화살표(`Chevron Right`)는 경로가 없어서 직접 그림

## 확인 결과
만든 SVG를 한 화면에 모아 Figma와 비교 — 아이콘 10개와 캐릭터 4개(A·D·O·Z)가 Figma와 같은 모양·색으로 나옴.

![만든 아이콘·캐릭터](images/2026-12-14-figma-geometry-icons.png)

화면에 넣은 결과는 PR #9 캡처(07-01, 02-03, 13 초대 모달) 참고.

## 추가 (같은 날, feature/meeting)
- 회의 화면(543:142) 아이콘을 뽑으려고 `/v1/files/{key}/nodes?geometry=paths`를 다시 부르자 이 API도 `429 Rate limit exceeded`가 남
- 임시로 일시정지·종료·초대·나가기·마이크·새로고침 아이콘 7개를 같은 크기로 직접 그림 (`assets/icons/mic.svg` 등)
- 사용자가 Figma에서 직접 SVG로 내보내 주면 같은 파일 이름으로 교체 (`.icon` 마스크라 색은 CSS가 정함)
