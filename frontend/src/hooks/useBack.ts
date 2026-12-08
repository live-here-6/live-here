import { useLocation, useNavigate } from 'react-router';
import { baseKey, isGuard, leaveGuard, skipGuard } from './useBackGuard.ts';

// 화면 왼쪽 위 ‹. 앱 안에서 넘어왔으면 한 페이지 뒤로 간다 (휴대폰 뒤로 가기와 같다).
// 새 페이지를 쌓으면 ‹와 뒤로 가기가 두 화면 사이를 오간다.
// 휴대폰 뒤로 가기를 받으려고 쌓아 둔 가드(BackGuard)가 맨 위면 그것까지 넘는다.
// 주소로 바로 들어왔으면(뒤가 없으면) parent로 바꿔 연다. 그 위에 가드가 있어도 마찬가지다
// (예: 상세 주소로 바로 들어와 지우기 확인창에서 지우면 목록으로)
export function useBack(parent: string) {
  const navigate = useNavigate();
  const location = useLocation();
  return () => {
    // 화면이 막 뜬 직후에 누르면 가드를 쌓으려던 타이머가 떠나는 중에 돌아 이 화면을 다시 쌓는다. 먼저 취소한다
    leaveGuard(location);
    if (baseKey(location) === 'default' || isFirstEntry()) {
      navigate(parent, { replace: true });
    } else if (isGuard(location)) {
      skipGuard();
      navigate(-2);
    } else {
      navigate(-1);
    }
  };
}

// 브라우저 방문 기록에서 이 앱의 몇 번째 칸인지 (react-router가 history.state.idx에 적는다).
// MemoryRouter(테스트)에서는 null
export function historyIndex(): number | null {
  const idx = (window.history.state as { idx?: unknown } | null)?.idx;
  return typeof idx === 'number' ? idx : null;
}

// 주소로 바로 들어온 첫 칸인지. 바로 들어온 뒤 다른 화면으로 바뀌면(replace) key는 'default'가 아니어도 첫 칸이다.
// 그때 뒤로 가면 앱 밖 이전 페이지로 나가거나(없으면) 아무 일도 안 일어난다 (#165)
function isFirstEntry() {
  const idx = historyIndex();
  if (idx === null) return false;
  const state = window.history.state as {
    usr?: Record<string, unknown>;
  } | null;
  return idx - (state?.usr?.backGuard === true ? 1 : 0) <= 0;
}
