import type { AmenityType } from '../constants/amenity.ts';
import type { BuildingType } from '../constants/building.ts';
import type { Preset, Weights } from '../constants/score.ts';
import { ApiError, request } from './client.ts';
import { MOCK_HAS_CRITERIA_KEY, mockDelay, USE_MOCK } from './mock.ts';

// 행안부에서 고른 회사 주소. 좌표는 백엔드가 bdMgtSn으로 찾으므로 보내지 않는다
export interface Workplace {
  address: string;
  // 이름 없는 건물이면 null
  buildingName: string | null;
  // 행안부 건물관리번호 (숫자 25자리)
  bdMgtSn: string;
}

// 화면에 보여 줄 회사 이름. 건물 이름이 없으면 주소
export function workplaceName(workplace: Workplace): string {
  return workplace.buildingName ?? workplace.address;
}

// 회사, 집 주소 검색 결과 (GET /api/workplace-candidates). 저장하는 Workplace에 지번이 더 붙는다.
// 카카오가 도로명으로 위치를 못 찾으면(예: 군자역5호선승강장 1) 지번으로 다시 찾는다 (api/address.ts locateAddress)
export interface AddressSearchResult extends Workplace {
  jibunAddress?: string | null;
}

// 나의 기준 (API 명세 GET, PUT /api/me/criteria)
export interface Criteria {
  workplace: Workplace;
  buildingType: BuildingType;
  amenities: AmenityType[];
  preset: Preset;
  weights: Weights;
}

// mock 모드에서 저장한 기준을 기억해 두는 곳
const MOCK_CRITERIA_KEY = 'livehere:mock-criteria';

// 통째로 저장한다 (온보딩 끝, 마이페이지 수정)
export function saveCriteria(criteria: Criteria): Promise<void> {
  if (USE_MOCK) {
    sessionStorage.setItem(MOCK_HAS_CRITERIA_KEY, '1');
    sessionStorage.setItem(MOCK_CRITERIA_KEY, JSON.stringify(criteria));
    return mockDelay(undefined);
  }
  return request<void>('/api/me/criteria', { method: 'PUT', body: criteria });
}

// 내 기준. 온보딩 전이면 404 CRITERIA_NOT_FOUND라 null을 돌려준다
export async function getCriteria(): Promise<Criteria | null> {
  if (USE_MOCK) {
    const saved = sessionStorage.getItem(MOCK_CRITERIA_KEY);
    return mockDelay(saved ? (JSON.parse(saved) as Criteria) : null);
  }
  try {
    return await request<Criteria>('/api/me/criteria');
  } catch (error) {
    if (error instanceof ApiError && error.code === 'CRITERIA_NOT_FOUND') {
      return null;
    }
    throw error;
  }
}
