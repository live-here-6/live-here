export interface BadgeRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

// 화면 가장자리가 아닌 실제 좌표와 주변 배지만 기준으로 배치한다.
// blocked가 있으면 그 자리도 피한다 (시설 이름표끼리처럼 조금 겹쳐도 되는 경우)
export function placeBadge(
  rect: BadgeRect,
  occupied: BadgeRect[],
  blocked: (moved: BadgeRect) => boolean = () => false,
) {
  const overlaps = (a: BadgeRect, b: BadgeRect) =>
    a.left < b.left + b.width + 6 &&
    a.left + a.width + 6 > b.left &&
    a.top < b.top + b.height + 6 &&
    a.top + a.height + 6 > b.top;
  const candidates = [{ x: 0, y: 0 }];
  // 같은 주소의 계약은 대각선부터 방사형으로 펼친다.
  for (let radius = 48; radius <= 240; radius += 24) {
    for (let step = 0; step < 8; step++) {
      const angle = ((step * 45 + 30) * Math.PI) / 180;
      candidates.push({
        x: Math.round(Math.cos(angle) * radius),
        y: Math.round(Math.sin(angle) * radius),
      });
    }
  }
  for (const offset of candidates) {
    const moved = {
      ...rect,
      left: rect.left + offset.x,
      top: rect.top + offset.y,
    };
    if (!occupied.some((other) => overlaps(moved, other)) && !blocked(moved))
      return { ...offset, rect: moved };
  }
  return { x: 0, y: 0, rect };
}

// 시설 이름표끼리 이 만큼은 겹쳐도 된다. 세로는 알약 가장자리, 가로는 글자 옆 여백(패딩) 안이라 글자를 가리지 않는다
export const PILL_OVERLAP = { x: 6, y: 9 };
// 꼬리와 점 영역(알약 아래 14px)은 겹침 계산에서 뺀다. 점은 따로 지킨다
const TAIL = 14;

// 시설 이름표(꼬리와 점 포함)를 1순위부터 놓는다. 순위가 앞설수록 제자리를 지킨다:
// 각 이름표는 occupied(내 집)와 앞 순위 점은 전혀 덮지 않고, 앞 순위 이름표와는 PILL_OVERLAP까지 겹쳐도 된다.
// 뒤 순위 점은 신경 쓰지 않는다. 점은 움직이지 않고 늘 이름표 위에 그려 가려지지 않는다.
// occupied에 놓은 이름표와 모든 점을 더해, 뒤에 놓는 거래 가격표가 피하게 한다
export function placePills(
  pills: (BadgeRect | null)[],
  dots: BadgeRect[],
  occupied: BadgeRect[],
) {
  const placed: BadgeRect[] = [];
  const tooClose = (a: BadgeRect, b: BadgeRect) => {
    const x =
      Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
    const y =
      Math.min(a.top + a.height - TAIL, b.top + b.height - TAIL) -
      Math.max(a.top, b.top);
    return x > PILL_OVERLAP.x && y > PILL_OVERLAP.y;
  };
  const layouts = pills.map((pill, index) => {
    if (!pill) return null;
    const layout = placeBadge(
      pill,
      [...occupied, ...dots.slice(0, index)],
      (moved) => placed.some((other) => tooClose(moved, other)),
    );
    placed.push(layout.rect);
    return layout;
  });
  occupied.push(...placed, ...dots);
  return layouts;
}

// 비켜난 시설 이름표까지 잇는 점선의 끝. 실제 위치(0, 0)에서 가장 가까운 알약 가장자리를 돌려준다.
// 알약(높이 28px, 양끝 반원)은 실제 위치 점 기준 위로 38px~10px 자리에 있고 offset만큼 옮겨져 있다
export function pillLeaderEnd(
  offset: { x: number; y: number },
  width: number,
  height = 28,
) {
  const radius = height / 2;
  const centerY = offset.y - 10 - radius;
  const half = Math.max(0, width / 2 - radius);
  // 알약 가운데 가로선 위에서 실제 위치와 가장 가까운 점, 거기서 반지름만큼 실제 위치 쪽으로
  const nearX = Math.min(Math.max(0, offset.x - half), offset.x + half);
  const dx = -nearX;
  const dy = -centerY;
  const length = Math.hypot(dx, dy);
  if (length <= radius) return { x: 0, y: 0 };
  return {
    x: Math.round(nearX + (dx / length) * radius),
    y: Math.round(centerY + (dy / length) * radius),
  };
}
