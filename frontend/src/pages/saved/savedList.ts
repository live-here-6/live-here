import { useInfiniteQuery } from '@tanstack/react-query';
import { getSavedEvaluations } from '../../api/evaluation.ts';

export const SAVED_PATH = '/saved';
export const savedDetailPath = (id: string) => `${SAVED_PATH}/${id}`;

// 저장, 삭제 뒤에 이 키로 목록을 다시 부른다
export const SAVED_QUERY_KEY = ['saved'];

// 10개씩 더 본다
export function useSavedList() {
  const query = useInfiniteQuery({
    queryKey: [...SAVED_QUERY_KEY, 'list'],
    queryFn: ({ pageParam }) => getSavedEvaluations(pageParam),
    initialPageParam: 0,
    getNextPageParam: (last) =>
      last.page + 1 < last.totalPages ? last.page + 1 : undefined,
    staleTime: 0,
  });
  return {
    query,
    items: query.data?.pages.flatMap((page) => page.items) ?? [],
    total: query.data?.pages.at(-1)?.totalElements ?? 0,
  };
}

// 하나 고르거나 빼기
export function toggled(set: Set<string>, id: string): Set<string> {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
}
