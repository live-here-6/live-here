import { describe, expect, it } from 'vitest';
import { clampMapCenter } from './mapPanLimit.ts';

const home = { lat: 37.556, lng: 126.91 };
describe('지도 이동 범위', () => {
  it('반경 안 이동과 거래 위치로의 확대는 유지한다', () => {
    const target = { lat: home.lat + 0.002, lng: home.lng - 0.003 };
    expect(clampMapCenter(target, home, 500)).toEqual(target);
  });
  it.each([
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [-1, -1],
  ])('방향 %s, %s에서 경계를 넘지 않는다', (north, east) => {
    const limited = clampMapCenter(
      { lat: home.lat + north, lng: home.lng + east },
      home,
      500,
    );
    expect(Math.abs(limited.lat - home.lat) * 111320).toBeLessThanOrEqual(
      700.001,
    );
    expect(
      Math.abs(limited.lng - home.lng) *
        111320 *
        Math.cos((home.lat * Math.PI) / 180),
    ).toBeLessThanOrEqual(700.001);
    expect(clampMapCenter(limited, home, 500)).toEqual(limited);
  });
  it('1km 조회도 반경 바깥 200m 여유를 유지한다', () => {
    const limited = clampMapCenter(
      { lat: home.lat + 1, lng: home.lng },
      home,
      1000,
    );
    expect((limited.lat - home.lat) * 111320).toBeCloseTo(1200);
  });
});
