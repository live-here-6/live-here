# 실거래가 적재 (수동)

국토부 전월세 실거래 3종(아파트, 오피스텔, 연립다세대)을 받아 `rent_deals`에 넣고,
거래 지번을 행안부 내비게이션용DB로 좌표 변환해 `parcel_coords`에 넣는다. 설계: 노션 "카카오맵 이용약관 대응안 > 실거래가 설계".

## 실행

`rent-load` 프로필로 앱을 띄우면 적재 후 스스로 종료한다.

| 환경변수 | 설명 |
| --- | --- |
| `MOLIT_API_KEY` | 공공데이터포털 서비스키 (Decoding 키) |
| `NAVIDB_DIR` | 내비DB 폴더. `match_jibun_seoul.txt`, `match_build_seoul.txt`가 있어야 함 |
| `NAVIDB_YM` | 내비DB 기준월 (예: `202610`) |
| `RENT_LOAD_MONTHS` | 이번 달부터 몇 달 (기본 13). 매달 다시 돌릴 땐 `2` |
| `RENT_LOAD_SGG_CODES` | 구 코드 (예: `11620,11440`). 비우면 서울 전체 |

```bash
SPRING_PROFILES_ACTIVE=local,rent-load MOLIT_API_KEY=... NAVIDB_DIR=~/navidb NAVIDB_YM=202610 ./gradlew bootRun
```

- 단위(종류, 구, 월)마다 지우고 다시 넣어서 몇 번 돌려도 결과가 같다. 결과는 `rent_load_runs`에 남는다.
- API 오류는 3번 재시도 후 FAILED로 남기고 다음 단위로 간다. 다시 돌리면 된다.
- 로그에는 단위별 건수와 매칭률만 남는다.

## 건물 좌표 적재 (building-load)

평가할 집의 건물관리번호(bdMgtSn) → 건물중심점을 `building_centers`에 넣는다. 내비DB를 새로 받을 때마다 한 번 돌린다.
국토부 키는 필요 없다. 통째로 지우고 다시 넣어서 몇 번 돌려도 결과가 같다 (서울 약 59만 건, 수십 초).

```bash
SPRING_PROFILES_ACTIVE=local,building-load NAVIDB_DIR=~/navidb NAVIDB_YM=202610 ./gradlew bootRun
```

로그에는 건수만 남는다. 조회는 `BuildingCenterService.findCenterByBuildingId`, 사용처는 `docs/price-evaluation.md`.

## 보안각서

- 내비DB 파일은 레포, 테스트, 외부 서비스에 올리지 않는다. 레포 밖 폴더에만 둔다.
- 내비DB 좌표는 서버 안 반경 비교에만 쓰고 화면에 내보내지 않는다. 로그에도 남기지 않는다.
- 배포는 AWS 서울 리전만.
