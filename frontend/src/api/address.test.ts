import { locateAddress } from './address.ts';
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
