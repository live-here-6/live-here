import {
  PRESET_WEIGHTS,
  SCORE_ITEMS,
  type Preset,
  type ScoreItem,
  type Weights,
} from '../constants/score.ts';

export const WEIGHT_STEP = 5;

function roundToStep(value: number): number {
  return Math.round(value / WEIGHT_STEP) * WEIGHT_STEP;
}

// 시설을 건너뛰면 생활 시설 비중은 0이고 가격과 출퇴근만 조정한다 (FR-ON-06)
export function activeItems(hasAmenities: boolean): ScoreItem[] {
  return hasAmenities ? [...SCORE_ITEMS] : ['price', 'commute'];
}

// 프리셋 비중. 시설을 건너뛰었으면 가격과 출퇴근 비율을 유지해 100으로 맞추고 5% 단위로 반올림한다
// (균형형 40/35 → 55/45, A4S 화면)
export function presetWeights(
  preset: Exclude<Preset, 'CUSTOM'>,
  hasAmenities: boolean,
): Weights {
  const base = PRESET_WEIGHTS[preset];
  if (hasAmenities) return { ...base };
  const price = roundToStep((base.price * 100) / (base.price + base.commute));
  return { price, commute: 100 - price, amenity: 0 };
}

// 슬라이더 하나를 움직이면 나머지 항목이 지금 비율대로 나눠 가져서 합계 100을 유지한다 (5% 단위)
export function adjustWeights(
  weights: Weights,
  item: ScoreItem,
  value: number,
  hasAmenities: boolean,
): Weights {
  const items = activeItems(hasAmenities);
  const target = Math.min(100, Math.max(0, roundToStep(value)));
  const others = items.filter((i) => i !== item);
  const remaining = 100 - target;
  const next: Weights = { price: 0, commute: 0, amenity: 0 };
  next[item] = target;

  if (others.length === 1) {
    next[others[0]] = remaining;
    return next;
  }

  const [a, b] = others;
  const sum = weights[a] + weights[b];
  const share = sum === 0 ? remaining / 2 : (remaining * weights[a]) / sum;
  next[a] = Math.min(remaining, roundToStep(share));
  next[b] = remaining - next[a];
  return next;
}

export function isValidWeights(
  weights: Weights,
  hasAmenities: boolean,
): boolean {
  const values = SCORE_ITEMS.map((i) => weights[i]);
  const total = values.reduce((sum, w) => sum + w, 0);
  return (
    total === 100 &&
    values.every((w) => w >= 0 && w % WEIGHT_STEP === 0) &&
    (hasAmenities || weights.amenity === 0)
  );
}
