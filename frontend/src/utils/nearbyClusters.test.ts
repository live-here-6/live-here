import { describe, expect, it } from 'vitest';
import type { ComparedDeal } from '../api/evaluation.ts';
import {
  aloneLevel,
  screenClusters,
  splitLevel,
  type ProjectedGroup,
} from './nearbyClusters.ts';
const point = (address: string, x: number, count = 2): ProjectedGroup => ({
  group: {
    address,
    deals: Array.from({ length: count }, () => ({ address }) as ComparedDeal),
  },
  lat: 37,
  lng: 127 + x / 100000,
  x,
  y: 100,
});
describe('화면 거리 거래 묶음', () => {
  it('화면 거리로 합산하고 확대하면 같은 주소 단위로 나뉜다', () => {
    const points = [point('A', 0, 3), point('B', 40, 2)];
    expect(screenClusters(points).map((c) => c.count)).toEqual([5]);
    expect(
      screenClusters(points.map((p) => ({ ...p, x: p.x * 4 }))).map(
        (c) => c.count,
      ),
    ).toEqual([3, 2]);
  });
  it('지도 이동이나 입력 순서에 따라 묶음이 바뀌지 않는다', () => {
    const points = [point('A', 0), point('B', 40), point('C', 200)];
    const ids = (ps: ProjectedGroup[]) =>
      screenClusters(ps).map((c) => [c.id, c.count]);
    expect(
      ids(points.map((p) => ({ ...p, x: p.x - 165, y: p.y + 77 })).reverse()),
    ).toEqual(ids(points));
  });
  it('대표 주소가 빠지면 위치와 id를 갱신한다', () => {
    const points = [point('A', 0), point('B', 40)];
    expect(screenClusters(points.slice(1))[0].id).not.toBe(
      screenClusters(points)[0].id,
    );
    expect(screenClusters(points.slice(1))[0].anchor).toBe(points[1]);
  });
  it('연쇄적인 이웃을 하나의 거대한 묶음으로 합치지 않는다', () => {
    expect(
      screenClusters([point('A', 0), point('B', 80), point('C', 160)]),
    ).toHaveLength(2);
  });
  it.each([164, 600])('%i개 주소를 누락과 중복 없이 묶는다', (count) => {
    const points = Array.from({ length: count }, (_, i) => ({
      ...point(String(i), (i % 25) * 12),
      y: Math.floor(i / 25) * 12,
    }));
    const result = screenClusters(points);
    expect(result.reduce((sum, c) => sum + c.count, 0)).toBe(count * 2);
    expect(
      new Set(result.flatMap((c) => c.members.map((m) => m.group.address)))
        .size,
    ).toBe(count);
    expect(result.length).toBeLessThan(count / 4);
  });
  it('같은 자리 주소만 있으면 가격표, 여러 자리면 한가운데에 둔 건수 원', () => {
    const same = { ...point('B', 0), group: { ...point('B', 0).group } };
    const [building] = screenClusters([point('A', 0), same]);
    expect(building.building).toBe(true);
    const [group] = screenClusters([point('A', 0), point('B', 40)]);
    expect(group.building).toBe(false);
    expect(group.center.x).toBe(20);
    expect(group.center.lng).toBeCloseTo(127.0002);
  });
  it('묶음이 나뉘는 확대 단계와 주소 하나가 혼자 보이는 단계를 구한다', () => {
    const radiusAt = (level: number) => (level === 1 ? 1 : 88);
    // 30px 떨어진 두 주소: 2단계 확대(4배, 120px)에서 나뉜다
    const pair = [point('A', 0), point('B', 30)];
    expect(splitLevel(pair, 5, radiusAt)).toBe(3);
    expect(aloneLevel(pair[0], pair, 5, radiusAt)).toBe(3);
    // 아주 가까우면 가장 크게(1단계)까지 간다
    const close = [point('A', 0), point('B', 1)];
    expect(splitLevel(close, 5, radiusAt)).toBe(1);
    expect(aloneLevel(close[0], close, 5, radiusAt)).toBe(1);
    // 이미 혼자면 지금 단계 그대로
    expect(aloneLevel(pair[0], [pair[0]], 5, radiusAt)).toBe(5);
  });
});
