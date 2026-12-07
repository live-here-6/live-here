// 크기 구간 (API 명세 areaBand, B1S 화면 문구)
export const AREA_BANDS = ['SMALL', 'MEDIUM', 'LARGE'] as const;

export type AreaBand = (typeof AREA_BANDS)[number];

export const AREA_BAND_INFO: Record<
  AreaBand,
  {
    title: string;
    description: string;
    size: string;
    compare: string;
    // 결과 화면 문구 (예: 봉천동 빌라 (보통 크기, 20~33㎡))
    range: string;
  }
> = {
  SMALL: {
    title: '작은 원룸',
    description: '침대와 책상이 겨우 들어가요',
    size: '~20㎡ (6평 이하)',
    compare: '작은 원룸(~20㎡)',
    range: '20㎡ 이하',
  },
  MEDIUM: {
    title: '보통 크기',
    description: '분리형 원룸, 1.5룸 정도',
    size: '20~33㎡ (6~10평)',
    compare: '보통 크기(20~33㎡)',
    range: '20~33㎡',
  },
  LARGE: {
    title: '넓은 편',
    description: '방이 2개 이상인 투룸부터',
    size: '33㎡ 이상 (10평 이상)',
    compare: '넓은 편(33㎡ 이상)',
    range: '33㎡ 이상',
  },
};
