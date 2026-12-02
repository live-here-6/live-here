import { MAX_AMENITIES, type AmenityType } from '../constants/amenity.ts';

// A3 시설 칩: 누른 순서대로 1~3순위. 다시 누르면 빼고 뒤 순위를 앞으로 당긴다.
// 이미 3개를 골랐으면 새 시설은 추가하지 않는다
export function toggleAmenity(
  selected: readonly AmenityType[],
  type: AmenityType,
): AmenityType[] {
  if (selected.includes(type)) return selected.filter((t) => t !== type);
  if (selected.length >= MAX_AMENITIES) return [...selected];
  return [...selected, type];
}
