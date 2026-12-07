import type { NeighborhoodCandidate } from '../api/neighborhood.ts';

// C3 카드 가격 보조 문구. 그 동 보통 가격을 지금 내는 금액(월세로 치면)과 비교한다:
// 지금보다 9% 저렴 / 지금보다 3% 비쌈 / 지금과 비슷
export function priceHint({
  priceDiffRate,
}: Pick<NeighborhoodCandidate, 'priceDiffRate'>): string {
  if (priceDiffRate === null) return '지금 금액과 비교 불가';
  const rate = Math.round(Math.abs(priceDiffRate));
  if (rate === 0) return '지금과 비슷';
  return `지금보다 ${rate}% ${priceDiffRate < 0 ? '저렴' : '비쌈'}`;
}
