import type { AmenityItem, PriceEvaluation } from '../api/evaluation.ts';
import { AMENITY_SHORT_LABEL } from '../constants/amenity.ts';
import {
  BUILDING_TYPE_SHORT,
  type BuildingType,
} from '../constants/building.ts';
import {
  SCORE_ITEM_SHORT,
  SCORE_ITEMS,
  type ItemScores,
  type ScoreCurve,
  type ScoreItem,
  type Weights,
} from '../constants/score.ts';
import type { CheckRequest } from '../pages/check/checkState.ts';
import { formatConvertedRent } from './house.ts';

// 결과 화면(B3) 문구 만들기. 숫자는 모두 API 응답과 입력값에서 가져온다

// 받침이 있으면 true (조사 고르기: 역과/마트와, 공원은/마트는)
function hasBatchim(word: string): boolean {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0;
}

export const withAnd = (word: string) =>
  word + (hasBatchim(word) ? '과' : '와');
export const withTopic = (word: string) =>
  word + (hasBatchim(word) ? '은' : '는');
export const withSubject = (word: string) =>
  word + (hasBatchim(word) ? '이' : '가');

// 점수 글자 색: 80점 이상 진하게, 60점 이상 중간, 그 밑은 옅게 (시안 B3, 점수는 무채색)
export type ScoreTone = 'high' | 'mid' | 'low';

export function scoreTone(score: number): ScoreTone {
  if (score >= 80) return 'high';
  return score >= 60 ? 'mid' : 'low';
}

// C1 지도 오른쪽 위: "회사까지 38분". 회사 이름은 길이가 들쭉날쭉해 넣지 않는다. 경로가 없으면 null
export function commuteLine(totalMinutes: number | null): string | null {
  return totalMinutes === null ? null : `회사까지 ${totalMinutes}분`;
}

// 출퇴근 카드 제목의 목적지: 건물 이름이 있으면 그 이름, 없으면 긴 도로명 주소 대신 "회사"
export function commuteTarget(workplace: {
  buildingName: string | null;
}): string {
  return workplace.buildingName ?? '회사';
}

// 500 → 500m, 1000 → 1km
export function formatRadius(meters: number): string {
  return meters >= 1000 ? `${meters / 1000}km` : `${meters}m`;
}

// 제목: 봉천동 빌라 24㎡
export function placeTitle(check: CheckRequest): string {
  const base = `${check.dongName} ${BUILDING_TYPE_SHORT[check.buildingType]}`;
  return `${base} ${check.exclusiveArea}㎡`;
}

// 기준점: 봉천동 123-45 기준, 핀이면 찍은 위치 기준 (봉천동 일대) (FR-IN-11)
export function placeBasis(check: CheckRequest): string {
  if (check.locationSource === 'DONG') return `${check.placeName} 중심 기준`;
  return check.locationSource === 'PIN'
    ? `찍은 위치 기준 (${check.dongName} 일대)`
    : `${check.placeName} 기준`;
}

// 비교한 면적: 전용 19~29㎡
export function areaRangeText(price: PriceEvaluation): string {
  return `전용 ${Math.round(price.areaMin)}~${Math.round(price.areaMax)}㎡`;
}

// 시설까지 걸어서: 4분. 1분이 안 되면(0분) "1분 이내"
export function walkText(minutes: number): string {
  return minutes <= 0 ? '1분 이내' : `${minutes}분`;
}

// 가격 카드 제목: 주변보다 8% 높아요 / 5% 낮아요 / 주변과 비슷해요
export function priceTitle(diffRate: number): string {
  const percent = Math.round(Math.abs(diffRate));
  if (percent === 0) return '주변과 비슷해요';
  return `주변보다 ${percent}% ${diffRate > 0 ? '높아요' : '낮아요'}`;
}

// 점수 안내(B3I1)용: 8% 높아서 / 5% 낮아서 / 비슷해서
export function priceDiffReason(diffRate: number): string {
  const percent = Math.round(Math.abs(diffRate));
  if (percent === 0) return '비슷해서';
  return `${percent}% ${diffRate > 0 ? '높아서' : '낮아서'}`;
}

export function manwon(value: number): string {
  return `${formatConvertedRent(value)}만원`;
}

// 가격 카드 근거: 최근 1년, 반경 500m, 전용 19~29㎡ 빌라 14건 (FR-RE-06).
// 범위를 넓혔으면(B3R) 그 이유를 대신 적는다
export function priceBasis(
  price: PriceEvaluation,
  buildingType: BuildingType,
): string {
  if (radiusWidened(price)) {
    return `500m 안 거래가 적어 ${formatRadius(price.radiusMeters)}까지 넓혀 ${price.dealCount}건과 비교`;
  }
  return `최근 1년, 반경 ${formatRadius(price.radiusMeters)}, ${areaRangeText(price)} ${BUILDING_TYPE_SHORT[buildingType]} ${price.dealCount}건`;
}

// B3R: 반경 500m 안 거래가 적어 비교 범위를 넓혔는지
export function radiusWidened(price: PriceEvaluation): boolean {
  return price.radiusMeters > 500;
}

// 가격 카드 태그: 1km로 넓힘
export function radiusTag(price: PriceEvaluation): string | undefined {
  return radiusWidened(price)
    ? `${formatRadius(price.radiusMeters)}로 넓힘`
    : undefined;
}

export function transferText(count: number): string {
  return count === 0 ? '환승 없음' : `환승 ${count}회`;
}

// 걷는 시간과 환승 횟수를 조사까지 맞춰 한 문장으로 (환승이 없으면 따로 말한다)
export function commuteDetail(walk: number, transfers: number): string {
  return transfers === 0
    ? `걷는 시간 ${walk}분이 포함되고, 환승은 없어요.`
    : `걷는 시간 ${walk}분, 환승 ${transfers}회가 포함돼요.`;
}

// 생활 시설 카드 제목: 10분 안에 있는 시설을 묶어 말한다 (역과 마트가 가까워요)
export function amenityTitle(items: AmenityItem[]): string {
  const near = items
    .filter((item) => item.status === 'SATISFIED')
    .map((item) => AMENITY_SHORT_LABEL[item.type]);
  const [first, second] = near;
  if (!first) return '고른 시설이 조금 멀어요';
  if (near.length > 2) return '고른 시설이 모두 가까워요';
  return second
    ? `${withAnd(first)} ${withSubject(second)} 가까워요`
    : `${withSubject(first)} 가까워요`;
}

// 생활 시설 카드 근거: 역 4분, 마트 7분. 공원은 13분이라 조금 멀어요
export function amenityBasis(items: AmenityItem[]): string {
  const near = items
    .filter((item) => item.status === 'SATISFIED')
    .map(
      (item) =>
        `${AMENITY_SHORT_LABEL[item.type]} ${walkText(item.nearestWalkMinutes ?? 0)}`,
    );
  const far = items
    .filter((item) => item.status !== 'SATISFIED')
    .map((item) => {
      const label = withTopic(AMENITY_SHORT_LABEL[item.type]);
      if (item.nearestWalkMinutes === null) return `${label} 근처에 없어요`;
      return `${label} ${item.nearestWalkMinutes}분이라 ${item.status === 'A_BIT_FAR' ? '조금 ' : ''}멀어요`;
    });
  return [near.join(', '), ...far].filter(Boolean).join('. ');
}

// 이유 한 줄 (FR-RE-02): 가장 좋은 항목과 가장 아쉬운 항목을 말한다
const GOOD_PHRASE: Record<ScoreItem, { but: string; alone: string }> = {
  price: { but: '가격은 괜찮지만', alone: '가격이 괜찮아요' },
  commute: { but: '출퇴근은 괜찮지만', alone: '출퇴근이 괜찮아요' },
  amenity: { but: '생활은 편리하지만', alone: '생활이 편리해요' },
};
const WORRY_PHRASE: Record<ScoreItem, string> = {
  price: '가격은 고민돼요',
  commute: '출퇴근은 고민돼요',
  amenity: '생활 시설은 고민돼요',
};
const GOOD_SCORE = 70;

export function reasonLine(scores: ItemScores): string | null {
  const scored = SCORE_ITEMS.flatMap((item) => {
    const score = scores[item];
    return score === null ? [] : [{ item, score }];
  });
  if (scored.length === 0) return null;
  // 같은 점수면 앞 항목(가격, 출퇴근, 생활 순)을 고른다
  const best = scored.reduce((a, b) => (b.score > a.score ? b : a));
  const worst = scored.reduce((a, b) => (b.score < a.score ? b : a));

  if (best.score >= GOOD_SCORE && worst.score < GOOD_SCORE) {
    return `${GOOD_PHRASE[best.item].but} ${WORRY_PHRASE[worst.item]}`;
  }
  if (worst.score >= GOOD_SCORE) {
    return scored.length === 1
      ? GOOD_PHRASE[best.item].alone
      : '전반적으로 괜찮은 조건이에요';
  }
  return scored.length === 1
    ? WORRY_PHRASE[worst.item]
    : '전반적으로 고민되는 조건이에요';
}

// 계산에 들어간 항목만 남겨 비중을 100%로 다시 나눈 값 (화면 표시용, 계산은 calculateScore).
// 반올림한 합이 100이 되도록 마지막 항목에서 맞춘다 (가격 53%, 출퇴근 47%)
export function usedWeights(
  scores: ItemScores,
  weights: Weights,
): { item: ScoreItem; percent: number }[] {
  const used = SCORE_ITEMS.filter(
    (item) => scores[item] !== null && weights[item] > 0,
  );
  const sum = used.reduce((total, item) => total + weights[item], 0);
  if (sum === 0) return [];
  let rest = 100;
  return used.map((item, index) => {
    const percent =
      index === used.length - 1
        ? rest
        : Math.round((weights[item] * 100) / sum);
    rest -= percent;
    return { item, percent };
  });
}

export function weightsText(list: { item: ScoreItem; percent: number }[]) {
  return list
    .map(({ item, percent }) => `${SCORE_ITEM_SHORT[item]} ${percent}%`)
    .join(', ');
}

// 꺾은선 기준점을 같은 간격으로 놓은 그래프에서 x값의 위치(0에서 1) (점수 안내 B3I1부터 B3I3)
export function curvePosition(curve: ScoreCurve, x: number): number {
  const last = curve.length - 1;
  if (last <= 0) return 0;
  for (let i = 1; i <= last; i++) {
    const [x0] = curve[i - 1]!;
    const [x1] = curve[i]!;
    if (x <= x1) {
      const within = Math.min(1, Math.max(0, (x - x0) / (x1 - x0)));
      return (i - 1 + within) / last;
    }
  }
  return 1;
}
