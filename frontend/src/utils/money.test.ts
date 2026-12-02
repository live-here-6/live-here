import { formatManwon, toManwon } from './money.ts';

describe('toManwon', () => {
  it('원 단위를 만원 단위로 바꾼다', () => {
    expect(toManwon(10_000_000)).toBe(1000);
    expect(toManwon(550_000)).toBe(55);
  });
});

describe('formatManwon', () => {
  it('천 단위 쉼표와 만원을 붙인다', () => {
    expect(formatManwon(120_000_000)).toBe('12,000만원');
  });
});
