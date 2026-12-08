import type { Amenities, Commute, PriceEvaluation } from '../api/evaluation.ts';
import { VERDICT_LABEL } from '../constants/verdict.ts';
import { formatManwon } from './money.ts';
import { amenityTitle, priceTitle } from './result.ts';
import type { ScoreResult } from './score.ts';

// 받은 사람이 로그인 없이 바로 볼 수 있는 샘플로 보낸다. 결과는 서버에 저장하지 않는다 (카카오 정책)
export const SHARE_URL = 'https://livehere.site/sample';

export interface ShareInput {
  // 건물 이름이나 "봉천동 빌라 24㎡". 지번과 동, 호수는 넣지 않는다
  name: string;
  result: Pick<ScoreResult, 'displayScore' | 'verdict'> | null;
  deposit: number;
  monthlyRent: number;
  workplace: string;
  price: Pick<PriceEvaluation, 'priceScore' | 'diffRate'>;
  commute: Pick<Commute, 'totalMinutes' | 'commuteScore'>;
  amenities: Pick<Amenities, 'amenityScore' | 'items'> | null;
}

// 카톡으로 보낼 결과 요약. 점수가 없는 항목은 뺀다.
// 천 단위 쉼표가 있는 줄에는 나열 쉼표를 쓰지 않는다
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
  // false면 금액은 빼고 가격 점수와 비교만 보낸다
  withPrice = true,
): string {
  const head = [`[여기살각] ${name} 확인 결과`];
  if (result) {
    head.push(
      `총점 ${result.displayScore}점, ${VERDICT_LABEL[result.verdict]}`,
    );
  }
  const items: string[] = [];
  if (price.priceScore !== null && price.diffRate !== null) {
    items.push(
      ...(withPrice
        ? [
            `가격 ${price.priceScore}점: 보증금 ${formatManwon(deposit)}만원 / 월세 ${formatManwon(monthlyRent)}만원`,
            priceTitle(price.diffRate),
          ]
        : [`가격 ${price.priceScore}점, ${priceTitle(price.diffRate)}`]),
    );
  }
  if (commute.commuteScore !== null && commute.totalMinutes !== null) {
    items.push(
      `출퇴근 ${commute.commuteScore}점: ${workplace}까지 ${commute.totalMinutes}분`,
    );
  }
  if (amenities) {
    items.push(
      `생활 시설 ${amenities.amenityScore}점: ${amenityTitle(amenities.items)}`,
    );
  }
  return [head.join('\n'), items.join('\n'), `나도 확인해 보기 👉 ${SHARE_URL}`]
    .filter(Boolean)
    .join('\n\n');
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
