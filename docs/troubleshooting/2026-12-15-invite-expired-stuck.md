# 만료된 초대 링크가 "확인하고 있어요"에서 멈춤

- 날짜: 2026-12-15 / 관련 PR: #55에서 생긴 문제 / 상태: ✅ 해결

## 증상
- 바뀐 코드(재발급 전 코드)로 `/pages/invite.html?code=…`를 열면 "초대 링크를 확인하고 있어요..."만 계속 보임 (서버 응답은 404로 정상)
- 콘솔: `ReferenceError: inviter is not defined` (invite.js, renderExpired)

## 원인
- 초대 링크 화면을 서버 미리보기 방식으로 고치면서 변수를 `info.inviter_name`으로 바꿨는데, 만료 화면 함수에 옛 변수 `inviter`가 남아 있었음
- 만료·없는 코드 경로를 브라우저에서 끝까지 확인하지 못해서 놓침

## 해결
- `renderExpired()`가 `info.inviter_name`을 쓰도록 수정

## 확인 결과
- 재발급 전 옛 코드로 열면 "초대 링크가 만료됐어요" 화면이 정상으로 나옴
