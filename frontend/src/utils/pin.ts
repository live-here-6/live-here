import type { HouseLocation } from '../api/address.ts';
import type {
  GeocoderResult,
  KakaoJibun,
  KakaoMaps,
  KakaoPlaceResult,
  KakaoRegion,
} from '../api/kakaoMap.ts';

// B1P 위치 찍기: 지도 검색과, 핀 좌표를 집 위치로 바꾸는 일

// 검색어를 넣지 않고 열었을 때 보여 줄 곳 (서울시청)
export const DEFAULT_CENTER = { lat: 37.5666, lng: 126.9784 };

export interface MapTarget {
  lat: number;
  lng: number;
  // 동처럼 넓은 지역이면 true. "동은 넓어서 핀이 필요해요"를 보여 준다
  isRegion: boolean;
}

// 콜백 API를 Promise로 바꾼다. 결과가 없으면 빈 목록, 오류면 reject
function call<T>(
  run: (done: (result: T[], status: string) => void) => void,
): Promise<T[]> {
  return new Promise((resolve, reject) => {
    run((result, status) => {
      if (status === 'OK') resolve(result);
      else if (status === 'ZERO_RESULT') resolve([]);
      else reject(new Error('카카오 지도 검색에 실패했어요'));
    });
  });
}

// 주소(동 이름 포함)로 먼저 찾고, 없으면 장소 이름(역, 건물)으로 찾는다
export async function searchMapTarget(
  maps: KakaoMaps,
  query: string,
): Promise<MapTarget | null> {
  const keyword = query.trim();
  if (!keyword) return null;
  const geocoder = new maps.services.Geocoder();
  const addresses = await call<GeocoderResult>((done) =>
    geocoder.addressSearch(keyword, done),
  );
  const address = addresses[0];
  if (address) {
    return {
      lat: Number(address.y),
      lng: Number(address.x),
      isRegion: address.address_type === 'REGION',
    };
  }
  const places = new maps.services.Places();
  const [place] = await call<KakaoPlaceResult>((done) =>
    places.keywordSearch(keyword, done),
  );
  return place
    ? { lat: Number(place.y), lng: Number(place.x), isRegion: false }
    : null;
}

// 핀 좌표의 법정동과 지번을 찾아 집 위치로 만든다
export async function locatePin(
  maps: KakaoMaps,
  lat: number,
  lng: number,
): Promise<HouseLocation | null> {
  const geocoder = new maps.services.Geocoder();
  const [regions, jibuns] = await Promise.all([
    call<KakaoRegion>((done) => geocoder.coord2RegionCode(lng, lat, done)),
    call<KakaoJibun>((done) => geocoder.coord2Address(lng, lat, done)),
  ]);
  return toPinLocation(lat, lng, regions, jibuns[0] ?? null);
}

// 법정동(B)이 없으면 핀 위치로 쓸 수 없다 (바다, 국외 등)
export function toPinLocation(
  lat: number,
  lng: number,
  regions: KakaoRegion[],
  jibun: KakaoJibun | null,
): HouseLocation | null {
  const region = regions.find((item) => item.region_type === 'B');
  const dongName = region?.region_3depth_name || region?.region_2depth_name;
  if (!region || !dongName) return null;

  // 행안부 주소가 없으므로 bdMgtSn은 null. 주소는 카카오 지번 주소, 없으면 동까지만 적는다.
  // 핀은 대략적인 위치라 화면에는 "봉천동 일대"로 보여 준다 (houseName)
  const area = [region.region_1depth_name, region.region_2depth_name, dongName]
    .filter(Boolean)
    .join(' ');
  return {
    address: jibun?.address?.address_name ?? area,
    buildingName: null,
    bdMgtSn: null,
    lat,
    lng,
    dongName,
  };
}
