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

// 전체 거래 목록 정렬. 거래 한 줄씩 줄 세운다
export type DealSort = 'PRICE' | 'RECENT' | 'DISTANCE';

// distanceOf: 내 집에서 그 거래 건물까지 거리 (좌표가 없으면 undefined, 맨 뒤로). 같은 거리면 최근 계약부터
export function sortDeals(
  deals: ComparedDeal[],
  sort: DealSort,
  distanceOf: (address: string) => number | undefined = () => undefined,
): ComparedDeal[] {
  const recent = (a: ComparedDeal, b: ComparedDeal) =>
    b.contractDate.localeCompare(a.contractDate);
  if (sort === 'PRICE')
    return deals.toSorted((a, b) => a.convertedRent - b.convertedRent);
  if (sort === 'RECENT') return deals.toSorted(recent);
  const far = (deal: ComparedDeal) => distanceOf(deal.address) ?? Infinity;
  return deals.toSorted((a, b) => far(a) - far(b) || recent(a, b));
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
    .join(', ');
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

// 가격표 숫자: 거래 환산월세의 중간값 (한두 건 튀는 값에 덜 흔들린다)
export function medianRent(deals: ComparedDeal[]): number {
  const rents = deals.map((deal) => deal.convertedRent).sort((a, b) => a - b);
  const middle = Math.floor(rents.length / 2);
  return rents.length % 2
    ? rents[middle]
    : (rents[middle - 1] + rents[middle]) / 2;
}

// 가격표 색: 중간값이 내 집보다 비싸면 비쌈, 아니면 저렴 (비슷도 저렴 색)
export function rentTone(rent: number, myRent: number): 'CHEAPER' | 'PRICIER' {
  return Math.round(rent) > Math.round(myRent) ? 'PRICIER' : 'CHEAPER';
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
  if (diff === 0) return `${rent}, 내 집과 비슷`;
  return `${rent}, 내 집보다 ${Math.abs(diff)}만원 ${diff < 0 ? '낮음' : '높음'}`;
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
