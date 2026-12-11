import { useLocation, useNavigate } from 'react-router';
import { historyIndex } from './useBack.ts';
import { leaveGuard, removingGuard, skipGuard } from './useBackGuard.ts';
import { clearKeptRecheck } from '../utils/keptRecheck.ts';

// 현재 화면 위에 홈을 쌓지 않고 앱의 첫 기록으로 돌아간다.
// 직접 진입한 경우에도 그 기록을 홈으로 바꿔 뒤로 가기로 폐기한 입력에 들어오지 않는다.
export function useHome() {
  const navigate = useNavigate();
  const location = useLocation();
  return () => {
    leaveGuard(location);
    clearKeptRecheck();
    const index = historyIndex();
    if (index === null || index <= 0) {
      navigate('/', { replace: true });
      return;
    }
    skipGuard();
    const arrived = () => {
      const remaining = historyIndex() ?? 0;
      if (remaining > 0) {
        navigate(-remaining);
        return;
      }
      window.removeEventListener('popstate', arrived);
      navigate('/', { replace: true });
      // replace만 하면 앞으로 가기에 폐기한 화면들이 남는다.
      // 홈을 새 기록으로 넣어 폐기한 앞으로 가기 기록을 잘라낸다.
      navigate('/');
      // 첫 홈으로 돌아와 뒤로 가기에 중복 홈이 끼지 않게 한다.
      // 앞으로 가기에는 폐기한 화면 대신 홈만 남는다.
      skipGuard();
      navigate(-1);
    };
    window.addEventListener('popstate', arrived);
    if (!removingGuard(location)) navigate(-index);
  };
}
