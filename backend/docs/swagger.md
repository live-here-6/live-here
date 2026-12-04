# Swagger 사용 방법

관련 이슈: [#30](https://github.com/live-here-6/live-here/issues/30)

Spring Boot 4.2.0과 호환되는 `springdoc-openapi-starter-webmvc-ui:3.2.1`을 사용한다. 버전 기준은 [springdoc 공식 호환표](https://springdoc.org/#what-is-the-compatibility-matrix-of-springdoc-openapi-with-spring-boot)이다.

## 실행과 환경 구분

로컬 PostgreSQL이 준비된 상태에서 `backend`의 `gradlew.bat bootRun` 또는 IntelliJ로 실행한다. 기존 기본 활성 프로필인 `local`에서 다음 주소를 사용한다.

- UI: http://localhost:8080/swagger-ui.html
- OpenAPI JSON: http://localhost:8080/v3/api-docs
- 공개 Health: http://localhost:8080/api/health → `ok`

`application.yaml`은 `springdoc.api-docs.enabled=false`, `springdoc.swagger-ui.enabled=false`이며, `application-local.yaml`만 두 항목을 활성화한다. 배포 환경에서는 반드시 `SPRING_PROFILES_ACTIVE=prod`처럼 local이 아닌 프로필을 명시한다. CI는 기존 `ci` 프로필을 사용한다. 배포 프로필에 local을 함께 포함하거나 springdoc 활성화 환경 변수로 덮어쓰지 않는다.

`prod`는 비활성화 검증에 사용하는 프로필 이름이며, 이번 변경에 배포 인프라나 별도 DB 설정은 포함하지 않는다. 실제 배포의 datasource와 비밀 값은 배포 환경에서 주입한다.

## Controller 문서 규칙

Controller에 `@Tag`, 메서드에 `@Operation`, 응답별 `@ApiResponse`를 작성한다. 현재 Health API에 공개 엔드포인트 예제가 있다. 실제 구현된 상태 코드와 응답 DTO를 문서화한다.

인증이 필요한 API에는 다음과 같이 `bearerAuth`를 참조한다.

```java
@Operation(summary = "평가 기록 조회", security = @SecurityRequirement(name = "bearerAuth"))
```

Swagger UI의 Authorize에서 Access Token 값만 입력하면 해당 API 요청에 `Authorization: Bearer ...` 헤더를 전송한다. 토큰을 발급하거나 검증하는 기능은 남일의 Security/OAuth2/JWT 구현에서 제공한다. 현재 공개 Health에는 보안 요구사항을 지정하지 않았다.

## 검증

`LocalSwaggerTests`는 로컬 OpenAPI 문서, Bearer 스키마, Health 설명, UI 리다이렉트·페이지 및 Health 응답을 검증한다. `DeployedSwaggerTests`는 local이 아닌 프로필에서 문서와 UI가 404이고 Health는 정상 응답하는지 검증한다. 전체 빌드에는 기존 PostgreSQL 테스트가 있으므로 개인 데이터와 분리된 테스트 DB를 사용한다.

기준: [코드 컨벤션](https://app.notion.com/p/ee2827ee3708838d949e81ecf1475305), [백엔드 기능 분배](https://app.notion.com/p/42a827ee3708817a88f3dd384bf7c9eb).

## 프론트 연동 문서

현재 구현된 경로, 요청값, 응답 필드, null·오류 처리와 예정 API 구분은 [프론트 API 연결 안내](frontend-api-guide.md)를 따른다. 인증·응답 명세는 생성된 /v3/api-docs를 테스트로 검증한다. 실제 응답 데이터는 이 문서나 OpenAPI에 저장하지 않는다.
