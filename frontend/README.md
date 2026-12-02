# 여기살각 프론트엔드

React 19 + TypeScript + Vite. 모바일 화면(390px) 기준.

## 실행

```bash
cd frontend
npm install
cp .env.example .env.local   # 필요한 키를 채운다
npm run dev                  # http://localhost:5173
```

개발 서버는 `/api` 요청을 `http://localhost:8080`(백엔드)으로 넘긴다.

## 명령어

| 명령어           | 하는 일                  |
| ---------------- | ------------------------ |
| `npm run dev`    | 개발 서버                |
| `npm run build`  | 배포용 빌드 (`dist/`)    |
| `npm run lint`   | oxlint 검사              |
| `npm test`       | Vitest 테스트 한 번 실행 |
| `npm run format` | Prettier로 정리          |

## 폴더 구조

```txt
src/
  api/          # 백엔드 호출 함수, TanStack Query 설정 (컴포넌트에서 fetch 직접 쓰지 않기)
  components/   # 재사용 컴포넌트
  pages/        # 화면 단위
  hooks/        # 커스텀 훅
  utils/        # 계산, 포맷 함수
  constants/    # 상수 (판정 기준 등)
  assets/       # 이미지, 아이콘
```

서버 데이터는 `api/` 함수를 TanStack Query(`useQuery`, `useMutation`)로 불러 쓴다.

디자인 원본은 `design/livehere.pen`, 색상 토큰은 `src/index.css`에 있다.
