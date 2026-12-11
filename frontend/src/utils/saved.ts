import type { SavedHouse } from '../api/evaluation.ts';
import { BUILDING_TYPE_SHORT } from '../constants/building.ts';
import {
  SCORE_ITEMS,
  SCORE_ITEM_SHORT,
  type Weights,
} from '../constants/score.ts';
import { formatManwon } from './money.ts';
import { formatDeposit } from './house.ts';

// 저장한 집 제목: 봉천동 빌라 24㎡. 도로명 주소 끝 괄호의 동 이름을 쓰고, 없으면 건물 이름이나 주소
export function savedTitle(house: SavedHouse): string {
  const dong =
    house.address.match(/\(([^,)]+)/)?.[1] ??
    house.buildingName ??
    house.address;
  return `${dong} ${BUILDING_TYPE_SHORT[house.buildingType]} ${house.exclusiveArea}㎡`;
}

export function savedMoney(house: SavedHouse): string {
  return `보증금 ${formatDeposit(house.deposit)} / 월세 ${formatManwon(house.monthlyRent)}`;
}

// 2026.09.01. createdAt은 서울 시각이라 글자에서 바로 자른다
export function savedDate(createdAt: string): string {
  return createdAt.slice(0, 10).replaceAll('-', '.');
}

// 가격 25%, 출퇴근 25%, 생활 50% (0%인 항목은 뺀다)
export function savedWeights(weights: Weights): string {
  return SCORE_ITEMS.filter((item) => weights[item] > 0)
    .map((item) => `${SCORE_ITEM_SHORT[item]} ${weights[item]}%`)
    .join(', ');
}

const DAY_MS = 24 * 60 * 60 * 1000;

// 오늘, 3일 전, 1주 전, 1달 전 (날짜만 비교한다)
export function savedAgo(createdAt: string, now = new Date()): string {
  const saved = new Date(`${createdAt.slice(0, 10)}T00:00:00`);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((today.getTime() - saved.getTime()) / DAY_MS);
  if (days <= 0) return '오늘';
  if (days < 7) return `${days}일 전`;
  if (days < 30) return `${Math.floor(days / 7)}주 전`;
  if (days < 365) return `${Math.floor(days / 30)}달 전`;
  return `${Math.floor(days / 365)}년 전`;
}
