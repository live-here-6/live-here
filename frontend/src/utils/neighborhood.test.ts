import { describe, expect, it } from 'vitest';
import { priceHint } from './neighborhood.ts';

describe('priceHint', () => {
  it('지금 내는 금액보다 싸면 저렴, 비싸면 비쌈', () => {
    expect(priceHint({ priceDiffRate: -9.1 })).toBe('지금보다 9% 저렴');
    expect(priceHint({ priceDiffRate: 3.4 })).toBe('지금보다 3% 비쌈');
  });

  it('반올림해서 0%면 비슷, 비교할 수 없으면 안내', () => {
    expect(priceHint({ priceDiffRate: 0.4 })).toBe('지금과 비슷');
    expect(priceHint({ priceDiffRate: null })).toBe('지금 금액과 비교 불가');
  });
});
