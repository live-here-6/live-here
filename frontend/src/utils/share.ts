import type { Amenities, Commute, PriceEvaluation } from '../api/evaluation.ts';
import { VERDICT_LABEL } from '../constants/verdict.ts';
import { formatManwon } from './money.ts';
import { amenityTitle, priceTitle } from './result.ts';
import type { ScoreResult } from './score.ts';

// 받은 사람이 로그인 없이 바로 볼 수 있는 샘플로 보낸다. 결과는 서버에 저장하지 않는다 (카카오 정책)
export const SHARE_URL = 'https://livehere.site/sample';

export interface ShareInput {
  // 화면 제목과 같은 "봉천동 빌라 24㎡" (저장한 집은 별명이 있으면 별명). 지번과 동, 호수는 넣지 않는다
  name: string;
  result: Pick<ScoreResult, 'displayScore' | 'verdict'> | null;
  deposit: number;
  monthlyRent: number;
  workplace: string;
  price: Pick<PriceEvaluation, 'priceScore' | 'diffRate'>;
  commute: Pick<Commute, 'totalMinutes' | 'commuteScore'>;
  amenities: Pick<Amenities, 'amenityScore' | 'items'> | null;
}

// 카톡으로 보낼 결과 요약. 친구에게 직접 쓰듯 짧게 보낸다 (#185 뒤 말투 정리).
// 항목별 점수와 "가격 55점:" 같은 나열, 이모지는 넣지 않고 총점만 보낸다.
// 점수가 없는 항목은 뺀다. 천 단위 쉼표가 있는 줄에는 나열 쉼표를 쓰지 않는다
export function shareText(
  {
    name,
    result,
    deposit,
    monthlyRent,
    workplace,
    price,
    commute,
    amenities,
  }: ShareInput,
  // false면 보증금과 월세는 빼고 주변과의 비교만 보낸다
  withPrice = true,
): string {
  const head = [`${name} 확인해 봤어요`];
  if (result) {
    head.push(
      `${result.displayScore}점, ${VERDICT_LABEL[result.verdict]}이에요`,
    );
  }
  const items: string[] = [];
  if (withPrice) items.push(moneyLine(deposit, monthlyRent));
  if (price.priceScore !== null && price.diffRate !== null) {
    items.push(`가격이 ${priceTitle(price.diffRate)}`);
  }
  if (commute.commuteScore !== null && commute.totalMinutes !== null) {
    items.push(`${workplace}까지 ${commute.totalMinutes}분 걸려요`);
  }
  if (amenities) items.push(amenityTitle(amenities.items));
  return [head.join('\n'), items.join('\n'), SHARE_URL]
    .filter(Boolean)
    .join('\n\n');
}

// 월세 100만원 (보증금 1,000만원). 한쪽이 0이면 "없음"으로 적는다
function moneyLine(deposit: number, monthlyRent: number): string {
  if (monthlyRent === 0)
    return `보증금 ${formatManwon(deposit)}만원 (월세 없음)`;
  const depositText = deposit === 0 ? '없음' : `${formatManwon(deposit)}만원`;
  return `월세 ${formatManwon(monthlyRent)}만원 (보증금 ${depositText})`;
}

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

// 휴대폰은 공유 창을 열고, 공유 창이 없으면(PC) 클립보드에 복사한다
export async function shareOrCopy(text: string): Promise<ShareOutcome> {
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return 'cancelled';
      }
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
