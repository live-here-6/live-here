import { describe, expect, it } from 'vitest';
import type { ComparedDeal } from '../api/evaluation.ts';
import {
  clusterDeals,
  overviewClusters,
  individualDeals,
  type ProjectedGroup,
} from './nearbyClusters.ts';

const point = (address: string, x: number, count: number): ProjectedGroup => ({
  group: {
    address,
    deals: Array.from({ length: count }, () => ({ address }) as ComparedDeal),
  },
  lat: 37,
  lng: 127,
  x,
  y: 100,
});

describe('지도 거래 묶음', () => {
  it('최대 확대에서 같은 주소의 각 계약을 분리하고 선택 데이터도 한 계약만 담는다', () => {
    const points = [point('A', 10, 3), point('B', 50, 2)];
    const result = individualDeals(points);
    expect(result).toHaveLength(5);
    expect(new Set(result.map((cluster) => cluster.id)).size).toBe(5);
    expect(
      result.every(
        (cluster) =>
          cluster.count === 1 && cluster.anchor.group.deals.length === 1,
      ),
    ).toBe(true);
    expect(result[0].anchor.group.address).toBe('A');
    expect(result[0].anchor.lat).toBe(points[0].lat);
    expect(result[1].anchor.group.deals[0]).toBe(points[0].group.deals[1]);
  });
  it('전체 화면은 최대 네 묶음으로 표시하고 모든 거래를 보존한다', () => {
    const points = Array.from({ length: 80 }, (_, index) => ({
      ...point(String(index), (index % 10) * 30, 2),
      y: Math.floor(index / 10) * 30,
    }));
    const result = overviewClusters(points);
    expect(result.length).toBeLessThanOrEqual(4);
    expect(result.reduce((sum, cluster) => sum + cluster.count, 0)).toBe(160);
    expect(
      new Set(
        result.flatMap((cluster) =>
          cluster.members.map((member) => member.group.address),
        ),
      ).size,
    ).toBe(80);
  });
  it('주소 수 대신 거래 수를 합산한다', () => {
    const clusters = clusterDeals([point('A', 0, 2), point('B', 80, 5)]);
    expect(clusters).toHaveLength(1);
    expect(clusters[0].count).toBe(7);
  });
  it('확대하면 다른 주소는 분리하고 같은 주소의 거래는 유지한다', () => {
    const points = [point('A', 0, 2), point('B', 80, 5)];
    expect(clusterDeals(points)).toHaveLength(1);
    expect(
      clusterDeals(points.map((p) => ({ ...p, x: p.x * 3 }))).map(
        (c) => c.count,
      ),
    ).toEqual([2, 5]);
  });
  it('지도 이동만으로 묶음이 바뀌지 않는다', () => {
    const points = [point('A', 0, 2), point('B', 80, 5), point('C', 300, 1)];
    expect(
      clusterDeals(
        points.map((p) => ({ ...p, x: p.x - 165, y: p.y + 77 })),
      ).map((c) => c.id),
    ).toEqual(clusterDeals(points).map((c) => c.id));
  });
  it('같은 위치의 600개 주소를 거래 손실 없이 묶는다', () => {
    const clusters = clusterDeals(
      Array.from({ length: 600 }, (_, i) => point(String(i), 10, 2)),
    );
    expect(clusters).toHaveLength(1);
    expect(clusters[0].count).toBe(1200);
  });
});
