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
  maxRadius = 240,
) {
  const overlaps = (a: BadgeRect, b: BadgeRect) =>
    a.left < b.left + b.width + 6 &&
    a.left + a.width + 6 > b.left &&
    a.top < b.top + b.height + 6 &&
    a.top + a.height + 6 > b.top;
  const candidates = [{ x: 0, y: 0 }];
  // 같은 주소의 계약은 대각선부터 방사형으로 펼친다.
  for (let radius = 48; radius <= maxRadius; radius += 24) {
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
// 시설 이름표는 이만큼까지만 비켜난다. 더 멀리밖에 자리가 없으면 제자리에 두고 겹친다 (순위 높은 쪽이 위)
export const PILL_MAX_SHIFT = 96;
// 비켜난 이름표는 제 점과 이만큼은 떨어져야 점선이 보인다
export const LEADER_MIN_GAP = 12;
// 점 한가운데에서 알약(덩어리 위 28px)까지 가장 가까운 거리
function gapToPill(rect: BadgeRect, dot: BadgeRect) {
  const cx = dot.left + dot.width / 2;
  const cy = dot.top + dot.height / 2;
  const top = rect.top;
  const bottom = rect.top + rect.height - TAIL;
  const dx = Math.max(rect.left - cx, 0, cx - (rect.left + rect.width));
  const dy = Math.max(top - cy, 0, cy - bottom);
  return Math.hypot(dx, dy);
}

// 시설 이름표(꼬리와 점 포함)를 1순위부터 놓는다. 순위끼리 우선은 없다:
// 각 이름표는 occupied(내 집)와 다른 시설의 점(순위 상관없이)을 전혀 덮지 않고,
// 먼저 놓인 이름표와는 PILL_OVERLAP까지 겹쳐도 된다. 다른 시설 점이 이름표 위에 얹혀
// 그 이름표의 점처럼 보이지 않게 하려는 것. 제 점과 같은 자리(8px 안)의 점은 피하지 않는다
// (같은 건물이면 먼저 놓인 이름표가 제자리, 뒤 이름표가 비켜나 점선으로 잇는다).
// 점은 움직이지 않고 늘 이름표 위에 그려 가려지지 않는다.
// occupied에 놓은 이름표와 모든 점을 더해, 뒤에 놓는 거래 가격표가 피하게 한다
const sameSpot = (a: BadgeRect, b: BadgeRect) =>
  Math.hypot(
    a.left + a.width / 2 - (b.left + b.width / 2),
    a.top + a.height / 2 - (b.top + b.height / 2),
  ) < 8;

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
    const own = dots[index];
    const others = dots.filter(
      (dot, other) => other !== index && !(own && sameSpot(dot, own)),
    );
    const layout = placeBadge(
      pill,
      [...occupied, ...others],
      (moved) =>
        placed.some((other) => tooClose(moved, other)) ||
        // 제자리가 아니면 점선이 보이게 제 점과 떨어뜨린다
        (moved.left !== pill.left || moved.top !== pill.top
          ? own !== undefined && gapToPill(moved, own) < LEADER_MIN_GAP
          : false),
      PILL_MAX_SHIFT,
    );
    placed.push(layout.rect);
    return layout;
  });
  occupied.push(...placed, ...dots);
  return layouts;
}

// 비켜난 시설 이름표까지 잇는 점선의 끝. 실제 위치(0, 0)에서 알약 한가운데를 향해 곧게 긋고
// 알약 테두리(양끝 반원)에서 멈춘다. 가장 가까운 가장자리로 그으면 같은 점에서 나온 선들이 꺾인 선처럼 보인다.
// 알약(높이 28px)은 실제 위치 점 기준 위로 38px~10px 자리에 있고 offset만큼 옮겨져 있다
export function pillLeaderEnd(
  offset: { x: number; y: number },
  width: number,
  height = 28,
) {
  const radius = height / 2;
  const center = { x: offset.x, y: offset.y - 10 - radius };
  const half = Math.max(0, width / 2 - radius);
  // 점 p가 알약 안에 있는지: 가운데 가로선까지 거리가 반지름 이하
  const inside = (px: number, py: number) => {
    const nearX = Math.min(Math.max(px, center.x - half), center.x + half);
    return Math.hypot(px - nearX, py - center.y) <= radius;
  };
  if (inside(0, 0)) return { x: 0, y: 0 };
  // 실제 위치(t=0, 밖)와 알약 한가운데(t=1, 안) 사이에서 테두리를 이분 탐색
  let outside = 0;
  let within = 1;
  for (let step = 0; step < 20; step++) {
    const t = (outside + within) / 2;
    if (inside(center.x * t, center.y * t)) within = t;
    else outside = t;
  }
  return {
    x: Math.round(center.x * within),
    y: Math.round(center.y * within),
  };
}
