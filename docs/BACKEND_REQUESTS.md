# 백엔드 요청 사항

명세서(`docs/API.md`)에 없는 API·필드가 필요할 때 기록합니다. 프론트는 임시 처리(목데이터 등)로 진행합니다.

```
## 요청: (한 줄 요약)
- 필요한 화면: Figma 0X 페이지 (무엇을 보여줘야 하는지)
- 원하는 API: METHOD /path
- 요청 예시 / 원하는 응답 예시 (JSON)
- 이유: 현재 명세서로는 왜 안 되는지
```

---

## 요청: 비밀번호 찾기(재설정) API
- 필요한 화면: Figma 01-04 비밀번호 찾기, 01-05 재설정 메일 보낸 뒤, 01-06 새 비밀번호 설정
- 원하는 API
  - `POST /auth/password-reset` — 재설정 메일(또는 인증번호) 보내기
  - `POST /auth/password-reset/confirm` — 새 비밀번호로 바꾸기
- 요청 예시
  ```json
  {"email": "dain@adoz.kr"}
  {"email": "dain@adoz.kr", "code": "123456", "new_password": "newpass123"}
  ```
- 원하는 응답: 둘 다 `204`. 코드가 틀리면 `400 {"detail": "인증번호가 맞지 않아요"}`, 만료면 `410`
- 이유: 현재 명세서에 비밀번호 변경·재설정 API가 없음 (9장 알려진 한계). 지금은 "준비 중" 토스트로 임시 처리

## 요청: 가입 이메일 인증 API
- 필요한 화면: Figma 04-01~05 이메일 인증 (코드 보냄 / 입력 중 / 코드 틀림 / 시간 지남 / 가입 완료)
- 원하는 API
  - `POST /auth/email-code` — 인증번호 보내기 `{"email": "..."}` → `204`
  - `POST /auth/email-code/verify` — `{"email": "...", "code": "123456"}` → `200`, 틀리면 `400`, 만료면 `410`
- 이유: 현재는 가입 즉시 사용 가능. 지금은 가입 후 이메일 인증 단계를 건너뛰고 바로 로그인 처리

## 요청: 구글·애플 간편 로그인
- 필요한 화면: Figma 01-01 간편 로그인 버튼, 05-01~03 구글·애플 가입
- 원하는 API: `POST /auth/oauth/{provider}` (provider = google | apple), 요청 `{"id_token": "..."}` → `{"access_token": "...", "token_type": "bearer", "is_new": true}`
- 이유: 현재 이메일·비밀번호 로그인만 있음. 지금은 "준비 중" 토스트로 임시 처리
