interface Coordinate {
  lat: number;
  lng: number;
}

// 조회 반경 바깥 200m까지 둘러볼 수 있도록 지도 중심의 이동 범위를 제한한다.
export function clampMapCenter(
  current: Coordinate,
  home: Coordinate,
  radiusMeters: number,
): Coordinate {
  const distance = radiusMeters + 200;
  const latitudeDelta = distance / 111320;
  const longitudeDelta =
    distance / (111320 * Math.cos((home.lat * Math.PI) / 180));
  return {
    lat: Math.max(
      home.lat - latitudeDelta,
      Math.min(home.lat + latitudeDelta, current.lat),
    ),
    lng: Math.max(
      home.lng - longitudeDelta,
      Math.min(home.lng + longitudeDelta, current.lng),
    ),
  };
}
