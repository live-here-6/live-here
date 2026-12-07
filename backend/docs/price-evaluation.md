# 가격 평가 서비스 계약 (현아님 평가 API용)

가격 항목 점수를 내는 서비스다. 평가 API는 `PriceEvaluationService.evaluate`를 직접 호출하고,
프론트는 `GET /api/rent-comparisons`(로그인 필수)로 같은 결과를 받는다.
결과는 저장하지 않는다. 코드: `domain/rent/service`.

## 호출

```java
PriceEvaluation result = priceEvaluationService.evaluate(new PriceEvaluationRequest(
        lat, lng,          // 집 기준점 (카카오 좌표 또는 핀). 메모리에서만 쓴다
        bdMgtSn,           // 행안부 주소검색 건물관리번호 25자리, 핀 평가면 null
        BuildingType.OFFICETEL,
        new BigDecimal("24"), null,   // 전용면적(10~85) 또는 AreaBand, 정확히 하나만
        1000, 52));        // 보증금, 월세 (만원, 0 이상)
```

- 좌표 선택: bdMgtSn이 내비DB(`building_centers`)에 있으면 그 건물중심점, 없거나 null이면 요청 lat/lng.
  어느 좌표를 썼는지는 결과에 나오지 않는다.
- 입력이 규칙에 맞지 않으면 `BusinessException(INVALID_INPUT)`. 컨트롤러에서 먼저 400으로 거르는 걸 권장한다.

## HTTP: `GET /api/rent-comparisons`

```
GET /api/rent-comparisons?lat=37.5512&lng=127.1658&bdMgtSn=1162010100...&buildingType=OFFICETEL&deposit=1000&monthlyRent=52&exclusiveArea=24
```

- 파라미터는 위 `PriceEvaluationRequest`와 같다. `bdMgtSn`은 선택 (주소로 정했을 때만), `exclusiveArea`와 `areaBand`는 하나만.
- 응답은 아래 `PriceEvaluation` 그대로 (감싸지 않음). 가격 비교와 주변 가격 지도가 이 응답 하나를 같이 쓴다.
- 규칙에 맞지 않으면 400 `INVALID_INPUT`, 로그인 안 했으면 401.

## 결과 `PriceEvaluation`

| 필드 | 타입 | 뜻 |
| --- | --- | --- |
| priceScore | Integer | 0~100. 자료 부족이면 null → 가격 빼고 재가중 |
| medianConvertedRent | Double | 보통 가격 (비교 거래 "월세로 치면" 중앙값), 자료 부족이면 null |
| inputConvertedRent | double | 입력한 집의 "월세로 치면" |
| diffRate | BigDecimal | 보통 가격보다 비싼 정도 %, 소수 한 자리. 자료 부족이면 null |
| dealCount | int | 비교 거래 수 |
| radiusMeters | int | 500, 넓혔으면 1000 (자료 부족도 1000) |
| areaMin, areaMax | BigDecimal | 비교한 전용면적 범위. LARGE 구간이면 areaMax null |
| deals | List&lt;ComparedDeal&gt; | 비교 거래, 최근 계약 순. 자료 부족이어도 찾은 거래는 담긴다 |

`ComparedDeal`: address(지번 주소, 예 "서울특별시 관악구 봉천동 123-45"), buildingName, floor, exclusiveArea,
contractType(NEW / RENEWAL / UNKNOWN), deposit, monthlyRent, convertedRent, contractDate.

- 환산 금액(medianConvertedRent, inputConvertedRent, convertedRent)은 반올림 전 값이다. 화면은 소수 한 자리로 보여 준다 (프론트 `formatConvertedRent`).
- priceScore는 diffRate(소수 한 자리)로 `ScoreCalculator.priceScore`를 부른 값이라 화면 값으로 다시 계산해도 같다.

## 비교 규칙 (RentComparisonService)

500m → 1km, 5건 이상이어야 중앙값. 최근 1년, 같은 집 종류(빌라 = 연립다세대, 단독다가구 제외),
면적 ±20% 또는 구간 전체 (면적은 넓히지 않음). 전환율 아파트 4.8, 빌라 4.6, 오피스텔 6.1.

## 지도 점 (FR-MAP-02/03)과 보안각서

- 거래 좌표는 내비DB 값이라 응답에 넣지 않는다 (보안각서: 화면 표시 금지). 집의 내비DB 좌표도 넣지 않는다.
- 지도에 점을 찍을 때는 프론트가 `address`를 카카오 주소 검색으로 그때그때 좌표로 바꾼다. 저장하지 않는다.
  같은 지번 거래가 여러 건이면 주소가 같으니 한 번만 바꾸면 된다.
- 예전 API 명세의 `deals[].lat/lng`, `scope`, `confidence`, `rangeLow/High`는 이 계약에 없다.
