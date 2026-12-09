# 프론트 API 연결 안내

기준: dev 5fde98c (#93·#94 포함). 이 문서는 실제 Controller/DTO 기준이며 예정 기능을 구현 완료로 표시하지 않는다.

## Swagger 확인 방법
1. 최신 브랜치를 받고 PostgreSQL 준비 후 IntelliJ BackendApplication을 local 프로필로 실행한다.
2. http://localhost:8080/swagger-ui.html (기본 포트 8080)
3. 기계 판독 명세: http://localhost:8080/v3/api-docs
4. 보호 API는 Authorize에 access 토큰 값만 입력한다. Bearer 문자열을 중복 입력하지 않는다.
5. Tag에서 기능 선택 → Try it out → 입력 → Execute. 호출은 실제 작업이므로 PUT은 내 기준을 변경한다.
6. API 키는 백엔드 실행 환경변수에 넣으며 Swagger 입력이나 프론트 코드에 넣지 않는다.
7. local 외 환경은 Swagger가 기본 비활성이다. 페이지가 없으면 프로필·실행 브랜치·포트를 확인한다.

노션: https://app.notion.com/p/4e1827ee37088253b596019b23d11675
상세 계약은 아래 문서와 Swagger DTO schema를 함께 본다. Swagger에는 실제 응답 데이터가 기록되지 않는다.

## 현재 구현된 API
모든 성공 응답은 공통 data 래퍼 없이 그대로 반환한다.

| 기능 | 메서드·주소 | 입력 | 성공 |
| --- | --- | --- | --- |
| 상태 | GET /api/health | 없음, 공개 | 200 text/plain ok |
| 내 정보 | GET /api/me | Bearer | 200 MeResponse |
| 약관 동의 | POST /api/me/terms-agreement | Bearer | 204 본문 없음 |
| 회원 탈퇴 | DELETE /api/me | Bearer | 204 본문 없음 + 만료 Set-Cookie |
| 내 기준 조회 | GET /api/me/criteria | Bearer | 200 CriteriaResponse, 미등록 404 |
| 내 기준 저장 | PUT /api/me/criteria | Bearer + JSON CriteriaRequest | 204 본문 없음 |
| 총평가 | POST /api/evaluations | Bearer + JSON, 내 기준 사전 등록 | 200 TotalEvaluationResponse |
| 더 나은 동네 추천 | POST /api/neighborhood-recommendations | Bearer + 총평가와 같은 JSON, 내 기준 사전 등록 | 200 NeighborhoodRecommendationResponse |
| 가격 비교 | GET /api/rent-comparisons | Bearer + 아래 쿼리 | 200 PriceEvaluation |
| 출퇴근 | GET /api/commutes | Bearer + fromLat, fromLng | 200 Commute |
| 생활 시설 | GET /api/amenities | Bearer + lat, lng, types(선택) | 200 AmenityResponse |
| 회사 위치 검색 | GET /api/workplace-candidates | Bearer + query | 200 WorkplaceCandidate 배열 |
| 핀 주소 후보 | GET /api/address-candidates | Bearer + lat, lng | 200 AddressCandidate 배열 |
| 토큰 재발급 | POST /api/auth/refresh | refresh_token HttpOnly 쿠키 | 200 accessToken, expiresIn + Set-Cookie |
| 로그아웃 | POST /api/auth/logout | refresh_token 쿠키, 없어도 호출 가능 | 204 본문 없음 + 만료 Set-Cookie |

OAuth 시작은 Controller가 아니라 Security 필터의 GET /oauth2/authorization/kakao 또는 /google이다.
JSON API가 아니라 제공자 로그인 페이지로 이동한다. 콜백 /login/oauth2/code/{provider}는 직접 호출하지 않는다.
로그인 성공 후 /auth/callback으로 이동하면 refresh API로 access 토큰을 받는다.
refresh/logout은 Bearer가 아니라 브라우저 쿠키를 사용한다. 기존 프론트 api/session.ts를 재사용한다.

## 요청과 응답

### 내 정보·내 기준
MeResponse: id, nickname, provider(KAKAO/GOOGLE), hasCriteria, termsAgreed.

POST /api/me/terms-agreement: 이용약관과 개인정보 처리방침(둘 다 필수) 동의 시각을 `users.terms_agreed_at`에 남긴다. 이미 동의했으면 처음 시각을 그대로 둔다. termsAgreed가 false면 FE는 홈 대신 약관 동의 화면(/terms)을 보여 준다.
id는 응답 식별자이며 /api/me 호출에 userId를 보내지 않는다.
DELETE /api/me: 사용자와 나의 기준·저장 기록·refresh 토큰을 바로 지우고(DB cascade) refresh 쿠키를 만료한다. 되돌릴 수 없다.
이미 탈퇴한 사용자의 남은 access 토큰으로 다시 불러도 204. 프론트는 성공하면 access 토큰을 지우고 시작 화면으로 보낸다.
카카오 연결 끊기는 하지 않으며, 같은 계정으로 다시 로그인하면 새 사용자로 만들어진다.

PUT /api/me/criteria 예시:
```json
{
  "workplace": {
    "address": "행안부에서 선택한 회사 주소",
    "buildingName": null,
    "bdMgtSn": "1111111111111111111111111"
  },
  "buildingType": "OFFICETEL",
  "amenities": ["MART", "SUBWAY"],
  "preset": "CUSTOM",
  "weights": {"price": 40, "commute": 35, "amenity": 25}
}
```
위 번호는 설명용이다. 실제 입력에는 행안부 선택 결과를 사용한다.
GET은 같은 구조로 반환. 회사 주소 필수 255자 이하, 건물명 선택 100자 이하, 건물번호 숫자 25자리.
시설 0~3개, 중복 금지·순서가 우선순위. 비중은 각각 0~100·5의 배수·합 100.
시설 미선택이면 amenity 비중 0. 좌표와 계산 점수를 보내 저장하지 않는다.
자세한 내용: [내 기준](user-criteria.md).

### 가격 비교
`GET /api/rent-comparisons?lat=37.5665&lng=126.978&buildingType=OFFICETEL&deposit=1000&monthlyRent=52&exclusiveArea=24`
- lat/lng, buildingType, deposit/monthlyRent 필수. 금액은 만원 단위 0 이상 정수.
- exclusiveArea(10~85㎡) 필수.
- bdMgtSn 선택. 주소를 선택한 경우 행안부 건물번호를 전달한다.
- 응답: priceScore, medianConvertedRent, inputConvertedRent, diffRate, dealCount, radiusMeters, areaMin, areaMax, deals.
- 자료 부족 시 priceScore/medianConvertedRent/diffRate=null. radiusMeters는 실제 비교 반경 500/1000m.
- deals는 ComparedDeal 목록. 거래 지번 주소를 사용하고 좌표는 제공하지 않는다.
- 가격은 만원, diffRate는 %, 면적은 ㎡.
자세한 필드·실제 예시: [가격 비교](price-evaluation.md).

### 출퇴근
`GET /api/commutes?fromLat=37.4979&fromLng=127.0276`
- 회사는 로그인 사용자의 기준에서 읽으므로 toLat/toLng를 보내지 않는다.
- 응답: totalMinutes(걷기 포함 분), walkMinutes(표시용 추정 분), transferCount, commuteScore.
- 회사 좌표/경로 없음 또는 카카오 429: 네 값 모두 null → 총평가에서 출퇴근 제외.
- 기타 외부 오류·시간 초과는 500. 기준 미등록 404.
자세한 내용: [출퇴근](commute.md).

### 생활 시설
`GET /api/amenities?lat=37.5665&lng=126.978&types=MART,GYM,LIBRARY`
- types는 쉼표로 구분, 우선순위순 0~3개. 생략 가능.
- 종류: CONVENIENCE_STORE, MART, DAISO, HOSPITAL, PHARMACY, PARK, GYM, LIBRARY, SUBWAY, BANK, CAFE, COIN_LAUNDRY, BATHHOUSE, BAKERY, ANIMAL_HOSPITAL, SIDE_DISH, PILATES, STUDY_CAFE, OLIVE_YOUNG, BOOKSTORE, POST_OFFICE.
- 응답: amenityScore, satisfiedCount, totalCount, items.
- items: rank, type, nearestWalkMinutes, status, countWithin500m, score, placeName, lat, lng.
- placeName, lat, lng: 가장 가까운 시설. 지도 표시 전용이며 저장·저장 요청에 넣지 않는다. 1.5km 내 없으면 셋 다 null.
- 총평가·재평가 응답의 amenity.items도 같은 모양이다. 응답은 `Cache-Control: no-store`.
- status: SATISFIED(10분 이하), A_BIT_FAR(15분 이하), FAR(초과/없음).
- 정상 검색에서 시설 없음: 0점, 도보시간 null. 500m 개수는 참고용, 점수에 미반영.
- 시설 미선택: 점수 null, 개수 0, items 빈 배열. 429: 네 최상위 필드 모두 null.
- 도보는 직선거리 × 1.3 ÷ 80 반올림이며 실제 보행 경로가 아니다.
자세한 내용: [편의시설](amenities.md).

### 회사 위치 검색
`GET /api/workplace-candidates?query=테헤란로%20152`
- 로그인 필수. 건물명·도로명·지번 주소 검색, 회사 이름 검색은 미지원.
- 응답은 `[{address, buildingName, bdMgtSn}]`. 건물명 없으면 null, 최대 10개.
- 선택한 값을 내 기준 PUT 요청의 workplace에 전달한다. 검색 GET 자체는 저장하지 않는다.
- 빈 검색어는 400. 검색어 오류·결과 없음은 200 빈 배열. 행안부 키·서버 오류는 500.
- 화면은 검색 실패와 결과 없음을 구분한다. 결과 없음은 검색어 변경, 실패는 재시도 안내.

### 총평가
`POST /api/evaluations`는 PR #94로 dev에 반영되었다.
- Bearer 인증과 내 기준 사전 등록이 필요하다.
- 요청: lat, lng, buildingType, deposit, monthlyRent exclusiveArea. bdMgtSn은 선택.
- 응답: totalScore, displayScore, verdict, price, commute, amenity, weights.
- null 항목 제외 후 재가중하고 0점은 포함한다. 유효 비중이 없으면 총점·판정 null.
- 카카오 좌표·응답·점수·판정은 저장하지 않으며 `Cache-Control: no-store`를 반환한다.
- 400 입력 오류, 401 인증 오류, 404 내 기준 없음, 500 처리 오류.
- [총평가 상세 계약](total-evaluation.md).

### 더 나은 동네 추천
`POST /api/neighborhood-recommendations` (#133)
- 요청 본문은 총평가와 같다. 결과 화면이 고민각·패스각일 때만 부른다.
- 응답: current(지금 집 예상 점수), comparedCount, candidates(최대 2곳, 없으면 빈 배열), weights.
- 예상 점수에는 판정을 붙이지 않는다. 출퇴근은 C4와 같은 카카오 대중교통 경로(`commuteSource: TRANSIT`, `transferCount`), 조회가 안 되면 지하철 기준 추정(`SUBWAY_ESTIMATE`). 생활은 동 중심 기준이다.
- 좌표는 응답에 없고 `Cache-Control: no-store`. 400, 401, 404 내 기준 없음, 500.
- [동네 추천 상세 계약](neighborhood-recommendation.md).

### 핀 근처 주소 후보
`GET /api/address-candidates?lat=37.4812&lng=126.9416`
- 배열 원소: roadAddress, jibunAddress, buildingName(nullable), bdMgtSn.
- 주소가 없으면 200 빈 배열. 최대 10개 중 핀과 같은 필지 후보만 반환.
- 저장할 집 주소는 이 행안부 후보에서 사용자 선택. 카카오 역지오코딩 결과를 저장하지 않는다.
자세한 내용: [주소 후보](address-candidates.md).

## 오류 처리
```json
{"code":"INVALID_INPUT","message":"입력값을 확인해 주세요.","errors":[{"field":"types","reason":"입력값이 올바르지 않아요."}]}
```
- 400 INVALID_INPUT: errors는 입력 오류에만 존재. 복합 서비스 검증은 errors가 비거나 request로 표시될 수 있다. 모든 기존 API가 개별 필드를 제공한다고 가정하지 않는다.
- 401 TOKEN_EXPIRED: 기존 프론트 인증 모듈로 refresh 한 번 후 재요청.
- 401 UNAUTHORIZED: 로그인 상태 해제·로그인 안내. refresh 실패도 이 코드.
- 404 CRITERIA_NOT_FOUND: 내 기준 등록 안내.
- 500 INTERNAL_ERROR: 오류 안내·사용자 재시도. 정상 0점이나 자료 부족으로 표시하지 않는다.
- 프레임워크 404/405/415는 ProblemDetail일 수 있다. 모든 실패가 같은 DTO라고 가정하지 않는다.
- 카카오 429는 출퇴근/생활의 미평가 응답으로 변환된다. 프론트에서 곧바로 반복 호출하지 않는다.

## 저장 정책과 예정 기능
카카오 좌표·응답·거리·시간·점수·판정은 DB/파일/지속 캐시에 저장하지 않고 화면 표시 중에만 사용한다.
행안부 주소·건물번호와 사용자 입력은 내 기준/저장한 기록의 별도 계약에 따라 저장한다.
기존 OAuth 회원 식별·닉네임 저장은 지도/평가 결과 비저장 정책과 구분하며 인증 구현을 따른다.

- /api/me/evaluations 저장·목록·상세·삭제는 #98에 구현. [저장 관리 계약](saved-evaluations.md)을 참고한다. 재평가는 POST /api/me/evaluations/{id}/reevaluate (#99), 본문 없이 UUID로 호출한다. 응답은 TotalEvaluationResponse. 집 주소의 좌표 없음은 422 REEVALUATION_ADDRESS_NOT_FOUND로 주소 재검색을 안내한다. 집 좌표 조회 429는 503 REEVALUATION_UNAVAILABLE로 잠시 후 사용자 재시도를 제공한다. 두 경우 모두 입력을 유지한다.
- 예전 명세의 GET /api/recommendations는 쓰지 않는다. 동네 추천은 POST /api/neighborhood-recommendations다.
- 예정 API는 노션 표에 있어도 호출 가능하다고 가정하지 않는다.
