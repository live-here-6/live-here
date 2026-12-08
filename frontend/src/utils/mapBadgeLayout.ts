export interface BadgeRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

// 화면 가장자리가 아닌 실제 좌표와 주변 배지만 기준으로 배치한다.
export function placeBadge(rect: BadgeRect, occupied: BadgeRect[]) {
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
    if (!occupied.some((other) => overlaps(moved, other)))
      return { ...offset, rect: moved };
  }
  return { x: 0, y: 0, rect };
}
