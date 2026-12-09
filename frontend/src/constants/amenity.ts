// 생활 시설 21개 (API 명세 amenityType, 12/1 확정 9개 + #215 12개). 순서는 A3 화면 칩 순서.
// 2030 사회초년생 기준 (#215, 12/9): 갤럽 조사 순위에 출퇴근·혼자 사는 생활을 반영하고, 비슷한 시설끼리 붙였다. 고른 시설의 우선순위는 고른 순서라 이 순서와 상관없다
export const AMENITY_TYPES = [
  'SUBWAY',
  'CONVENIENCE_STORE',
  'MART',
  'CAFE',
  'STUDY_CAFE',
  'GYM',
  'PILATES',
  'HOSPITAL',
  'PHARMACY',
  'COIN_LAUNDRY',
  'DAISO',
  'OLIVE_YOUNG',
  'BANK',
  'POST_OFFICE',
  'BAKERY',
  'SIDE_DISH',
  'PARK',
  'LIBRARY',
  'BOOKSTORE',
  'BATHHOUSE',
  'ANIMAL_HOSPITAL',
] as const;

export type AmenityType = (typeof AMENITY_TYPES)[number];

export const AMENITY_LABEL: Record<AmenityType, string> = {
  SUBWAY: '지하철역',
  MART: '마트·슈퍼',
  PARK: '공원',
  CONVENIENCE_STORE: '편의점',
  DAISO: '다이소',
  HOSPITAL: '병원',
  PHARMACY: '약국',
  GYM: '헬스장',
  LIBRARY: '도서관',
  BANK: '은행',
  CAFE: '카페',
  COIN_LAUNDRY: '코인세탁소',
  BATHHOUSE: '목욕탕',
  BAKERY: '빵집',
  ANIMAL_HOSPITAL: '동물병원',
  SIDE_DISH: '반찬가게',
  PILATES: '필라테스',
  STUDY_CAFE: '스터디카페',
  OLIVE_YOUNG: '올리브영',
  BOOKSTORE: '서점',
  POST_OFFICE: '우체국',
};

// 결과 카드와 점수 안내 그래프에 쓰는 짧은 이름 (예: 역 4분, 마트 7분)
export const AMENITY_SHORT_LABEL: Record<AmenityType, string> = {
  ...AMENITY_LABEL,
  SUBWAY: '역',
  MART: '마트',
};

export const MAX_AMENITIES = 3;

// 고른 개수별 순위 반영 비율 (%): 1개 100, 2개 60/40, 3개 50/30/20
export const AMENITY_RANK_WEIGHTS: Record<number, readonly number[]> = {
  1: [100],
  2: [60, 40],
  3: [50, 30, 20],
};
