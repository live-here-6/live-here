import { useLayoutEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { historyIndex } from '../../hooks/useBack.ts';
import { leaveGuard, skipGuard } from '../../hooks/useBackGuard.ts';
import {
  CHECK_PATH,
  INITIAL_CHECK_DRAFT,
  type CheckContext,
  type CheckDraft,
} from './checkState.ts';

// 집 확인하기(B1)부터 결과(B3), 더 나은 동네(C3, C4)까지 같이 쓰는 입력값을 들고 있는 틀
export default function CheckLayout() {
  const [draft, setDraft] = useState<CheckDraft>(INITIAL_CHECK_DRAFT);
  const update = (patch: Partial<CheckDraft>) =>
    setDraft((prev) => ({ ...prev, ...patch }));
  // 결과를 저장했을 때의 입력. 입력이 바뀌면(새 객체) 저장 안 한 결과다
  const [savedDraft, setSavedDraft] = useState<CheckDraft | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  // B1의 방문 기록 칸. 결과, C3, C4에서 B1로 돌아갈 때 새 칸을 쌓지 않고 이 칸으로 되돌아간다.
  // 새 칸을 쌓으면 그 아래 칸(입력이 바뀐 결과, C3, C4)이 뒤로 가기마다 B1로 튕긴다 (#165)
  const inputIndex = useRef<number | null>(null);
  // B1로 되돌아간 뒤 넣을 입력. 먼저 바꾸면 떠나는 화면(C4)이 입력이 비었다며 B1을 한 칸 더 쌓는다.
  // B1이 그리기 전에 넣어야 주소 칸 글자가 옛 값으로 시작하지 않아서 렌더 중에 넣는다
  const [pending, setPending] = useState<Partial<CheckDraft> | null>(null);
  if (pending && location.pathname === CHECK_PATH.INPUT) {
    setPending(null);
    setDraft((prev) => ({ ...prev, ...pending }));
  }
  useLayoutEffect(() => {
    if (location.pathname === CHECK_PATH.INPUT)
      inputIndex.current = historyIndex();
  }, [location]);

  // 지금 칸에서 B1 칸까지 몇 칸 뒤로 가야 하는지. 모르면(MemoryRouter, B1 없이 들어옴) null
  const stepsToInput = () => {
    const now = historyIndex();
    const input = inputIndex.current;
    return now !== null && input !== null && input < now ? input - now : null;
  };

  // B1을 바꾼 입력으로 다시 연다 (C4 "이 동네에서 집 확인하기")
  const restartInput = (patch: Partial<CheckDraft>) => {
    const steps = stepsToInput();
    leaveGuard(location);
    if (steps === null) {
      update(patch);
      navigate(CHECK_PATH.INPUT);
      return;
    }
    setPending(patch);
    skipGuard();
    navigate(steps);
  };

  // 집 확인하기를 떠나 B1을 열기 전 화면(보통 홈)으로 간다 ("나가기").
  // 홈을 새로 쌓으면 홈에서 뒤로 가기로 입력이 사라진 결과에 다시 들어간다 (#165)
  const exit = () => {
    const steps = stepsToInput();
    const { replace } = leaveGuard(location);
    if (steps === null || inputIndex.current === 0) {
      navigate('/', { replace });
      return;
    }
    skipGuard();
    navigate(steps - 1);
  };

  return (
    <Outlet
      context={
        {
          draft,
          update,
          saved: savedDraft === draft,
          markSaved: () => setSavedDraft(draft),
          restartInput,
          exit,
        } satisfies CheckContext
      }
    />
  );
}
