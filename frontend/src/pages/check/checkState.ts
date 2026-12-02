import { useOutletContext } from 'react-router';
import type { HouseLocation } from '../../api/address.ts';
import type { AreaBand } from '../../constants/area.ts';
import type { BuildingType } from '../../constants/building.ts';
import { DEFAULT_AREA, type AreaUnit } from '../../utils/house.ts';

// 집 확인하기 입력값. B1에서 받아 B2(로딩), B3(결과)로 넘기고,
// 결과 화면에서 ‹를 누르면 값이 채워진 B1로 돌아온다 (PRD 9.2). 메모리에만 둔다
export interface CheckDraft {
  location: HouseLocation | null;
  // null이면 나의 기준에 저장한 건물 종류를 쓴다
  buildingType: BuildingType | null;
  deposit: number | null;
  monthlyRent: number | null;
  // EXACT: 전용면적 직접 입력, BAND: 크기 구간 (B1S)
  areaMode: 'EXACT' | 'BAND';
  exclusiveArea: number;
  areaBand: AreaBand;
  unit: AreaUnit;
}

export interface CheckContext {
  draft: CheckDraft;
  update: (patch: Partial<CheckDraft>) => void;
}

export const INITIAL_CHECK_DRAFT: CheckDraft = {
  location: null,
  buildingType: null,
  deposit: null,
  monthlyRent: null,
  areaMode: 'EXACT',
  exclusiveArea: DEFAULT_AREA,
  areaBand: 'SMALL',
  unit: 'SQM',
};

export const CHECK_PATH = {
  INPUT: '/check',
  LOADING: '/check/loading',
} as const;

export function useCheck() {
  return useOutletContext<CheckContext>();
}

// 가격 비교 API(GET /api/rent-comparisons)에 넘길 값 (API 명세)
export interface CheckRequest {
  lat: number;
  lng: number;
  locationSource: 'ADDRESS' | 'BUILDING' | 'PIN';
  placeName: string;
  dongName: string;
  buildingType: BuildingType;
  deposit: number;
  monthlyRent: number;
  exclusiveArea: number | null;
  areaBand: AreaBand | null;
}

// 비어 있는 필수 칸 (E1). 면적은 슬라이더라 항상 값이 있다
export type CheckField = 'location' | 'deposit' | 'monthlyRent';

export function missingFields(draft: CheckDraft): CheckField[] {
  const missing: CheckField[] = [];
  if (!draft.location) missing.push('location');
  if (draft.deposit === null) missing.push('deposit');
  if (draft.monthlyRent === null) missing.push('monthlyRent');
  return missing;
}

export function toCheckRequest(
  draft: CheckDraft,
  buildingType: BuildingType,
): CheckRequest | null {
  const { location, deposit, monthlyRent } = draft;
  if (!location || deposit === null || monthlyRent === null) return null;
  return {
    lat: location.lat,
    lng: location.lng,
    locationSource: location.source,
    placeName: location.placeName,
    dongName: location.dongName,
    buildingType,
    deposit,
    monthlyRent,
    exclusiveArea: draft.areaMode === 'EXACT' ? draft.exclusiveArea : null,
    areaBand: draft.areaMode === 'BAND' ? draft.areaBand : null,
  };
}
