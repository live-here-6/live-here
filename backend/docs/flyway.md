# Flyway 스키마 관리

관련 이슈: #18. Java 21 / Spring Boot 4.2.0 / PostgreSQL 16을 사용합니다.
Flyway 버전은 Spring Boot BOM이 관리합니다. starter가 core를 가져오며 PostgreSQL 모듈만 추가합니다.

## 적용 원칙

- 모든 프로필은 공통 설정의 `ddl-auto: validate`와 Flyway 설정을 상속합니다.
- `baseline-on-migrate: false`, `clean-disabled: true`, `out-of-order: false`입니다.
- local은 기존 Docker datasource, ci는 기존 Workflow의 datasource 환경변수를 사용합니다.
- 배포에서도 datasource와 활성 프로필을 환경변수로 제공하고 `update/create/create-drop`으로 덮어쓰지 않습니다.
- Flyway가 먼저 SQL을 적용하고 Hibernate가 Entity 매핑을 검증합니다.
- 아직 도메인 Entity가 없어 운영 migration은 없습니다. 빈 SQL이나 전체 ERD SQL을 만들지 않습니다.
- CI Workflow·Docker Compose·기존 DB 볼륨은 변경하지 않습니다.

## 번호 예약

첫 실제 도메인 SQL은 `V1__init.sql`, 이후 `V2__설명.sql`처럼 순차 번호입니다.
도메인 담당자는 최신 dev와 열린 migration 이슈·PR을 확인하고 해당 이슈에 번호를 요청합니다.
현아가 중복을 확인하여 번호를 예약합니다. FK 선행 조건과 번호 순서에 맞춰 병합·적용합니다.
낮은 예약 번호를 건너뛰어 높은 번호를 먼저 배포하지 않습니다.
적용했거나 dev에 병합한 SQL은 수정·삭제·재번호 부여하지 않고 후속 SQL로 변경합니다.
미병합 SQL은 별도의 테스트 DB에서 확인합니다. 충돌 시 적용을 중단하고 번호를 조율합니다.

## 팀원 로컬 전환

1. 최신 dev를 받고 Gradle 의존성을 새로고침합니다.
2. 기존 DB·스키마·테이블과 `flyway_schema_history` 존재 여부를 먼저 확인합니다.
3. 빈 스키마라면 앱을 시작합니다. 실제 migration이 있을 때만 해당 테이블이 만들어집니다.
4. 기존 Hibernate 테이블이 있다면 앱을 반복 실행하며 해결하지 말고 다음 절차를 따릅니다.

### 기존 테이블이 있는 경우

- 대상 DB와 스키마, 테이블·시퀀스·제약·인덱스·데이터를 확인합니다.
- 백업과 별도 DB 복원 확인 후, 기존 구조와 해당 도메인의 초기 migration을 비교합니다.
- 빈 DB에서도 같은 구조를 재현할 수 있는지, 기존 데이터와 제약이 일치하는지 검토합니다.
- 동등성이 확인된 버전만 명시적으로 baseline할 수 있습니다. 버전·명령은 DB 실측 후 담당자가 정합니다.
- baseline은 과거 버전이 적용됐다고 기록할 뿐 구조를 수정하지 않습니다. 기본값 1을 무조건 사용하지 않습니다.
- 이미 Flyway 이력이 있다면 체크섬과 버전을 확인합니다. 오류를 숨기려 자동 repair하지 않습니다.
- 기존 DB·볼륨 삭제, `docker compose down -v`, Flyway clean은 사용하지 않습니다.

이번 사전 조회에서 개인 `livehere` DB에 사용자 테이블은 없었습니다. 다른 팀원의 DB도 같다고 가정하지 않습니다.

## 검증

기존 CI PostgreSQL 서비스로 실행되며 Workflow 변경은 필요하지 않습니다.
`FlywayMigrationTests`는 임의의 테스트 전용 스키마에 테스트 SQL만 적용합니다.
생성 테이블은 `migration_probes`, SQL은 `src/test/resources/db/migration-test/`에만 있습니다.
적용 이력, 재실행 시 중복 없음, 데이터 유지, Hibernate validate와 JPA 저장·조회, Health를 검증합니다.
테스트 전용 스키마는 삭제하지 않고 남기므로 로컬 테스트는 별도의 테스트 DB를 지정하세요.
개인 개발 DB를 테스트로 초기화하지 않습니다.

Windows CMD 예시 (미리 준비한 전용 테스트 DB 사용):

```bat
set SPRING_PROFILES_ACTIVE=ci
set SPRING_DOCKER_COMPOSE_ENABLED=false
set SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/livehere_test
set SPRING_DATASOURCE_USERNAME=livehere
set SPRING_DATASOURCE_PASSWORD=livehere
gradlew.bat build --no-daemon
```

위 계정은 로컬 예시이며 운영 인증정보는 환경변수로 별도 관리합니다.
테스트용 SQL·Entity는 운영 JAR의 main 리소스와 분리됩니다.
