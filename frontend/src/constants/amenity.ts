// 생활 시설 21개 (API 명세 amenityType, 12/1 확정 9개 + #215 12개). 순서는 A3 화면 칩 순서.
// 한 줄(3개)에 쓰임이 비슷한 시설을 묶고, 줄은 2030 사회초년생에게 중요한 순서 (#215, 12/9):
// 매일 / 볼일 / 머무는 곳 / 운동 / 살림 / 가끔 / 여가. 고른 시설의 우선순위는 고른 순서라 이 순서와 상관없다
export const AMENITY_TYPES = [
  'SUBWAY',
  'CONVENIENCE_STORE',
  'MART',
  'HOSPITAL',
  'PHARMACY',
  'BANK',
  'CAFE',
  'STUDY_CAFE',
  'BAKERY',
  'GYM',
  'PILATES',
  'PARK',
  'COIN_LAUNDRY',
  'DAISO',
  'OLIVE_YOUNG',
  'SIDE_DISH',
  'POST_OFFICE',
  'ANIMAL_HOSPITAL',
  'LIBRARY',
  'BOOKSTORE',
  'BATHHOUSE',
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
};

// 칩 이름은 짧게 두고, 카카오 검색에 함께 잡혀 헷갈릴 수 있는 범위만 고른 시설 카드에 한 줄로 알린다
export const AMENITY_NOTE: Partial<Record<AmenityType, string>> = {
  MART: '체인 슈퍼 포함',
  HOSPITAL: '의원·치과 포함',
  BANK: 'ATM 포함',
  POST_OFFICE: '우편취급국 포함',
  BATHHOUSE: '사우나·찜질방 포함',
};

export const MAX_AMENITIES = 3;

// 고른 개수별 순위 반영 비율 (%): 1개 100, 2개 60/40, 3개 50/30/20
export const AMENITY_RANK_WEIGHTS: Record<number, readonly number[]> = {
  1: [100],
  2: [60, 40],
  3: [50, 30, 20],
};
