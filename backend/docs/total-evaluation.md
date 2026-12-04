# 총평가 API (#90)

`POST /api/evaluations`는 로그인 사용자의 저장된 내 기준으로 집을 실시간 평가한다. 기존 가격·출퇴근·생활 서비스와 점수 계산기를 재사용하며 저장한 집 CRUD·재평가는 별도 작업이다.

## 요청

`Authorization: Bearer <accessToken>`, `Content-Type: application/json`

```json
{
  "lat": 37.4979,
  "lng": 127.0276,
  "buildingType": "OFFICETEL",
  "deposit": 1000,
  "monthlyRent": 52,
  "exclusiveArea": 24
}
```

- `lat`, `lng`: 사용자가 선택한 집의 원래 좌표. 각각 -90~90, -180~180의 유한수.
- `bdMgtSn`: 선택 건물관리번호, 25자리 숫자. 생략 가능. 가격 서비스의 내비DB 내부 조회에만 사용한다.
- `buildingType`: 기존 BuildingType enum. 사용자 기준의 건물 유형과 별개로 평가할 집 유형을 지정한다.
- `deposit`, `monthlyRent`: 만 원 단위의 0 이상 정수.
- `exclusiveArea`: 전용면적 10~85㎡. 모르면 기존 `areaBand` enum을 사용한다. 두 필드 중 정확히 하나가 필요하다.
- 회사 주소·편의시설·비중은 로그인 사용자의 내 기준에서 읽는다. 클라이언트가 다른 사용자 ID나 비중을 지정하는 계약은 제공하지 않는다.

## 응답과 미평가

`totalScore`, `displayScore`, `verdict`, `price`, `commute`, `amenity`, `weights`를 반환한다. 각 하위 결과는 기존 서비스 응답을 그대로 사용한다. 필드와 예시는 Swagger에서 확인한다.

- `null`인 점수는 제외하고 나머지 비중으로 재가중한다. 실제 0점은 포함한다.
- 평가 가능한 점수의 비중 합이 0이면 총점·표시 점수·판정이 모두 `null`이다. 0점으로 둔갑시키지 않는다.
- `weights`는 저장된 원래 비중이며 재가중한 비중이 아니다.
- 기존 계산기의 표시 점수 기준: 80 이상 GOOD, 60 이상 MAYBE, 나머지 PASS.
- 가격 표본 부족, 출퇴근 주소·경로 없음, 기존 카카오 서비스의 429 처리는 해당 서비스의 미평가 계약을 따른다.
- 외부 API의 비정상 응답·인증 실패·타임아웃을 정상 미평가로 바꾸지 않는다. 기존 예외 처리기를 통해 500 `INTERNAL_ERROR`를 반환한다.

## 오류 및 저장 정책

| HTTP | 코드 | 프론트 처리 |
|---|---|---|
| 400 | INVALID_INPUT | `errors[].field` 기준 입력 수정 |
| 401 | UNAUTHORIZED / TOKEN_EXPIRED | 인증 확인 또는 기존 토큰 갱신 흐름 |
| 404 | CRITERIA_NOT_FOUND | 내 기준 등록 안내 |
| 500 | INTERNAL_ERROR | 일시 오류 안내 및 사용자 재시도 |

카카오 좌표·외부 응답·점수·평가 결과를 DB, 파일, 캐시에 저장하지 않는다. 성공 응답에 `Cache-Control: no-store`를 적용한다. 내비DB 내부 좌표는 카카오에 전송하지 않고 원래 요청 좌표만 사용한다. 기존 내 기준 조회는 읽기 트랜잭션 안에서 DTO로 변환하며 총평가 전체를 외부 호출 중 DB 트랜잭션으로 묶지 않는다.

## Swagger 확인

1. 로컬 PostgreSQL과 필요한 환경 변수를 준비하고 `local` 프로필로 백엔드를 실행한다. 카카오 REST API 키는 `KAKAO_CLIENT_ID` 환경 변수에 등록한다. 키를 저장소에 커밋하지 않는다.
2. http://localhost:8080/swagger-ui.html 에 접속한다. OpenAPI JSON은 http://localhost:8080/v3/api-docs 이다.
3. 로그인하여 받은 access token을 **Authorize**에 넣는다. HTTP Bearer 방식이므로 토큰 값만 입력한다.
4. **Evaluation → POST /api/evaluations → Try it out**에서 요청 예시를 실행한다. 먼저 해당 사용자의 내 기준이 등록되어 있어야 한다.

기능 명세: https://app.notion.com/p/4e1827ee37088253b596019b23d11675

## 검증 범위

영구 회귀 테스트는 외부 서비스를 대체하여 인증·입력 검증·null 재가중·0점·부분 실패·외부 오류·저장 안 함 및 실제 생성된 OpenAPI를 검증한다. 운영 키 없이 CI에서 실행한다.

2026-12-04 별도 테스트 DB에서 임시 검증 코드를 사용하여 등록된 실제 키로 공개 위치(강남역 → 서울시청) 총평가 200, 카카오 주소·출퇴근·MART 점수, 총점, no-store를 확인했다. 요청 전후 모든 public 테이블의 행 수·내용 해시가 동일했다. 행안부 공개 주소 검색도 정상 건물관리번호를 반환했다. 임시 테스트는 롤백하며 최종 소스에 포함하지 않는다.

실제 OAuth 로그인·토큰 교환, 프론트 화면 연동, 운영 환경 및 실거래 데이터 정확성은 이 검증에 포함하지 않았다. 외부 공급자 데이터 정확성이나 향후 가용성을 보증하지 않는다.
