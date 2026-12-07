# 로그인과 인증 사용 방법

관련 이슈: [#39](https://github.com/live-here-6/live-here/issues/39)

## 흐름

1. 프론트가 `/oauth2/authorization/kakao` 또는 `/oauth2/authorization/google`로 이동한다.
2. 제공자 로그인 후 `/login/oauth2/code/{provider}`로 돌아오면 서버가 `(provider, provider_user_id)`로 사용자를 찾거나 만든다. 닉네임이 없으면 `살각러1234` 형태로 만든다.
3. 서버가 refresh 쿠키(`refresh_token`, httpOnly, SameSite=Lax, Path=/api/auth, 14일)를 심고 `{FRONTEND_URL}/auth/callback`으로 보낸다. 실패하면 `/auth/callback?error=login_failed`.
4. 프론트는 `POST /api/auth/refresh`로 `{ accessToken, expiresIn }`을 받는다. access 토큰(30분)은 메모리에만 두고 `Authorization: Bearer` 헤더로 보낸다.
5. refresh는 부를 때마다 새 토큰으로 바뀐다(회전). 한 번 쓴 refresh 토큰은 다시 못 쓴다.
6. `POST /api/auth/logout`은 refresh 행을 지우고 쿠키를 만료한다(204).

## 401 code

| code | 언제 |
| --- | --- |
| `TOKEN_EXPIRED` | access 토큰의 exp가 지났을 때만 |
| `UNAUTHORIZED` | 토큰 없음, 잘못된 토큰(서명 오류, exp 없음, nbf 전), refresh 실패(없음, 이미 씀, 만료) |

## 로그인 필수가 아닌 경로

`GET /api/health`, `/oauth2/**`, `/login/oauth2/**`, `POST /api/auth/refresh`, `POST /api/auth/logout`, Swagger 경로(local 프로필에서만 켜짐). 나머지는 전부 로그인 필수다.

## 컨트롤러에서 로그인 사용자 받기

```java
@GetMapping("/api/me/criteria")
public CriteriaResponse get(@LoginUser Long userId) { ... }
```

`com.livehere.backend.domain.auth.resolver.LoginUser`를 import한다. Security가 먼저 막으므로 컨트롤러에서 null 검사는 하지 않는다.

## 환경변수

| 이름 | 설명 | 기본값 |
| --- | --- | --- |
| `KAKAO_CLIENT_ID`, `KAKAO_CLIENT_SECRET` | 카카오 REST API 키, Client Secret | 가짜 값 (실제 로그인 안 됨) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | 구글 OAuth 클라이언트 | 가짜 값 |
| `JWT_SECRET` | HS256 서명 키, 32바이트 이상 | 없음. 없으면 앱이 시작되지 않는다. local 프로필에만 개발용 값, 테스트는 `src/test/resources/config/application.yaml` |
| `FRONTEND_URL` | 로그인 후 보낼 프론트 주소 | `http://localhost:5173` |
| `AUTH_COOKIE_SECURE` | refresh 쿠키 Secure | `true` (local 프로필은 `false`) |

카카오, 구글 콘솔의 Redirect URI에 `http://localhost:5173/login/oauth2/code/kakao`, `.../google`을 등록한다(8080 아님). 프론트 Vite 프록시(`frontend/vite.config.ts`)가 `/oauth2`, `/login/oauth2` 요청도 백엔드로 넘겨야 하고, 넘길 때 Host 헤더(`localhost:5173`)를 그대로 두기 때문에 서버가 이 주소로 redirect URI를 만든다. 그래서 프록시 설정에 `changeOrigin: true`를 쓰면 안 된다. 쓰면 Host가 `localhost:8080`으로 바뀌어 redirect URI가 어긋나고 로그인이 실패한다. 카카오는 동의 항목 `profile_nickname`만 요청한다(이메일은 받지 않음). 구글도 `openid,profile`만 요청하고 이메일은 저장하지 않는다(#123에서 users.email 삭제).
