import {
  compareRange,
  convertedRent,
  formatConvertedRent,
  formatNumber,
  isAreaInRange,
  looksLikePyeong,
  parseManwon,
  toPyeong,
  toSqm,
} from './house.ts';

describe('월세로 치면 (환산월세, 전환율 6%)', () => {
  it('PRD 예시와 같다', () => {
    expect(convertedRent(1000, 60)).toBe(65);
    expect(convertedRent(500, 65)).toBe(67.5);
    expect(convertedRent(3000, 45)).toBe(60);
  });

  it('보증금이 0이면 월세 그대로', () => {
    expect(convertedRent(0, 55)).toBe(55);
  });

  it('정수면 그대로, 아니면 소수 첫째 자리까지 보여 준다', () => {
    expect(formatConvertedRent(65)).toBe('65');
    expect(formatConvertedRent(67.5)).toBe('67.5');
    expect(formatConvertedRent(1234.56)).toBe('1,234.6');
  });
});

describe('전용면적', () => {
  it('비교 범위는 ±20%를 반올림해 보여 준다 (24㎡ → 19에서 29㎡)', () => {
    expect(compareRange(24)).toEqual([19, 29]);
    expect(compareRange(10)).toEqual([8, 12]);
  });

  it('평과 ㎡를 바꾼다 (1평 = 3.3058㎡)', () => {
    expect(toPyeong(33.058)).toBe(10);
    expect(toSqm(8)).toBe(26.4);
  });

  it('10에서 150㎡ 밖이면 범위 밖', () => {
    expect(isAreaInRange(10)).toBe(true);
    expect(isAreaInRange(150)).toBe(true);
    expect(isAreaInRange(9.9)).toBe(false);
    expect(isAreaInRange(151)).toBe(false);
  });

  it('㎡로 10보다 작게 넣으면 평으로 넣은 것일 수 있다', () => {
    expect(looksLikePyeong(8, 'SQM')).toBe(true);
    expect(looksLikePyeong(8, 'PYEONG')).toBe(false);
    expect(looksLikePyeong(24, 'SQM')).toBe(false);
  });
});

describe('만원 칸', () => {
  it('숫자만 남기고, 쉼표를 붙여 보여 준다', () => {
    expect(parseManwon('1,000')).toBe(1000);
    expect(parseManwon('6o0만')).toBe(60);
    expect(parseManwon('')).toBeNull();
    expect(formatNumber(1000)).toBe('1,000');
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(null)).toBe('');
  });
});
