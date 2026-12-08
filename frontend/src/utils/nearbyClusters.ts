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
        id: `quadrant-${quadrant}`,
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

export function quadrantPath(
  center: { lat: number; lng: number },
  radius: number,
  quadrant: number,
) {
  return [
    center,
    ...Array.from({ length: 19 }, (_, index) => {
      const angle = ((quadrant * 90 + index * 5) * Math.PI) / 180;
      return {
        lat: center.lat + (Math.sin(angle) * radius) / 111320,
        lng:
          center.lng +
          (Math.cos(angle) * radius) /
            (111320 * Math.cos((center.lat * Math.PI) / 180)),
      };
    }),
    center,
  ];
}

// 최대 확대에서는 같은 주소의 계약도 각각 표시하되 원래 주소와 좌표는 보존한다.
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

// 실제 거리 대신 CSS 픽셀 간격을 사용한다. 주소는 미리 묶여 들어오므로 확대해도 쪼개지지 않는다.
// 인접 셀까지 살펴 경계의 겹침도 묶는다. 대표점은 고정해 지도 이동 시 묶음이 흔들리지 않게 한다.
export function clusterDeals(
  points: ProjectedGroup[],
  width = 132,
  height = 52,
): DealCluster[] {
  const cells = new Map<string, DealCluster[]>();
  const clusters: DealCluster[] = [];
  for (const point of points.toSorted((a, b) =>
    a.group.address.localeCompare(b.group.address),
  )) {
    const col = Math.floor(point.x / width);
    const row = Math.floor(point.y / height);
    const neighbors: DealCluster[] = [];
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        for (const candidate of cells.get(`${col + dx}:${row + dy}`) ?? []) {
          if (
            Math.abs(candidate.anchor.x - point.x) < width &&
            Math.abs(candidate.anchor.y - point.y) < height
          )
            neighbors.push(candidate);
        }
      }
    neighbors.sort((a, b) =>
      a.anchor.group.address.localeCompare(b.anchor.group.address),
    );
    const match = neighbors[0];
    if (match) {
      match.members.push(point);
      match.count += point.group.deals.length;
    } else {
      const cluster = {
        id: point.group.address,
        members: [point],
        count: point.group.deals.length,
        anchor: point,
      };
      clusters.push(cluster);
      const key = `${col}:${row}`;
      const cell = cells.get(key) ?? [];
      cell.push(cluster);
      cells.set(key, cell);
    }
  }
  for (const cluster of clusters)
    cluster.id = JSON.stringify(cluster.members.map((p) => p.group.address));
  return clusters;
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

// 전체 화면에서는 가까운 주소를 먼저 묶고 간격을 넓혀 최대 네 묶음을 목표로 한다.
export function overviewClusters(points: ProjectedGroup[]): DealCluster[] {
  let size = 72;
  let clusters = clusterDeals(points, size, size);
  for (let i = 0; clusters.length > 4 && i < 24; i++) {
    size *= 1.25;
    clusters = clusterDeals(points, size, size);
  }
  return clusters;
}
