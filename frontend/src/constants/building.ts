// 건물 종류 (API 명세 buildingType, 12/1 "상관없음" 제거)
export const BUILDING_TYPES = ['VILLA', 'OFFICETEL', 'APARTMENT'] as const;

export type BuildingType = (typeof BUILDING_TYPES)[number];

export const BUILDING_TYPE_LABEL: Record<BuildingType, string> = {
  VILLA: '빌라, 원룸 건물',
  OFFICETEL: '오피스텔',
  APARTMENT: '아파트',
};

export const BUILDING_TYPE_DESCRIPTION: Record<BuildingType, string> = {
  VILLA:
    '연립다세대, 다가구 주택을 포함해요.\n같은 종류의 실거래끼리 전용면적이 비슷한 집과 비교합니다.',
  OFFICETEL:
    '오피스텔 실거래끼리 비교해요.\n전용면적이 비슷한 집과 비교합니다.',
  APARTMENT: '아파트 실거래끼리 비교해요.\n전용면적이 비슷한 집과 비교합니다.',
};

// 결과 화면 제목과 근거 문구에 쓰는 짧은 이름 (예: 봉천동 빌라 24㎡, 전용 19~29㎡ 빌라 14건)
export const BUILDING_TYPE_SHORT: Record<BuildingType, string> = {
  VILLA: '빌라',
  OFFICETEL: '오피스텔',
  APARTMENT: '아파트',
};
