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
}

// Stable screen-space clusters: panning preserves membership; zooming splits nearby addresses.
export function screenClusters(
  points: ProjectedGroup[],
  radius = 88,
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
      const cluster = {
        id: JSON.stringify([
          'cluster',
          point.group.address,
          point.lat,
          point.lng,
        ]),
        anchor: point,
        members: [point],
        count: point.group.deals.length,
      };
      clusters.push(cluster);
      const key = `${cx},${cy}`;
      cells.set(key, [...(cells.get(key) ?? []), cluster]);
    }
  }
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
