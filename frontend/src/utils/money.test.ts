import { formatManwon } from './money.ts';

describe('formatManwon', () => {
  it('만원 단위 금액에 천 단위 쉼표만 붙인다', () => {
    expect(formatManwon(500)).toBe('500');
    expect(formatManwon(12000)).toBe('12,000');
  });
});
