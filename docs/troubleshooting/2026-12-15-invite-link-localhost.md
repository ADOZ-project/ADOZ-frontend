# 초대 링크가 localhost 주소로 만들어짐

- 날짜: 2026-12-15 / 관련 이슈: #44 / 상태: ✅ 해결

## 증상
- 팀원 테스트에서 초대 링크를 열면 "사이트에 연결할 수 없음(localhost)"이 뜸
- 초대 모달·팀 화면에서 "초대 링크 복사"로 만든 링크 주소가 `http://localhost:5500/pages/invite.html?...`

## 원인
- `js/team.js`의 `inviteUrl()`이 `location.origin`으로 링크를 만들었음
- 내 컴퓨터에서 로컬 서버로 열어 복사하면 `localhost`가 들어가고, 다른 사람 컴퓨터에서는 그 주소가 열리지 않음

## 해결
- `js/config.js`에 `SITE_URL`(배포 주소) 추가
- 로컬(`localhost`, `127.0.0.1`)에서 만든 링크는 `SITE_URL`로, 배포 사이트에서는 그대로 `location.origin` 사용

## 확인 결과
- 로컬에서 `inviteUrl()` 결과가 `https://adoz-frontend-iota.vercel.app/pages/invite.html?...`로 나옴
- 사진은 없음(콘솔 오류가 아니라 팀원 화면에서 발생한 문제)
