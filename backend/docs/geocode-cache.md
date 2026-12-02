# 주소 좌표 캐시 저장 기반

- 이슈 #41, migration `V3__create_geocode_caches.sql`.
- V1은 users, V2는 인증 이슈 #39의 refresh_tokens다. V2 병합 후 최신 dev를 반영하고 V3를 병합한다. 개인 DB에는 V3를 먼저 적용하지 않는다.
- 병합 후 PostgreSQL을 실행하고 서버를 시작하면 Flyway가 미적용 SQL을 순서대로 실행한다. Hibernate는 validate로 Entity와 테이블 매핑을 확인한다. 기존 DB·볼륨을 삭제하거나 적용한 SQL을 수정하지 않는다.

## 저장 계약

`domain.geo.entity.GeocodeCache`는 주소를 좌표로 변환하는 데 성공한 결과만 저장한다. 사용자와 FK 관계가 없는 공유 캐시이며 rent 수집 배치가 요청하는 지번 주소의 변환 결과를 재사용하기 위한 기반이다.

| 필드 | DB | 규칙 |
| --- | --- | --- |
| id | bigint identity | Long PK |
| addressKey | varchar(255) | NOT NULL, UNIQUE. 호출 측에서 정규화한 주소 |
| lat, lng | double precision | Double, NOT NULL |
| createdAt | timestamptz | NOT NULL, BaseCreatedEntity의 JPA Auditing 사용 |

조회는 `GeocodeCacheRepository.findByAddressKey(addressKey)`로 하며 없으면 `Optional.empty()`를 반환한다. 생성 시 `GeocodeCache.builder().addressKey(addressKey).lat(lat).lng(lng).build()`를 사용한다. 주소 정규화는 Entity/Repository가 수행하지 않는다.

검색 결과 없음·외부 API 실패를 NULL 좌표로 저장하지 않는다. 성공 여부 판단과 저장 호출은 후속 GeoService에서 구현한다. 좌표 0 자체를 실패로 취급하지 않는다. 생성 시각은 기존 공통 규칙대로 LocalDateTime(Asia/Seoul)을 timestamptz로 매핑한다.

이번 작업은 Entity·Repository·테이블만 제공한다. 카카오 호출, GeoService, 주소 정규화 방식, 캐시 유효기간, 동시 캐시 저장 충돌 처리는 후속 서비스 작업에서 정한다. 공개 API, 사용자 인증, 다른 도메인 테이블은 추가하지 않는다.
