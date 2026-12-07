# 사용자 기준 저장 기반 (#65 / V6)

`UserCriteria`는 사용자의 현재 입력 기준이며 검색 이력이 아니다. `User`와 공유 PK(`@MapsId`)로 연결하고,
`UserCriteriaRepository`의 ID는 사용자 ID이다. 주소 검색 UI는 프론트 담당이며 아래 API에 선택한 주소를 전달한다.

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
입력 형식 검증과 로그인 사용자 식별, 트랜잭션 경계는 `UserCriteriaController`와 `UserCriteriaService`에서 처리한다.
주소가 실제로 존재하는지 확인하기 위해 외부 API를 호출하지는 않는다.

## HTTP 계약 (#77)

두 API 모두 Bearer access 토큰이 필요하다. 사용자 ID는 토큰에서 결정하며 요청 본문의 ID는 사용하지 않는다.

- `GET /api/me/criteria`: 200과 아래 JSON. 기준 미등록이면 404 `CRITERIA_NOT_FOUND`.
- `PUT /api/me/criteria`: 아래 JSON으로 최초 등록 또는 전체 교체. 성공은 **204, 응답 본문 없음**.
- 미인증 또는 탈퇴한 사용자의 토큰은 401 `UNAUTHORIZED`.
- 잘못된 입력은 400 `INVALID_INPUT`. 요청 전용 Validator가 복합 규칙도 검사해 기존 공통 형식의 `errors`에 필드 경로를 표시한다. 엔티티 검증은 내부 호출의 방어선으로 유지한다.
- 비중 합 오류는 `weights`, 5의 배수 오류는 `weights.price`/`weights.commute`/`weights.amenity`, 시설 중복은 `amenities`, 시설 미선택 시 생활 비중 오류는 `weights.amenity`다. `reason`은 공통 안전 문구를 사용한다.
- PUT은 사용자 행을 잠가 같은 사용자의 동시 최초 등록도 직렬화한다. 다른 사용자의 기준에는 영향을 주지 않는다.

```json
{
  "workplace": {
    "address": "행안부에서 선택한 도로명 주소",
    "buildingName": null,
    "bdMgtSn": "1111111111111111111111111"
  },
  "buildingType": "VILLA",
  "amenities": ["MART", "SUBWAY"],
  "preset": "CUSTOM",
  "weights": {
    "price": 40,
    "commute": 35,
    "amenity": 25
  }
}
```

위 주소와 건물관리번호는 형식 설명용 값이다. `buildingName`은 생략 또는 null 가능하고 나머지 항목은 필수다.
시설 순서는 중요도 순위다. 빈 목록을 보내면 기존 시설을 전부 제거하며 이때 `weights.amenity`는 0이어야 한다.
가중치는 모두 0~100의 5의 배수이며 합은 100이다. 프리셋 종류와 별개로 입력한 가중치를 검증·저장한다.
조회 응답은 요청과 같은 구조이며 좌표·점수·사용자 ID는 포함하지 않는다.

### 프론트 연동 시 변경할 부분

현재 `frontend/src/api/criteria.ts`의 `workplace: { name, lat, lng }`는 이전 계약이다.
이번 백엔드는 최신 입력값 저장 정책에 맞춰 `workplace: { address, buildingName, bdMgtSn }`를 받는다.
프론트에서 행안부 주소 선택 결과를 연결하고 해당 타입·요청·응답 처리를 수정해야 실제 온보딩 저장이 동작한다.
이 백엔드 작업에서는 프론트 파일을 변경하지 않았으며, 실제 화면 연동은 별도 확인이 필요하다.
GET/PUT 경로, `weights`의 중첩 구조, PUT의 빈 응답은 유지했다.

### 검증

분리된 PostgreSQL 테스트 DB를 지정하고 다음 테스트를 실행한다. 개발·운영 DB를 테스트 대상으로 사용하지 않는다.

```shell
./gradlew test --tests '*UserCriteriaControllerTest' --tests '*UserCriteriaConcurrencyTest'
```

통합 테스트는 저장·조회·전체 교체, 시설 순위 변경·제거, 입력 오류, 인증 및 사용자 격리,
`hasCriteria` 반영을 확인한다. 동시성 테스트는 별도 트랜잭션 두 개의 최초 PUT 저장 경로를 확인한다.

기준: [최신 정책](https://app.notion.com/p/42b827ee37088151aaa8e6e2079960cf),
[개인정보 처리방침](https://app.notion.com/p/429827ee3708817986a2ff3fafc70aa9).
