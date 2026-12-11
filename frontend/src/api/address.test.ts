import { isSeoulAddress, locateAddress } from './address.ts';
import { addressToCoord } from './kakaoMap.ts';

vi.mock('./kakaoMap.ts', () => ({ addressToCoord: vi.fn() }));

const STATION = {
  address: '서울특별시 광진구 군자역5호선승강장 1 (중곡동)',
  jibunAddress: '서울특별시 광진구 중곡동 661',
  buildingName: null,
  bdMgtSn: '1121510100106610000000001',
};
const COORD = { lat: 37.55, lng: 127.08, dongName: '중곡동' };

describe('locateAddress', () => {
  beforeEach(() => vi.mocked(addressToCoord).mockReset());

  it('도로명으로 찾으면 지번은 묻지 않는다', async () => {
    vi.mocked(addressToCoord).mockResolvedValueOnce(COORD);
    expect(await locateAddress(STATION)).toEqual({
      ...COORD,
      address: STATION.address,
    });
    expect(addressToCoord).toHaveBeenCalledTimes(1);
  });

  // 카카오는 "군자역5호선승강장 1"을 몰라도 "중곡동 661"은 안다 (12/10 livehere.site에서 확인)
  it('도로명으로 못 찾으면 지번으로 찾고, 찾은 지번을 주소로 돌려준다', async () => {
    vi.mocked(addressToCoord)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(COORD);
    expect(await locateAddress(STATION)).toEqual({
      ...COORD,
      address: STATION.jibunAddress,
    });
    expect(addressToCoord).toHaveBeenLastCalledWith(STATION.jibunAddress);
  });

  it('둘 다 못 찾거나 지번이 없으면 null', async () => {
    vi.mocked(addressToCoord).mockResolvedValue(null);
    expect(await locateAddress(STATION)).toBeNull();
    expect(await locateAddress({ ...STATION, jibunAddress: null })).toBeNull();
  });
});

// 실거래가와 건물 좌표가 서울만 있어서 집은 서울 주소만 고를 수 있다
describe('isSeoulAddress', () => {
  it('서울특별시로 시작하는 주소만 서울로 본다', () => {
    expect(isSeoulAddress(STATION.address)).toBe(true);
    expect(isSeoulAddress('경기도 성남시 분당구 판교역로 166')).toBe(false);
    expect(isSeoulAddress('인천광역시 서구 서울대로 1')).toBe(false);
  });
});
