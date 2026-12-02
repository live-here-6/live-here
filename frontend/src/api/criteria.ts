import type { AmenityType } from '../constants/amenity.ts';
import type { BuildingType } from '../constants/building.ts';
import type { Preset, Weights } from '../constants/score.ts';
import { request } from './client.ts';
import { MOCK_HAS_CRITERIA_KEY, mockDelay, USE_MOCK } from './mock.ts';

export interface Workplace {
  name: string;
  lat: number;
  lng: number;
}

// 나의 기준 (API 명세 GET, PUT /api/me/criteria)
export interface Criteria {
  workplace: Workplace;
  buildingType: BuildingType;
  amenities: AmenityType[];
  preset: Preset;
  weights: Weights;
}

// 통째로 저장한다 (온보딩 끝, 마이페이지 수정)
export function saveCriteria(criteria: Criteria): Promise<void> {
  if (USE_MOCK) {
    sessionStorage.setItem(MOCK_HAS_CRITERIA_KEY, '1');
    return mockDelay(undefined);
  }
  return request<void>('/api/me/criteria', { method: 'PUT', body: criteria });
}
