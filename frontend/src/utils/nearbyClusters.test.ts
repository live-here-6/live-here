import { describe, expect, it } from 'vitest';
import type { ComparedDeal } from '../api/evaluation.ts';
import { screenClusters, type ProjectedGroup } from './nearbyClusters.ts';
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
});
