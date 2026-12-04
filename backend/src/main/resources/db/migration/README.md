# Migration 파일

## 번호 예약

- V4: #57 주소 좌표 캐시 제거, 현아 (`V4__drop_geocode_caches.sql`)
- V5: 남일의 rent 테이블 생성 (dev 반영 완료).
- V6: #65 사용자 기준 저장 기반, 현아 (`V6__create_user_criteria.sql`).
- V7: #66 저장한 집 입력값 저장 기반, 현아 (V6 이후 적용).
- V8: 남일의 내비DB 건물 좌표 테이블 (`V8__create_building_centers.sql`).
- V9: #123 약관 동의 시각 `users.terms_agreed_at`, 남일 (`V9__add_users_terms_agreed_at.sql`).
- V10: #123 `users.email` 삭제, 남일 (`V10__drop_users_email.sql`).
- 기존 SQL은 보존한다. 예약 번호를 다른 작업에서 중복 사용하지 않는다.

실제 도메인 Entity를 구현하는 담당자가 SQL을 함께 추가합니다.
설정만을 위한 빈 migration이나 전체 ERD를 생성하는 SQL은 넣지 않습니다.

- 첫 실제 도메인 migration: `V1__init.sql`
- 이후: `V2__설명.sql`, `V3__설명.sql`처럼 순차 번호 사용
- 작성 전에 도메인 이슈에 번호를 예약하고 현아가 중복 여부를 확인
- 예약 번호와 FK 의존성 순서로 병합·적용
- 적용했거나 dev에 병합한 SQL은 수정·삭제·재번호 부여하지 않음
- 수정이 필요하면 다음 번호의 새 migration 추가

전환 절차와 검증 방법은 `backend/docs/flyway.md`를 참고하세요.
