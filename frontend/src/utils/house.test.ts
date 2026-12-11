import {
  compareRange,
  convertedRent,
  formatConvertedRent,
  formatNumber,
  isAreaInRange,
  looksLikePyeong,
  MAX_MANWON,
  MONEY_LIMIT,
  toPyeong,
  toSqm,
  validateManwon,
  limitAreaText,
} from './house.ts';

describe('월세로 치면 (환산월세, 집 종류별 전환율)', () => {
  it('집 종류별 전환율을 쓴다', () => {
    expect(convertedRent(1200, 60, 'OFFICETEL')).toBeCloseTo(66.1);
    expect(convertedRent(1000, 60, 'APARTMENT')).toBeCloseTo(64);
    expect(convertedRent(1200, 60, 'VILLA')).toBeCloseTo(64.6);
  });

  it('보증금이 0이면 월세 그대로', () => {
    expect(convertedRent(0, 55, 'VILLA')).toBe(55);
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

  it('10에서 85㎡ 밖이면 범위 밖 (백엔드 평가 저장 범위와 같다)', () => {
    expect(isAreaInRange(10)).toBe(true);
    expect(isAreaInRange(85)).toBe(true);
    expect(isAreaInRange(9.9)).toBe(false);
    expect(isAreaInRange(85.1)).toBe(false);
  });

  it('㎡로 10보다 작게 넣으면 평으로 넣은 것일 수 있다', () => {
    expect(looksLikePyeong(8, 'SQM')).toBe(true);
    expect(looksLikePyeong(8, 'PYEONG')).toBe(false);
    expect(looksLikePyeong(24, 'SQM')).toBe(false);
  });
});

describe('금액 칸 검사 (validateManwon)', () => {
  const valid = (value: number) => ({ status: 'valid', value });
  const invalid = (message: string) => ({ status: 'invalid', message });

  it('1000, 1,000(세 자리 쉼표), 0은 그대로 받는다', () => {
    expect(validateManwon('1000')).toEqual(valid(1000));
    expect(validateManwon('1,000')).toEqual(valid(1000));
    expect(validateManwon('12,345,678')).toEqual(valid(12345678));
    expect(validateManwon('0')).toEqual(valid(0));
    expect(validateManwon(' 60 ')).toEqual(valid(60));
  });

  it('비었으면 빈 칸', () => {
    expect(validateManwon('')).toEqual({ status: 'empty' });
    expect(validateManwon('   ')).toEqual({ status: 'empty' });
  });

  it('소수는 다른 금액(605)으로 바꾸지 않고 정수로 넣으라고 알린다', () => {
    expect(validateManwon('60.5')).toEqual(
      invalid('만원 단위 정수로 입력해 주세요'),
    );
    expect(validateManwon('1,000.5')).toEqual(
      invalid('만원 단위 정수로 입력해 주세요'),
    );
  });

  it('음수는 다른 금액(60)으로 바꾸지 않고 0 이상으로 넣으라고 알린다', () => {
    expect(validateManwon('-60')).toEqual(invalid('0 이상으로 입력해 주세요'));
    expect(validateManwon('-1,000')).toEqual(
      invalid('0 이상으로 입력해 주세요'),
    );
  });

  it('음수 기호가 있어도 글자가 섞이면 숫자만 넣으라고 알린다', () => {
    expect(validateManwon('-50abc')).toEqual(invalid('숫자만 입력해 주세요'));
  });

  it('글자나 단위가 섞이면 오류', () => {
    for (const text of ['60만원', '6o0', 'abc', '1 000', '₩60']) {
      expect(validateManwon(text)).toEqual(invalid('숫자만 입력해 주세요'));
    }
  });

  it('쉼표 위치가 잘못되면 오류', () => {
    for (const text of ['1,00', '10,0000', ',100', '100,', '1,,000']) {
      expect(validateManwon(text)).toEqual(
        invalid('쉼표 위치를 확인해 주세요'),
      );
    }
  });

  it('보증금 100억, 월세 1,000만원까지만 받는다', () => {
    expect(validateManwon('1,000,000', MONEY_LIMIT.deposit)).toEqual(
      valid(1_000_000),
    );
    expect(validateManwon('1,000,001', MONEY_LIMIT.deposit)).toEqual(
      invalid('보증금은 100억 원까지 넣을 수 있어요'),
    );
    expect(validateManwon('1,000', MONEY_LIMIT.monthlyRent)).toEqual(
      valid(1_000),
    );
    expect(validateManwon('99,999,999', MONEY_LIMIT.monthlyRent)).toEqual(
      invalid('월세는 1,000만원까지 넣을 수 있어요'),
    );
  });

  it('백엔드 Integer 범위를 넘으면 오류', () => {
    expect(validateManwon(String(MAX_MANWON))).toEqual(valid(MAX_MANWON));
    expect(validateManwon(String(MAX_MANWON + 1))).toEqual(
      invalid('입력할 수 있는 금액을 넘었어요'),
    );
    expect(validateManwon('99999999999999999999')).toEqual(
      invalid('입력할 수 있는 금액을 넘었어요'),
    );
  });

  it('올바른 금액은 쉼표를 붙여 보여 준다', () => {
    expect(formatNumber(1000)).toBe('1,000');
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(null)).toBe('');
  });
});

describe('면적 직접 입력 글자 제한 (#180)', () => {
  it('정수 3자리, 소수 1자리, 점 하나까지만 남긴다', () => {
    expect(limitAreaText('24.5')).toBe('24.5');
    expect(limitAreaText('23.149')).toBe('23.1');
    expect(limitAreaText('123456')).toBe('123');
    expect(limitAreaText('12..3')).toBe('12.3');
    expect(limitAreaText('㎡ 2a4,5')).toBe('245');
    expect(limitAreaText('')).toBe('');
  });
});
