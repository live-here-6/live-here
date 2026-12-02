import type { Weights } from '../constants/score.ts';
import { adjustWeights, isValidWeights, presetWeights } from './weights.ts';

const sum = (w: Weights) => w.price + w.commute + w.amenity;

describe('presetWeights', () => {
  it('시설이 있으면 프리셋 값 그대로', () => {
    expect(presetWeights('BALANCED', true)).toEqual({
      price: 40,
      commute: 35,
      amenity: 25,
    });
    expect(presetWeights('LIFE', true)).toEqual({
      price: 25,
      commute: 25,
      amenity: 50,
    });
  });

  it('시설을 건너뛰면 가격과 출퇴근 비율대로 100을 5% 단위로 나눈다 (A4S: 균형형 55/45)', () => {
    expect(presetWeights('BALANCED', false)).toEqual({
      price: 55,
      commute: 45,
      amenity: 0,
    });
    expect(presetWeights('VALUE', false)).toEqual({
      price: 70,
      commute: 30,
      amenity: 0,
    });
    expect(presetWeights('COMMUTE', false)).toEqual({
      price: 30,
      commute: 70,
      amenity: 0,
    });
    expect(presetWeights('LIFE', false)).toEqual({
      price: 50,
      commute: 50,
      amenity: 0,
    });
  });
});

describe('adjustWeights', () => {
  const balanced = presetWeights('BALANCED', true);

  it('하나를 올리면 나머지가 지금 비율대로 줄어든다', () => {
    expect(adjustWeights(balanced, 'price', 50, true)).toEqual({
      price: 50,
      commute: 30,
      amenity: 20,
    });
  });

  it('하나를 0이나 100으로 보내도 합계 100', () => {
    expect(adjustWeights(balanced, 'price', 100, true)).toEqual({
      price: 100,
      commute: 0,
      amenity: 0,
    });
    expect(adjustWeights(balanced, 'price', 0, true)).toEqual({
      price: 0,
      commute: 60,
      amenity: 40,
    });
  });

  it('나머지 둘이 모두 0이면 반씩 나눈다', () => {
    expect(
      adjustWeights({ price: 100, commute: 0, amenity: 0 }, 'price', 50, true),
    ).toEqual({ price: 50, commute: 25, amenity: 25 });
  });

  it('시설을 건너뛰었으면 가격과 출퇴근끼리만 조정하고 생활 시설은 0', () => {
    expect(
      adjustWeights(presetWeights('BALANCED', false), 'price', 70, false),
    ).toEqual({ price: 70, commute: 30, amenity: 0 });
  });

  it('5% 단위로 맞춘다', () => {
    expect(adjustWeights(balanced, 'commute', 42, true).commute).toBe(40);
  });

  it('어떤 값으로 움직여도 합계 100, 모두 5의 배수', () => {
    for (const item of ['price', 'commute', 'amenity'] as const) {
      for (let value = 0; value <= 100; value += 5) {
        const next = adjustWeights(balanced, item, value, true);
        expect(sum(next)).toBe(100);
        expect(isValidWeights(next, true)).toBe(true);
      }
    }
  });
});

describe('isValidWeights', () => {
  it('합계 100, 5의 배수, 시설이 없으면 생활 시설 0', () => {
    expect(isValidWeights({ price: 40, commute: 35, amenity: 25 }, true)).toBe(
      true,
    );
    expect(isValidWeights({ price: 40, commute: 35, amenity: 20 }, true)).toBe(
      false,
    );
    expect(isValidWeights({ price: 42, commute: 33, amenity: 25 }, true)).toBe(
      false,
    );
    expect(isValidWeights({ price: 40, commute: 35, amenity: 25 }, false)).toBe(
      false,
    );
  });
});
