import { useOutletContext } from 'react-router';
import type { Workplace } from '../../api/criteria.ts';
import type { AmenityType } from '../../constants/amenity.ts';
import type { BuildingType } from '../../constants/building.ts';
import type { Preset, Weights } from '../../constants/score.ts';
import { presetWeights } from '../../utils/weights.ts';

// 온보딩 중 입력은 프론트 메모리에만 두고, 마지막(A4)에 한 번 저장한다 (백엔드 기능 분배)
export interface OnboardingDraft {
  workplace: Workplace | null;
  buildingType: BuildingType | null;
  amenities: AmenityType[];
  // A3에서 "선택 완료"나 "건너뛰기"를 눌렀는지
  amenitiesDone: boolean;
  preset: Preset;
  weights: Weights;
}

export interface OnboardingContext {
  draft: OnboardingDraft;
  update: (patch: Partial<OnboardingDraft>) => void;
}

export const INITIAL_DRAFT: OnboardingDraft = {
  workplace: null,
  buildingType: null,
  amenities: [],
  amenitiesDone: false,
  preset: 'BALANCED',
  weights: presetWeights('BALANCED', true),
};

export const ONBOARDING_PATH = {
  WORKPLACE: '/onboarding/workplace',
  BUILDING_TYPE: '/onboarding/building-type',
  AMENITIES: '/onboarding/amenities',
  WEIGHTS: '/onboarding/weights',
} as const;

export function useOnboarding() {
  return useOutletContext<OnboardingContext>();
}

// 앞 단계 입력이 없으면(새로고침 등) 그 단계로 돌려보낼 주소
export function firstMissingStep(draft: OnboardingDraft): string | null {
  if (!draft.workplace) return ONBOARDING_PATH.WORKPLACE;
  if (!draft.buildingType) return ONBOARDING_PATH.BUILDING_TYPE;
  if (!draft.amenitiesDone) return ONBOARDING_PATH.AMENITIES;
  return null;
}
