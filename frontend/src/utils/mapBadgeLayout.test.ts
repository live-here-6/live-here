import { describe, expect, it } from 'vitest';
import {
  placeBadge,
  pillLeaderEnd,
  placePills,
  type BadgeRect,
} from './mapBadgeLayout.ts';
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
  it('시설 이름표는 순위가 앞설수록 제자리를 지키고, 뒤 순위만 비켜난다', () => {
    // 알약 80x28 + 꼬리와 점 14px. 점(8px) 가운데가 알약 아래 10px
    const pill = (x: number, y: number) => ({
      left: x - 40,
      top: y - 38,
      width: 80,
      height: 42,
    });
    const dot = (x: number, y: number) => ({
      left: x - 4,
      top: y - 4,
      width: 8,
      height: 8,
    });
    // 같은 자리 두 시설
    const occupied: BadgeRect[] = [];
    const [first, second] = placePills(
      [pill(200, 200), pill(200, 200)],
      [dot(200, 200), dot(200, 200)],
      occupied,
    );
    expect([first!.x, first!.y]).toEqual([0, 0]);
    expect([second!.x, second!.y]).not.toEqual([0, 0]);
    // 거래 가격표가 피하도록 이름표 둘과 점 둘이 occupied에 들어간다
    expect(occupied).toHaveLength(4);

    // 살짝 떨어진 두 시설: 2순위 점이 1순위 알약 아래에 있어도 1순위는 제자리
    const [near] = placePills(
      [pill(200, 200), pill(200, 175)],
      [dot(200, 200), dot(200, 175)],
      [],
    );
    expect([near!.x, near!.y]).toEqual([0, 0]);
  });
  it('시설 이름표끼리는 가장자리만 조금 겹쳐도 제자리, 더 겹치면 비켜난다', () => {
    const pill = (x: number, y: number) => ({
      left: x - 40,
      top: y - 38,
      width: 80,
      height: 42,
    });
    const dot = (x: number, y: number) => ({
      left: x - 4,
      top: y - 4,
      width: 8,
      height: 8,
    });
    const place = (second: [number, number]) =>
      placePills(
        [pill(200, 200), pill(...second)],
        [dot(200, 200), dot(...second)],
        [],
      )[1]!;
    // 비스듬히 아래, 세로로 8px 겹침 (알약 28px) → 제자리. 앞 순위 점은 덮지 않는 자리
    expect(place([260, 220])).toMatchObject({ x: 0, y: 0 });
    // 세로로 14px 겹침 → 비켜난다
    expect(place([260, 214])).not.toMatchObject({ x: 0, y: 0 });
    // 같은 줄에서 가로로 5px 겹침 (여백 안) → 제자리
    expect(place([275, 200])).toMatchObject({ x: 0, y: 0 });
    // 가로로 20px 겹침 → 비켜난다
    expect(place([260, 200])).not.toMatchObject({ x: 0, y: 0 });
  });
  it('1순위가 내 집과 겹치면 점 아래로 뒤집고, 뒤집어도 겹치면 제자리', () => {
    const home = { left: 220, top: 140, width: 80, height: 48 };
    const pill = { left: 150, top: 162, width: 80, height: 42 };
    const dot = { left: 186, top: 196, width: 8, height: 8 };
    const [flipped] = placePills([pill], [dot], [home]);
    expect(flipped).toMatchObject({ x: 0, y: 48, flip: true });
    // 시설 점이 내 집 점과 거의 같은 높이여도 뒤집는다 (서대문역 실서버 사례)
    const level = { left: 220, top: 152, width: 80, height: 48 };
    const [side] = placePills([pill], [dot], [level]);
    expect(side).toMatchObject({ flip: true });
    // 내 집이 아래까지 길게 덮으면 뒤집지 않고 제자리 (내 집이 위에 그려진다)
    const tall = { left: 220, top: 150, width: 80, height: 120 };
    const [kept] = placePills([pill], [dot], [tall]);
    expect(kept).toMatchObject({ x: 0, y: 0, flip: false });
  });
  it('1순위는 내 집과 겹쳐도 비켜나지 않고, 2순위는 비켜난다', () => {
    const home = { left: 160, top: 150, width: 80, height: 48 };
    const pill = { left: 160, top: 162, width: 80, height: 42 };
    const dot = { left: 196, top: 196, width: 8, height: 8 };
    const [first, second] = placePills([pill, { ...pill }], [dot, dot], [home]);
    expect(first).toMatchObject({ x: 0 });
    expect(second).not.toMatchObject({ x: 0, y: 0 });
  });
  it('점선은 실제 위치에서 알약 한가운데를 향해 곧게 긋고 테두리에서 멈춘다', () => {
    // 오른쪽 위로 비켜남 (알약 폭 100, 한가운데 (120, -84)): 한가운데 방향 위의 점
    const right = pillLeaderEnd({ x: 120, y: -60 }, 100);
    expect(Math.abs(right.y / right.x - -84 / 120)).toBeLessThan(0.05);
    // 알약 아랫변(y = -70)에서 멈춘다
    expect(right.y).toBe(-70);
    // 아래로 비켜났는데 가로로 조금 어긋남: 가장 가까운 윗변(x=0)이 아니라 한가운데 방향으로 비스듬히
    const below = pillLeaderEnd({ x: 50, y: 90 }, 200);
    expect(below.x).toBeGreaterThan(0);
    expect(Math.abs(below.y / below.x - 66 / 50)).toBeLessThan(0.05);
    // 바로 아래로 비켜남: 알약 위 가장자리 가운데
    expect(pillLeaderEnd({ x: 0, y: 80 }, 100)).toEqual({ x: 0, y: 80 - 38 });
    // 바로 위로 비켜남: 알약 아래 가장자리 가운데
    expect(pillLeaderEnd({ x: 0, y: -40 }, 100)).toEqual({ x: 0, y: -40 - 10 });
    // 왼쪽 같은 높이로 비켜남: 알약 오른쪽 끝
    expect(pillLeaderEnd({ x: -150, y: 24 }, 100)).toEqual({ x: -100, y: 0 });
  });
});
