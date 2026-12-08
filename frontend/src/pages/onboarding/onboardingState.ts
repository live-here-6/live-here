import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useNavigate, useOutletContext } from 'react-router';
import {
  saveCriteria,
  type Criteria,
  type Workplace,
} from '../../api/criteria.ts';
import type { AmenityType } from '../../constants/amenity.ts';
import type { BuildingType } from '../../constants/building.ts';
import type { Preset, Weights } from '../../constants/score.ts';
import { presetWeights } from '../../utils/weights.ts';
import { useBack } from '../../hooks/useBack.ts';
import { showToast } from '../../hooks/useToast.ts';

export const MYPAGE_PATH = '/mypage';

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
  // 마이페이지 나의 기준 수정(M1E1~M1E4)이면 true. 같은 화면을 쓰고 주소, 문구, 저장 뒤 갈 곳만 다르다
  edit: boolean;
  paths: StepPaths;
}

export const INITIAL_DRAFT: OnboardingDraft = {
  workplace: null,
  buildingType: null,
  amenities: [],
  amenitiesDone: false,
  preset: 'BALANCED',
  weights: presetWeights('BALANCED', true),
};

const stepPaths = (base: string) => ({
  WORKPLACE: `${base}/workplace`,
  BUILDING_TYPE: `${base}/building-type`,
  AMENITIES: `${base}/amenities`,
  WEIGHTS: `${base}/weights`,
});

export type StepPaths = ReturnType<typeof stepPaths>;

export const ONBOARDING_PATH = stepPaths('/onboarding');
export const CRITERIA_EDIT_PATH = stepPaths('/mypage/criteria');

export function useOnboarding() {
  return useOutletContext<OnboardingContext>();
}

// 앞 단계 입력이 없으면(새로고침 등) 그 단계로 돌려보낼 주소
export function firstMissingStep(
  draft: OnboardingDraft,
  paths: StepPaths,
): string | null {
  if (!draft.workplace) return paths.WORKPLACE;
  if (!draft.buildingType) return paths.BUILDING_TYPE;
  if (!draft.amenitiesDone) return paths.AMENITIES;
  return null;
}

// 저장한 기준을 수정 화면의 처음 입력값으로
export function draftFromCriteria(criteria: Criteria): OnboardingDraft {
  return { ...criteria, amenitiesDone: true };
}

// 기준을 통째로 저장한다. 온보딩은 B1 집 확인하기(PRD 9.2), 수정은 들어온 화면(보통 마이페이지)으로 간다
export function useSaveCriteria() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { draft, edit } = useOnboarding();
  // 수정은 들어온 화면(마이페이지나 더 나은 동네)으로 한 칸 뒤로 간다. 수정 단계는 기록 한 칸이라 저장 뒤 뒤로 가기로 다시 열리지 않는다
  const back = useBack(MYPAGE_PATH);
  const submitting = useRef(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const save = useMutation({
    mutationFn: saveCriteria,
    onSuccess: async () => {
      // 홈이 "기준 있음"으로 바뀌고 B1, 마이페이지가 새 기준을 쓰도록 다시 받는다
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      await queryClient.invalidateQueries({ queryKey: ['criteria'] });
      if (!active.current) return;
      if (edit) {
        showToast('나의 기준을 바꿨어요.');
        back();
      } else navigate('/check', { replace: true });
    },
    onSettled: () => {
      submitting.current = false;
    },
  });
  // patch: 아직 draft에 넣지 않은 이 화면의 입력
  const saveDraft = (patch: Partial<OnboardingDraft> = {}) => {
    const { workplace, buildingType, amenities, preset, weights } = {
      ...draft,
      ...patch,
    };
    if (!workplace || !buildingType || submitting.current) return;
    submitting.current = true;
    save.mutate({ workplace, buildingType, amenities, preset, weights });
  };
  return { save, saveDraft };
}
