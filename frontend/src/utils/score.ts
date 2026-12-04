import {
  SCORE_ITEMS,
  type ItemScores,
  type ScoreCurve,
  type Weights,
} from '../constants/score.ts';
import {
  VERDICT,
  VERDICT_THRESHOLD,
  type Verdict,
} from '../constants/verdict.ts';

export interface ScoreResult {
  // 저장할 때 보내는 합산 점수. 소수 둘째 자리 반올림 (예: 70.8, 80.67)
  totalScore: number;
  // 화면에 보이는 점수. totalScore를 반올림한 정수 (예: 71, 81)
  displayScore: number;
  // 판정은 displayScore로 정한다. 그래서 화면에 80점이면 항상 살각
  verdict: Verdict;
}

// 0 이상 정수 a / b를 0.5에서 올려 반올림한다 (Java HALF_UP과 같다).
// 소수를 거치지 않아 56 × 0.4 = 22.400000000000002 같은 오차가 없다.
export function divideRoundHalfUp(a: number, b: number): number {
  return Math.floor((2 * a + b) / (2 * b));
}

// 꺾은선 점수 (서버 ScoreCalculator.interpolate와 같은 계산). 기준점 사이는 직선으로 잇고
// 정수로 반올림한다. x는 소수 한 자리까지 받는다 (가격 diffRate). 서버가 점수를 주므로
// 화면에서는 mock과 점수 안내 그래프 위치에만 쓴다
export function curveScore(curve: ScoreCurve, x: number): number {
  const [first] = curve;
  const last = curve[curve.length - 1];
  if (!first || !last) throw new RangeError('기준점이 없어요');
  if (x <= first[0]) return first[1];
  if (x >= last[0]) return last[1];

  const x10 = Math.round(x * 10);
  for (let i = 1; i < curve.length; i++) {
    const [x0, y0] = curve[i - 1]!;
    const [x1, y1] = curve[i]!;
    if (x10 <= x1 * 10) {
      const dx10 = (x1 - x0) * 10;
      return divideRoundHalfUp(y0 * dx10 + (x10 - x0 * 10) * (y1 - y0), dx10);
    }
  }
  return last[1];
}

function assertInteger(value: number, name: string, min: number, max: number) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(
      `${name}는 ${min}~${max} 사이 정수여야 해요: ${value}`,
    );
  }
}

export function decideVerdict(displayScore: number): Verdict {
  if (displayScore >= VERDICT_THRESHOLD.GOOD) return VERDICT.GOOD;
  if (displayScore >= VERDICT_THRESHOLD.MAYBE) return VERDICT.MAYBE;
  return VERDICT.PASS;
}

// 합산 점수와 판정 (PRD 8.5, API 명세 반올림 규칙 12/2)
// - 합산 = Σ(점수 × 비중) ÷ 남은 비중의 합. 빠진 항목(null)이나 비중 0인 항목은 빼고,
//   남은 비중은 반올림하지 않는다
// - 정수끼리 먼저 더하고 마지막에 한 번만 나눈다 (서버도 같은 순서)
// - 판정할 항목이 하나도 없으면 null
export function calculateScore(
  scores: ItemScores,
  weights: Weights,
): ScoreResult | null {
  let weightedSum = 0;
  let weightSum = 0;

  for (const item of SCORE_ITEMS) {
    const score = scores[item];
    const weight = weights[item];
    assertInteger(weight, `${item} 비중`, 0, 100);
    if (score === null) continue;
    assertInteger(score, `${item} 점수`, 0, 100);
    weightedSum += score * weight;
    weightSum += weight;
  }

  if (weightSum === 0) return null;

  const totalCents = divideRoundHalfUp(weightedSum * 100, weightSum);
  const displayScore = divideRoundHalfUp(totalCents, 100);

  return {
    totalScore: totalCents / 100,
    displayScore,
    verdict: decideVerdict(displayScore),
  };
}
