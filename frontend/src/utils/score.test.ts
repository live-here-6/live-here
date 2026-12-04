import { PRESET_WEIGHTS, SCORE_CURVE } from '../constants/score.ts';
import { calculateScore, curveScore, decideVerdict } from './score.ts';

const BALANCED = PRESET_WEIGHTS.BALANCED;

describe('calculateScore 공통 예시표 (FE, BE 테스트가 모두 통과해야 함)', () => {
  it('가격 56, 출퇴근 79, 생활 83 / 40, 35, 25 → 70.8, 화면 71점, 고민각', () => {
    expect(
      calculateScore({ price: 56, commute: 79, amenity: 83 }, BALANCED),
    ).toEqual({ totalScore: 70.8, displayScore: 71, verdict: 'MAYBE' });
  });

  it('가격 85, 출퇴근 80, 인프라 79 / 40, 35, 25 → 81.75, 화면 82점, 살각', () => {
    expect(
      calculateScore({ price: 85, commute: 80, amenity: 79 }, BALANCED),
    ).toEqual({ totalScore: 81.75, displayScore: 82, verdict: 'GOOD' });
  });

  it('빠진 항목: 가격 없음, 출퇴근 79, 생활 83 / 40, 35, 25 → 80.67, 화면 81점, 살각', () => {
    expect(
      calculateScore({ price: null, commute: 79, amenity: 83 }, BALANCED),
    ).toEqual({ totalScore: 80.67, displayScore: 81, verdict: 'GOOD' });
  });
});

describe('calculateScore 빠진 항목', () => {
  it('남은 비중을 반올림하지 않는다 (58%, 42%로 반올림하면 80.68이 된다)', () => {
    const result = calculateScore(
      { price: null, commute: 79, amenity: 83 },
      BALANCED,
    );
    expect(result?.totalScore).not.toBe(80.68);
  });

  it('시설을 건너뛰어 인프라 비중이 0이면 가격과 출퇴근만 합친다', () => {
    expect(
      calculateScore(
        { price: 56, commute: 79, amenity: null },
        { price: 55, commute: 45, amenity: 0 },
      ),
    ).toEqual({ totalScore: 66.35, displayScore: 66, verdict: 'MAYBE' });
  });

  it('비중이 0인 항목은 점수가 있어도 빼고 합친다', () => {
    expect(
      calculateScore(
        { price: 56, commute: 79, amenity: 100 },
        { price: 55, commute: 45, amenity: 0 },
      )?.totalScore,
    ).toBe(66.35);
  });

  it('판정할 항목이 하나도 없으면 null', () => {
    expect(
      calculateScore({ price: null, commute: null, amenity: null }, BALANCED),
    ).toBeNull();
    expect(
      calculateScore(
        { price: null, commute: 79, amenity: null },
        { price: 100, commute: 0, amenity: 0 },
      ),
    ).toBeNull();
  });
});

describe('calculateScore 반올림', () => {
  it('79.5는 화면 80점, 살각 ("80점인데 고민각"이 나오지 않게)', () => {
    expect(
      calculateScore(
        { price: 80, commute: 79, amenity: null },
        { price: 50, commute: 50, amenity: 0 },
      ),
    ).toEqual({ totalScore: 79.5, displayScore: 80, verdict: 'GOOD' });
  });

  it('소수 둘째 자리 경계값은 0.5에서 올린다 (80.125 → 80.13, Java HALF_UP과 같게)', () => {
    // 가성비형 60/25/15에서 가격이 빠짐: (79×25 + 82×15) ÷ 40 = 80.125
    expect(
      calculateScore(
        { price: null, commute: 79, amenity: 82 },
        PRESET_WEIGHTS.VALUE,
      ),
    ).toEqual({ totalScore: 80.13, displayScore: 80, verdict: 'GOOD' });
  });

  it('부동소수 오차가 없다 (56 × 0.4 = 22.400000000000002 문제)', () => {
    expect(
      calculateScore(
        { price: 56, commute: null, amenity: null },
        { price: 40, commute: 35, amenity: 25 },
      )?.totalScore,
    ).toBe(56);
  });
});

describe('calculateScore 입력 검사', () => {
  it('정수가 아니거나 0~100 밖의 점수, 비중은 오류', () => {
    expect(() =>
      calculateScore({ price: 56.5, commute: 79, amenity: 83 }, BALANCED),
    ).toThrow(RangeError);
    expect(() =>
      calculateScore({ price: 101, commute: 79, amenity: 83 }, BALANCED),
    ).toThrow(RangeError);
    expect(() =>
      calculateScore(
        { price: 56, commute: 79, amenity: 83 },
        { price: -5, commute: 80, amenity: 25 },
      ),
    ).toThrow(RangeError);
  });
});

describe('decideVerdict', () => {
  it('80점 이상 살각, 60점 이상 고민각, 그 아래 패스각', () => {
    expect(decideVerdict(100)).toBe('GOOD');
    expect(decideVerdict(80)).toBe('GOOD');
    expect(decideVerdict(79)).toBe('MAYBE');
    expect(decideVerdict(60)).toBe('MAYBE');
    expect(decideVerdict(59)).toBe('PASS');
    expect(decideVerdict(0)).toBe('PASS');
  });
});

describe('PRESET_WEIGHTS', () => {
  it('프리셋 비중은 모두 합계 100, 5% 단위', () => {
    for (const weights of Object.values(PRESET_WEIGHTS)) {
      const values = Object.values(weights);
      expect(values.reduce((sum, w) => sum + w, 0)).toBe(100);
      for (const w of values) expect(w % 5).toBe(0);
    }
  });
});

describe('curveScore 꺾은선 점수 (서버 ScoreCalculator와 같은 값)', () => {
  it('가격: diffRate -4.9 → 90, 8.1 → 56, 범위 밖은 양끝', () => {
    expect(curveScore(SCORE_CURVE.price, -4.9)).toBe(90);
    expect(curveScore(SCORE_CURVE.price, 8.1)).toBe(56);
    expect(curveScore(SCORE_CURVE.price, -20)).toBe(100);
    expect(curveScore(SCORE_CURVE.price, 45)).toBe(0);
  });

  it('출퇴근 38분 → 79, 시설 4분 → 96, 13분 → 52', () => {
    expect(curveScore(SCORE_CURVE.commute, 38)).toBe(79);
    expect(curveScore(SCORE_CURVE.facility, 4)).toBe(96);
    expect(curveScore(SCORE_CURVE.facility, 7)).toBe(83);
    expect(curveScore(SCORE_CURVE.facility, 13)).toBe(52);
  });

  it('0.5는 올린다 (51.5 → 52, 78.5 → 79)', () => {
    // 가격 9.5% → 80 - 9.5 × 3 = 51.5 → 52
    expect(curveScore(SCORE_CURVE.price, 9.5)).toBe(52);
    // 출퇴근 52.5분 → 70 - 7.5 × 2 = 55
    expect(curveScore(SCORE_CURVE.commute, 52.5)).toBe(55);
    // 시설 11.5분 → 70 - 1.5 × 6 = 61
    expect(curveScore(SCORE_CURVE.facility, 11.5)).toBe(61);
    // 가격 0.5% → 80 - 1.5 = 78.5 → 79
    expect(curveScore(SCORE_CURVE.price, 0.5)).toBe(79);
  });
});
