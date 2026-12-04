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

export const SCORE_ITEM_LABEL: Record<ScoreItem, string> = {
  price: '가격',
  commute: '출퇴근',
  amenity: '생활 시설',
};

// 결과 화면의 중요도 줄에 쓰는 짧은 이름 (예: 가격 40%, 출퇴근 35%, 생활 25%)
export const SCORE_ITEM_SHORT: Record<ScoreItem, string> = {
  price: '가격',
  commute: '출퇴근',
  amenity: '생활',
};

// 항목 점수 꺾은선 (API 명세 "점수 기준" 12/1 확정). [기준값, 점수], 기준값이 커지는 순서.
// 기준점 사이는 직선으로 잇고, 범위 밖이면 양끝 점수
// - 가격: 보통 가격보다 비싼 정도(%)
// - 출퇴근: 전체 시간(분)
// - 시설: 가장 가까운 곳까지 걸어서(분)
export type ScoreCurve = readonly (readonly [number, number])[];

export const SCORE_CURVE = {
  price: [
    [-10, 100],
    [0, 80],
    [10, 50],
    [20, 20],
    [30, 0],
  ],
  commute: [
    [20, 100],
    [30, 90],
    [45, 70],
    [60, 40],
    [90, 0],
  ],
  facility: [
    [3, 100],
    [10, 70],
    [15, 40],
    [25, 0],
  ],
} as const satisfies Record<string, ScoreCurve>;
