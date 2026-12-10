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

// 뒤집은 1순위: 알약(28px)이 점 아래 10px부터 놓이도록 이름표를 48px 내린다.
// 배치용 덩어리(점과 꼬리 포함, 높이 42)는 34px 내려간 자리다
export const FLIP_Y = 48;
const FLIP_RECT = 34;
const touches = (a: BadgeRect, b: BadgeRect, gap = 6) =>
  a.left < b.left + b.width + gap &&
  a.left + a.width + gap > b.left &&
  a.top < b.top + b.height + gap &&
  a.top + a.height + gap > b.top;

// 시설 이름표(꼬리와 점 포함)를 1순위부터 놓는다. 1순위는 무조건 제자리, 뒤 순위는 앞 순위를 피한다:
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
    // 1순위는 늘 실제 위치에 꼬리로 꽂는다 (점선 없음). 내 집과 겹치면 점 아래로 뒤집어 붙이고,
    // 뒤집어도 겹치면 위에 둔 채 내 집이 위에 그려진다
    if (placed.length === 0) {
      const flipped = { ...pill, top: pill.top + FLIP_RECT };
      // 뒤집을 수 있는지는 점 아래 꼬리와 알약만, 내 집은 점 영역(아래 8px)을 빼고 여백 없이 본다.
      // 점끼리 가까운 건 괜찮고, 글자가 가리지만 않으면 된다
      const below = { ...pill, top: pill.top + 42, height: 34 };
      const flip =
        occupied.some((other) => touches(pill, other)) &&
        !occupied.some((other) =>
          touches(below, { ...other, height: other.height - 8 }, 0),
        );
      const rect = flip ? flipped : pill;
      placed.push(rect);
      return { x: 0, y: flip ? FLIP_Y : 0, flip, rect };
    }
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
