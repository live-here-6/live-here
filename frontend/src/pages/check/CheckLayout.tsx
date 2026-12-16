import { useEffect, useState } from 'react';
import {
  Outlet,
  useLocation,
  useNavigate,
  useNavigationType,
} from 'react-router';
import { historyIndex } from '../../hooks/useBack.ts';
import { useHome } from '../../hooks/useHome.ts';
import {
  isGuard,
  leaveGuard,
  removingGuard,
  skipGuard,
} from '../../hooks/useBackGuard.ts';
import { clearKeptRecheck } from '../../utils/keptRecheck.ts';
import {
  CHECK_PATH,
  forgetDraft,
  INITIAL_CHECK_DRAFT,
  keepDraft,
  prefillOf,
  restoredDraft,
  type CheckContext,
  type CheckDraft,
} from './checkState.ts';

// 집 확인하기(B1)부터 결과(B3), 더 나은 동네(C3, C4)까지 같이 쓰는 입력값을 들고 있는 틀
export default function CheckLayout() {
  const location = useLocation();
  const navigationType = useNavigationType();
  // 저장한 집에서 "지금 내 기준으로 보기"로 들어오면 그 집으로 채운 입력으로 시작한다
  const [draft, setDraft] = useState<CheckDraft>(
    () => prefillOf(location.state) ?? restoredDraft(),
  );
  // 새로고침은 이 틀을 내리지 않으므로 남고, 집 확인하기를 떠나면 지워진다 (#157 E-01)
  useEffect(() => keepDraft(draft), [draft]);
  useEffect(() => forgetDraft, []);
  const update = (patch: Partial<CheckDraft>) =>
    setDraft((prev) => ({ ...prev, ...patch }));
  const navigate = useNavigate();
  const home = useHome();

  // B1의 방문 기록 칸. "나가기"는 이 칸 바로 앞(보통 홈)으로 간다
  const [inputIndex, setInputIndex] = useState<number | null>(null);
  // 맨 처음 B1을 저장한 집에서 열었는지. 그러면 나가기가 저장한 집으로 돌아간다
  const [fromSaved, setFromSaved] = useState(false);
  // C4 "이 동네에서 집 확인하기"로 이어 갈 때마다 단계를 하나 쌓는다 (#170).
  // index: 그 단계가 시작하는 기록 칸(새 B1), draft: 그 단계의 입력(떠날 때 저장).
  // 뒤로 가면 앞 단계 입력을, 다시 앞으로 가면 뒤 단계 입력을 되살린다.
  // 입력을 버리면 그 칸들(결과, C3, C4)이 입력이 비었다며 B1로 튕긴다 (#165)
  const [levels, setLevels] = useState<{ index: number; draft: CheckDraft }[]>([
    { index: -Infinity, draft: INITIAL_CHECK_DRAFT },
  ]);
  // 마지막으로 그린 위치와 그때의 단계. 위치가 바뀐 뒤에만 단계를 바꾼다.
  // 기록 칸(history.state)은 라우터가 새 위치를 그리기 전에 먼저 바뀌어서,
  // 그때 바꾸면 떠나는 화면(C4)이 새 입력(빈 주소)으로 그려져 B1을 한 칸 더 쌓는다
  const [at, setAt] = useState({ key: location.key, level: 0 });
  // 의도적으로 새 집 입력을 여는 이동을 구분한다. 기록 번호가 없으면 이 값으로 입력도 채운다.
  const [pending, setPending] = useState<Partial<CheckDraft> | null>(null);
  const now = historyIndex();
  if (location.key !== at.key) {
    // 화면이 옛 입력으로 그려지기 전에 렌더 중에 바꾼다
    let level = at.level;
    // 시트나 확인 창이 쌓은 가드 기록은 같은 화면이라 단계를 바꾸지 않는다.
    // 안 그러면 C4에서 B1으로 이어 갔다 돌아온 뒤 시트를 열 때 가드 칸이 새 B1 칸 번호와 같아
    // 새 B1의 빈 입력으로 바뀌고, 시트가 닫히며 화면이 다시 그려진다
    if (now !== null && !isGuard(location)) {
      if (navigationType === 'PUSH' && !pending) {
        // 뒤로 온 뒤 새 화면을 열면 앞으로 가기 기록은 사라진다.
        // 같은 기록 번호를 재사용해도 이전 새 집의 빈 입력을 복원하지 않는다.
        if (levels.length > at.level + 1)
          setLevels(levels.slice(0, at.level + 1));
      } else {
        level = levels.findLastIndex((l) => l.index <= now);
      }
    }
    if (level !== at.level) {
      setLevels(levels.map((l, i) => (i === at.level ? { ...l, draft } : l)));
      setDraft(levels[level].draft);
    } else if (pending && location.pathname === CHECK_PATH.INPUT) {
      setDraft({ ...draft, ...pending });
    }
    if (pending) setPending(null);
    setAt({ key: location.key, level });
  }
  // 맨 처음 B1에서 어디서 왔는지 적는다 (렌더 중에 맞춘다)
  const openedFromSaved =
    (location.state as { fromSaved?: boolean } | null)?.fromSaved === true;
  // 집 확인하기에 들어온 첫 화면. 보통 B1이고, 저장한 집 상세의 "더 나은 동네 보기"는 B1 없이 C3로 바로 들어온다.
  // 그 C3를 맨 처음 B1처럼 적어야 결과 저장 뒤 "보기"와 나가기가 상세 앞으로 돌아간다 (아니면 빈 B1 기록이 남는다)
  const entryPath =
    location.pathname === CHECK_PATH.NEIGHBORHOODS &&
    openedFromSaved &&
    prefillOf(location.state) !== null
      ? CHECK_PATH.NEIGHBORHOODS
      : CHECK_PATH.INPUT;
  if (
    location.pathname === entryPath &&
    // 위 단계 맞추기가 끝난 뒤(at이 이 위치)에만 본다. 아니면 이어 간 B1을 맨 처음 B1로 적는다
    location.key === at.key &&
    at.level === 0 &&
    openedFromSaved !== fromSaved
  )
    setFromSaved(openedFromSaved);
  // 이어 간 B1은 적지 않아서, 나가기는 맨 처음 B1 앞으로 간다.
  // effect가 아니라 그릴 때 적는다. 저장한 집 "현재 기준으로 보기"는 B1의 layout effect에서 바로 결과를 쌓는데,
  // 부모(이 화면)의 effect는 자식보다 늦게 돌아 그때는 기록 칸이 이미 결과라 나가기가 상세 대신 B1로 갔다.
  // 기록이 이미 다른 주소로 넘어갔으면(그리는 중에 앞선 이동) 적지 않는다
  if (
    location.pathname === entryPath &&
    // 위 단계 맞추기가 끝난 뒤(at이 이 위치)에만 본다. 아니면 이어 간 B1을 맨 처음 B1로 적는다
    location.key === at.key &&
    at.level === 0 &&
    window.location.pathname === entryPath &&
    now !== inputIndex
  )
    setInputIndex(now);

  // B1을 바꾼 입력으로 새로 연다 (C4 "이 동네에서 집 확인하기")
  const restartInput = (patch: Partial<CheckDraft>) => {
    leaveGuard(location);
    setPending(patch);
    if (now !== null) {
      // 새 기록 칸을 쌓으면 앞으로 가기 기록은 사라지니 그 뒤 단계도 버린다
      const kept = levels
        .slice(0, at.level + 1)
        .map((l, i) => (i === at.level ? { ...l, draft } : l));
      setLevels([...kept, { index: now + 1, draft: { ...draft, ...patch } }]);
    }
    navigate(CHECK_PATH.INPUT);
  };

  // 집 확인하기를 떠나 맨 처음 B1을 열기 전 화면(보통 홈)으로 간다 ("나가기").
  // 홈을 새로 쌓으면 홈에서 뒤로 가기로 입력이 사라진 결과에 다시 들어간다 (#165).
  // to를 주면 그 화면 위에 to를 연다. 결과 위에 쌓으면 뒤로 갈 때 입력이 지워진 결과가 B1로 튕긴다
  const leave = (to?: string) => {
    clearKeptRecheck();
    const first = inputIndex;
    const { replace } = leaveGuard(location);
    if (
      now === null ||
      first === null ||
      first >= now ||
      (first === 0 && !to)
    ) {
      navigate(to ?? '/', { replace });
      return;
    }
    skipGuard();
    if (to) {
      // 맨 처음 B1이 첫 칸이면 그 칸을 바꾸고, 아니면 그 앞 화면 위에 쌓는다.
      // 저장 직후에는 가드를 걷는 뒤로 가기가 아직 도는 중이라 그린 화면의 칸 번호가 맞지 않을 수 있어,
      // 지금 기록의 칸 번호를 읽고, 칸이 바뀔 때마다 다시 읽어 목표 칸까지 간 뒤 연다
      const target = first === 0 ? 0 : first - 1;
      const onPop = () => {
        const idx = historyIndex();
        if (idx !== null && idx > target) {
          navigate(target - idx);
          return;
        }
        window.removeEventListener('popstate', onPop);
        // 저장한 집에서 집 확인하기를 열었으면 그 화면이 이미 to라 다시 쌓지 않는다
        if (window.location.pathname !== to)
          navigate(to, { replace: first === 0 });
      };
      window.addEventListener('popstate', onPop);
      // 가드를 걷는 뒤로 가기가 아직 안 끝났으면(칸 번호가 그대로면) 그 이동이 끝날 때 onPop이 이어 간다
      const idx = historyIndex() ?? now;
      if (!(removingGuard(location) && idx === now)) navigate(target - idx);
      return;
    }
    navigate(first - now - 1);
  };

  return (
    <Outlet
      context={
        {
          draft,
          update,
          restartInput,
          exit: () => (fromSaved ? leave() : home()),
          leaveTo: leave,
          // 결과에서 새로고침하면 B1을 다시 거치지 않아 false로 남고, exit도 홈으로 간다
          exitHome: !fromSaved,
        } satisfies CheckContext
      }
    />
  );
}
