import { useOutletContext } from 'react-router';
import { houseName, isPinned, type HouseLocation } from '../../api/address.ts';
import type { Criteria } from '../../api/criteria.ts';
import type { SavedEvaluation } from '../../api/evaluation.ts';
import type { BuildingType } from '../../constants/building.ts';
import type { Weights } from '../../constants/score.ts';
import {
  DEFAULT_AREA,
  isAreaInRange,
  validateManwon,
  type AreaUnit,
  type ManwonResult,
} from '../../utils/house.ts';

// 집 확인하기 입력값. B1에서 받아 B2(로딩), B3(결과)로 넘기고,
// 결과 화면에서 ‹를 누르면 값이 채워진 B1로 돌아온다 (PRD 9.2).
// 위치는 메모리에만 두고, 나머지는 새로고침에 대비해 sessionStorage에도 둔다 (keepDraft)
export interface CheckDraft {
  location: HouseLocation | null;
  // 검색 시작점일 뿐 실제 집 위치가 아니다. 좌표는 메모리에만 둔다.
  neighborhood?: { name: string; lat: number; lng: number } | null;
  // null이면 나의 기준에 저장한 건물 종류를 쓴다
  buildingType: BuildingType | null;
  // 금액은 입력한 글자 그대로 두고, 숫자는 항상 validateManwon으로 검사해서 꺼낸다.
  // 그래서 잘못된 입력(60.5, -60 등)이 다른 금액으로 바뀌어 쓰이지 않는다
  depositText: string;
  monthlyRentText: string;
  exclusiveArea: number;
  // 직접 입력한 면적이 범위(10에서 85㎡)를 벗어났거나 확인이 필요할 때의 안내.
  // 해결되기 전에는 이전 면적으로 조용히 넘어가지 않도록 다음 단계를 막는다
  areaError: string | null;
  unit: AreaUnit;
  // 결과 화면에서 이 결과에만 바꾼 중요도 (B3W). 더 나은 동네(C3, C4)도 이 중요도로 본다.
  // 확인하기를 새로 누르면 지운다. null이면 나의 기준 중요도
  weights?: Weights | null;
}

export interface CheckContext {
  draft: CheckDraft;
  update: (patch: Partial<CheckDraft>) => void;
  // 지금 입력을 보관하고 바꾼 입력으로 B1을 새로 연다. 뒤로 가면 되살린다 (CheckLayout)
  restartInput: (patch: Partial<CheckDraft>) => void;
  // 집 확인하기를 떠나 맨 처음 B1 전 화면(보통 홈)으로 간다
  exit: () => void;
  // 집 확인하기를 떠나 맨 처음 B1 전 화면 위에 이 화면을 연다 (결과 저장 뒤 "보기" → 저장한 집)
  leaveTo: (to: string) => void;
  // exit가 홈으로 가면 true. 저장한 집에서 시작했으면 그 화면으로 돌아가서 false
  exitHome: boolean;
  // 집 확인하기를 시작한 입력. 저장한 집에서 들어오면 그 집으로 채운 입력이고, 아니면 빈 입력이다.
  // 홈으로 갈 때 이것과 달라야 사용자가 입력한 내용이 있다고 본다
  startDraft: CheckDraft;
}

// 저장한 집에서 집 확인하기로 갈 때 붙이는 표시. 나가기가 홈이 아닌 저장한 집으로 돌아간다
export const FROM_SAVED_STATE = { fromSaved: true };

// 저장한 집을 지금 나의 기준으로 볼 때 B1에 넘기는 표시 (지금 내 기준으로 보기).
// prefill: 저장한 집으로 채운 입력, autoCheck: B1을 거치지 않고 바로 결과를 연다
export interface FromSavedPrefill {
  fromSaved: true;
  prefill: CheckDraft;
  autoCheck: true;
}

export function prefillOf(state: unknown): CheckDraft | null {
  const prefill = (state as Partial<FromSavedPrefill> | null)?.prefill;
  return prefill ?? null;
}

export function isAutoCheck(state: unknown): boolean {
  return (state as Partial<FromSavedPrefill> | null)?.autoCheck === true;
}

// 저장한 집의 주소, 금액, 면적, 건물 종류로 B1 입력을 채운다. 중요도는 나의 기준을 쓴다(null)
export function savedHouseDraft(
  location: HouseLocation,
  house: SavedEvaluation['house'],
): CheckDraft {
  return {
    ...INITIAL_CHECK_DRAFT,
    location,
    neighborhood: null,
    buildingType: house.buildingType,
    depositText: String(house.deposit),
    monthlyRentText: String(house.monthlyRent),
    exclusiveArea: house.exclusiveArea,
    unit: 'SQM',
    weights: null,
  };
}

// 저장할 때 기준과 지금 나의 기준이 같은지. 다를 때만 저장한 집 상세에 "지금 내 기준으로 보기"를 보여 준다.
// 건물 종류는 집마다 따로라 비교하지 않는다
export function sameCriteria(
  saved: SavedEvaluation['criteria'],
  current: Criteria,
): boolean {
  return (
    saved.workplace.address === current.workplace.address &&
    saved.workplace.bdMgtSn === current.workplace.bdMgtSn &&
    saved.preset === current.preset &&
    saved.weights.price === current.weights.price &&
    saved.weights.commute === current.weights.commute &&
    saved.weights.amenity === current.weights.amenity &&
    saved.amenities.join(',') === current.amenities.join(',')
  );
}

export const INITIAL_CHECK_DRAFT: CheckDraft = {
  location: null,
  buildingType: null,
  depositText: '',
  monthlyRentText: '',
  exclusiveArea: DEFAULT_AREA,
  areaError: null,
  unit: 'SQM',
};

// 새로고침해도 되살리는 입력 (#157 E-01). 위치(주소, 핀, 동 좌표)와 카카오 결과는 저장하지 않는다 (#160).
// 집 확인하기를 떠나면 지운다 (CheckLayout)
const KEPT_DRAFT_KEY = 'livehere:check-draft';
const KEPT_FIELDS = [
  'buildingType',
  'depositText',
  'monthlyRentText',
  'exclusiveArea',
  'unit',
] as const;

export function keepDraft(draft: CheckDraft) {
  const kept = Object.fromEntries(KEPT_FIELDS.map((key) => [key, draft[key]]));
  sessionStorage.setItem(KEPT_DRAFT_KEY, JSON.stringify(kept));
}

export function forgetDraft() {
  sessionStorage.removeItem(KEPT_DRAFT_KEY);
}

export function restoredDraft(): CheckDraft {
  try {
    const kept: Record<string, unknown> = JSON.parse(
      sessionStorage.getItem(KEPT_DRAFT_KEY) ?? '{}',
    );
    // 모양이 다른 값(이전 버전 등)은 버리고 기본값을 쓴다
    const valid = KEPT_FIELDS.filter((key) =>
      key === 'buildingType'
        ? typeof kept[key] === 'string' || kept[key] === null
        : typeof kept[key] === typeof INITIAL_CHECK_DRAFT[key],
    ).map((key) => [key, kept[key]]);
    return { ...INITIAL_CHECK_DRAFT, ...Object.fromEntries(valid) };
  } catch {
    return INITIAL_CHECK_DRAFT;
  }
}

export const CHECK_PATH = {
  INPUT: '/check',
  // B1P 지도에서 위치 찍기
  PIN: '/check/pin',
  // B2 살펴보는 중과 B3 결과(오류 E2, E3 포함)를 같은 주소에서 보여 준다
  RESULT: '/check/result',
  // C3 더 나은 동네 (C3L 비교 중, C3N 추천 없음 포함)와 C4 대안 동네 리포트
  NEIGHBORHOODS: '/check/neighborhoods',
} as const;

export function useCheck() {
  return useOutletContext<CheckContext>();
}

// 평가 API에 넘길 값 (API 명세 POST /api/evaluations). placeName은 화면 표시용
export interface CheckRequest {
  lat: number;
  lng: number;
  // 행안부 건물관리번호. 지도 핀으로 정했으면 null
  bdMgtSn: string | null;
  // DONG: 더 나은 동네 상세(C4). 동 주소의 카카오 좌표(동 중심 근처)로 평가한다
  locationSource: 'ADDRESS' | 'BUILDING' | 'PIN' | 'DONG';
  placeName: string;
  // 공유 문구에 쓰는 건물 이름. 없으면 동 이름까지만 보낸다
  buildingName?: string | null;
  dongName: string;
  buildingType: BuildingType;
  deposit: number;
  monthlyRent: number;
  exclusiveArea: number;
}

export type CheckField = 'location' | 'deposit' | 'monthlyRent';
export type MoneyField = 'deposit' | 'monthlyRent';

export function moneyResult(
  draft: CheckDraft,
  field: MoneyField,
): ManwonResult {
  return validateManwon(
    field === 'deposit' ? draft.depositText : draft.monthlyRentText,
  );
}

// 검사를 통과한 금액만 돌려준다. 비었거나 잘못됐으면 null
export function moneyValue(draft: CheckDraft, field: MoneyField) {
  const result = moneyResult(draft, field);
  return result.status === 'valid' ? result.value : null;
}

// 비어 있는 필수 칸 (E1). 면적은 슬라이더라 항상 값이 있다
export function missingFields(draft: CheckDraft): CheckField[] {
  const missing: CheckField[] = [];
  if (!draft.location) missing.push('location');
  if (moneyResult(draft, 'deposit').status === 'empty') missing.push('deposit');
  if (moneyResult(draft, 'monthlyRent').status === 'empty') {
    missing.push('monthlyRent');
  }
  return missing;
}

// 값은 있지만 형식이 잘못된 금액 칸
export function invalidFields(draft: CheckDraft): MoneyField[] {
  return (['deposit', 'monthlyRent'] as const).filter(
    (field) => moneyResult(draft, field).status === 'invalid',
  );
}

// 보증금과 월세가 둘 다 0이면 환산 월세가 0원이라 가격을 비교할 수 없다 (#180). 하나만 0은 괜찮다
export function isRentMissing(draft: CheckDraft): boolean {
  return (
    moneyValue(draft, 'deposit') === 0 && moneyValue(draft, 'monthlyRent') === 0
  );
}

// 면적: 안내가 없고 10에서 85㎡ 안이어야 한다
export function isAreaValid(draft: CheckDraft): boolean {
  return draft.areaError === null && isAreaInRange(draft.exclusiveArea);
}

export function toCheckRequest(
  draft: CheckDraft,
  buildingType: BuildingType,
): CheckRequest | null {
  const { location } = draft;
  const deposit = moneyValue(draft, 'deposit');
  const monthlyRent = moneyValue(draft, 'monthlyRent');
  if (!location || deposit === null || monthlyRent === null) return null;
  if (!isAreaValid(draft) || isRentMissing(draft)) return null;
  return {
    lat: location.lat,
    lng: location.lng,
    bdMgtSn: location.bdMgtSn,
    locationSource: isPinned(location) ? 'PIN' : 'ADDRESS',
    placeName: houseName(location),
    buildingName: isPinned(location) ? null : location.buildingName,
    dongName: location.dongName,
    buildingType,
    deposit,
    monthlyRent,
    exclusiveArea: draft.exclusiveArea,
  };
}

// 결과 화면에 들어올 수 있는 입력인지 확인하고 API 요청 값으로 바꾼다.
// 건물 종류는 B1에서 확인하기를 누를 때 정해 둔다
export function draftToRequest(draft: CheckDraft): CheckRequest | null {
  if (!draft.buildingType || missingFields(draft).length > 0) return null;
  return toCheckRequest(draft, draft.buildingType);
}
