// 점수 항목과 중요도 프리셋 (PRD 8장, API 명세 공통 값)
export const SCORE_ITEMS = ['price', 'commute', 'amenity'] as const;

export type ScoreItem = (typeof SCORE_ITEMS)[number];

// 항목 점수: 서버가 꺾은선으로 계산해 정수로 반올림해 준다. 빠진 항목(자료 부족, 시설 미선택)은 null
export type ItemScores = Record<ScoreItem, number | null>;

// 중요도(비중): 정수, 5% 단위, 합계 100
export type Weights = Record<ScoreItem, number>;

export const PRESET = {
  BALANCED: 'BALANCED',
  VALUE: 'VALUE',
  COMMUTE: 'COMMUTE',
  LIFE: 'LIFE',
  CUSTOM: 'CUSTOM',
} as const;

export type Preset = (typeof PRESET)[keyof typeof PRESET];

export const PRESET_LABEL: Record<Preset, string> = {
  BALANCED: '균형형',
  VALUE: '가성비형',
  COMMUTE: '출퇴근형',
  LIFE: '생활형',
  CUSTOM: '직접 조정',
};

export const PRESET_WEIGHTS: Record<Exclude<Preset, 'CUSTOM'>, Weights> = {
  BALANCED: { price: 40, commute: 35, amenity: 25 },
  VALUE: { price: 60, commute: 25, amenity: 15 },
  COMMUTE: { price: 25, commute: 60, amenity: 15 },
  LIFE: { price: 25, commute: 25, amenity: 50 },
};
