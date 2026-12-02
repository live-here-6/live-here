# RestClient 공통 설정

`spring-boot-starter-restclient`를 사용하며 버전은 Spring Boot 4.2.0 BOM이 관리한다.
Boot가 JSON 변환기와 HTTP 요청 팩터리를 적용한 `RestClient.Builder`를 제공한다.
별도 공통 Config 클래스나 전역 단일 RestClient는 만들지 않는다.

| 설정 | 기본값 | 환경변수 |
| --- | --- | --- |
| 연결 시간 제한 | 3초 | `REST_CLIENT_CONNECT_TIMEOUT` |
| 응답 읽기 시간 제한 | 5초 | `REST_CLIENT_READ_TIMEOUT` |

환경변수는 `2s`, `500ms`처럼 단위를 포함해 지정한다.
`application.yaml`의 `spring.http.clients.connect-timeout` 및 `read-timeout`에 연결되어
로컬·CI·배포 환경에 같은 기본값을 적용한다. 시간 제한은 전체 평가 요청의 총 처리시간 보장이 아니다.

외부 API 호출은 각 도메인의 `client` 패키지에 배치한다. 생성자에서 `RestClient.Builder`를
주입받고 해당 API의 기본 URL·인증 헤더를 설정한 뒤 `build()`한 클라이언트를 `private final`로 보관한다.
각 주입 지점의 Builder는 독립적이다. 하나의 Builder로 여러 API 클라이언트를 만들 때는
먼저 `clone()`하여 URL·헤더 변경이 섞이지 않도록 한다.

```java
public ExampleClient(RestClient.Builder builder, ExampleApiProperties properties) {
    this.restClient = builder.baseUrl(properties.baseUrl()).build();
}
```

위 코드는 도메인별 사용 예시이며 ExampleClient/ExampleApiProperties를 공통 코드에 생성하지 않는다.
`RestClient.create()`와 `RestClient.builder()`로 직접 만들면 Boot 공통 설정이 적용되지 않으므로
주입받은 Builder를 사용한다. API 주소와 키는 각 도메인 설정에서 관리하고 실제 키를 커밋하지 않는다.

`retrieve()`의 기본 동작을 유지하여 외부 4xx/5xx는 `RestClientResponseException`,
연결·읽기 실패는 `ResourceAccessException`으로 호출자에게 전달한다.
공통 재시도, 실패 시 대체 점수, 미확정 외부 API 오류 코드는 추가하지 않는다.
도메인 담당자가 외부 API별 정책을 합의한 후 필요한 예외 변환을 작성한다.
외부 오류 본문에는 민감한 정보가 있을 수 있으므로 그대로 API 응답에 전달하지 않는다.

검증: 외부 네트워크 없이 MockRestServiceServer로 JSON 요청·응답, HTTP 오류 전달,
Builder 헤더 격리를 확인하고 실제 구성된 요청 팩터리의 기본/변경 시간 제한을 확인한다.
별도 DB 변경이나 API 키 설정 없이 Gradle 의존성 동기화 후 사용할 수 있다.

공식 문서: [Spring Boot REST 클라이언트](https://docs.spring.io/spring-boot/reference/io/rest-client.html).
