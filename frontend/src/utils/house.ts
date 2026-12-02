// 집 입력(B1) 계산 규칙 (PRD 8장, FR-IN-03, FR-IN-08부터 FR-IN-10)

// 전월세전환율(%). PRD 13장에서 6% 고정과 지역별 중 미정이라 우선 6%
export const CONVERSION_RATE = 6;

// 월세로 치면 = 월세 + 보증금 × 전환율 ÷ 12 (만원 단위)
// 예) 60 + 1,000 × 6% ÷ 12 = 65
export function convertedRent(deposit: number, monthlyRent: number): number {
  return monthlyRent + (deposit * CONVERSION_RATE) / 100 / 12;
}

// 화면 표시: 정수면 그대로, 아니면 소수 첫째 자리까지 (67.5)
export function formatConvertedRent(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return rounded.toLocaleString('ko-KR', { maximumFractionDigits: 1 });
}

// 면적은 안에서는 항상 ㎡로 다룬다 (1평 = 3.3058㎡)
export const SQM_PER_PYEONG = 3.3058;
export const AREA_MIN = 10;
export const AREA_MAX = 150;
export const DEFAULT_AREA = 24;

export type AreaUnit = 'SQM' | 'PYEONG';

export function toPyeong(sqm: number): number {
  return Math.round((sqm / SQM_PER_PYEONG) * 10) / 10;
}

export function toSqm(pyeong: number): number {
  return Math.round(pyeong * SQM_PER_PYEONG * 10) / 10;
}

// 비교 범위: 전용면적 ±20% (24㎡ → 19.2에서 28.8㎡, 화면은 19에서 29)
export function compareRange(sqm: number): [number, number] {
  return [Math.round(sqm * 0.8), Math.round(sqm * 1.2)];
}

export function isAreaInRange(sqm: number): boolean {
  return sqm >= AREA_MIN && sqm <= AREA_MAX;
}

// ㎡로 10보다 작게 넣었으면 평으로 넣은 것일 수 있다 (예: 8 → 8평은 26.4㎡)
export function looksLikePyeong(value: number, unit: AreaUnit): boolean {
  return unit === 'SQM' && value > 0 && value < AREA_MIN;
}

// 숫자 칸: 숫자만 남기고 쉼표를 붙여 보여 준다
export function parseManwon(text: string): number | null {
  const digits = text.replace(/[^\d]/g, '');
  return digits === '' ? null : Number(digits);
}

export function formatNumber(value: number | null): string {
  return value === null ? '' : value.toLocaleString('ko-KR');
}
