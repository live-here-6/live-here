# 더 나은 동네 추천 API (#133)

`POST /api/neighborhood-recommendations`는 지금 집 반경 3km 안의 법정동을 로그인 사용자의 내 기준으로 채점해, 지금보다 예상 점수가 10점 이상 높은 동네를 최대 2곳 돌려준다 (C3 더 나은 동네, PRD FR-RC). 결과 화면이 고민각·패스각일 때만 부른다.

## 요청

`Authorization: Bearer <accessToken>`, `Content-Type: application/json`. 본문은 [총평가](total-evaluation.md)와 같다 (`lat`, `lng`, `bdMgtSn` 선택, `buildingType`, `deposit`, `monthlyRent`, `exclusiveArea`). 회사·시설 순위·비중은 내 기준에서 읽는다.

## 응답

```json
{
  "current": { "estimatedScore": 52, "priceScore": 0, "commuteMinutes": 31, "commuteScore": 89, "amenityScore": 89 },
  "comparedCount": 6,
  "candidates": [
    { "bjdCode": "1159010300", "sggName": "동작구", "dongName": "상도1동", "distanceMeters": 300, "dealCount": 81,
      "medianConvertedRent": 75.5, "priceDiffRate": -43.6, "priceScore": 100, "commuteMinutes": 33, "commuteScore": 87,
      "commuteSource": "TRANSIT", "transferCount": 1, "amenityScore": 94, "estimatedScore": 95, "scoreGain": 43 }
  ],
  "weights": { "price": 40, "commute": 35, "amenity": 25 }
}
```

위 숫자는 모양을 보여 주는 예시다. 필드 설명은 Swagger의 `NeighborhoodRecommendationResponse`를 기준으로 한다.

- `current`: 지금 집을 후보와 같은 방식(출퇴근은 추정)으로 계산한 예상 점수. 결과 화면의 총점과 다를 수 있다.
- `candidates`: 예상 점수 높은 순, 같으면 가까운 순. 조건에 맞는 동네가 없으면 빈 배열(C3N).
- 예상 점수에는 판정(GOOD/MAYBE/PASS)을 붙이지 않는다. null 항목은 총평가처럼 빼고 재가중한다.

## 계산

- 후보: 지금 집 건물중심점(없으면 요청 좌표)에서 3km 안, 같은 집 종류·면적 조건으로 최근 1년 거래가 충분한 법정동. 지금 집의 동은 뺀다.
- 가격: 그 동 환산 월세 중앙값과 지금 내는 금액의 차이(`priceDiffRate`)로 꺾은선 점수.
- 출퇴근: 출발점 → 가까운 역 2곳 → 회사 가까운 역 2곳 → 회사 중 가장 빠른 조합. 역까지는 직선거리 × 1.2가 1km 이하면 분당 75m 도보, 넘으면 10분 + 분당 250m. 역간은 서울교통공사 최단경로 API 시간 + 대기 4분. 회사가 3km 안이면 바로 가는 시간도 비교한다. 회사 좌표는 `building_centers`에서 찾는다.
- 생활: "서울특별시 구 동" 주소를 카카오 좌표로 바꿔 생활 인프라와 같은 방식으로 조회한다. 생활을 100점으로 쳐도 +10점이 안 되는 동은 조회하지 않고, 조회는 최대 15곳.
- 출퇴근 다시 재기: 위 추정으로 +10을 넘은 동 중 높은 순 4곳은 C4 상세와 같은 카카오 대중교통 경로(출발점은 같은 동 이름 카카오 좌표)로 다시 재고 `commuteSource: TRANSIT`, `transferCount`를 채운다. 다시 잰 점수가 +10을 못 넘으면 빼고 다음 후보가 채운다. 그래서 목록 점수와 C4 점수가 같다. 한도 초과, 타임아웃, 경로 없음, 그 밖의 오류면 추정을 그대로 쓰고 `SUBWAY_ESTIMATE`. 출퇴근 비중이 0이면 부르지 않는다. 한 번에 경로 조회는 최대 4건(하루 1000건 한도).

## 저장과 외부 전송

- 역 정보는 V12 `subway_stations`(424역)에 있다. 역간 시간은 `station_travel_times`에 캐시하고, API가 실패한 쌍은 캐시하지 않는다.
- 결과·예상 점수·카카오 응답(경로 포함)은 저장하지 않는다. 응답에 좌표가 없고 `Cache-Control: no-store`.
- 서울교통공사로는 역코드 두 개와 검색 시각만 보낸다. 동 대표점·건물중심점(내비DB) 좌표는 외부로 보내지 않는다.

## 설정

`SEOUL_METRO_API_KEY` (공공데이터포털 서울교통공사 최단경로이동정보). 없으면 `MOLIT_API_KEY`를 쓰고, 둘 다 없으면 역간 시간을 직선거리로 추정한다(캐시 안 함). 키가 거절되면 그 쌍은 비워 두고 출퇴근 없이 채점한다.

## 오류

| HTTP | 코드 | 프론트 처리 |
|---|---|---|
| 400 | INVALID_INPUT | 입력 수정 |
| 401 | UNAUTHORIZED / TOKEN_EXPIRED | 기존 인증 흐름 |
| 404 | CRITERIA_NOT_FOUND | 내 기준 등록 안내 |
| 500 | INTERNAL_ERROR | 일시 오류 안내 및 재시도 |
