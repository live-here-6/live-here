import { mockDelay } from './mock.ts';

// A1 회사 위치 검색 탭
export const PLACE_TABS = ['ALL', 'SUBWAY', 'ADDRESS'] as const;
export type PlaceTab = (typeof PLACE_TABS)[number];

export const PLACE_TAB_LABEL: Record<PlaceTab, string> = {
  ALL: '통합',
  SUBWAY: '지하철역',
  ADDRESS: '주소',
};

export interface Place {
  id: string;
  kind: 'SUBWAY' | 'ADDRESS' | 'PLACE';
  // 목록 제목 (예: 강남역)
  name: string;
  // 목록 설명 (예: 2호선, 서울 강남구 역삼동)
  detail: string;
  // 선택했을 때 보여 주는 이름 (예: 강남역 2호선)
  label: string;
  // 저장하는 행안부 주소 (API 명세 workplace). 좌표는 저장하지 않는다
  address: string;
  buildingName: string | null;
  bdMgtSn: string;
}

// 검색 방식(카카오 장소 검색을 프론트에서 부를지, 백엔드 geo API를 거칠지)이 정해지기 전이라
// 지금은 가짜 데이터로만 찾는다 (이슈 #29 확인 필요). 주소·건물관리번호도 형식만 맞춘 가짜 값이다
const MOCK_PLACES: Place[] = [
  {
    id: 'gangnam-2',
    kind: 'SUBWAY',
    name: '강남역',
    detail: '2호선, 서울 강남구 역삼동',
    label: '강남역 2호선',
    address: '서울특별시 강남구 강남대로 지하 396',
    buildingName: '강남역(2호선)',
    bdMgtSn: '1168010100100000001000001',
  },
  {
    id: 'gangnam-sb',
    kind: 'SUBWAY',
    name: '강남역',
    detail: '신분당선, 서울 강남구 역삼동',
    label: '강남역 신분당선',
    address: '서울특별시 강남구 강남대로 지하 392',
    buildingName: '강남역(신분당선)',
    bdMgtSn: '1168010100100000002000001',
  },
  {
    id: 'gangnamgucheong-7',
    kind: 'SUBWAY',
    name: '강남구청역',
    detail: '7호선, 서울 강남구 삼성동',
    label: '강남구청역 7호선',
    address: '서울특별시 강남구 학동로 지하 346',
    buildingName: '강남구청역(7호선)',
    bdMgtSn: '1168010500100000003000001',
  },
  {
    id: 'yeoksam-2',
    kind: 'SUBWAY',
    name: '역삼역',
    detail: '2호선, 서울 강남구 역삼동',
    label: '역삼역 2호선',
    address: '서울특별시 강남구 테헤란로 지하 156',
    buildingName: '역삼역(2호선)',
    bdMgtSn: '1168010100100000004000001',
  },
  {
    id: 'snu',
    kind: 'PLACE',
    name: '서울대학교',
    detail: '서울 관악구 관악로 1',
    label: '서울대학교',
    address: '서울특별시 관악구 관악로 1',
    buildingName: '서울대학교',
    bdMgtSn: '1162010200100000005000001',
  },
  {
    id: 'teheran-152',
    kind: 'ADDRESS',
    name: '서울 강남구 테헤란로 152',
    detail: '서울 강남구 역삼동 737',
    label: '테헤란로 152',
    address: '서울특별시 강남구 테헤란로 152',
    buildingName: '강남파이낸스센터',
    bdMgtSn: '1168010100107370000000001',
  },
  {
    id: 'pangyo-235',
    kind: 'ADDRESS',
    name: '경기 성남시 분당구 판교역로 235',
    detail: '경기 성남시 분당구 삼평동 681',
    label: '판교역로 235',
    address: '경기도 성남시 분당구 판교역로 235',
    buildingName: null,
    bdMgtSn: '4113511000106810000000001',
  },
];

export function searchPlaces(query: string, tab: PlaceTab): Promise<Place[]> {
  const keyword = query.trim().replace(/\s+/g, '');
  const results = MOCK_PLACES.filter((place) => {
    if (tab === 'SUBWAY' && place.kind !== 'SUBWAY') return false;
    if (tab === 'ADDRESS' && place.kind !== 'ADDRESS') return false;
    const text = `${place.name}${place.detail}`.replace(/\s+/g, '');
    return keyword.length > 0 && text.includes(keyword);
  });
  return mockDelay(results, 200);
}
