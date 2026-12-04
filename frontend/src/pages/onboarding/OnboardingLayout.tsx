import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, Outlet } from 'react-router';
import { getCriteria } from '../../api/criteria.ts';
import {
  CRITERIA_EDIT_PATH,
  draftFromCriteria,
  INITIAL_DRAFT,
  ONBOARDING_PATH,
  type OnboardingContext,
  type OnboardingDraft,
} from './onboardingState.ts';

// A1~A4(수정이면 M1E1~M1E4)가 같이 쓰는 입력값을 들고 있는 틀. 화면을 오가도 값이 남는다
export default function OnboardingLayout({
  initial = INITIAL_DRAFT,
  edit = false,
}: {
  initial?: OnboardingDraft;
  edit?: boolean;
}) {
  const [draft, setDraft] = useState<OnboardingDraft>(initial);
  const update = (patch: Partial<OnboardingDraft>) =>
    setDraft((prev) => ({ ...prev, ...patch }));
  const paths = edit ? CRITERIA_EDIT_PATH : ONBOARDING_PATH;

  return (
    <Outlet
      context={{ draft, update, edit, paths } satisfies OnboardingContext}
    />
  );
}

// 마이페이지 나의 기준 수정: 저장한 기준을 불러와 처음 입력값으로 쓴다
export function CriteriaEditLayout() {
  const criteria = useQuery({ queryKey: ['criteria'], queryFn: getCriteria });

  if (criteria.isPending) return null;
  if (criteria.isError) return <Navigate to="/mypage" replace />;
  if (!criteria.data)
    return <Navigate to={ONBOARDING_PATH.WORKPLACE} replace />;
  return <OnboardingLayout initial={draftFromCriteria(criteria.data)} edit />;
}
