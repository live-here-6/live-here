// 카카오 지도 JavaScript SDK (services 라이브러리). 키는 .env.local의 VITE_KAKAO_MAP_APP_KEY,
// 카카오 개발자 콘솔에 등록한 웹 도메인에서만 동작한다. 결과는 화면에서만 쓰고 저장하지 않는다 (카카오 정책)

type GeocoderStatus = 'OK' | 'ZERO_RESULT' | 'ERROR';

// 지번(address)과 도로명(road_address) 중 없는 쪽은 null. region_3depth_name은 법정동
export interface GeocoderResult {
  x: string;
  y: string;
  address: { region_3depth_name: string } | null;
  road_address: { region_3depth_name: string } | null;
}

interface KakaoMaps {
  load: (callback: () => void) => void;
  services: {
    Geocoder: new () => {
      addressSearch: (
        address: string,
        callback: (result: GeocoderResult[], status: GeocoderStatus) => void,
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

// 주소 → 좌표와 법정동. 맞는 주소가 없으면 null, SDK나 카카오 오류는 예외 (결과 없음으로 숨기지 않는다)
export async function addressToCoord(
  address: string,
): Promise<Geocoded | null> {
  const maps = await loadKakaoMaps();
  return new Promise((resolve, reject) => {
    new maps.services.Geocoder().addressSearch(address, (result, status) => {
      if (status === 'OK' && result.length > 0) {
        const [first] = result;
        resolve({
          lat: Number(first.y),
          lng: Number(first.x),
          dongName:
            first.address?.region_3depth_name ??
            first.road_address?.region_3depth_name ??
            '',
        });
      } else if (status === 'ZERO_RESULT') {
        resolve(null);
      } else {
        reject(new Error('카카오 주소 변환 오류'));
      }
    });
  });
}
