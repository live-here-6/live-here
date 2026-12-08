import { describe, expect, it } from 'vitest';
import { placeBadge, type BadgeRect } from './mapBadgeLayout.ts';
const rect: BadgeRect = { left: 100, top: 100, width: 90, height: 36 };
const move = (r: BadgeRect, x: number, y: number) => ({
  ...r,
  left: r.left + x,
  top: r.top + y,
});
describe('지도 배지 배치', () => {
  it('화면 밖에서도 원래 위치를 유지한다', () => {
    expect(placeBadge(move(rect, -300, 0), []).x).toBe(0);
    expect(placeBadge(move(rect, -300, 0), []).y).toBe(0);
  });
  it('지도 이동에도 배치 오프셋이 바뀌지 않는다', () => {
    const first = placeBadge(rect, [rect]);
    const moved = placeBadge(move(rect, -180, 220), [move(rect, -180, 220)]);
    expect([moved.x, moved.y]).toEqual([first.x, first.y]);
  });
  it('같은 위치의 네 계약을 겹치지 않게 주변으로 펼친다', () => {
    const placed: BadgeRect[] = [];
    for (let i = 0; i < 4; i++) {
      const next = placeBadge(rect, placed);
      for (const prior of placed) {
        expect(
          next.rect.left < prior.left + prior.width &&
            next.rect.left + next.rect.width > prior.left &&
            next.rect.top < prior.top + prior.height &&
            next.rect.top + next.rect.height > prior.top,
        ).toBe(false);
      }
      placed.push(next.rect);
    }
    expect(new Set(placed.map((p) => p.left)).size).toBeGreaterThan(2);
    expect(new Set(placed.map((p) => p.top)).size).toBeGreaterThan(2);
  });
});
