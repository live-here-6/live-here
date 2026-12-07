import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './client.ts';

// 서버 데이터는 TanStack Query로 다룬다 (코드 컨벤션 9번).
// 항목 점수는 같은 입력이면 바뀌지 않으므로 5분 동안 다시 부르지 않는다.
export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 5 * 60 * 1000,
        refetchOnWindowFocus: false,
        // 4xx는 다시 불러도 같은 결과라 재시도하지 않는다
        retry: (failureCount, error) =>
          !(error instanceof ApiError && error.status < 500) &&
          failureCount < 1,
      },
    },
  });
}
