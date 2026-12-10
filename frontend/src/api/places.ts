import { request } from './client.ts';
import type { AddressSearchResult } from './criteria.ts';
import { mockDelay, USE_MOCK } from './mock.ts';

// A1 회사 위치 검색 (API 명세 GET /api/workplace-candidates). 건물명, 도로명·지번 주소로만 찾는다.
// 회사 이름 검색은 정식 출시 때 다시 본다 (카카오 장소 결과를 행안부로 넘기지 않기 위해)
const MOCK_PLACES: AddressSearchResult[] = [
  {
    address: '서울특별시 강남구 테헤란로 152 (역삼동)',
    buildingName: '강남파이낸스센터',
    bdMgtSn: '1168010100107370000000001',
  },
  {
    address: '서울특별시 관악구 관악로 1 (신림동)',
    buildingName: '서울대학교',
    bdMgtSn: '1162010200100000005000001',
  },
  {
    address: '경기도 성남시 분당구 판교역로 235 (삼평동)',
    buildingName: null,
    bdMgtSn: '4113511000106810000000001',
  },
];

export function searchPlaces(query: string): Promise<AddressSearchResult[]> {
  if (USE_MOCK) {
    const keyword = query.replace(/\s+/g, '');
    const results = MOCK_PLACES.filter((place) =>
      `${place.buildingName ?? ''}${place.address}`
        .replace(/\s+/g, '')
        .includes(keyword),
    );
    return mockDelay(results, 200);
  }
  return request<AddressSearchResult[]>(
    `/api/workplace-candidates?query=${encodeURIComponent(query)}`,
  );
}
