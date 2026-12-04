// 생활 시설 9개 (API 명세 amenityType, 12/1 확정). 순서는 A3 화면 칩 순서
export const AMENITY_TYPES = [
  'SUBWAY',
  'MART',
  'PARK',
  'CONVENIENCE_STORE',
  'DAISO',
  'HOSPITAL',
  'PHARMACY',
  'GYM',
  'LIBRARY',
] as const;

export type AmenityType = (typeof AMENITY_TYPES)[number];

export const AMENITY_LABEL: Record<AmenityType, string> = {
  SUBWAY: '지하철역',
  MART: '마트',
  PARK: '공원',
  CONVENIENCE_STORE: '편의점',
  DAISO: '다이소',
  HOSPITAL: '병원',
  PHARMACY: '약국',
  GYM: '헬스장',
  LIBRARY: '도서관',
};

// 결과 카드와 점수 안내 그래프에 쓰는 짧은 이름 (예: 역 4분, 마트 7분)
export const AMENITY_SHORT_LABEL: Record<AmenityType, string> = {
  ...AMENITY_LABEL,
  SUBWAY: '역',
};

export const MAX_AMENITIES = 3;

// 고른 개수별 순위 반영 비율 (%): 1개 100, 2개 60/40, 3개 50/30/20
export const AMENITY_RANK_WEIGHTS: Record<number, readonly number[]> = {
  1: [100],
  2: [60, 40],
  3: [50, 30, 20],
};
