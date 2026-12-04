import type { KakaoMaps, KakaoRegion } from './kakaoMap.ts';
import { searchMapTarget, toPinLocation } from './pin.ts';

const regions: KakaoRegion[] = [
  {
    region_type: 'H',
    region_1depth_name: '서울특별시',
    region_2depth_name: '관악구',
    region_3depth_name: '성현동',
  },
  {
    region_type: 'B',
    region_1depth_name: '서울특별시',
    region_2depth_name: '관악구',
    region_3depth_name: '봉천동',
  },
];

const jibun = (main: string, sub: string) => ({
  address: {
    address_name: `서울 관악구 봉천동 ${main}-${sub}`,
    region_3depth_name: '봉천동',
    main_address_no: main,
    sub_address_no: sub,
  },
});

describe('핀 좌표를 집 위치로 (B1P)', () => {
  it('법정동과 지번으로 만든다 (행정동은 쓰지 않는다)', () => {
    expect(
      toPinLocation(37.4812, 126.9416, regions, jibun('123', '45')),
    ).toEqual({
      id: 'pin-37.481200-126.941600',
      source: 'PIN',
      name: '봉천동 일대 (지도에서 찍음)',
      detail: '서울특별시 관악구 봉천동',
      placeName: '봉천동 123-45',
      dongName: '봉천동',
      lat: 37.4812,
      lng: 126.9416,
    });
  });

  it('부번이 없으면 본번만, 지번이 없으면 동 일대', () => {
    expect(
      toPinLocation(37.48, 126.94, regions, jibun('737', '0'))?.placeName,
    ).toBe('봉천동 737');
    expect(toPinLocation(37.48, 126.94, regions, null)?.placeName).toBe(
      '봉천동 일대',
    );
  });

  it('법정동을 못 찾으면(바다 등) 쓸 수 없다', () => {
    expect(toPinLocation(37.4, 126.5, [], null)).toBeNull();
  });
});

describe('지도 검색', () => {
  const Status = { OK: 'OK', ZERO_RESULT: 'ZERO_RESULT', ERROR: 'ERROR' };
  const fakeMaps = (
    addresses: { address_type: string; x: string; y: string }[],
    places: { x: string; y: string }[],
  ) =>
    ({
      services: {
        Status,
        Geocoder: class {
          addressSearch(_: string, done: (r: unknown[], s: string) => void) {
            done(addresses, addresses.length ? 'OK' : 'ZERO_RESULT');
          }
        },
        Places: class {
          keywordSearch(_: string, done: (r: unknown[], s: string) => void) {
            done(places, places.length ? 'OK' : 'ZERO_RESULT');
          }
        },
      },
    }) as unknown as KakaoMaps;

  it('동 이름이면 넓은 지역으로 알려 준다', async () => {
    const maps = fakeMaps(
      [{ address_type: 'REGION', x: '126.95', y: '37.48' }],
      [],
    );
    expect(await searchMapTarget(maps, '봉천동')).toEqual({
      lat: 37.48,
      lng: 126.95,
      isRegion: true,
    });
  });

  it('주소가 없으면 장소 이름으로 찾고, 둘 다 없으면 null', async () => {
    expect(
      await searchMapTarget(
        fakeMaps([], [{ x: '126.95', y: '37.48' }]),
        '서울대입구역',
      ),
    ).toEqual({ lat: 37.48, lng: 126.95, isRegion: false });
    expect(await searchMapTarget(fakeMaps([], []), '없는곳')).toBeNull();
    expect(await searchMapTarget(fakeMaps([], []), '  ')).toBeNull();
  });
});
