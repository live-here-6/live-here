# 편의시설 조회·점수 (#84)

GET /api/amenities?lat=37.5665&lng=126.978&types=MART,GYM,LIBRARY
로그인 필수. types는 우선순위순 최대 3개, 중복 불가. 생략하면 미선택이다.
lat/lng는 유한한 위경도(-90~90, -180~180). 입력 오류는 400 INVALID_INPUT과 errors.field.

## 조회·계산
- 카카오 REST API 키 KAKAO_CLIENT_ID 재사용. 좌표·외부 응답·점수 저장 없음.
- 카테고리: 편의점 CS2, 대형마트 MT1, 병원 HP8(동물병원 제외), 약국 PM9, 지하철 SW8, 은행 BK9, 카페 CE7.
- 키워드: 다이소는 결과 그대로 사용.
- 키워드 + 업종 분류(category_name) 필터: 헬스장(헬스클럽, 요가·필라테스 제외됨), 공원(공원, "OO공원점" 가게 제외됨), 도서관(도서관), 코인세탁소 "빨래방"(셀프빨래방), 목욕탕 "목욕탕"(목욕탕,사우나), 빵집 "베이커리"(제과,베이커리), 동물병원 "동물병원"(동물병원), 반찬가게 "반찬가게"(반찬가게).
- 마트(MART)는 대형마트 MT1과 키워드 "슈퍼마켓"(슈퍼마켓 분류, 이름에 아이스크림이 든 곳 제외) 중 더 가까운 곳. 화면 이름은 "마트·슈퍼".
- 최근접 검색 반경 1500m, 거리순. countWithin500m은 별도 반경 500m 조회.
- 카테고리 검색 하나뿐이면 개수는 total_count 사용(병원은 동물병원 포함 숫자). 필터가 있거나 검색이 둘 이상(마트)이면 페이지별 필터·장소 ID 중복 제거 후 집계.
- 키워드 검색은 카카오가 최대 45곳까지만 주므로, 빵집처럼 많은 곳은 개수가 45 언저리에서 멈출 수 있다(참고용 숫자, 점수에 미반영).
- ScoreCalculator 재사용. 도보 추정 분 = 직선거리 × 1.3 ÷ 80 반올림.
- 실제 길찾기 시간이 아님. 10분 이하 SATISFIED, 15분 이하 A_BIT_FAR, 그 밖 FAR.
- 시설 개수는 참고용이고 점수 계산에는 사용하지 않는다.
- items에 최근접 시설의 placeName, lat, lng를 지도 표시용으로 싣는다. 1.5km 내 없으면 셋 다 null.
- 이 값은 카카오 응답 그대로이며 DB·로그·다른 외부 API로 보내지 않는다. 응답은 `Cache-Control: no-store`.
- 최근접 시설의 이름이 비었거나 좌표가 비정상이면 500. 내비DB 건물 좌표는 사용·노출하지 않는다.

## #87과 맞춘 처리 계약
| 상황 | 응답 |
| --- | --- |
| 정상 조회, 반경 내 시설 없음 | 200, 해당 시설 score=0, nearestWalkMinutes=null, placeName/lat/lng=null, countWithin500m=0, status=FAR |
| 시설 미선택 | 200, amenityScore=null, satisfiedCount=0, totalCount=0, items=[] |
| 카카오 HTTP 429 (최근접/개수 조회 어느 단계든) | 200, 네 최상위 필드 모두 null. 생활 항목 전체 미평가 |
| 비정상 응답·불완전 페이지·타임아웃·그 밖의 카카오 오류 | 500 INTERNAL_ERROR |
| 인증 실패·토큰 만료 | 기존 401 UNAUTHORIZED / TOKEN_EXPIRED |

한 시설이라도 429이면 이미 계산한 다른 시설 결과도 반환하지 않는다.
총평가에서 amenityScore=null인 생활 항목을 제외하고 기존 ScoreCalculator.total로 재가중한다.
정상 빈 검색은 평가 불가가 아니므로 0점을 유지한다. 자동 재시도 없음.
#87의 회사 주소→좌표 변환과 출퇴근 구현은 재구현하지 않는다.
총평가·재평가에서 회사 주소를 CommuteService.evaluate(집 lat, lng, 회사 주소)에 전달한다.
내비DB 좌표를 외부 API 요청에 사용하지 않는다.

## 검증
- 변경 전 전체 로컬 빌드: 291개, 실패/오류/생략 0.
- 실제 카카오 조회: 서울시청 공개 좌표에서 MART/GYM/LIBRARY 3개 HTTP 응답·점수·거리·개수 검증 통과.
- 실제 키 테스트는 일반 CI에 포함하지 않는다. 키 값을 소스·문서에 기록하지 않는다.
- #87 방식 변경 후 결과는 PR의 최신 검증 기록을 따른다.
- 카카오 장소 원천 데이터의 정확성, 프론트 화면 연동은 검증 범위 밖.
- MockRestServiceServer로 외부 오류·429·비정상 응답, localhost HTTP 서버로 실제 read timeout 검증.
- Postman CLI 미설치: Postman 시뮬레이션 미실행.

공식 참고: https://developers.kakao.com/docs/latest/ko/local/dev-guide
