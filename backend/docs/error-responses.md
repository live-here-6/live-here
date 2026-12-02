# 공통 오류 응답

패키지: `com.livehere.backend.global.exception`

업무 예외는 `throw new BusinessException(ErrorCode.CRITERIA_NOT_FOUND)`처럼 사용한다.
`ErrorCode`의 `getStatus()`, `getCode()`, `getMessage()`와
`ErrorResponseDto.from(errorCode)`를 인증 예외 응답에서도 재사용할 수 있다.
Security 필터 처리는 이 PR 범위에 포함하지 않는다.

| 코드 | HTTP 상태 |
| --- | --- |
| INVALID_INPUT | 400 |
| SCORE_MISMATCH | 400 |
| UNAUTHORIZED | 401 |
| CRITERIA_NOT_FOUND | 404 |
| EVALUATION_NOT_FOUND | 404 |
| EVALUATION_LIMIT_EXCEEDED | 409 |
| INTERNAL_ERROR | 500 |

일반 오류 응답은 `{"code":"CRITERIA_NOT_FOUND","message":"나의 기준이 없어요."}`이다.
`INVALID_INPUT`에만 `errors` 배열이 추가된다.

```json
{
  "code": "INVALID_INPUT",
  "message": "입력값을 확인해 주세요.",
  "errors": [{"field": "count", "reason": "입력값이 올바르지 않아요."}]
}
```

`@Valid` 요청 DTO와 Spring MVC 메서드 검증을 지원한다. 필수 입력 누락, JSON 파싱 실패,
Enum 및 파라미터 타입 오류는 400이다. 필드를 안전하게 확인할 수 없는 입력 오류의
`field`는 `request`이다. `BusinessException(INVALID_INPUT)`의 배열은 비어 있다.
검증 메시지는 고정된 안내 문구를 사용하여 거절된 입력값, 비밀값, 파싱 예외를 노출하지 않는다.
반환값 검증 실패와 예상하지 못한 서버 오류는 `INTERNAL_ERROR`로 응답한다.

승인된 업무 코드가 없는 프레임워크 오류(없는 경로 404, 허용하지 않은 메서드 405,
지원하지 않는 미디어 타입 415 등)는 원래 HTTP 상태와 헤더를 유지하고 최소 ProblemDetail을 반환한다.
공통 업무 DTO 적용 범위와 구별하며, 새로운 업무 코드는 팀 합의 후 추가한다.
예외의 내부 메시지는 응답에 사용하지 않는다.

거래 부족, 가격 점수 없음, 시설 미선택은 업무의 정상 상태로 처리한다.
외부 API 실패에 임의 점수를 생성하지 않으며, 타인 평가 기록 접근은 `EVALUATION_NOT_FOUND`를 사용한다.
도메인 구현 시 평가 기록 100개 제한과 저장 점수·판정 검증에 승인된 코드를 사용한다.

기존 의존성과 설정을 사용하므로 별도 설치나 DB 변경은 없다.
테스트는 테스트 전용 Controller와 Enum을 사용하여 공통 Enum PR과 독립적으로 실행한다.

```text
gradlew.bat test --tests com.livehere.backend.global.exception.GlobalExceptionHandlerTest --no-daemon
```
