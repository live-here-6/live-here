// 카카오 지도 JavaScript SDK 불러오기 (B1P 위치 찍기, 이후 C1 주변 가격).
// 키는 frontend/.env.local 의 VITE_KAKAO_MAP_APP_KEY. 카카오 디벨로퍼스에 등록한 도메인에서만 동작한다

// 쓰는 기능만 타입으로 적는다 (공식 타입 패키지가 없음)
export interface KakaoLatLng {
  getLat(): number;
  getLng(): number;
}

export interface KakaoMap {
  getCenter(): KakaoLatLng;
  setCenter(latLng: KakaoLatLng): void;
  setLevel(level: number): void;
  relayout(): void;
}

export interface KakaoCircle {
  setPosition(latLng: KakaoLatLng): void;
  setMap(map: KakaoMap | null): void;
}

// 좌표 → 행정구역. region_type B가 법정동, H가 행정동
export interface KakaoRegion {
  region_type: 'B' | 'H';
  region_1depth_name: string;
  region_2depth_name: string;
  region_3depth_name: string;
}

// 좌표 → 지번 주소 (도로명은 쓰지 않는다)
export interface KakaoJibun {
  address: {
    address_name: string;
    region_3depth_name: string;
    main_address_no: string;
    sub_address_no: string;
  } | null;
}

// 주소 검색 결과. REGION이면 동처럼 넓은 지역이다
export interface KakaoAddressResult {
  address_name: string;
  address_type: 'REGION' | 'ROAD' | 'REGION_ADDR' | 'ROAD_ADDR';
  x: string;
  y: string;
}

export interface KakaoPlaceResult {
  place_name: string;
  x: string;
  y: string;
}

type Callback<T> = (result: T[], status: string) => void;

export interface KakaoGeocoder {
  coord2RegionCode(
    lng: number,
    lat: number,
    callback: Callback<KakaoRegion>,
  ): void;
  coord2Address(lng: number, lat: number, callback: Callback<KakaoJibun>): void;
  addressSearch(query: string, callback: Callback<KakaoAddressResult>): void;
}

export interface KakaoPlaces {
  keywordSearch(query: string, callback: Callback<KakaoPlaceResult>): void;
}

export interface KakaoMaps {
  load(callback: () => void): void;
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
  event: {
    addListener(target: KakaoMap, type: string, handler: () => void): void;
  };
  services: {
    Geocoder: new () => KakaoGeocoder;
    Places: new () => KakaoPlaces;
    Status: { OK: string; ZERO_RESULT: string; ERROR: string };
  };
}

declare global {
  interface Window {
    kakao?: { maps: KakaoMaps };
  }
}

const SDK_URL = 'https://dapi.kakao.com/v2/maps/sdk.js';

let loading: Promise<KakaoMaps> | null = null;

// 한 번만 불러온다. 실패하면 다음 호출에서 다시 시도할 수 있게 비운다
export function loadKakaoMaps(): Promise<KakaoMaps> {
  if (loading) return loading;
  const appKey = import.meta.env.VITE_KAKAO_MAP_APP_KEY;
  if (!appKey) {
    return Promise.reject(new Error('VITE_KAKAO_MAP_APP_KEY가 없어요'));
  }

  loading = new Promise<KakaoMaps>((resolve, reject) => {
    const script = document.createElement('script');
    const params = new URLSearchParams({
      appkey: appKey,
      autoload: 'false',
      libraries: 'services',
    });
    script.src = `${SDK_URL}?${params}`;
    script.async = true;
    script.onload = () => {
      const maps = window.kakao?.maps;
      if (!maps) {
        reject(new Error('카카오 지도를 불러오지 못했어요'));
        return;
      }
      maps.load(() => resolve(maps));
    };
    script.onerror = () => reject(new Error('카카오 지도를 불러오지 못했어요'));
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}
