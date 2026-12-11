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
  // 묶음을 시작한 주소. 묶을 때만 쓴다
  anchor: ProjectedGroup;
  // 지도에 그리는 자리: 주소들의 한가운데
  center: { lat: number; lng: number; x: number; y: number };
  // 모든 주소가 한 자리(같은 건물)면 가격표, 아니면 건수 원
  building: boolean;
}

// 화면에서 이만큼(px) 가까운 주소는 하나로 묶는다
export const CLUSTER_RADIUS = 88;
// 같은 좌표로 보는 차이 (약 10cm)
const SAME_POINT = 0.000001;

// Stable screen-space clusters: panning preserves membership; zooming splits nearby addresses.
export function screenClusters(
  points: ProjectedGroup[],
  radius = CLUSTER_RADIUS,
): DealCluster[] {
  const clusters: DealCluster[] = [];
  const cells = new Map<string, DealCluster[]>();
  for (const point of [...points].sort((a, b) =>
    a.group.address.localeCompare(b.group.address),
  )) {
    const cx = Math.floor(point.x / radius);
    const cy = Math.floor(point.y / radius);
    let nearest: DealCluster | undefined;
    let distance = radius * radius;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const cluster of cells.get(`${cx + dx},${cy + dy}`) ?? []) {
          const d =
            (point.x - cluster.anchor.x) ** 2 +
            (point.y - cluster.anchor.y) ** 2;
          if (
            d < distance ||
            (d === distance && (!nearest || cluster.id < nearest.id))
          ) {
            distance = d;
            nearest = cluster;
          }
        }
      }
    }
    if (nearest) {
      nearest.members.push(point);
      nearest.count += point.group.deals.length;
    } else {
      const cluster: DealCluster = {
        id: '',
        anchor: point,
        center: point,
        building: true,
        members: [point],
        count: point.group.deals.length,
      };
      clusters.push(cluster);
      const key = `${cx},${cy}`;
      cells.set(key, [...(cells.get(key) ?? []), cluster]);
    }
  }
  for (const cluster of clusters) {
    const { members } = cluster;
    const mean = (pick: (member: ProjectedGroup) => number) =>
      members.reduce((sum, member) => sum + pick(member), 0) / members.length;
    cluster.center = {
      lat: mean((member) => member.lat),
      lng: mean((member) => member.lng),
      x: mean((member) => member.x),
      y: mean((member) => member.y),
    };
    cluster.building = members.every(
      (member) =>
        Math.abs(member.lat - cluster.anchor.lat) < SAME_POINT &&
        Math.abs(member.lng - cluster.anchor.lng) < SAME_POINT,
    );
    // 같은 주소들이면 같은 id: 지도 이동에는 그대로, 묶음이 바뀌면 새 자리에 다시 그린다
    cluster.id = JSON.stringify([
      cluster.building ? 'building' : 'group',
      ...members.map((member) => member.group.address).sort(),
    ]);
  }
  return clusters;
}

// 지금 화면 좌표(x, y)로 본 묶음이 나뉘는, 가장 덜 확대한 단계.
// 단계가 1 줄 때마다 화면 거리는 2배가 된다. 끝까지 안 나뉘면 1
export function splitLevel(
  members: ProjectedGroup[],
  level: number,
  radiusAt: (level: number) => number,
): number {
  for (let next = level - 1; next > 1; next--) {
    const scale = 2 ** (level - next);
    const scaled = members.map((member) => ({
      ...member,
      x: member.x * scale,
      y: member.y * scale,
    }));
    if (screenClusters(scaled, radiusAt(next)).length > 1) return next;
  }
  return 1;
}

// 이 주소가 다른 주소와 묶이지 않고 혼자 보이는, 가장 덜 확대한 단계 (지금보다 축소하지는 않는다)
export function aloneLevel(
  target: ProjectedGroup,
  others: ProjectedGroup[],
  level: number,
  radiusAt: (level: number) => number,
): number {
  const nearest = Math.min(
    ...others
      .filter(
        (other) =>
          other.group.address !== target.group.address &&
          (Math.abs(other.lat - target.lat) >= SAME_POINT ||
            Math.abs(other.lng - target.lng) >= SAME_POINT),
      )
      .map((other) => Math.hypot(other.x - target.x, other.y - target.y)),
  );
  for (let next = level; next > 1; next--)
    if (nearest * 2 ** (level - next) >= radiusAt(next)) return next;
  return 1;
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
