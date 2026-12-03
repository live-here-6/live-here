# 주소 좌표 캐시 제거

- 생성 이력: #41, `V3__create_geocode_caches.sql` (수정하지 않음)
- 제거: #57, `V4__drop_geocode_caches.sql` (현아 담당)
- 근거: [12/3 카카오맵 이용약관 대응안](https://app.notion.com/p/42b827ee37088151aaa8e6e2079960cf)

카카오 좌표 결과와 파생값을 저장하지 않는 정책에 따라 `GeocodeCache`,
`GeocodeCacheRepository`와 `geocode_caches` 테이블을 제거한다.
기존 캐시 저장 기능 전용 테스트는 실제 V3 → V4 전환 테스트로 대체한다.

## 팀원이 해야 할 것

병합 후 최신 dev를 받고 서버를 시작하면 Flyway가 V4를 적용한다.
`geocode_caches`의 데이터와 테이블이 삭제된다. users, refresh_tokens는 유지한다.
DB나 Docker 볼륨 초기화, Flyway clean, V3 수정은 하지 않는다.

빈 DB에서는 V1 → V2 → V3 → V4로 실행되므로 캐시 테이블 생성 후 삭제된다.
V3까지 적용한 DB에서는 V4만 실행하며, 이후 재시작에서는 다시 실행하지 않는다.
V4는 이 작업에 예약됐으며 최신 Notion의 rent 작업은 V4 병합 후 V5로 진행한다.

## 후속 geo 구현 기준

집·회사 주소 검색은 행안부 API로 전환한다. 시세 비교에는 내비DB 좌표를,
화면 핀·시설 검색·출퇴근 조회에는 카카오 실시간 좌표를 사용한다.
내비DB 좌표는 화면에 노출하지 않으며 카카오 결과는 저장하지 않는다.
이번 변경에는 외부 API 연동이나 대체 좌표 서비스 구현을 포함하지 않는다.
