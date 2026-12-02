import { useState } from 'react';
import { Outlet } from 'react-router';
import {
  INITIAL_DRAFT,
  type OnboardingContext,
  type OnboardingDraft,
} from './onboardingState.ts';

// A1~A4가 같이 쓰는 입력값을 들고 있는 틀. 화면을 오가도 값이 남는다
export default function OnboardingLayout() {
  const [draft, setDraft] = useState<OnboardingDraft>(INITIAL_DRAFT);
  const update = (patch: Partial<OnboardingDraft>) =>
    setDraft((prev) => ({ ...prev, ...patch }));

  return <Outlet context={{ draft, update } satisfies OnboardingContext} />;
}
