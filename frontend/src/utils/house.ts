import type { BuildingType } from '../constants/building.ts';

// 집 입력(B1) 계산 규칙 (PRD 8장, FR-IN-03, FR-IN-08부터 FR-IN-10)

// 전월세전환율(%). 한국부동산원 서울 2026년 9월 (12/3 결정). 백엔드 시세 비교와 같은 값이어야 한다
export const CONVERSION_RATE: Record<BuildingType, number> = {
  APARTMENT: 4.8,
  VILLA: 4.6,
  OFFICETEL: 6.1,
};

// 월세로 치면 = 월세 + 보증금 × 전환율 ÷ 12 (만원 단위)
// 예) 오피스텔 60 + 1,200 × 6.1% ÷ 12 = 66.1
export function convertedRent(
  deposit: number,
  monthlyRent: number,
  buildingType: BuildingType,
): number {
  return monthlyRent + (deposit * CONVERSION_RATE[buildingType]) / 100 / 12;
}

// 화면 표시: 정수면 그대로, 아니면 소수 첫째 자리까지 (67.5)
export function formatConvertedRent(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return rounded.toLocaleString('ko-KR', { maximumFractionDigits: 1 });
}

// 면적은 안에서는 항상 ㎡로 다룬다 (1평 = 3.3058㎡)
export const SQM_PER_PYEONG = 3.3058;
export const AREA_MIN = 10;
// 상한은 백엔드 평가 저장 범위(10에서 85㎡)와 같아야 한다
export const AREA_MAX = 85;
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

// 면적 직접 입력 칸 글자 제한 (#180). 붙여넣기도 같다. 숫자와 점 하나만 남기고 정수 3자리, 소수 1자리까지.
// 정수 3자리는 범위(85㎡, 25.7평)보다 넉넉하게 두어 151처럼 넘친 값도 범위 안내로 알려 준다
export function limitAreaText(text: string): string {
  const [whole, ...rest] = text.replace(/[^\d.]/g, '').split('.');
  const decimal = rest.length > 0 ? `.${rest.join('').slice(0, 1)}` : '';
  return whole.slice(0, 3) + decimal;
}

// ㎡로 10보다 작게 넣었으면 평으로 넣은 것일 수 있다 (예: 8 → 8평은 26.4㎡)
export function looksLikePyeong(value: number, unit: AreaUnit): boolean {
  return unit === 'SQM' && value > 0 && value < AREA_MIN;
}

// 금액은 백엔드에서 Integer(만원 단위)라 int 최댓값을 넘지 않게 한다
export const MAX_MANWON = 2_147_483_647;

// 현실적인 금액 상한 (만원). 백엔드 MoneyLimit과 같은 값이라 넘으면 서버도 400으로 막는다
export const MONEY_LIMIT = {
  deposit: { max: 1_000_000, message: '보증금은 100억 원까지 넣을 수 있어요' },
  monthlyRent: { max: 1_000, message: '월세는 1,000만원까지 넣을 수 있어요' },
} as const;

export type ManwonResult =
  | { status: 'empty' }
  | { status: 'valid'; value: number }
  | { status: 'invalid'; message: string };

// 금액 칸 검사. 붙여넣기도 받되, 다른 금액으로 바꾸지 않고 잘못된 입력은 그대로 오류로 알린다
// - 허용: 1000, 1,000(세 자리마다 쉼표), 0
// - 소수, 음수, 글자나 단위, 잘못된 쉼표, int 범위를 넘는 값은 오류
export function validateManwon(
  text: string,
  limit?: { max: number; message: string },
): ManwonResult {
  const trimmed = text.trim();
  if (trimmed === '') return { status: 'empty' };

  // -60처럼 숫자만 있는 음수일 때만 0 이상으로 넣으라고 알린다 (-50abc는 아래에서 숫자만)
  if (/^-[\d,]+(\.\d*)?$/.test(trimmed)) {
    return { status: 'invalid', message: '0 이상으로 입력해 주세요' };
  }
  if (/^[\d,]*\.\d*$/.test(trimmed)) {
    return { status: 'invalid', message: '만원 단위 정수로 입력해 주세요' };
  }
  if (!/^[\d,]+$/.test(trimmed)) {
    return { status: 'invalid', message: '숫자만 입력해 주세요' };
  }
  if (trimmed.includes(',') && !/^\d{1,3}(,\d{3})+$/.test(trimmed)) {
    return { status: 'invalid', message: '쉼표 위치를 확인해 주세요' };
  }

  const value = Number(trimmed.replace(/,/g, ''));
  if (!Number.isSafeInteger(value) || value > MAX_MANWON) {
    return { status: 'invalid', message: '입력할 수 있는 금액을 넘었어요' };
  }
  if (limit && value > limit.max) {
    return { status: 'invalid', message: limit.message };
  }
  return { status: 'valid', value };
}

export function formatNumber(value: number | null): string {
  return value === null ? '' : value.toLocaleString('ko-KR');
}

// API 금액은 만원 단위. 큰 보증금은 억 단위로 나눠 읽기 쉽게 표시한다.
export function formatDeposit(value: number): string {
  if (value < 10_000) return formatNumber(value);
  const remainder = value % 10_000;
  return `${formatNumber(Math.floor(value / 10_000))}억${remainder ? ` ${formatNumber(remainder)}` : ''}`;
}
