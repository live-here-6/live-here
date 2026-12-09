import {
  addressToCoord,
  dealLocation,
  type GeocoderResult,
} from './kakaoMap.ts';

// SDK는 한 번만 불러오므로 가짜 카카오 하나를 두고 응답 상태만 바꾼다
let status: 'OK' | 'ZERO_RESULT' | 'ERROR' = 'OK';

beforeAll(() => {
  vi.stubEnv('VITE_KAKAO_MAP_APP_KEY', 'test-key');
  // 주소 검색만 쓰므로 Geocoder.addressSearch만 흉내 낸다
  window.kakao = {
    maps: {
      load: (callback: () => void) => callback(),
      services: {
        Geocoder: class {
          addressSearch(
            _address: string,
            callback: (r: GeocoderResult[], s: typeof status) => void,
          ) {
            callback(
              status === 'OK'
                ? [
                    {
                      x: '127.0364',
                      y: '37.5003',
                      address: { region_3depth_name: '역삼동' },
                      road_address: {
                        region_3depth_name: '역삼동',
                        road_name: '테헤란로',
                        main_building_no: '152',
                        sub_building_no: '',
                      },
                    },
                  ]
                : [],
              status,
            );
          }
        },
      },
    },
  } as unknown as Window['kakao'];
  // 스크립트를 붙이면 바로 로드된 것으로 본다
  vi.spyOn(document.head, 'append').mockImplementation((node) => {
    (node as HTMLScriptElement).onload?.(new Event('load'));
  });
});

afterAll(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('addressToCoord', () => {
  it('찾으면 위도, 경도를 숫자로, 법정동 이름과 함께 돌려준다', async () => {
    status = 'OK';
    await expect(addressToCoord('테헤란로 152')).resolves.toEqual({
      lat: 37.5003,
      lng: 127.0364,
      dongName: '역삼동',
    });
  });

  it('맞는 주소가 없으면 null, 카카오 오류는 예외로 올린다', async () => {
    status = 'ZERO_RESULT';
    await expect(addressToCoord('없는 주소')).resolves.toBeNull();
    status = 'ERROR';
    await expect(addressToCoord('테헤란로 152')).rejects.toThrow();
  });
});

describe('dealLocation', () => {
  it('같은 검색 결과에서 좌표와 짧은 도로명을 함께 돌려준다', async () => {
    status = 'OK';
    await expect(dealLocation('역삼동 737')).resolves.toEqual({
      lat: 37.5003,
      lng: 127.0364,
      roadAddress: '테헤란로 152',
    });
  });
});
