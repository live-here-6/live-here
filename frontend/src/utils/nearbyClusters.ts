import type { DealGroup } from './nearby.ts';

export interface ProjectedGroup {
  group: DealGroup;
  lat: number;
  lng: number;
  x: number;
  y: number;
}
export interface DealCluster {
  id: string;
  members: ProjectedGroup[];
  count: number;
  anchor: ProjectedGroup;
  quadrant?: number;
}

export function quadrantOf(
  lat: number,
  lng: number,
  center: { lat: number; lng: number },
) {
  return lat >= center.lat
    ? lng >= center.lng
      ? 0
      : 1
    : lng < center.lng
      ? 2
      : 3;
}

export function quadrantClusters(
  points: ProjectedGroup[],
  center: { lat: number; lng: number },
): DealCluster[] {
  return [0, 1, 2, 3].flatMap((quadrant) => {
    const members = points.filter(
      (point) => quadrantOf(point.lat, point.lng, center) === quadrant,
    );
    if (!members.length) return [];
    return [
      {
        id: JSON.stringify([
          'quadrant',
          quadrant,
          members[0].group.address,
          members[0].lat,
          members[0].lng,
        ]),
        quadrant,
        members,
        count: members.reduce(
          (sum, member) => sum + member.group.deals.length,
          0,
        ),
        anchor: members[0],
      },
    ];
  });
}

export function individualDeals(points: ProjectedGroup[]): DealCluster[] {
  return points.flatMap((point) =>
    point.group.deals.map((deal, index) => {
      const member = {
        ...point,
        group: { address: point.group.address, deals: [deal] },
      };
      return {
        id: JSON.stringify([
          'deal',
          point.group.address,
          deal.contractDate,
          index,
        ]),
        members: [member],
        count: 1,
        anchor: member,
      };
    }),
  );
}

export function inViewport(
  point: { x: number; y: number },
  width: number,
  height: number,
  padding = 0,
) {
  return (
    point.x >= -padding &&
    point.y >= -padding &&
    point.x <= width + padding &&
    point.y <= height + padding
  );
}
