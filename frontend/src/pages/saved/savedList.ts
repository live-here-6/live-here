import { useInfiniteQuery } from '@tanstack/react-query';
import {
  getSavedEvaluations,
  type SavedHouse,
  type SavedSummary,
} from '../../api/evaluation.ts';

export const SAVED_PATH = '/saved';
export const savedDetailPath = (id: string) => `${SAVED_PATH}/${id}`;

// 저장, 삭제 뒤에 이 키로 목록을 다시 부른다
export const SAVED_QUERY_KEY = ['saved'];

// 상한(100개)까지 한 번에 부른다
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

// 집 조건(주소, 건물, 종류, 금액, 면적)이 같으면 같은 집. 서버는 기준까지 같으면 막으니
// 같은 집이 둘 이상이면 회사, 시설, 중요도 중 하나가 다른 기록이다
export function houseKey(house: SavedHouse): string {
  return [
    house.address,
    house.buildingName ?? '',
    house.bdMgtSn,
    house.buildingType,
    house.deposit,
    house.monthlyRent,
    house.exclusiveArea,
  ].join('|');
}

export interface SavedGroup {
  key: string;
  // 저장한 순서 (오래된 것부터). 1번째, 2번째로 보여 준다
  items: SavedSummary[];
}

// 최신순 목록을 같은 집끼리 묶는다. 묶음은 가장 최근 저장 자리에 놓는다
export function groupSaved(items: SavedSummary[]): SavedGroup[] {
  const groups = new Map<string, SavedSummary[]>();
  for (const item of items) {
    const key = houseKey(item.house);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return [...groups].map(([key, newestFirst]) => ({
    key,
    items: [...newestFirst].reverse(),
  }));
}

// 별명은 집 단위다. 같은 집 기록 중 가장 최근에 붙인 별명을 쓴다 (나중에 저장한 기록은 별명이 없어도 따라간다)
export function houseNickname(items: SavedSummary[]): string | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const nickname = items[i].nickname;
    if (nickname) return nickname;
  }
  return null;
}
