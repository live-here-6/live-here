import type { ComparedDeal } from '../api/evaluation.ts';
import { formatConvertedRent, formatNumber } from './house.ts';

// C1 주변 가격 지도: 가격 비교에 쓴 실거래를 주소별로 묶어 가격표로 보여 준다

// 같은 지번(같은 건물)의 거래는 지도에서 한 자리에 겹치므로 가격표 하나로 묶는다.
// 최근 계약이 앞에 오고, 가격표에는 가장 최근 거래를 보여 준다
export interface DealGroup {
  address: string;
  deals: ComparedDeal[];
}

export function groupDeals(deals: ComparedDeal[]): DealGroup[] {
  const groups = new Map<string, ComparedDeal[]>();
  for (const deal of deals) {
    const existing = groups.get(deal.address);
    if (existing) existing.push(deal);
    else groups.set(deal.address, [deal]);
  }
  return [...groups].map(([address, list]) => ({
    address,
    deals: list.toSorted((a, b) =>
      b.contractDate.localeCompare(a.contractDate),
    ),
  }));
}

// 내 집과 비교: 거래가 더 싸면 저렴, 비싸면 비쌈. 만원 단위로 같으면 비슷
export type DealTone = 'CHEAPER' | 'PRICIER' | 'SIMILAR';

export interface DealFilter {
  contract: 'ALL' | 'NEW' | 'RENEWAL';
  cheaper: boolean;
  priceTone?: 'ALL' | DealTone;
}

export const DEFAULT_DEAL_FILTER: DealFilter = {
  contract: 'ALL',
  cheaper: false,
};

export function filterDeals(
  deals: ComparedDeal[],
  filter: DealFilter,
  myRent: number,
) {
  return deals.filter(
    (deal) =>
      (filter.contract === 'ALL' || deal.contractType === filter.contract) &&
      ((filter.priceTone ?? (filter.cheaper ? 'CHEAPER' : 'ALL')) === 'ALL' ||
        dealTone(deal, myRent) === (filter.priceTone ?? 'CHEAPER')),
  );
}

export function dealFilterLabel(filter: DealFilter) {
  return [
    filter.contract === 'NEW'
      ? '신규'
      : filter.contract === 'RENEWAL'
        ? '갱신'
        : '',
    filter.priceTone && filter.priceTone !== 'ALL'
      ? TONE_WORD[filter.priceTone]
      : !filter.priceTone && filter.cheaper
        ? '저렴'
        : '',
  ]
    .filter(Boolean)
    .join('·');
}

export function dealTone(deal: ComparedDeal, myRent: number): DealTone {
  const diff = Math.round(deal.convertedRent) - Math.round(myRent);
  if (diff === 0) return 'SIMILAR';
  return diff < 0 ? 'CHEAPER' : 'PRICIER';
}

const TONE_WORD: Record<DealTone, string> = {
  CHEAPER: '저렴',
  PRICIER: '비쌈',
  SIMILAR: '비슷',
};

// 여러 계약은 대표 계약의 판정을 전체에 적용하지 않고 가격 범위와 총건수를 표시한다.
export function groupTone(
  group: DealGroup,
  myRent: number,
): DealTone | 'MIXED' {
  const tones = new Set(
    group.deals.map((deal) =>
      dealTone(deal, myRent) === 'PRICIER' ? 'PRICIER' : 'CHEAPER',
    ),
  );
  return tones.size === 1 ? [...tones][0] : 'MIXED';
}
export function tagLabel(group: DealGroup, myRent: number): string {
  const [latest] = group.deals;
  const tone = groupTone(group, myRent);
  const word = tone === 'MIXED' ? '혼합' : tone === 'PRICIER' ? '비쌈' : '저렴';
  const base = `${word} ${Math.round(latest.convertedRent)}만원`;
  if (group.deals.length === 1) return base;
  const rents = group.deals.map((deal) => Math.round(deal.convertedRent));
  const min = Math.min(...rents);
  const max = Math.max(...rents);
  return `${word} ${min === max ? min : `${min}~${max}`}만원 · 외 ${group.deals.length - 1}건`;
}

// C2 거래 상세
export function dealPrice(deal: ComparedDeal): string {
  return deal.monthlyRent === 0
    ? `전세 ${formatNumber(deal.deposit)}`
    : `보증금 ${formatNumber(deal.deposit)} / 월세 ${formatNumber(deal.monthlyRent)}`;
}

const CONTRACT_WORD: Record<ComparedDeal['contractType'], string | null> = {
  NEW: '신규',
  RENEWAL: '갱신',
  UNKNOWN: null,
};

// 2026.08 계약, 신규, 3층, 전용 23.1㎡ (모르는 값은 뺀다)
export function dealMeta(deal: ComparedDeal): string {
  const [year, month] = deal.contractDate.split('-');
  return [
    `${year}.${month} 계약`,
    CONTRACT_WORD[deal.contractType],
    deal.floor !== null && `${deal.floor}층`,
    `전용 ${Math.round(deal.exclusiveArea * 10) / 10}㎡`,
  ]
    .filter(Boolean)
    .join(', ');
}

// 월세로 치면 60만원, 내 집보다 5만원 저렴
export function dealCompare(deal: ComparedDeal, myRent: number): string {
  const rent = `환산 월세 ${formatConvertedRent(deal.convertedRent)}만원`;
  const diff = Math.round(deal.convertedRent) - Math.round(myRent);
  if (diff === 0) return `${rent} · 내 집과 비슷`;
  return `${rent} · 내 집보다 ${Math.abs(diff)}만원 ${diff < 0 ? '낮음' : '높음'}`;
}

// 주소를 몇 개씩만 동시에 좌표로 바꾼다 (카카오 호출 수 제한)
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  task: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index]);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker),
  );
  return results;
}
