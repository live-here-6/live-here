import {
  appliedPreset,
  isValidWeights,
  presetWeights,
  setWeight,
  totalWeight,
} from './weights.ts';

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

describe('setWeight', () => {
  const balanced = presetWeights('BALANCED', true);

  it('움직인 항목만 바뀌고 나머지는 그대로', () => {
    expect(setWeight(balanced, 'price', 50)).toEqual({
      price: 50,
      commute: 35,
      amenity: 25,
    });
  });

  it('합계가 100이 아니어도 그대로 둔다 (사용자가 직접 맞춘다)', () => {
    const next = setWeight(balanced, 'price', 60);
    expect(totalWeight(next)).toBe(120);
    expect(isValidWeights(next, true)).toBe(false);
  });

  it('5% 단위로 맞추고 0에서 100 사이로 제한한다', () => {
    expect(setWeight(balanced, 'commute', 42).commute).toBe(40);
    expect(setWeight(balanced, 'commute', 130).commute).toBe(100);
    expect(setWeight(balanced, 'commute', -10).commute).toBe(0);
  });

  it('세 항목을 직접 맞춰 합계 100이 되면 시작할 수 있다', () => {
    let weights = setWeight(balanced, 'price', 50);
    weights = setWeight(weights, 'commute', 30);
    weights = setWeight(weights, 'amenity', 20);
    expect(totalWeight(weights)).toBe(100);
    expect(isValidWeights(weights, true)).toBe(true);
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

describe('appliedPreset', () => {
  const criteria = { preset: 'COMMUTE' as const, amenities: ['SUBWAY'] };
  it('중요도를 안 바꿨으면 나의 기준 프리셋', () => {
    expect(
      appliedPreset({ price: 25, commute: 60, amenity: 15 }, false, criteria),
    ).toBe('COMMUTE');
  });
  it('바꾼 값이 프리셋과 같으면 그 프리셋, 아니면 직접 조정', () => {
    expect(
      appliedPreset({ price: 40, commute: 35, amenity: 25 }, true, criteria),
    ).toBe('BALANCED');
    expect(
      appliedPreset({ price: 50, commute: 30, amenity: 20 }, true, criteria),
    ).toBe('CUSTOM');
  });
  it('시설이 없으면 시설 없는 프리셋 값과 비교한다', () => {
    const none = { preset: 'VALUE' as const, amenities: [] };
    expect(appliedPreset(presetWeights('VALUE', false), true, none)).toBe(
      'VALUE',
    );
  });
});
