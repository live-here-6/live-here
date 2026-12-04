# 핀 근처 주소 후보

핀으로 평가한 집을 저장할 때 고를 행안부 주소 후보를 돌려준다 (12/3 카카오맵 이용약관 대응안).
핀 좌표와 카카오 결과는 저장하지 않는다. 저장하는 것은 사용자가 고른 주소와 건물관리번호뿐이다.
코드: `domain/address`.

## HTTP

`GET /api/address-candidates?lat=37.4812&lng=126.9416` (로그인 필수)

```json
[
  { "roadAddress": "서울특별시 관악구 남부순환로206길 26 (봉천동)", "jibunAddress": "서울특별시 관악구 봉천동 1522-22",
    "buildingName": null, "bdMgtSn": "1162010100115220022028572" },
  { "roadAddress": "서울특별시 관악구 장군봉3길 33 (봉천동)", "jibunAddress": "서울특별시 관악구 봉천동 1522-22",
    "buildingName": null, "bdMgtSn": "1162010100115220022028589" }
]
```

- 후보는 핀이 놓인 필지(지번)의 건물들이다. 최대 10개. 건물명이 없으면 `buildingName`은 null.
- 주소가 없는 곳(강, 바다 등)이면 빈 배열. 프론트는 "근처 주소를 못 찾았어요"를 보여 주고 저장하지 않는다.
- 카카오 응답 본문이나 `documents`가 빠진 비정상 응답은 빈 배열이 아니라 500이다 ("주소 없음"과 구분).
- 사용자가 하나를 고르면 그 `roadAddress`, `buildingName`, `bdMgtSn`으로 저장 API를 부른다.
- 좌표가 범위 밖이거나 빠지면 400. 카카오, 행안부 오류는 500 (대체 결과 없음).

## 흐름

1. 카카오 [좌표로 주소 변환](https://developers.kakao.com/docs/latest/ko/local/dev-guide#coord-to-address)
   (`/v2/local/geo/coord2address.json`, x = 경도, y = 위도). 키는 로그인과 같은 `KAKAO_CLIENT_ID`.
2. 받은 지번 주소를 검색어로 행안부 도로명주소 검색 API(`/addrlink/addrLinkApi.do`)를 부른다.
   결과가 없으면 도로명 주소로 한 번 더.
3. 행안부 키워드 검색은 비슷한 지번도 돌려준다 (예: "봉천동 1714" → 1714, 1714-1, 1714-2).
   그래서 시군구, 법정동, 산 여부, 본번, 부번이 핀의 필지와 같은 결과만 남긴다. 승인키 `JUSO_API_KEY`는 URL에 남지 않게 POST 본문으로 보낸다.
