# 공통 생성 시각과 JPA Auditing

관련 이슈: [#20](https://github.com/live-here-6/live-here/issues/20)

## 확정 계약

- Java 시간 타입은 `LocalDateTime`, 값의 기준 시간대는 `Asia/Seoul`이다.
- ERD의 PostgreSQL `timestamptz`를 유지한다. `SeoulDateTimeConverter`가 서울 시각을 offset이 있는 값으로 변환하고, 조회한 시점을 서울 시각으로 복원한다.
- JVM 기본 시간대와 DB 세션 시간대에 의존하지 않는다. Auditing 역시 명시적으로 서울 시각을 제공한다.
- API는 ISO 8601을 사용한다. `LocalDateTime` 값에는 offset이 없으므로 서울 시각으로 해석한다. 서울 시각 문자열에 UTC를 뜻하는 `Z`를 임의로 붙이지 않는다.
- 변환기는 `autoApply`가 아니다. 동일한 시간 의미의 필드에만 `@Convert`와 `@JdbcTypeCode`를 명시한다.

## 생성 시각이 필요한 Entity

`com.livehere.backend.global.common.BaseCreatedEntity`를 상속한다. 공통 클래스에는 `createdAt`만 있으며, PK나 `updatedAt`은 추가하지 않는다.

```java
public class User extends BaseCreatedEntity {
    // 도메인별 PK와 필드는 담당자가 구현한다.
}
```

`@MappedSuperclass`이므로 공통 클래스 자체의 테이블은 없다. 생성 시각은 `@CreatedDate`로 자동 기록되며 setter를 제공하지 않는다. `updatable = false`는 Hibernate UPDATE에서 해당 컬럼을 제외한다. 직접 SQL을 실행할 때의 불변성까지 보장하는 DB 제약은 아니다.

도메인 담당자는 Entity와 함께 실제 migration에 `created_at timestamptz NOT NULL`을 작성한다. 이 변경에는 도메인 Entity나 실제 migration을 포함하지 않는다. `JpaAuditingConfig`는 애플리케이션 스캔으로 활성화되므로 도메인별로 `@EnableJpaAuditing`을 중복 추가하지 않는다.

| 테이블 | 적용 방식 |
| --- | --- |
| users | BaseCreatedEntity 상속. lastLoginAt은 도메인에서 갱신 |
| refresh_tokens | BaseCreatedEntity 상속. expiresAt은 도메인에서 설정 |
| evaluations, rent_deals, geocode_caches | BaseCreatedEntity 상속 |
| user_criteria | 상속하지 않고 updatedAt에 @LastModifiedDate 적용 |
| commute_caches | 상속하지 않고 fetchedAt을 실제 수집 완료 시점에 설정 |
| conversion_rates, stations, user_criteria_amenities | 불필요한 시간 필드 추가 금지 |

현재 ERD에 생성·수정 시각이 모두 필요한 Entity가 없으므로 `BaseTimeEntity`는 만들지 않는다.

## 수정 시각만 필요한 Entity

`user_criteria`처럼 `updatedAt`만 필요한 Entity에는 다음 계약을 직접 적용한다. 생성 시에도 최초 수정 시각이 기록된다 (`modifyOnCreate` 기본값).

```java
@EntityListeners(AuditingEntityListener.class)
public class UserCriteria {
    @LastModifiedDate
    @Convert(converter = SeoulDateTimeConverter.class)
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
}
```

`SeoulDateTimeConverter`는 `com.livehere.backend.global.common` 패키지에 있다. `JdbcTypeCode`와 `SqlTypes`는 각각 `org.hibernate.annotations`, `org.hibernate.type`에서 import한다. 실제 Entity에는 팀 컨벤션에 맞는 `@Entity`, PK, 생성자 등을 별도로 작성한다. migration 컬럼은 `updated_at timestamptz NOT NULL`이다.

`lastLoginAt`, `expiresAt`, `fetchedAt` 같은 업무 시각은 Auditing 생성·수정 시각과 의미가 다르므로 담당 Service에서 결정한다. ERD가 `timestamptz`인 해당 필드는 동일한 변환기와 JDBC 타입을 명시한다. JPA bulk UPDATE 및 직접 SQL은 Auditing listener를 호출하지 않으므로 필요한 시각을 호출 측에서 설정한다.

## 검증 및 Flyway 의존성

테스트 fixture는 `com.livehere.fixture.auditing`에 두어 기본 애플리케이션 Entity 스캔에 포함되지 않도록 했다. 테스트가 생성한 UUID 기반 schema에만 테스트 DDL을 적용하고, Hibernate `validate`로 컬럼 매핑을 검사한다. 테스트 context 종료 시 자신이 만든 schema만 정리한다. Flyway clean이나 기존 schema/도메인 테이블 삭제는 수행하지 않는다.

- 생성 시각 자동 기록과 UPDATE 시 생성 시각 보존
- createdAt 없는 Entity의 수정 시각 자동 기록
- UTC·서울·뉴욕 DB 세션 시간대에서 저장 시점과 서울 시각의 일치
- `timestamptz` 매핑과 공통 클래스 자체의 테이블 미생성
- 기본 Spring Boot context와 전용 변환기 검증

PostgreSQL을 사용하는 테스트이므로 로컬에서는 별도의 테스트 DB를 준비하고 `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`를 설정한다. `SPRING_PROFILES_ACTIVE=ci`, `SPRING_DOCKER_COMPOSE_ENABLED=false`로 Docker Compose 자동 실행을 끈 뒤 `gradlew.bat clean build --no-daemon`을 실행한다. 테스트 DB 사용자는 해당 DB의 schema 생성 권한이 필요하다.

[#18 Flyway 설정](https://github.com/live-here-6/live-here/issues/18)은 별도 PR이다. 이 브랜치는 아직 병합되지 않은 설정을 전제로 하지 않고, 테스트 전용 DDL과 `validate`로 독립 검증한다. 도메인 Entity 개발은 Flyway PR과 이 PR이 dev에 병합된 뒤 진행하며 실제 migration과의 통합 검증은 그 시점에 수행한다.

참고: [Spring Data JPA Auditing](https://docs.spring.io/spring-data/jpa/reference/auditing.html), [Hibernate 타입 매핑](https://docs.jboss.org/hibernate/orm/7.1/introduction/html_single/Hibernate_Introduction.html#basic-attributes).
