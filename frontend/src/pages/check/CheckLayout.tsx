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
  const navigate = useNavigate();
  const location = useLocation();

  // B1의 방문 기록 칸. "나가기"는 이 칸 바로 앞(보통 홈)으로 간다
  const inputIndex = useRef<number | null>(null);
  // C4 "이 동네에서 집 확인하기"로 새 B1을 열 때 보관한 원래 입력. 이어 갈 때마다 쌓인다 (#170).
  // index: 새 B1의 기록 칸. 그보다 뒤로 가면(C4, C3, 원래 결과) 원래 입력을 되살린다.
  // 입력을 버리면 그 칸들이 입력이 비었다며 B1로 튕긴다 (#165)
  const [kept, setKept] = useState<{ index: number; draft: CheckDraft }[]>([]);
  // 새 B1에 넣을 입력. 먼저 바꾸면 떠나는 화면(C4)이 입력이 비었다며 B1을 한 칸 더 쌓는다.
  // B1이 그리기 전에 넣어야 주소 칸 글자가 옛 값으로 시작하지 않아서 렌더 중에 넣는다
  const [pending, setPending] = useState<Partial<CheckDraft> | null>(null);
  if (pending && location.pathname === CHECK_PATH.INPUT) {
    setPending(null);
    setDraft((prev) => ({ ...prev, ...pending }));
  }
  // 되살리기도 화면이 옛 입력으로 그려지기 전에 렌더 중에 한다
  const now = historyIndex();
  const restore = kept.findIndex((k) => now !== null && now < k.index);
  if (restore !== -1) {
    setDraft(kept[restore].draft);
    setKept(kept.slice(0, restore));
  }
  // 이어 간 B1(보관한 입력이 있을 때)은 적지 않아서, 나가기는 맨 처음 B1 앞으로 간다
  useLayoutEffect(() => {
    if (location.pathname === CHECK_PATH.INPUT && kept.length === 0)
      inputIndex.current = historyIndex();
  }, [location, kept.length]);

  // B1을 바꾼 입력으로 새로 연다 (C4 "이 동네에서 집 확인하기")
  const restartInput = (patch: Partial<CheckDraft>) => {
    leaveGuard(location);
    // shortcut: MemoryRouter(테스트)는 기록 칸 번호가 없어 되살리지 못한다
    if (now !== null) setKept([...kept, { index: now + 1, draft }]);
    setPending(patch);
    navigate(CHECK_PATH.INPUT);
  };

  // 집 확인하기를 떠나 맨 처음 B1을 열기 전 화면(보통 홈)으로 간다 ("나가기").
  // 홈을 새로 쌓으면 홈에서 뒤로 가기로 입력이 사라진 결과에 다시 들어간다 (#165)
  const exit = () => {
    const first = inputIndex.current;
    const { replace } = leaveGuard(location);
    if (now === null || first === null || first === 0 || first >= now) {
      navigate('/', { replace });
      return;
    }
    skipGuard();
    navigate(first - now - 1);
  };

  return (
    <Outlet
      context={
        {
          draft,
          update,
          restartInput,
          exit,
        } satisfies CheckContext
      }
    />
  );
}
