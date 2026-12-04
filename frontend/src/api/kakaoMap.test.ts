import { addressToCoord } from './kakaoMap.ts';

// SDK는 한 번만 불러오므로 가짜 카카오 하나를 두고 응답 상태만 바꾼다
let status: 'OK' | 'ZERO_RESULT' | 'ERROR' = 'OK';

beforeAll(() => {
  vi.stubEnv('VITE_KAKAO_MAP_APP_KEY', 'test-key');
  window.kakao = {
    maps: {
      load: (callback) => callback(),
      services: {
        Geocoder: class {
          addressSearch(
            _address: string,
            callback: (r: { x: string; y: string }[], s: typeof status) => void,
          ) {
            callback(
              status === 'OK' ? [{ x: '127.0364', y: '37.5003' }] : [],
              status,
            );
          }
        },
      },
    },
  };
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
  it('찾으면 위도, 경도를 숫자로 돌려준다', async () => {
    status = 'OK';
    await expect(addressToCoord('테헤란로 152')).resolves.toEqual({
      lat: 37.5003,
      lng: 127.0364,
    });
  });

  it('맞는 주소가 없으면 null, 카카오 오류는 예외로 올린다', async () => {
    status = 'ZERO_RESULT';
    await expect(addressToCoord('없는 주소')).resolves.toBeNull();
    status = 'ERROR';
    await expect(addressToCoord('테헤란로 152')).rejects.toThrow();
  });
});
