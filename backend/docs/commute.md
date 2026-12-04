# 출퇴근 서비스 계약 (현아님 평가 API용)

집에서 직장까지 대중교통 시간과 출퇴근 점수를 낸다. 결과는 저장하지 않는다 (카카오 정책). 코드: `domain/commute`.

## 호출

```java
// 나의 기준 직장으로 (HTTP 엔드포인트가 쓰는 방식). 기준이 없으면 BusinessException(CRITERIA_NOT_FOUND)
Commute c = commuteService.evaluateForUser(userId, fromLat, fromLng);
// 저장한 집 재평가처럼 직장 주소를 직접 줄 때
Commute c = commuteService.evaluate(fromLat, fromLng, workplaceAddress);
```

HTTP: `GET /api/commutes?fromLat=37.5512&fromLng=127.1658` (로그인 필수, 직장은 나의 기준에서 읽음)

```json
{ "totalMinutes": 32, "walkMinutes": 8, "transferCount": 0, "commuteScore": 87 }
```

| 필드 | 뜻 |
| --- | --- |
| totalMinutes | 카카오 `totalTime`(초)을 분으로 (0.5 올림). 출발지와 도착지 쪽 걷기 포함 |
| walkMinutes | (전체 거리 − 버스, 지하철 탄 거리) ÷ 80m. 화면 표시용 |
| transferCount | 카카오 `transfers` |
| commuteScore | `ScoreCalculator.commuteScore(totalMinutes)` |

- 직장 좌표: 저장된 직장 주소(행안부)를 카카오 주소 검색으로 그때만 좌표로 바꾼다.
  내비DB 건물중심점은 쓰지 않는다. 내비DB 좌표를 카카오(외부)로 보내지 않기 위해서다 (보안각서). 서울 밖 회사도 된다.
- 직장 좌표를 못 찾거나, 경로가 없거나(`NO_RESULTS`, `EQUAL_POINTS`, `STARTNODES_NULL`, `ENDNODES_NULL`),
  주소 검색이나 경로 조회가 하루 한도를 넘으면(HTTP 429) 네 값이 모두 null → 출퇴근 빼고 재가중.
- `INVALID_REQUEST`, 모르는 status, `OK`인데 `routes`가 없거나 빈 응답은 "경로 없음"으로 숨기지 않고 예외(500)로 올린다.
- 좌표가 범위 밖이면 400 INVALID_INPUT, 나의 기준이 없으면 404 CRITERIA_NOT_FOUND. 그 밖의 카카오 오류는 500.

## 카카오맵 대중교통 경로 조회

- `GET https://dapi.kakao.com/v2/routing/publictraffic?start_x=&start_y=&end_x=&end_y=` (x = 경도),
  헤더 `Authorization: KakaoAK {REST 키}` (로그인과 같은 `KAKAO_CLIENT_ID`).
  카카오모빌리티 제휴 API(`apis-navi.kakaomobility.com/affiliate/...`, 403)와 다른 카카오맵 REST API다.
- 한도: 일 1,000건 무료 (개발자 계정의 첫 번째 카카오맵 활성 앱만), 초과 건당 10원 (비즈월렛 연결 필요).
- 출발 시각 입력이 없다. `routes` 중 `totalTime`이 가장 짧은 경로를 쓴다.
- 12/4 실호출: 출발점을 역에서 220m 옮기면 `totalTime` 1182 → 1494초. 출발, 도착 쪽 걷기는 시간과 거리에는 들어 있고
  `steps`에는 없다 (`steps`의 `WALKING`은 환승 걷기). 신분당선, 신림선, 광역버스, 서울 밖끼리 경로도 나온다.
- 카카오에서 받은 좌표를 다른 회사 서비스로 보내지 않는다 (카카오 개발자 서비스 약관 제11조 3항).
  12/4에 서울시 대중교통환승경로 API도 검토했으나, 카카오 좌표를 넘겨야 하는 경우가 생기고 정확도도 낮아 쓰지 않는다.
  정식 출시 때 한도와 비용을 보고 다시 정한다.
