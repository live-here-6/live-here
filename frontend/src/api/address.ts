import { request } from './client.ts';
import type { Workplace } from './criteria.ts';
import { addressToCoord } from './kakaoMap.ts';
import { mockDelay, USE_MOCK } from './mock.ts';

// 행안부에서 고른 집 주소 (회사 위치 검색과 같은 모양)
export type HouseAddress = Workplace;

// B1에서 고른 집. 좌표는 카카오로 그때만 바꾼 값이라 화면과 평가 요청에만 쓰고 저장하지 않는다.
// B1P 지도에서 찍은 핀이면 행안부 주소가 없어 bdMgtSn이 null이다
export interface HouseLocation extends Omit<HouseAddress, 'bdMgtSn'> {
  bdMgtSn: string | null;
  lat: number;
  lng: number;
  // 법정동 이름 (결과 제목 "봉천동 빌라 24㎡")
  dongName: string;
}

// mock 주소는 모두 행안부 주소라 bdMgtSn이 있다
const MOCK_LOCATIONS: (HouseAddress &
  Pick<HouseLocation, 'lat' | 'lng' | 'dongName'>)[] = [
  {
    address: '서울특별시 관악구 봉천로 123 (봉천동)',
    buildingName: '관악 푸르지오',
    bdMgtSn: '1162010100117140000000001',
    lat: 37.4836,
    lng: 126.9472,
    dongName: '봉천동',
  },
  {
    address: '서울특별시 관악구 신림로 59 (신림동)',
    buildingName: null,
    bdMgtSn: '1162010200114200003000001',
    lat: 37.4697,
    lng: 126.9364,
    dongName: '신림동',
  },
  {
    address: '서울특별시 강남구 테헤란로 152 (역삼동)',
    buildingName: '역삼 오피스텔',
    bdMgtSn: '1168010100107370000000001',
    lat: 37.5003,
    lng: 127.0364,
    dongName: '역삼동',
  },
  {
    address: '서울특별시 마포구 와우산로 94 (서교동)',
    buildingName: null,
    bdMgtSn: '1144012000103950010000001',
    lat: 37.5519,
    lng: 126.9227,
    dongName: '서교동',
  },
];

// 건물명이나 도로명·지번 주소로 행안부 주소를 찾는다. 회사 위치 검색 API를 같이 쓴다.
// 카카오 장소 검색 결과는 행안부로 넘기지 않는다
export function searchHouseAddresses(query: string): Promise<HouseAddress[]> {
  if (USE_MOCK) {
    const keyword = query.replace(/\s+/g, '');
    const results = MOCK_LOCATIONS.filter((location) =>
      `${location.buildingName ?? ''}${location.address}`
        .replace(/\s+/g, '')
        .includes(keyword),
    ).map(({ address, buildingName, bdMgtSn }) => ({
      address,
      buildingName,
      bdMgtSn,
    }));
    return mockDelay(results, 200);
  }
  return request<HouseAddress[]>(
    `/api/workplace-candidates?query=${encodeURIComponent(query)}`,
  );
}

// 고른 주소의 좌표를 카카오 주소 검색으로 구한다. 못 찾으면 null
export async function locateHouse(
  house: HouseAddress,
): Promise<HouseLocation | null> {
  if (USE_MOCK) {
    const found = MOCK_LOCATIONS.find((l) => l.bdMgtSn === house.bdMgtSn);
    return mockDelay(
      found
        ? { ...house, lat: found.lat, lng: found.lng, dongName: found.dongName }
        : null,
      100,
    );
  }
  const coord = await addressToCoord(house.address);
  return coord && { ...house, ...coord };
}

// 지도에서 찍은 핀인지 (행안부 주소 없이 좌표와 법정동만 있다)
export const isPinned = (location: HouseLocation) => location.bdMgtSn === null;

// 목록과 입력 칸에 보이는 이름. 핀은 대략적인 위치라 동 일대로 보여 준다
export const houseName = (house: HouseAddress | HouseLocation) =>
  'dongName' in house && house.bdMgtSn === null
    ? `${house.dongName} 일대 (지도에서 찍음)`
    : (house.buildingName ?? house.address);

// 핀으로 평가한 집을 저장할 때 고르는 행안부 주소 (GET /api/address-candidates, #79).
// 서버가 핀이 놓인 필지의 건물을 찾아 준다. 카카오 좌표와 지번은 화면에 남기거나 저장하지 않는다
export interface AddressCandidate {
  roadAddress: string | null;
  jibunAddress: string | null;
  buildingName: string | null;
  bdMgtSn: string;
}

// 저장할 주소는 도로명, 없으면 지번 (백엔드 AddressCandidate 설명)
export const candidateAddress = (candidate: AddressCandidate) =>
  candidate.roadAddress ?? candidate.jibunAddress ?? '';

export function getAddressCandidates(
  lat: number,
  lng: number,
): Promise<AddressCandidate[]> {
  if (USE_MOCK) {
    // 핀 근처 두 곳이 나온다고 가정한다
    const results = MOCK_LOCATIONS.slice(0, 2).map(
      ({ address, buildingName, bdMgtSn }) => ({
        roadAddress: address,
        jibunAddress: null,
        buildingName,
        bdMgtSn,
      }),
    );
    return mockDelay(results, 300);
  }
  return request<AddressCandidate[]>(
    `/api/address-candidates?lat=${lat}&lng=${lng}`,
  );
}
