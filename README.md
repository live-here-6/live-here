# 여기살각 (Live Here)

마음에 든 집의 가격, 출퇴근, 생활시설을 내 기준으로 비교하는 전월세 입지 평가 서비스입니다.

**[서비스 바로가기](https://livehere.site)** · **[웹 발표자료](https://livehere-deck.vercel.app)** · **[PDF 보기](docs/presentation/livehere.pdf)** · **[PDF 다운로드](docs/presentation/livehere.pdf?raw=true)**

## 주요 기능

- **내 기준 설정**: 회사 위치, 필요한 생활시설, 항목별 중요도를 설정합니다.
- **집 확인하기**: 주소와 보증금, 월세, 전용면적을 입력하면 가격·출퇴근·생활 점수를 확인할 수 있습니다.
- **주변 거래 비교**: 비슷한 조건의 실거래를 지도와 목록에서 비교합니다.
- **동네 추천**: 내 기준에 맞는 주변 동네를 살펴봅니다.
- **저장한 집**: 집 조건을 저장하고 별명을 붙이거나, 현재 시세로 다시 확인합니다.

## 기술 스택

- 프론트엔드: React, TypeScript
- 백엔드: Java, Spring Boot
- 데이터베이스: PostgreSQL

## 발표자료 로컬 실행

저장소 루트에서 아래 명령을 실행한 뒤 [로컬 발표자료](http://127.0.0.1:5192)를 엽니다.

```sh
python -m http.server 5192 --bind 127.0.0.1 --directory docs/presentation
```
