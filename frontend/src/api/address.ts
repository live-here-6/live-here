import { mockDelay } from './mock.ts';

// 집 위치 (B1 검색 결과나 B1P 지도에서 찍은 핀). 기준점 좌표 한 점과, 저장할 때 쓰는 지번 주소, 법정동 이름
export interface HouseLocation {
  id: string;
  source: 'ADDRESS' | 'BUILDING' | 'PIN';
  // 목록 제목 (예: 봉천동 123-45, 관악 푸르지오)
  name: string;
  // 목록 설명 (예: 서울 관악구 봉천로 123)
  detail: string;
  // 지번 주소 (API 명세 placeName)
  placeName: string;
  // 법정동 이름 (API 명세 dongName)
  dongName: string;
  lat: number;
  lng: number;
}

// 검색 방식(카카오 JavaScript SDK를 프론트에서 쓸지, 백엔드 geo API를 거칠지)이 정해지기 전이라
// 지금은 가짜 데이터로만 찾는다 (이슈 #50 확인 필요 2)
const MOCK_LOCATIONS: HouseLocation[] = [
  {
    id: 'bongcheon-123-45',
    source: 'ADDRESS',
    name: '봉천동 123-45',
    detail: '서울 관악구 봉천로 123',
    placeName: '봉천동 123-45',
    dongName: '봉천동',
    lat: 37.4812,
    lng: 126.9416,
  },
  {
    id: 'bongcheon-gwanak-prugio',
    source: 'BUILDING',
    name: '관악 푸르지오',
    detail: '서울 관악구 봉천동 1714',
    placeName: '봉천동 1714',
    dongName: '봉천동',
    lat: 37.4836,
    lng: 126.9472,
  },
  {
    id: 'sillim-1420-3',
    source: 'ADDRESS',
    name: '신림동 1420-3',
    detail: '서울 관악구 신림로 59',
    placeName: '신림동 1420-3',
    dongName: '신림동',
    lat: 37.4697,
    lng: 126.9364,
  },
  {
    id: 'yeoksam-737',
    source: 'BUILDING',
    name: '역삼 오피스텔',
    detail: '서울 강남구 역삼동 737',
    placeName: '역삼동 737',
    dongName: '역삼동',
    lat: 37.5003,
    lng: 127.0364,
  },
  {
    id: 'seogyo-395-10',
    source: 'ADDRESS',
    name: '서교동 395-10',
    detail: '서울 마포구 와우산로 94',
    placeName: '서교동 395-10',
    dongName: '서교동',
    lat: 37.5519,
    lng: 126.9227,
  },
];

export function searchHouseLocations(query: string): Promise<HouseLocation[]> {
  const keyword = query.trim().replace(/\s+/g, '');
  const results = MOCK_LOCATIONS.filter((location) => {
    const text = `${location.name}${location.detail}`.replace(/\s+/g, '');
    return keyword.length > 0 && text.includes(keyword);
  });
  return mockDelay(results, 200);
}
