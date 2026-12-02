import { useState } from 'react';
import { Outlet } from 'react-router';
import {
  INITIAL_CHECK_DRAFT,
  type CheckContext,
  type CheckDraft,
} from './checkState.ts';

// 집 확인하기(B1)부터 결과(B3)까지 같이 쓰는 입력값을 들고 있는 틀
export default function CheckLayout() {
  const [draft, setDraft] = useState<CheckDraft>(INITIAL_CHECK_DRAFT);
  const update = (patch: Partial<CheckDraft>) =>
    setDraft((prev) => ({ ...prev, ...patch }));

  return <Outlet context={{ draft, update } satisfies CheckContext} />;
}
