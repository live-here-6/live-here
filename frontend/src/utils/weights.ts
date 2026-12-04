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

// 슬라이더는 서로 영향을 주지 않는다. 움직인 항목만 5% 단위로 바뀌고,
// 합계를 100으로 맞추는 건 사용자가 한다 (12/2 변경: 자동 조정 제거)
export function setWeight(
  weights: Weights,
  item: ScoreItem,
  value: number,
): Weights {
  const next = Math.min(100, Math.max(0, roundToStep(value)));
  return { ...weights, [item]: next };
}

export function totalWeight(weights: Weights): number {
  return SCORE_ITEMS.reduce((sum, item) => sum + weights[item], 0);
}

export function isValidWeights(
  weights: Weights,
  hasAmenities: boolean,
): boolean {
  const values = SCORE_ITEMS.map((i) => weights[i]);
  return (
    totalWeight(weights) === 100 &&
    values.every((w) => w >= 0 && w % WEIGHT_STEP === 0) &&
    (hasAmenities || weights.amenity === 0)
  );
}

const PRESETS = ['BALANCED', 'VALUE', 'COMMUTE', 'LIFE'] as const;

// 결과에 적용한 프리셋. 중요도를 안 바꿨으면 나의 기준 프리셋,
// 바꿨으면 같은 값의 프리셋, 없으면 직접 조정 (API 명세: 직접 조절하면 CUSTOM)
export function appliedPreset(
  weights: Weights,
  customWeights: boolean,
  criteria: { preset: Preset; amenities: unknown[] },
): Preset {
  if (!customWeights) return criteria.preset;
  const hasAmenities = criteria.amenities.length > 0;
  return (
    PRESETS.find((preset) => {
      const target = presetWeights(preset, hasAmenities);
      return SCORE_ITEMS.every((item) => target[item] === weights[item]);
    }) ?? 'CUSTOM'
  );
}
