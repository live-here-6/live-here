# 저장한 집 관리 API (#98)

기존 V7 Evaluation을 사용한다. 좌표·카카오 응답·항목 점수·총점·판정은 저장하지 않는다.
저장·조회·삭제(#98)는 외부 API를 호출하지 않는다. 재평가(#99)는 아래 별도 엔드포인트로 실행한다.

## 계약

Bearer access 토큰 필요. 외부 id는 UUID이며 내부 Long PK와 userId는 응답하지 않는다.

| 메서드 | 경로 | 성공 |
| --- | --- | --- |
| POST | /api/me/evaluations | 201 상세 + Location |
| GET | /api/me/evaluations?page=0&size=10 | 200 items/page/size/totalElements/totalPages |
| GET | /api/me/evaluations/{id} | 200 상세 입력 사본 |
| DELETE | /api/me/evaluations/{id} | 204 |
| DELETE | /api/me/evaluations?ids={uuid1},{uuid2} | 204, 전체 성공 또는 전체 취소 |

POST 요청:
```json
{
  "address": "행안부에서 선택한 집 도로명주소",
  "buildingName": null,
  "bdMgtSn": "1111111111111111111111111",
  "buildingType": "VILLA",
  "deposit": 1000,
  "monthlyRent": 50,
  "exclusiveArea": 24,
  "appliedWeights": {"price": 20, "commute": 50, "amenity": 30},
  "appliedPreset": "CUSTOM"
}
```

번호는 형식 예시다. 실제 저장은 행안부 선택 결과를 전달한다. 상세 동·호수 입력 UI는 제공하지 않는다.
이 API는 주소 검색을 반복하지 않으며 입력 문자열과 건물번호의 실제 일치 여부를 외부 검증하지 않는다.
주소는 255자, 건물명은 100자 이하, 건물번호 숫자 25자리. 금액은 만원 단위 0 이상 정수.
전용면적 10~85㎡·소수 둘째 자리까지 또는 areaBand 중 정확히 하나. 좌표/점수 필드는 계약에 없다.

상세: id(UUID), createdAt(Asia/Seoul 로컬 날짜시간), house(POST 입력), criteria(workplace/preset/weights/amenities).
회사·시설은 저장 요청 시점의 내 기준에서 복사한다.
비중·프리셋은 결과 화면에서 적용한 appliedWeights·appliedPreset을 필수로 전달한다.
각 비중은 0~100, 5의 배수, 합 100. 시설 미선택이면 생활 비중은 0이어야 한다.
자료 부족으로 항목을 제외한 뒤 재가중된 비율이 아니라 사용자 원래 선택 비중을 보낸다.
슬라이더로 직접 조절했다면 appliedPreset=CUSTOM. 요청 누락 시 서버 기준으로 대체하지 않고 400이다.
저장 버튼 클릭 때만 이 API를 호출한다. 비중 미리보기는 저장하지 않으며 마이페이지 내 기준도 변경하지 않는다.
회사·시설을 다른 탭에서 바꾼 경우 새 기준으로 평가 후 저장한다. 평가 시점과 저장 시점의 버전 잠금은 이 계약에 포함하지 않는다.
저장 후 내 기준을 수정해도 기존 기록의 사본은 바뀌지 않는다.
목록 items에는 id/createdAt/house만 포함하며 실거래 비교·점수·회사 기준은 포함하지 않는다.
목록은 createdAt 내림차순, 동률이면 내부 id 내림차순. size 1~100, page 0 이상.

## 중복·상한

집 주소/건물명 앞뒤 공백 제거, 빈 건물명은 null, 면적 소수 표기 차이(24/24.00)는 동일하게 취급한다.
정규화한 집 입력 전체와 회사/프리셋/비중/시설 순위 사본 전체가 같으면 중복이다.
가격 또는 기준 사본이 다르면 다른 기록이다. 내부 공백이나 주소 표기 자체가 다르면 동일 입력으로 추정하지 않는다.
중복 409 EVALUATION_ALREADY_EXISTS. 사용자별 100개 초과는 409 EVALUATION_LIMIT_EXCEEDED.
동일 사용자 행 잠금으로 기준 PUT과 저장/삭제를 직렬화한다. 중복 검사와 개수 검사를 하나의 트랜잭션에서 처리한다.

## 오류·화면 동작

- 400 INVALID_INPUT: 비중 범위·5의 배수 오류는 appliedWeights.price/commute/amenity, 합 오류는 appliedWeights, 누락은 appliedWeights/appliedPreset. 시설 미선택인데 생활 비중이 양수이면 errors.field는 appliedWeights.amenity이며 저장하지 않는다. errors의 필드로 입력을 표시. 면적 배타 조건은 areaSelectionValid, 복합 서비스 검증은 errors가 비거나 request일 수 있다.
- 401 UNAUTHORIZED / TOKEN_EXPIRED: 기존 인증 계약.
- 404 CRITERIA_NOT_FOUND: 내 기준부터 등록. EVALUATION_NOT_FOUND: 없는 기록 또는 타인 기록.
- 409 EVALUATION_ALREADY_EXISTS: 이미 저장된 입력 안내. LIMIT_EXCEEDED: 기존 기록 정리 안내.
- 500 INTERNAL_ERROR: 저장/삭제 트랜잭션은 롤백, 재시도 안내.
- 선택 삭제는 1~100개 중복 없는 UUID. 타인/없는 ID가 하나라도 있으면 삭제하지 않는다.
- POST/GET 성공 응답은 Cache-Control: no-store. GET 상세는 외부 API 없이 읽으므로 #99 재평가 실패 시에도 입력을 다시 보여 줄 수 있다.

## 검증·문서

Swagger: local 프로필 실행 → http://localhost:8080/swagger-ui.html → Authorize → SavedEvaluation.
API 테스트는 별도 PostgreSQL에서 실행하며 실제 외부 API를 호출하지 않는다.
저장·기준 사본·소유권·입력 오류·삭제 원자성과 사용자별 동시 중복/상한을 검증한다.
노션 API 명세: https://app.notion.com/p/4e1827ee37088253b596019b23d11675


## 저장한 집 재평가 (#99)

POST /api/me/evaluations/{id}/reevaluate — Bearer access 토큰, 본인 기록 UUID. 요청 본문 없음.
200 응답은 POST /api/evaluations의 TotalEvaluationResponse와 동일하며 Cache-Control: no-store다.

프론트 연결 순서:
1. GET /api/me/evaluations/{id}로 저장 입력을 읽어 유지한다.
2. 위 POST를 호출하고 로딩·재계산 안내를 표시한다.
3. 성공 시 totalScore/displayScore/verdict, price/commute/amenity, weights로 결과를 표시한다.
4. 실패 시 이미 읽은 입력을 유지하고 오류를 안내한다. 422는 주소 재검색, 503/500은 사용자의 재시도 버튼으로 같은 POST를 호출한다.
   자동 반복 재시도는 하지 않는다. 404는 삭제되었거나 본인 기록이 아니므로 목록으로 안내한다.
   새로운 기록을 POST /api/me/evaluations로 저장하지 않는다.

- 회사·시설·원래 비중은 저장 사본을 사용한다. 현재 내 기준이 바뀌거나 없어도 재평가할 수 있다.
- 집 주소는 저장된 행안부 주소를 KakaoGeoClient.addressToCoord로 변환한다.
- 출퇴근·생활에는 이 카카오 좌표만 전달한다. 회사 주소 변환은 기존 CommuteService를 사용한다.
- 가격에는 저장된 bdMgtSn·집 조건과 대체용 카카오 좌표를 전달한다. 가격 서비스는 내비DB 좌표를 우선 사용하며 없을 때 카카오 좌표로 비교한다.
- 내비DB 좌표는 가격 서비스 내부 전용이다. 카카오 요청이나 응답에 내비DB 좌표를 넣지 않는다.
- 집 카카오 좌표가 없으면 내비DB 좌표로 외부 조회를 대신하지 않는다.
- 계산식은 기존 ScoreCalculator 그대로다. null 항목은 제외·재가중, 0점은 포함. 유효 비중이 없으면 총점·판정 null.
- 성공·실패 모두 저장 기록·내 기준을 수정하거나 좌표·점수·판정·외부 응답을 저장하지 않는다.
- 입력 사본 조회 트랜잭션이 끝난 뒤 외부 호출을 시작한다. 조회 후 동시 삭제가 일어나면 이미 읽은 사본으로 응답할 수 있지만 기록을 복구하거나 새로 저장하지 않는다.

오류:
- 400 INVALID_INPUT: UUID 형식 오류. 401은 기존 인증 계약.
- 404 EVALUATION_NOT_FOUND: 타인/없는 기록. 외부 API 호출 전에 차단한다.
- 422 REEVALUATION_ADDRESS_NOT_FOUND: 카카오가 저장된 집 주소의 좌표를 찾지 못함.
  입력을 보존하고 주소 재검색을 안내한다. 같은 주소의 재시도 버튼은 제공하지 않는다.
  새 주소 선택 후 평가·저장은 기존 집 입력 흐름을 사용하며, 기존 기록은 자동 수정하거나 삭제하지 않는다.
- 503 REEVALUATION_UNAVAILABLE: 집 좌표 조회 429(일시적 제한).
  입력을 보존하고 잠시 후 사용자 재시도를 제공한다. 자동 반복 재시도는 하지 않는다.
- 500 INTERNAL_ERROR: 타임아웃·비정상 응답 등 기타 조회 장애. 공급자 오류 본문을 노출하지 않는다.
- 회사 좌표·경로 없음, 출퇴근/생활 429는 기존 서비스 정책대로 해당 점수 null. 집 좌표 확보 실패(422/503)와 구분한다.

검증은 합성 좌표와 외부 서비스 대역을 사용한다. 실제 내비DB 데이터나 카카오 키를 테스트에 저장하지 않는다.
