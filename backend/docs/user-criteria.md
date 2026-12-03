# 사용자 기준 저장 기반 (#65 / V6)

`UserCriteria`는 사용자의 현재 입력 기준이며 검색 이력이 아니다. `User`와 공유 PK(`@MapsId`)로 연결하고,
`UserCriteriaRepository`의 ID는 사용자 ID이다. 주소 검색·Service·Controller는 후속 작업이다.

## 저장 필드

- `workplaceAddress`: 행안부에서 선택한 도로명 주소. 상세 동·호수 없음, 최대 255자.
- `workplaceBuildingName`: 행안부 건물명. 이름 없는 건물은 null 허용, 최대 100자.
- `workplaceBuildingManagementNo`: 행안부 `bdMgtSn` 건물관리번호(25자리). 좌표 조회를 위한 식별자.
- `buildingType`, `preset`, `weightPrice/Commute/Amenity`: 공통 Enum 및 사용자 입력 가중치(Short, 0~100, 5의 배수, 합 100).
- `amenities`: 공통 AmenityType의 순서 있는 목록(최대 3개, 중복 금지). 미선택이면 빈 목록과 생활 가중치 0.
- `updatedAt`: LocalDateTime(서울) ↔ timestamptz. createdAt은 없음.

좌표·카카오 응답·계산 점수·재가중 결과는 저장하지 않는다. 입력값 교체는 `updateCriteria`를 사용하며,
시설만 변경돼도 수정 시각을 갱신한다. 컬렉션 getter는 변경 불가능한 사본을 반환한다.

## DB와 후속 사용

시설은 `user_criteria_amenities` ElementCollection으로 순위 1~3을 사용한다. 시설 중복 UNIQUE는
순위 교체 중 일시적인 중복을 허용하고 커밋 시 검사하도록 지연한다. 빈 시설과 생활 가중치 간 검증은 Entity가 수행한다.
사용자 탈퇴 시 두 테이블은 DB FK의 ON DELETE CASCADE로 삭제된다.

V5 다음 V6로 적용한다. 기존 migration이나 개발 DB/볼륨을 초기화하지 않는다.
실제 주소 입력 검증과 로그인 사용자 식별, 트랜잭션 경계는 후속 API에서 구현한다.

기준: [최신 정책](https://app.notion.com/p/42b827ee37088151aaa8e6e2079960cf),
[개인정보 처리방침](https://app.notion.com/p/429827ee3708817986a2ff3fafc70aa9).
