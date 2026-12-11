// 카카오 지도 JavaScript SDK (지도와 services 라이브러리). 키는 .env.local의 VITE_KAKAO_MAP_APP_KEY,
// 카카오 개발자 콘솔에 등록한 웹 도메인에서만 동작한다. 결과는 화면에서만 쓰고 저장하지 않는다 (카카오 정책).
// B1 주소 → 좌표 변환, B1P 지도에서 위치 찍기, C1 주변 거래 지도가 같은 SDK를 쓴다. 쓰는 기능만 타입으로 적는다

type GeocoderStatus = 'OK' | 'ZERO_RESULT' | 'ERROR';
type Callback<T> = (result: T[], status: GeocoderStatus) => void;

// 주소 검색 결과. 지번(address)과 도로명(road_address) 중 없는 쪽은 null. region_3depth_name은 법정동.
// address_type이 REGION이면 동처럼 넓은 지역이다 (B1P 검색 안내)
export interface GeocoderResult {
  x: string;
  y: string;
  address_type?: 'REGION' | 'ROAD' | 'REGION_ADDR' | 'ROAD_ADDR';
  address: { region_3depth_name: string } | null;
  road_address: {
    region_3depth_name: string;
    road_name?: string;
    main_building_no?: string;
    sub_building_no?: string;
  } | null;
}

// 좌표 → 행정구역. region_type B가 법정동, H가 행정동
export interface KakaoRegion {
  region_type: 'B' | 'H';
  region_1depth_name: string;
  region_2depth_name: string;
  region_3depth_name: string;
}

// 장소 이름(역, 건물) 검색 결과
export interface KakaoPlaceResult {
  place_name: string;
  x: string;
  y: string;
}

export interface KakaoLatLng {
  getLat(): number;
  getLng(): number;
}

export interface KakaoMap {
  getCenter(): KakaoLatLng;
  setCenter(latLng: KakaoLatLng): void;
  panTo(latLng: KakaoLatLng | KakaoLatLngBounds, padding?: number): void;
  panBy(dx: number, dy: number): void;
  setLevel(
    level: number,
    options?: {
      animate?: boolean | { duration: number };
      anchor?: KakaoLatLng;
    },
  ): void;
  getLevel(): number;
  setMaxLevel(level: number): void;
  // 영역이 화면에 다 들어오도록 확대 수준과 중심을 맞춘다. 여백은 위, 오른쪽, 아래, 왼쪽 px
  setBounds(
    bounds: KakaoLatLngBounds,
    paddingTop?: number,
    paddingRight?: number,
    paddingBottom?: number,
    paddingLeft?: number,
  ): void;
  getProjection(): {
    containerPointFromCoords(latLng: KakaoLatLng): { x: number; y: number };
  };
  relayout(): void;
}

export interface KakaoCircle {
  setPosition(latLng: KakaoLatLng): void;
  setMap(map: KakaoMap | null): void;
}

export interface KakaoLatLngBounds {
  extend(point: KakaoLatLng): void;
}

// 지도 위에 띄우는 HTML (C1 가격표)
export interface KakaoCustomOverlay {
  setMap(map: KakaoMap | null): void;
  setZIndex(zIndex: number): void;
}

export interface KakaoMaps {
  LatLngBounds: new () => KakaoLatLngBounds;
  load: (callback: () => void) => void;
  LatLng: new (lat: number, lng: number) => KakaoLatLng;
  Map: new (
    container: HTMLElement,
    options: { center: KakaoLatLng; level: number },
  ) => KakaoMap;
  Circle: new (options: {
    center: KakaoLatLng;
    radius: number;
    strokeWeight: number;
    strokeColor: string;
    strokeOpacity: number;
    strokeStyle: string;
    fillColor: string;
    fillOpacity: number;
  }) => KakaoCircle;
  CustomOverlay: new (options: {
    position: KakaoLatLng;
    content: HTMLElement;
    // 0이면 왼쪽(위), 1이면 오른쪽(아래)이 position에 온다
    xAnchor?: number;
    yAnchor?: number;
    zIndex?: number;
    clickable?: boolean;
  }) => KakaoCustomOverlay;
  event: {
    addListener(target: KakaoMap, type: string, handler: () => void): void;
    removeListener(target: KakaoMap, type: string, handler: () => void): void;
  };
  services: {
    Geocoder: new () => {
      addressSearch: (
        address: string,
        callback: Callback<GeocoderResult>,
      ) => void;
      coord2RegionCode: (
        lng: number,
        lat: number,
        callback: Callback<KakaoRegion>,
      ) => void;
    };
    Places: new () => {
      keywordSearch: (
        query: string,
        callback: Callback<KakaoPlaceResult>,
      ) => void;
    };
  };
}

declare global {
  interface Window {
    kakao?: { maps: KakaoMaps };
  }
}

export interface Geocoded {
  lat: number;
  lng: number;
  // 결과 제목에 쓰는 법정동 이름 (예: 봉천동). 모르면 빈 문자열
  dongName: string;
}

let loading: Promise<KakaoMaps> | null = null;

// SDK 스크립트는 처음 쓸 때 한 번만 붙인다. 실패하면 다음 호출에서 다시 시도한다
export function loadKakaoMaps(): Promise<KakaoMaps> {
  if (loading) return loading;
  loading = new Promise<KakaoMaps>((resolve, reject) => {
    const key = import.meta.env.VITE_KAKAO_MAP_APP_KEY;
    if (!key) {
      reject(new Error('VITE_KAKAO_MAP_APP_KEY가 비어 있어요'));
      return;
    }
    const script = document.createElement('script');
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(key)}&libraries=services&autoload=false`;
    script.onload = () => {
      const maps = window.kakao?.maps;
      if (!maps) {
        reject(new Error('카카오 지도 SDK를 불러오지 못했어요'));
        return;
      }
      maps.load(() => resolve(maps));
    };
    script.onerror = () =>
      reject(new Error('카카오 지도 SDK를 불러오지 못했어요'));
    document.head.append(script);
  }).catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}

// 주소 검색 첫 결과. 맞는 주소가 없으면 null, SDK나 카카오 오류는 예외 (결과 없음으로 숨기지 않는다)
async function searchAddress(address: string): Promise<GeocoderResult | null> {
  const maps = await loadKakaoMaps();
  return new Promise((resolve, reject) => {
    new maps.services.Geocoder().addressSearch(address, (result, status) => {
      if (status === 'OK' && result.length > 0) resolve(result[0]);
      else if (status === 'ZERO_RESULT') resolve(null);
      else reject(new Error('카카오 주소 변환 오류'));
    });
  });
}

// 주소 → 좌표와 법정동
export async function addressToCoord(
  address: string,
): Promise<Geocoded | null> {
  const first = await searchAddress(address);
  return (
    first && {
      lat: Number(first.y),
      lng: Number(first.x),
      dongName:
        first.address?.region_3depth_name ??
        first.road_address?.region_3depth_name ??
        '',
    }
  );
}

// 주변 거래 주소 → 좌표와 짧은 도로명 (예: 퇴계로10길 20-14). 같은 검색 한 번으로 둘 다 얻는다.
// 도로명은 거래 목록에 보여 주기만 하고 저장하거나 서버로 보내지 않는다
export async function dealLocation(
  address: string,
): Promise<{ lat: number; lng: number; roadAddress?: string } | null> {
  const first = await searchAddress(address);
  if (!first) return null;
  const road = first.road_address;
  return {
    lat: Number(first.y),
    lng: Number(first.x),
    roadAddress: road?.road_name
      ? `${road.road_name} ${road.main_building_no ?? ''}${road.sub_building_no ? `-${road.sub_building_no}` : ''}`.trim()
      : undefined,
  };
}
